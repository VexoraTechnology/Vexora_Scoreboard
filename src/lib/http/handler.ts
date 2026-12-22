// Route-handler plumbing: same-origin (CSRF) check, authentication, JSON parsing and uniform error responses.
// Every API route is built from publicRoute() or adminRoute(), so security and error handling cannot be forgotten.
import { NextResponse } from 'next/server';
import { ZodError, type z } from 'zod';
import { Prisma } from '@/generated/prisma/client';
import { requireOrganiser, type SessionUser } from '@/lib/auth/session';
import { getEnv } from '@/lib/env';
import { AppError, badRequest, forbidden } from '@/lib/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MAX_JSON_BYTES = 64 * 1024;

// JSON response that is never cached.
export const json = (data: unknown, status = 200, headers?: HeadersInit): NextResponse =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

// Accepts the configured APP_URL, the request's own host and, outside production, localhost.
function isAllowedOrigin(req: Request, origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const env = getEnv();
  if (parsed.origin === new URL(env.APP_URL).origin) return true;
  if (parsed.host === req.headers.get('host')) return true;
  return env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
}

// Browsers always send Origin on cross-site writes; rejecting a missing or foreign Origin blocks CSRF
// on top of the SameSite=Lax session cookie.
export function assertSameOrigin(req: Request): void {
  if (SAFE_METHODS.has(req.method)) return;
  const origin = req.headers.get('origin');
  if (!origin || !isAllowedOrigin(req, origin)) {
    throw forbidden('Cross-site request blocked. Set APP_URL to this site\'s public address if you see this on your own site.');
  }
}

// Reads and validates a JSON body: content type, size cap, syntax, then the Zod schema.
export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the request body as application/json.');
  }
  const declared = Number(req.headers.get('content-length') ?? 0);
  const body = declared > MAX_JSON_BYTES ? null : await req.text();
  if (body === null || body.length > MAX_JSON_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
  }
  let data: unknown;
  try {
    data = body === '' ? {} : JSON.parse(body);
  } catch {
    throw badRequest('The request body is not valid JSON.');
  }
  return schema.parseAsync(data);
}

// Maps application, validation and database errors to clean JSON; unexpected errors are logged and hidden.
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    const headers: Record<string, string> = {};
    const retry = (error.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds;
    if (error.status === 429 && retry) headers['Retry-After'] = String(retry);
    return json({ error: { code: error.code, message: error.message, details: error.details } }, error.status, headers);
  }
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    return json({ error: { code: 'VALIDATION_ERROR', message: issues[0]?.message ?? 'Invalid request.', details: { issues } } }, 400);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return json({ error: { code: 'CONFLICT', message: 'That value is already in use.' } }, 409);
    if (error.code === 'P2003') {
      return json({ error: { code: 'CONFLICT', message: 'This item is still referenced by other data, so it cannot be changed or removed.' } }, 409);
    }
    if (error.code === 'P2025') return json({ error: { code: 'NOT_FOUND', message: 'Item not found.' } }, 404);
  }
  console.error('[api] unexpected error', error);
  return json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again.' } }, 500);
}

type RouteContext<P> = { params: Promise<P> };

// Wrapper for public endpoints: uniform error handling.
export function publicRoute<P = Record<string, never>>(handler: (args: { req: Request; params: P }) => Promise<unknown>) {
  return async (req: Request, context: RouteContext<P>): Promise<Response> => {
    try {
      const result = await handler({ req, params: await context.params });
      return result instanceof Response ? result : json(result);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

// Wrapper for organiser endpoints: origin check, then session check, then the handler.
export function adminRoute<P = Record<string, never>>(
  handler: (args: { req: Request; params: P; user: SessionUser }) => Promise<unknown>,
) {
  return async (req: Request, context: RouteContext<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      const user = await requireOrganiser(req);
      const result = await handler({ req, params: await context.params, user });
      if (result instanceof Response) return result;
      return result === undefined ? new NextResponse(null, { status: 204 }) : json(result);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
