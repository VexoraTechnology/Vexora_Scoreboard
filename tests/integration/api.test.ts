import { afterAll, describe, expect, it } from 'vitest';
import { rm } from 'node:fs/promises';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { GET as tournamentsGet, POST as tournamentsPost } from '@/app/api/admin/tournaments/route';
import { PUT as tournamentTeamsPut } from '@/app/api/admin/tournaments/[id]/teams/route';
import { PATCH as standingPatch } from '@/app/api/admin/tournaments/[id]/standings/[teamId]/route';
import { POST as teamsPost } from '@/app/api/admin/teams/route';
import { DELETE as teamDelete } from '@/app/api/admin/teams/[id]/route';
import { POST as matchesPost } from '@/app/api/admin/matches/route';
import { DELETE as matchDelete, GET as matchGet } from '@/app/api/admin/matches/[id]/route';
import { POST as actionsPost } from '@/app/api/admin/matches/[id]/actions/route';
import { GET as auditGet } from '@/app/api/admin/matches/[id]/audit/route';
import { GET as publicMatchGet } from '@/app/api/matches/[id]/route';
import { POST as uploadPost } from '@/app/api/admin/uploads/route';
import { GET as mediaGet } from '@/app/media/[file]/route';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { createOrganiser } from '../helpers/test-db';

const ORIGIN = 'http://localhost:3000';

type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;

interface CallOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
  origin?: string | null;
  headers?: Record<string, string>;
}

function call<P>(handler: Handler<P>, path: string, params: P, options: CallOptions = {}): Promise<Response> {
  const { method = 'GET', body, cookie, origin = ORIGIN, headers = {} } = options;
  return handler(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(origin ? { origin } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    { params: Promise.resolve(params) },
  );
}

const none = {} as Record<string, never>;

async function signedIn(): Promise<string> {
  const user = await createOrganiser();
  return `${SESSION_COOKIE}=${await createSessionToken(user.id)}`;
}

afterAll(async () => {
  await rm(process.env.UPLOAD_DIR as string, { recursive: true, force: true });
});

describe('health', () => {
  it('reports a working database connection', async () => {
    const response = await healthGet();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, database: 'up' });
  });
});

describe('login', () => {
  it('signs in with valid credentials and sets a hardened session cookie', async () => {
    await createOrganiser('login-ok@vexora.test');
    const response = await call(loginPost, '/api/auth/login', none, {
      method: 'POST',
      body: { email: 'Login-OK@vexora.test', password: 'Correct-Horse-Battery-9' },
    });
    expect(response.status).toBe(200);
    expect((await response.json()).user).toMatchObject({ email: 'login-ok@vexora.test' });
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
    expect(cookie).not.toContain('Correct-Horse');
  });

  it('gives the same error for a wrong password and an unknown account', async () => {
    await createOrganiser('login-bad@vexora.test');
    const wrong = await call(loginPost, '/api/auth/login', none, { method: 'POST', body: { email: 'login-bad@vexora.test', password: 'nope' } });
    const unknown = await call(loginPost, '/api/auth/login', none, { method: 'POST', body: { email: 'ghost@vexora.test', password: 'nope' } });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await wrong.json()).error.message).toBe((await unknown.json()).error.message);
    expect(wrong.headers.get('set-cookie')).toBeNull();
  });

  it('rate-limits repeated attempts for the same account', async () => {
    const attempt = () =>
      call(loginPost, '/api/auth/login', none, { method: 'POST', body: { email: 'brute@vexora.test', password: 'guess' } });
    const statuses: number[] = [];
    for (let i = 0; i < 10; i += 1) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 8).every((status) => status === 401)).toBe(true);
    expect(statuses.slice(8)).toEqual([429, 429]);
    const blocked = await attempt();
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('rejects cross-site and malformed login requests', async () => {
    const crossSite = await call(loginPost, '/api/auth/login', none, {
      method: 'POST',
      origin: 'https://evil.example',
      body: { email: 'a@b.co', password: 'x' },
    });
    expect(crossSite.status).toBe(403);
    const malformed = await call(loginPost, '/api/auth/login', none, { method: 'POST', body: { email: 'not-an-email', password: 'x' } });
    expect(malformed.status).toBe(400);
  });

  it('logout expires the cookie', async () => {
    const response = await call(logoutPost, '/api/auth/logout', none, { method: 'POST' });
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0|Expires=/i);
  });
});

describe('admin authorisation', () => {
  it('rejects anonymous requests, invalid cookies and deleted users', async () => {
    expect((await call(tournamentsGet, '/api/admin/tournaments', none)).status).toBe(401);
    expect((await call(tournamentsGet, '/api/admin/tournaments', none, { cookie: `${SESSION_COOKIE}=forged` })).status).toBe(401);

    const user = await createOrganiser('gone@vexora.test');
    const cookie = `${SESSION_COOKIE}=${await createSessionToken(user.id)}`;
    expect((await call(tournamentsGet, '/api/admin/tournaments', none, { cookie })).status).toBe(200);
    await db().user.delete({ where: { id: user.id } });
    expect((await call(tournamentsGet, '/api/admin/tournaments', none, { cookie })).status).toBe(401);
  });

  it('blocks writes without a matching Origin even when authenticated', async () => {
    const cookie = await signedIn();
    const body = { name: 'Cup', game: 'Valorant', format: 'GROUP_STAGE', startDate: '2026-12-01', endDate: '2026-12-02' };
    expect((await call(tournamentsPost, '/api/admin/tournaments', none, { method: 'POST', cookie, body, origin: null })).status).toBe(403);
    expect((await call(tournamentsPost, '/api/admin/tournaments', none, { method: 'POST', cookie, body, origin: 'https://evil.example' })).status).toBe(403);
    expect((await call(tournamentsPost, '/api/admin/tournaments', none, { method: 'POST', cookie, body })).status).toBe(201);
  });

  it('reports field-level validation problems', async () => {
    const cookie = await signedIn();
    const response = await call(tournamentsPost, '/api/admin/tournaments', none, {
      method: 'POST',
      cookie,
      body: { name: 'x', game: 'Valorant', format: 'GROUP_STAGE', startDate: '2026-12-05', endDate: '2026-12-01' },
    });
    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details.issues.map((issue: { path: string }) => issue.path).sort()).toEqual(['endDate', 'name']);
  });
});

describe('live scoring over the API', () => {
  it('creates everything, scores a match and exposes the public state', async () => {
    const cookie = await signedIn();
    const post = async <P>(handler: Handler<P>, path: string, params: P, body: unknown) => {
      const response = await call(handler, path, params, { method: 'POST', cookie, body });
      expect(response.status, await response.clone().text()).toBeLessThan(300);
      return response.json();
    };

    const tournament = await post(tournamentsPost, '/api/admin/tournaments', none, {
      name: 'API Cup',
      game: 'Valorant',
      format: 'GROUP_STAGE',
      startDate: '2026-12-01',
      endDate: '2026-12-02',
    });
    const teamA = await post(teamsPost, '/api/admin/teams', none, { name: 'Alpha', tag: 'alp', region: 'India' });
    const teamB = await post(teamsPost, '/api/admin/teams', none, { name: 'Bravo', tag: 'brv', region: 'India' });
    expect(teamA.tag).toBe('ALP');

    const registered = await call(tournamentTeamsPut, '/x', { id: tournament.id }, { method: 'PUT', cookie, body: { teamIds: [teamA.id, teamB.id] } });
    expect(registered.status).toBe(200);

    const match = await post(matchesPost, '/api/admin/matches', none, {
      tournamentId: tournament.id,
      teamAId: teamA.id,
      teamBId: teamB.id,
      stage: 'Final',
      format: 'BO3',
      scheduledAt: '2026-12-02T15:00:00.000Z',
      streamUrl: 'https://www.twitch.tv/vexora',
    });
    const params = { id: match.id };
    const act = (body: unknown) => call(actionsPost, '/x', params, { method: 'POST', cookie, body });

    expect((await call(actionsPost, '/x', params, { method: 'POST', body: { type: 'START_MATCH' } })).status).toBe(401);
    expect((await act({ type: 'SCORE_INCREMENT', side: 'A' })).status).toBe(409);
    expect((await act({ type: 'LAUNCH_ROCKET' })).status).toBe(400);
    expect((await act({ type: 'SCORE_SET', side: 'A', score: -1 })).status).toBe(400);

    expect((await act({ type: 'START_MATCH' })).status).toBe(200);
    const scored = await (await act({ type: 'SCORE_INCREMENT', side: 'B' })).json();
    expect(scored.state.maps[0]).toMatchObject({ scoreA: 0, scoreB: 1, status: 'LIVE' });
    expect(scored.audit[0]).toMatchObject({ action: 'SCORE_INCREMENT', oldScore: 0, newScore: 1, side: 'B' });
    expect(scored.state.stream).toEqual({ provider: 'twitch', kind: 'channel', id: 'vexora' });

    const publicState = await (await call(publicMatchGet, '/x', params)).json();
    expect(publicState).toMatchObject({ id: match.id, stage: 'Final', seriesScoreA: 0 });
    expect(JSON.stringify(publicState)).not.toMatch(/createdBy|created_by|passwordHash|metadata/);
    expect((await call(publicMatchGet, '/x', { id: 'missing' })).status).toBe(404);

    const audit = await (await call(auditGet, '/x', params, { cookie })).json();
    expect(audit.audit).toHaveLength(2);
    expect(audit.audit[0].createdBy).toBe('Test Organiser');
    expect((await call(auditGet, '/x', params)).status).toBe(401);

    expect((await call(matchGet, '/x', params, { cookie })).status).toBe(200);
    expect((await call(matchDelete, '/x', params, { method: 'DELETE', cookie })).status).toBe(409);

    const eliminated = await call(standingPatch, '/x', { id: tournament.id, teamId: teamB.id }, { method: 'PATCH', cookie, body: { isEliminated: true } });
    expect((await eliminated.json()).rows.at(-1)).toMatchObject({ isEliminated: true });
    expect((await call(teamDelete, '/x', { id: teamA.id }, { method: 'DELETE', cookie })).status).toBe(409);
  });
});

describe('logo uploads', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

  const upload = (bytes: Uint8Array, name: string, cookie?: string) => {
    const form = new FormData();
    form.set('file', new File([bytes as BlobPart], name, { type: 'image/png' }));
    return uploadPost(new Request(`${ORIGIN}/api/admin/uploads`, { method: 'POST', body: form, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) } }), {
      params: Promise.resolve(none),
    });
  };

  it('stores a valid image and serves it back with safe headers', async () => {
    const cookie = await signedIn();
    const response = await upload(png, 'logo.png', cookie);
    expect(response.status).toBe(201);
    const { url } = await response.json();
    expect(url).toMatch(/^\/media\/[0-9a-f-]{36}\.png$/);

    const media = await mediaGet(new Request(`${ORIGIN}${url}`), { params: Promise.resolve({ file: url.replace('/media/', '') }) });
    expect(media.status).toBe(200);
    expect(media.headers.get('content-type')).toBe('image/png');
    expect(media.headers.get('x-content-type-options')).toBe('nosniff');
    expect(media.headers.get('cache-control')).toContain('immutable');
    expect(new Uint8Array(await media.arrayBuffer())).toEqual(png);
  });

  it('requires authentication and rejects non-images, SVG and oversized files', async () => {
    const cookie = await signedIn();
    expect((await upload(png, 'logo.png')).status).toBe(401);
    expect((await upload(new TextEncoder().encode('<svg onload="alert(1)"></svg>'), 'logo.png', cookie)).status).toBe(422);
    expect((await upload(new TextEncoder().encode('just text'), 'logo.png', cookie)).status).toBe(422);
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(png);
    expect((await upload(big, 'big.png', cookie)).status).toBe(413);
  });

  it('never serves unknown or traversal file names', async () => {
    for (const file of ['../../etc/passwd', 'nope.png', '123e4567-e89b-12d3-a456-426614174000.png', 'a.svg']) {
      const response = await mediaGet(new Request(`${ORIGIN}/media/x`), { params: Promise.resolve({ file }) });
      expect(response.status, file).toBe(404);
    }
  });
});
