import { ZodError, z } from 'zod';
import { describe, expect, it } from 'vitest';
import { AppError, conflict, tooManyRequests } from '@/lib/errors';
import { assertSameOrigin, errorResponse, readJson } from '@/lib/http/handler';

const request = (method: string, headers: Record<string, string> = {}, body?: string) =>
  new Request('http://localhost:3000/api/x', { method, headers, body });

describe('same-origin protection', () => {
  it('lets safe methods through without an Origin', () => {
    expect(() => assertSameOrigin(request('GET'))).not.toThrow();
  });

  it('requires a matching Origin for writes', () => {
    expect(() => assertSameOrigin(request('POST'))).toThrow(AppError);
    expect(() => assertSameOrigin(request('POST', { origin: 'https://evil.example' }))).toThrow(/blocked/i);
    expect(() => assertSameOrigin(request('POST', { origin: 'not a url' }))).toThrow(AppError);
    expect(() => assertSameOrigin(request('DELETE', { origin: 'http://localhost:3000' }))).not.toThrow();
    expect(() => assertSameOrigin(request('PATCH', { origin: 'http://127.0.0.1:4000' }))).not.toThrow();
  });
});

describe('readJson', () => {
  const schema = z.strictObject({ name: z.string() });
  const json = (body: string, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
    readJson(request('POST', headers, body), schema);

  it('parses valid JSON', async () => {
    expect(await json('{"name":"x"}')).toEqual({ name: 'x' });
  });

  it('rejects wrong content types, invalid JSON, oversized bodies and schema violations', async () => {
    await expect(json('{"name":"x"}', { 'content-type': 'text/plain' })).rejects.toMatchObject({ status: 415 });
    await expect(json('{oops')).rejects.toMatchObject({ status: 400 });
    await expect(json(JSON.stringify({ name: 'x'.repeat(70_000) }))).rejects.toMatchObject({ status: 413 });
    await expect(json('{"name":1}')).rejects.toBeInstanceOf(ZodError);
  });
});

describe('error responses', () => {
  const read = async (error: unknown) => {
    const response = errorResponse(error);
    return { status: response.status, body: await response.json(), headers: response.headers };
  };

  it('maps application errors', async () => {
    const { status, body } = await read(conflict('Nope'));
    expect(status).toBe(409);
    expect(body.error).toMatchObject({ code: 'CONFLICT', message: 'Nope' });
  });

  it('adds Retry-After for rate limits', async () => {
    const { status, headers } = await read(tooManyRequests(42));
    expect(status).toBe(429);
    expect(headers.get('retry-after')).toBe('42');
  });

  it('maps validation errors with the first message and all issues', async () => {
    const result = z.object({ a: z.string().min(3, 'Too short') }).safeParse({ a: 'x' });
    const { status, body } = await read(result.error);
    expect(status).toBe(400);
    expect(body.error.message).toBe('Too short');
    expect(body.error.details.issues).toEqual([{ path: 'a', message: 'Too short' }]);
  });

  it('hides unexpected failures behind a generic 500', async () => {
    const original = console.error;
    console.error = () => undefined;
    try {
      const { status, body } = await read(new Error('database password is hunter2'));
      expect(status).toBe(500);
      expect(JSON.stringify(body)).not.toContain('hunter2');
    } finally {
      console.error = original;
    }
  });
});
