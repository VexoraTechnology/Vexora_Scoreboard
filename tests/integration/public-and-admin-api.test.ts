import { beforeEach, describe, expect, it } from 'vitest';
import { POST as battleCreate } from '@/app/api/admin/battle/route';
import { POST as battleAction } from '@/app/api/admin/battle/[id]/actions/route';
import { GET as inboxGet } from '@/app/api/admin/inbox/route';
import { PATCH as inboxPatch } from '@/app/api/admin/inbox/[id]/route';
import { GET as subscribersGet } from '@/app/api/admin/subscribers/route';
import { POST as sponsorPost } from '@/app/api/admin/sponsors/route';
import { POST as participantPost } from '@/app/api/admin/tournaments/[id]/participants/route';
import { PUT as scoringPut } from '@/app/api/admin/tournaments/[id]/scoring/route';
import { POST as contactPost } from '@/app/api/contact/route';
import { POST as newsletterPost } from '@/app/api/newsletter/route';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { publicFormLimiter } from '@/lib/auth/rate-limit';
import { db } from '@/lib/db';
import { createBattleTournament, createOrganiser } from '../helpers/test-db';

const ORIGIN = 'http://localhost:3000';
type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;

function call<P>(handler: Handler<P>, path: string, params: P, options: { method?: string; body?: unknown; cookie?: string; ip?: string } = {}): Promise<Response> {
  return handler(new Request(`${ORIGIN}${path}`, { method: options.method ?? 'GET', headers: { origin: ORIGIN, ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.cookie ? { cookie: options.cookie } : {}), 'x-vexora-client-ip': options.ip ?? '203.0.113.7' }, body: options.body !== undefined ? JSON.stringify(options.body) : undefined }), { params: Promise.resolve(params) });
}
const session = async () => `${SESSION_COOKIE}=${await createSessionToken((await createOrganiser()).id)}`;

beforeEach(() => {
  for (const ip of ['203.0.113.7', '198.51.100.1', '198.51.100.2', '198.51.100.10', '198.51.100.11', '198.51.100.99']) publicFormLimiter().reset(ip);
});

describe('public forms', () => {
  it('stores a valid contact message and rejects bad input and cross-origin posts', async () => {
    const ok = await call(contactPost, '/api/contact', {}, { method: 'POST', body: { name: 'Fan One', email: 'Fan@Example.com', subject: 'Great event', message: 'Loved the squad tournament, thank you.' }, ip: '198.51.100.1' });
    expect(ok.status).toBe(201);
    expect(await db().contactMessage.findFirstOrThrow()).toMatchObject({ email: 'fan@example.com', readAt: null });
    expect((await call(contactPost, '/api/contact', {}, { method: 'POST', body: { name: 'X', email: 'nope', subject: 'a', message: 'short' }, ip: '198.51.100.2' })).status).toBe(400);
    const crossOrigin = await contactPost(new Request(`${ORIGIN}/api/contact`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' }), { params: Promise.resolve({}) });
    expect(crossOrigin.status).toBe(403);
  });

  it('subscribes once per address, treats the honeypot as invalid and rate limits bursts', async () => {
    const first = await call(newsletterPost, '/api/newsletter', {}, { method: 'POST', body: { email: 'a@example.com' }, ip: '198.51.100.10' });
    const again = await call(newsletterPost, '/api/newsletter', {}, { method: 'POST', body: { email: 'A@example.com' }, ip: '198.51.100.10' });
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await db().newsletterSubscriber.count()).toBe(1);
    expect((await call(newsletterPost, '/api/newsletter', {}, { method: 'POST', body: { email: 'bot@example.com', website: 'http://spam' }, ip: '198.51.100.11' })).status).toBe(400);
    const statuses: number[] = [];
    for (let index = 0; index < 7; index += 1) statuses.push((await call(newsletterPost, '/api/newsletter', {}, { method: 'POST', body: { email: `burst${index}@example.com` }, ip: '198.51.100.99' })).status);
    expect(statuses.slice(0, 5).every((status) => status === 201)).toBe(true);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });
});

describe('organiser-only battle, inbox and sponsor endpoints', () => {
  it('require a session', async () => {
    expect((await call(inboxGet, '/api/admin/inbox', {})).status).toBe(401);
    expect((await call(subscribersGet, '/api/admin/subscribers', {})).status).toBe(401);
    expect((await call(sponsorPost, '/api/admin/sponsors', {}, { method: 'POST', body: { name: 'Nope' } })).status).toBe(401);
    expect((await call(battleCreate, '/api/admin/battle', {}, { method: 'POST', body: {} })).status).toBe(401);
  });

  it('run a battle through the API: roster, scoring lock, match, validated actions and the audit trail', async () => {
    const cookie = await session();
    const { tournament, participants } = await createBattleTournament('SOLO', 3);
    const created = await call(participantPost, '/api/admin/tournaments/x/participants', { id: tournament.id }, { method: 'POST', cookie, body: { name: 'Fourth', members: [] } });
    expect(created.status).toBe(201);
    const match = await (await call(battleCreate, '/api/admin/battle', {}, { method: 'POST', cookie, body: { tournamentId: tournament.id, scheduledAt: '2026-12-05T10:00:00.000Z', mapName: 'Bermuda' } })).json();
    expect(match).toMatchObject({ matchNumber: 1, participantCount: 4 });
    const entry = await db().battleEntry.findFirstOrThrow({ where: { matchId: match.id, participantId: participants[0]!.id } });
    expect((await call(battleAction, '/x', { id: match.id }, { method: 'POST', cookie, body: { type: 'START' } })).status).toBe(200);
    const scored = await call(battleAction, '/x', { id: match.id }, { method: 'POST', cookie, body: { type: 'ADD_KILL', entryId: entry.id, amount: 2 } });
    expect((await scored.json()).state.rows[0]).toMatchObject({ kills: 2, totalPoints: 2 });
    expect((await call(battleAction, '/x', { id: match.id }, { method: 'POST', cookie, body: { type: 'ADD_KILL', entryId: entry.id, amount: 99 } })).status).toBe(400);
    expect((await call(battleAction, '/x', { id: match.id }, { method: 'POST', cookie, body: { type: 'EXPLODE' } })).status).toBe(400);
    const locked = await call(scoringPut, '/x', { id: tournament.id }, { method: 'PUT', cookie, body: { rules: [{ placement: 1, placementPoints: 5, eliminationPoints: 1, bonusPoints: 0 }, { placement: 2, placementPoints: 3, eliminationPoints: 1, bonusPoints: 0 }] } });
    expect(locked.status).toBe(409);
  });

  it('lists the inbox, marks messages read, exports subscribers with spreadsheet-safe cells and stores sponsors', async () => {
    const cookie = await session();
    const message = await db().contactMessage.create({ data: { name: 'N', email: 'n@example.com', subject: 'S', message: 'A long enough message body' } });
    await db().newsletterSubscriber.create({ data: { email: '=cmd@example.com' } });
    expect((await (await call(inboxGet, '/x', {}, { cookie })).json()).messages).toHaveLength(1);
    expect((await call(inboxPatch, '/x', { id: message.id }, { method: 'PATCH', cookie, body: { read: true } })).status).toBe(204);
    expect((await db().contactMessage.findUniqueOrThrow({ where: { id: message.id } })).readAt).not.toBeNull();
    const csv = await (await call(subscribersGet, '/x', {}, { cookie })).text();
    expect(csv).toContain('"\'=cmd@example.com"');
    expect((await call(sponsorPost, '/x', {}, { method: 'POST', cookie, body: { name: 'Nova Gear', websiteUrl: 'https://example.com' } })).status).toBe(201);
    expect((await call(sponsorPost, '/x', {}, { method: 'POST', cookie, body: { name: 'Bad', websiteUrl: 'javascript:alert(1)' } })).status).toBe(400);
  });
});
