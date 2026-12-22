// Security checks across the whole API surface, plus the Mania and Top Scores features and the upload endpoint.
import { rmSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as uploadPost } from '@/app/api/admin/uploads/route';
import { GET as maniaList, POST as maniaPost } from '@/app/api/admin/mania/route';
import { DELETE as maniaDelete, PATCH as maniaPatch } from '@/app/api/admin/mania/[id]/route';
import { POST as teamPost } from '@/app/api/admin/mania/[id]/teams/route';
import { DELETE as teamDelete, PATCH as teamPatch } from '@/app/api/admin/mania/[id]/teams/[teamId]/route';
import { GET as scoresList, POST as scoresPost } from '@/app/api/admin/top-scores/route';
import { DELETE as scoreDelete, PATCH as scorePatch } from '@/app/api/admin/top-scores/[id]/route';
import { POST as scoresReorder } from '@/app/api/admin/top-scores/reorder/route';
import { GET as playerSearch } from '@/app/api/admin/top-scores/players/route';
import { loginLimiter } from '@/lib/auth/rate-limit';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { resetEnvCacheForTests } from '@/lib/env';
import { CLIENT_IP_HEADER } from '@/lib/http/client-ip';
import { listManias } from '@/lib/services/mania';
import { createParticipant } from '@/lib/services/participants';
import { listTopPerformers } from '@/lib/services/top-performers';
import type { ManiaDTO, QualifiedTeamDTO, TopPerformerDTO } from '@/lib/types';
import { createBattleTournament, createOrganiser } from '../helpers/test-db';

const ORIGIN = 'http://localhost:3000';
type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;
function call<P>(handler: Handler<P>, path: string, params: P, options: { method?: string; body?: unknown; cookie?: string; ip?: string } = {}): Promise<Response> {
  return handler(new Request(`${ORIGIN}${path}`, { method: options.method ?? 'GET', headers: { origin: ORIGIN, ...(options.ip ? { [CLIENT_IP_HEADER]: options.ip } : {}), ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.cookie ? { cookie: options.cookie } : {}) }, body: options.body !== undefined ? JSON.stringify(options.body) : undefined }), { params: Promise.resolve(params) });
}
const session = async () => `${SESSION_COOKIE}=${await createSessionToken((await createOrganiser()).id)}`;

describe('every organiser route is closed to everyone else', () => {
  const routes = import.meta.glob('../../src/app/api/admin/**/route.ts');
  const sources = import.meta.glob('../../src/app/api/**/route.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
  const anything = Promise.resolve(new Proxy({}, { get: () => 'x' }));
  const request = (method: string, init: { cookie?: string; origin?: string } = {}) =>
    new Request(`${ORIGIN}/api/admin/x`, { method, headers: { origin: init.origin ?? ORIGIN, 'content-type': 'application/json', ...(init.cookie ? { cookie: init.cookie } : {}) }, body: method === 'GET' || method === 'DELETE' ? undefined : '{}' });

  it('finds the routes it is meant to guard', () => {
    expect(Object.keys(routes).length).toBeGreaterThanOrEqual(25);
  });

  it('answers 401 to a request with no session, and to a forged one', async () => {
    let checked = 0;
    for (const [file, load] of Object.entries(routes)) {
      const route = (await load()) as Record<string, unknown>;
      const handlers = METHODS.filter((method) => typeof route[method] === 'function');
      expect(handlers.length, file).toBeGreaterThan(0);
      for (const method of handlers) {
        const handler = route[method] as Handler<unknown>;
        expect((await handler(request(method), { params: anything })).status, `${method} ${file} without a session`).toBe(401);
        expect((await handler(request(method, { cookie: `${SESSION_COOKIE}=not-a-real-token` }), { params: anything })).status, `${method} ${file} with a forged session`).toBe(401);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(45);
  });

  it('refuses every state-changing request that comes from another site, even with a valid session (CSRF)', async () => {
    const cookie = await session();
    for (const [file, load] of Object.entries(routes)) {
      const route = (await load()) as Record<string, unknown>;
      for (const method of METHODS.filter((name) => name !== 'GET' && typeof route[name] === 'function')) {
        const response = await (route[method] as Handler<unknown>)(request(method, { cookie, origin: 'https://evil.example' }), { params: anything });
        expect(response.status, `${method} ${file}`).toBe(403);
      }
    }
  });

  it('builds every admin route with adminRoute and never publicRoute', () => {
    const admin = Object.entries(sources).filter(([file]) => file.includes('/api/admin/'));
    expect(admin.length).toBeGreaterThanOrEqual(25);
    for (const [file, source] of admin) {
      expect(source, file).toContain('adminRoute');
      expect(source, file).not.toContain('publicRoute');
    }
  });

  it('keeps the list of public routes explicit, so a new one has to be reviewed', () => {
    const publicRoutes = Object.keys(sources).filter((file) => !file.includes('/api/admin/')).map((file) => file.split('/src/app/api/')[1]!.replace('/route.ts', '')).sort();
    expect(publicRoutes).toEqual(['auth/login', 'auth/logout', 'contact', 'health', 'matches/[id]', 'newsletter']);
  });
});

describe('sign-in lockout', () => {
  const login = (email: string, password: string) => call(loginPost, '/api/auth/login', {}, { method: 'POST', body: { email, password }, ip: '203.0.113.50' });
  beforeEach(() => loginLimiter().reset('203.0.113.50|organiser@vexora.test'));

  it('locks the account after five wrong passwords, even for the right password, then recovers', async () => {
    await createOrganiser();
    const wrong: number[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) wrong.push((await login('organiser@vexora.test', 'Wrong-Password-1')).status);
    expect(wrong).toEqual([401, 401, 401, 401, 401]);
    const user = await db().user.findUniqueOrThrow({ where: { email: 'organiser@vexora.test' } });
    expect(user.lockedUntil && user.lockedUntil.getTime() > Date.now()).toBe(true);

    const locked = await login('organiser@vexora.test', 'Correct-Horse-Battery-9');
    expect(locked.status).toBe(429);
    expect(locked.headers.get('set-cookie')).toBeNull();
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(800);

    await db().user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    const back = await login('organiser@vexora.test', 'Correct-Horse-Battery-9');
    expect(back.status).toBe(200);
    expect(back.headers.get('set-cookie')).toContain(`${SESSION_COOKIE}=`);
    expect(await db().user.findUniqueOrThrow({ where: { id: user.id }, select: { failedLogins: true, lockedUntil: true } })).toEqual({ failedLogins: 0, lockedUntil: null });
  });

  it('counts failures across restarts (stored in the database) and resets them on success', async () => {
    const user = await createOrganiser();
    await login('organiser@vexora.test', 'Wrong-Password-1');
    await login('organiser@vexora.test', 'Wrong-Password-2');
    expect((await db().user.findUniqueOrThrow({ where: { id: user.id } })).failedLogins).toBe(2);
    expect((await login('organiser@vexora.test', 'Correct-Horse-Battery-9')).status).toBe(200);
    expect((await db().user.findUniqueOrThrow({ where: { id: user.id } })).failedLogins).toBe(0);
  });

  it('answers an unknown email exactly like a wrong password', async () => {
    await createOrganiser();
    const unknown = await login('nobody@vexora.test', 'Whatever-Pass-1234');
    const wrong = await login('organiser@vexora.test', 'Whatever-Pass-1234');
    expect([unknown.status, wrong.status]).toEqual([401, 401]);
    expect(await unknown.json()).toEqual(await wrong.json());
  });
});

describe('image uploads', () => {
  const upload = (cookie: string | undefined, name: string, bytes: Uint8Array, type = 'image/png') => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(bytes)], name, { type }));
    return uploadPost(new Request(`${ORIGIN}/api/admin/uploads`, { method: 'POST', headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: form }), { params: Promise.resolve({}) });
  };
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it('stores a real image under a random name, and refuses everything else', async () => {
    (process.env as Record<string, string | undefined>).UPLOAD_DIR = '/tmp/vexora-uploads';
    resetEnvCacheForTests();
    try {
      const cookie = await session();
      const stored = await upload(cookie, 'My Logo.PNG', PNG);
      expect(stored.status).toBe(201);
      expect(((await stored.json()) as { url: string }).url).toMatch(/^\/media\/[0-9a-f-]{36}\.png$/);
      expect((await upload(undefined, 'logo.png', PNG)).status).toBe(401);
      expect((await upload(cookie, 'shell.php', PNG)).status).toBe(422); // image bytes, script name
      expect((await upload(cookie, 'logo.png', new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/svg+xml')).status).toBe(422);
      expect((await upload(cookie, 'logo.png', new TextEncoder().encode('<?php system($_GET["c"]); ?>'))).status).toBe(422);
      expect((await upload(cookie, 'big.png', new Uint8Array(2 * 1024 * 1024 + 1).fill(1))).status).toBe(413);
    } finally {
      rmSync('/tmp/vexora-uploads', { recursive: true, force: true });
      delete (process.env as Record<string, string | undefined>).UPLOAD_DIR;
      resetEnvCacheForTests();
    }
  });
});

describe('Monthly / Weekly Mania', () => {
  it('creates a tournament page, adds, edits and removes qualified teams, and lists them publicly with name and logo only', async () => {
    const cookie = await session();
    const create = await call(maniaPost, '/api/admin/mania', {}, { method: 'POST', body: { name: 'December Monthly Mania', type: 'Monthly Mania', description: 'The best of December.', startDate: '2026-12-01', endDate: '2026-12-31' }, cookie });
    expect(create.status).toBe(201);
    const mania = (await create.json()) as ManiaDTO;
    expect(mania).toMatchObject({ type: 'Monthly Mania', startDate: '2026-12-01', endDate: '2026-12-31', teams: [] });
    expect((await call(maniaPost, '/api/admin/mania', {}, { method: 'POST', body: { name: 'Bad dates', type: 'Weekly Mania', startDate: '2026-12-10', endDate: '2026-12-01' }, cookie })).status).toBe(400);
    expect((await call(maniaPost, '/api/admin/mania', {}, { method: 'POST', body: { name: 'Festival Cup', type: 'Festival Mania' }, cookie })).status).toBe(201); // a custom type name

    const add = (teamName: string, logoUrl: string | null = null) => call(teamPost, `/api/admin/mania/${mania.id}/teams`, { id: mania.id }, { method: 'POST', body: { teamName, logoUrl }, cookie });
    const first = (await (await add('Team Soul', 'https://res.cloudinary.com/demo/image/upload/soul.png')).json()) as QualifiedTeamDTO;
    expect((await add('Orangutan', '/media/00000000-0000-4000-8000-000000000000.png')).status).toBe(201);
    expect((await add('team soul')).status).toBe(409); // names are unique per tournament, ignoring case
    expect((await add('X')).status).toBe(400);
    expect((await add('Bad logo', 'javascript:alert(1)')).status).toBe(400);

    expect((await call(teamPatch, `/api/admin/mania/${mania.id}/teams/${first.id}`, { id: mania.id, teamId: first.id }, { method: 'PATCH', body: { teamName: 'Soul Esports', logoUrl: null }, cookie })).status).toBe(200);
    const [listed] = await listManias();
    const page = listed!.id === mania.id ? listed! : (await listManias()).find((item) => item.id === mania.id)!;
    expect(page.teams.map((team) => team.teamName)).toEqual(['Soul Esports', 'Orangutan']);
    expect(Object.keys(page.teams[0]!).sort()).toEqual(['id', 'logoUrl', 'sortOrder', 'teamName']);

    expect((await call(teamDelete, `/api/admin/mania/${mania.id}/teams/${first.id}`, { id: mania.id, teamId: first.id }, { method: 'DELETE', cookie })).status).toBe(204);
    expect((await call(teamDelete, `/api/admin/mania/${mania.id}/teams/${first.id}`, { id: mania.id, teamId: first.id }, { method: 'DELETE', cookie })).status).toBe(404);
    expect((await call(maniaPatch, `/api/admin/mania/${mania.id}`, { id: mania.id }, { method: 'PATCH', body: { name: 'December Mania (final)', type: 'Monthly Mania' }, cookie })).status).toBe(200);
    expect(((await (await call(maniaList, '/api/admin/mania', {}, { cookie })).json()) as { tournaments: ManiaDTO[] }).tournaments).toHaveLength(2);

    expect((await call(maniaDelete, `/api/admin/mania/${mania.id}`, { id: mania.id }, { method: 'DELETE', cookie })).status).toBe(204);
    expect(await db().qualifiedTeam.count({ where: { maniaId: mania.id } })).toBe(0); // teams go with the tournament
  });
});

describe('Top Scores', () => {
  const performer = (playerName: string, extra: Record<string, unknown> = {}) => ({ playerName, teamName: 'Team Soul', kills: 12, points: 40, isMvp: false, ...extra });

  it('features only what the organiser chose, in the organiser order, and honours show and hide', async () => {
    const cookie = await session();
    const make = async (body: Record<string, unknown>) => (await (await call(scoresPost, '/api/admin/top-scores', {}, { method: 'POST', body, cookie })).json()) as TopPerformerDTO;
    const a = await make(performer('Mortal', { isMvp: true, notes: '18-kill final' }));
    const b = await make(performer('Scout', { kills: 9, points: 31 }));
    const c = await make(performer('Hidden Hero', { isVisible: false }));
    expect([a.displayOrder, b.displayOrder, c.displayOrder]).toEqual([0, 1, 2]);

    // Invalid values are rejected.
    for (const bad of [performer('X'), performer('Fine Name', { kills: -1 }), performer('Fine Name', { points: 100000 }), performer('Fine Name', { photoUrl: 'ftp://x/y.png' }), performer('Fine Name', { surprise: true })]) {
      expect((await call(scoresPost, '/api/admin/top-scores', {}, { method: 'POST', body: bad, cookie })).status).toBe(400);
    }

    // The public list is the visible players only, in order.
    expect((await listTopPerformers({ visibleOnly: true })).map((item) => item.playerName)).toEqual(['Mortal', 'Scout']);
    expect(((await (await call(scoresList, '/api/admin/top-scores', {}, { cookie })).json()) as { performers: TopPerformerDTO[] }).performers).toHaveLength(3);

    // Reorder, hide and show, edit, remove.
    expect((await call(scoresReorder, '/api/admin/top-scores/reorder', {}, { method: 'POST', body: { ids: [b.id, c.id, a.id] }, cookie })).status).toBe(200);
    expect((await listTopPerformers({ visibleOnly: true })).map((item) => item.playerName)).toEqual(['Scout', 'Mortal']);
    expect((await call(scoresReorder, '/api/admin/top-scores/reorder', {}, { method: 'POST', body: { ids: [a.id, a.id] }, cookie })).status).toBe(422);
    expect((await call(scorePatch, `/api/admin/top-scores/${b.id}`, { id: b.id }, { method: 'PATCH', body: { isVisible: false }, cookie })).status).toBe(200);
    expect((await listTopPerformers({ visibleOnly: true })).map((item) => item.playerName)).toEqual(['Mortal']);
    expect((await call(scorePatch, `/api/admin/top-scores/${c.id}`, { id: c.id }, { method: 'PATCH', body: performer('Hidden Hero', { isVisible: true, kills: 20 }), cookie })).status).toBe(200);
    expect((await listTopPerformers({ visibleOnly: true })).map((item) => item.playerName)).toEqual(['Hidden Hero', 'Mortal']);
    expect((await call(scoreDelete, `/api/admin/top-scores/${a.id}`, { id: a.id }, { method: 'DELETE', cookie })).status).toBe(204);
    expect((await call(scoreDelete, `/api/admin/top-scores/${a.id}`, { id: a.id }, { method: 'DELETE', cookie })).status).toBe(404);
  });

  it('suggests players from the rosters, for the organiser only', async () => {
    const cookie = await session();
    const { tournament } = await createBattleTournament('SQUAD', 2);
    await createParticipant(tournament.id, { name: 'Searchable Squad', members: [{ playerName: 'Zephyr Quill' }] });
    const find = (query: string, withCookie?: string) => call(playerSearch, `/api/admin/top-scores/players?q=${query}`, {}, { cookie: withCookie });
    expect((await find('zephyr')).status).toBe(401);
    const body = (await (await find('zephyr', cookie)).json()) as { players: Array<{ playerName: string; teamName: string }> };
    expect(body.players).toEqual([expect.objectContaining({ playerName: 'Zephyr Quill', teamName: 'Searchable Squad' })]);
    expect(((await (await find('z', cookie)).json()) as { players: unknown[] }).players).toEqual([]); // too short to search
  });
});
