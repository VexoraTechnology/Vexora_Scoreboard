// The full organiser flow for a standalone match, end to end: create a draft, add teams and players, publish, go live, edit points,
// penalise, eliminate, end. At every step the public side is checked: no drafts, no player names, no organiser-only fields.
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { GET as publicMatchGet } from '@/app/api/matches/[id]/route';
import { POST as battleAction } from '@/app/api/admin/battle/[id]/actions/route';
import { DELETE as battleDelete, PATCH as battlePatch } from '@/app/api/admin/battle/[id]/route';
import { POST as standalonePost } from '@/app/api/admin/battle/standalone/route';
import { POST as participantPost } from '@/app/api/admin/tournaments/[id]/participants/route';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { db } from '@/lib/db';
import type { ClientToServerEvents, ServerToClientEvents } from '@/lib/realtime/events';
import { applyBattlePatch, type BattlePatch } from '@/lib/realtime/patch';
import { listBattleAudit } from '@/lib/services/battle';
import { getBattleLiveFeed, getBattleScheduleFeed, getBattleStandings } from '@/lib/services/battle-queries';
import { getLiveMatchState } from '@/lib/services/match-queries';
import { listPublicParticipants } from '@/lib/services/participants';
import { getTournamentBySlug, listTournaments } from '@/lib/services/tournaments';
import type { AdminBattleMatchDTO, BattleActionResult, PublicBattleState } from '@/lib/types';
import { attachRealtime, type Realtime } from '../../server/socket';
import { createOrganiser } from '../helpers/test-db';

const ORIGIN = 'http://localhost:3000';
type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;
type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function call<P>(handler: Handler<P>, path: string, params: P, options: { method?: string; body?: unknown; cookie?: string } = {}): Promise<Response> {
  return handler(new Request(`${ORIGIN}${path}`, { method: options.method ?? 'GET', headers: { origin: ORIGIN, ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.cookie ? { cookie: options.cookie } : {}) }, body: options.body !== undefined ? JSON.stringify(options.body) : undefined }), { params: Promise.resolve(params) });
}
const session = async () => `${SESSION_COOKIE}=${await createSessionToken((await createOrganiser()).id)}`;

const PLAYERS = (team: string) => [1, 2, 3, 4].map((n) => ({ playerName: `${team} Player ${n}`, role: n === 1 ? 'IGL' : null }));
const SECRET_FRAGMENTS = ['Player 1', 'Player 2', 'Player 3', 'Player 4', 'penaltyReason', 'Teaming up', 'playerName', 'members'];

async function arrange(cookie: string) {
  const created = await call(standalonePost, '/api/admin/battle/standalone', {}, { method: 'POST', body: { gameName: 'BGMI', mode: 'SQUAD', title: 'Friday Night Customs' }, cookie });
  expect(created.status).toBe(201);
  const match = (await created.json()) as AdminBattleMatchDTO;
  const act = async (body: unknown) => call(battleAction, `/api/admin/battle/${match.id}/actions`, { id: match.id }, { method: 'POST', body, cookie });
  const addTeam = async (name: string, players = 4) => {
    const response = await call(participantPost, `/api/admin/tournaments/${match.tournamentId}/participants`, { id: match.tournamentId }, { method: 'POST', body: { name, tag: name.slice(0, 3).toUpperCase(), members: PLAYERS(name).slice(0, players) }, cookie });
    expect(response.status).toBe(201);
  };
  const entryOf = async (team: string) => (await db().battleEntry.findFirstOrThrow({ where: { matchId: match.id, participant: { name: team } } })).id;
  return { match, act, addTeam, entryOf };
}

describe('standalone match: the whole flow', () => {
  it('needs an organiser session at every step', async () => {
    expect((await call(standalonePost, '/api/admin/battle/standalone', {}, { method: 'POST', body: { gameName: 'BGMI', mode: 'SQUAD', title: 'No session' } })).status).toBe(401);
    const cookie = await session();
    const { match } = await arrange(cookie);
    expect((await call(battleAction, `/api/admin/battle/${match.id}/actions`, { id: match.id }, { method: 'POST', body: { type: 'START' } })).status).toBe(401);
    expect((await call(battlePatch, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'PATCH', body: { title: 'Hijack' } })).status).toBe(401);
    expect((await call(battleDelete, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'DELETE' })).status).toBe(401);
  });

  it('validates step 1 (a custom mode needs a name, names have limits)', async () => {
    const cookie = await session();
    const post = (body: unknown) => call(standalonePost, '/api/admin/battle/standalone', {}, { method: 'POST', body, cookie });
    expect((await post({ gameName: 'BGMI', mode: 'CUSTOM', title: 'Trios night' })).status).toBe(400);
    expect((await post({ gameName: 'B', mode: 'SQUAD', title: 'Ok title' })).status).toBe(400);
    expect((await post({ gameName: 'BGMI', mode: 'VERSUS', title: 'Ok title' })).status).toBe(400);
    expect((await post({ gameName: 'BGMI', mode: 'CUSTOM', modeLabel: 'Trio', title: 'Trios night' })).status).toBe(201);
  });

  it('runs: draft -> teams and players -> publish -> go live -> points -> penalty -> eliminate -> end', async () => {
    const cookie = await session();
    const { match, act, addTeam, entryOf } = await arrange(cookie);
    expect(match).toMatchObject({ status: 'DRAFT', standalone: true, game: 'BGMI', title: 'Friday Night Customs', mode: 'SQUAD' });

    // Step 2: teams with all their players. Each team keeps all four players on the organiser side.
    for (const team of ['Alpha', 'Bravo', 'Charlie']) await addTeam(team);
    const roster = await db().participant.findMany({ where: { tournamentId: match.tournamentId }, include: { members: true } });
    expect(roster).toHaveLength(3);
    expect(roster.every((team) => team.members.length === 4)).toBe(true);
    expect(await db().battleEntry.count({ where: { matchId: match.id } })).toBe(3); // entered while still a draft

    // A draft does not exist for the public: not by id, not in the feeds, not as a tournament page.
    const container = await db().tournament.findUniqueOrThrow({ where: { id: match.tournamentId } });
    expect(await getLiveMatchState(match.id)).toBeNull();
    expect((await call(publicMatchGet, `/api/matches/${match.id}`, { id: match.id })).status).toBe(404);
    expect(await getBattleLiveFeed()).toEqual([]);
    expect(await getBattleScheduleFeed()).toEqual([]);
    expect(await getBattleStandings(match.tournamentId)).toBeNull();
    expect(await getTournamentBySlug(container.slug)).toBeNull();
    expect((await listTournaments()).map((tournament) => tournament.id)).not.toContain(match.tournamentId);

    // Publish as upcoming: visible on the schedule, still not live.
    expect((await act({ type: 'PUBLISH' })).status).toBe(200);
    expect((await getLiveMatchState(match.id))?.status).toBe('UPCOMING');
    expect((await getBattleScheduleFeed()).map((item) => item.id)).toContain(match.id);

    // Go live.
    expect((await act({ type: 'START' })).status).toBe(200);
    expect((await getBattleLiveFeed()).map((item) => item.id)).toEqual([match.id]);

    // Edit points: eliminations, bonus, penalty with a reason, eliminate a team and fix its kill count.
    const alpha = await entryOf('Alpha');
    const bravo = await entryOf('Bravo');
    for (let index = 0; index < 3; index += 1) expect((await act({ type: 'ADD_KILL', entryId: alpha })).status).toBe(200);
    expect((await act({ type: 'ADD_BONUS', entryId: alpha, amount: 2 })).status).toBe(200);
    expect((await act({ type: 'SET_PENALTY', entryId: alpha, points: 4, reason: 'Teaming up' })).status).toBe(200);
    expect((await act({ type: 'ELIMINATE', entryId: bravo })).status).toBe(200);
    expect((await act({ type: 'SET_KILLS', entryId: bravo, kills: 5 })).status).toBe(200);
    expect((await act({ type: 'SET_PENALTY', entryId: alpha, points: 4, reason: null })).status).toBe(422); // a reason is required

    // total = placement + elimination + bonus - penalty, ranked by total: an eliminated team keeps its points and its rank.
    const state = (await getLiveMatchState(match.id)) as PublicBattleState;
    const byName = Object.fromEntries(state.rows.map((row) => [row.name, row]));
    expect(state.rows.map((row) => row.name)).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(byName.Bravo).toMatchObject({ status: 'ELIMINATED', placementPoints: 5, killPoints: 5, totalPoints: 10, rank: 1 });
    expect(byName.Alpha).toMatchObject({ kills: 3, killPoints: 3, bonusPoints: 2, penaltyPoints: 4, totalPoints: 1, rank: 2 });
    expect(byName.Charlie).toMatchObject({ status: 'ALIVE', totalPoints: 0, rank: 3 });
    expect(state).toMatchObject({ standalone: true, title: 'Friday Night Customs', status: 'LIVE' });

    // The public sees teams only: no player names, no members, no penalty reason, on every public read path.
    const publicPayloads = [JSON.stringify(state), JSON.stringify(await (await call(publicMatchGet, `/api/matches/${match.id}`, { id: match.id })).json()), JSON.stringify(await getBattleLiveFeed()), JSON.stringify(await getBattleStandings(match.tournamentId)), JSON.stringify(await listPublicParticipants(match.tournamentId))];
    for (const payload of publicPayloads) for (const fragment of SECRET_FRAGMENTS) expect(payload, fragment).not.toContain(fragment);
    expect((await listPublicParticipants(match.tournamentId)).map((team) => team.name).sort()).toEqual(['Alpha', 'Bravo', 'Charlie']);

    // The organiser audit keeps the penalty reason.
    expect((await listBattleAudit(match.id, 50)).find((event) => event.action === 'SET_PENALTY')).toMatchObject({ reason: 'Teaming up', oldValue: 0, newValue: 4 });

    // End the match. A penalty can still be applied after the final whistle (a ruling), and the order follows.
    expect((await act({ type: 'FINISH' })).status).toBe(200);
    const charlie = await entryOf('Charlie');
    const ruling = (await (await act({ type: 'SET_PENALTY', entryId: charlie, points: 2, reason: 'Late ruling' })).json()) as BattleActionResult;
    expect(ruling.state.status).toBe('FINISHED');
    expect(ruling.state.rows.find((row) => row.name === 'Charlie')?.penaltyPoints).toBe(2);
    expect(ruling.state.rows.every((row) => row.placement !== null)).toBe(true);

    // Edit and delete.
    expect((await call(battlePatch, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'PATCH', body: { title: 'Friday Finals', gameName: 'BGMI Mobile' }, cookie })).status).toBe(200);
    expect(await getLiveMatchState(match.id)).toMatchObject({ title: 'Friday Finals', tournament: { game: 'BGMI Mobile' } });
    expect((await call(battleDelete, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'DELETE', cookie })).status).toBe(204);
    expect(await db().tournament.count({ where: { id: match.tournamentId } })).toBe(0);
    expect(await db().participant.count({ where: { tournamentId: match.tournamentId } })).toBe(0);
  });

  it('lets the mode change only while it is an empty draft, and never deletes a live match', async () => {
    const cookie = await session();
    const { match, act, addTeam } = await arrange(cookie);
    const patch = (body: unknown) => call(battlePatch, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'PATCH', body, cookie });
    expect((await patch({ mode: 'DUO' })).status).toBe(200);
    expect(await db().scoringRule.count({ where: { tournamentId: match.tournamentId } })).toBe(24);
    await addTeam('Alpha', 2);
    await addTeam('Bravo', 2);
    expect((await patch({ mode: 'SQUAD' })).status).toBe(409);
    expect((await act({ type: 'START' })).status).toBe(200);
    expect((await call(battleDelete, `/api/admin/battle/${match.id}`, { id: match.id }, { method: 'DELETE', cookie })).status).toBe(409);
  });
});

// ---- real time over real sockets ----
const open: Array<{ realtime: Realtime; http: HttpServer; sockets: ClientSocket[] }> = [];
afterEach(async () => {
  for (const entry of open.splice(0)) {
    entry.sockets.forEach((socket) => socket.disconnect());
    await entry.realtime.close();
  }
});
async function startServer(): Promise<{ url: string; sockets: ClientSocket[] }> {
  const http = createServer();
  const realtime = await attachRealtime(http);
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const sockets: ClientSocket[] = [];
  open.push({ realtime, http, sockets });
  return { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, sockets };
}
async function client(url: string, sockets: ClientSocket[], origin?: string): Promise<ClientSocket> {
  const socket: ClientSocket = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, ...(origin ? { extraHeaders: { origin } } : {}) });
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return socket;
}
const next = <T>(socket: ClientSocket, event: keyof ServerToClientEvents, timeoutMs = 4000): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    (socket as Socket).once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
const quiet = (socket: ClientSocket, event: keyof ServerToClientEvents, ms = 500): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    let received = false;
    (socket as Socket).once(event, () => { received = true; });
    setTimeout(() => resolve(!received), ms);
  });
const join = (socket: ClientSocket, matchId: string) => new Promise<{ ok: boolean }>((resolve) => socket.emit('match:join', matchId, resolve as never));

describe('standalone match in real time', () => {
  it('keeps drafts off the wire, then pushes every score change to viewers instantly', async () => {
    const cookie = await session();
    const { match, act, addTeam, entryOf } = await arrange(cookie);
    const { url, sockets } = await startServer();
    const liveFeed = await client(url, sockets);
    await new Promise((resolve) => liveFeed.emit('feed:join', { type: 'live' }, resolve));

    // A draft cannot be joined, and editing it (teams, publish) makes no sound on the live feed.
    const viewer = await client(url, sockets);
    expect((await join(viewer, match.id)).ok).toBe(false);
    const silentDuringDraft = quiet(liveFeed, 'feed:match');
    await addTeam('Alpha');
    await addTeam('Bravo');
    expect(await silentDuringDraft).toBe(true);

    // Publishing makes it joinable: the viewer gets the full state once, then only patches.
    expect((await act({ type: 'PUBLISH' })).status).toBe(200);
    const ack = await new Promise<{ ok: boolean; data?: PublicBattleState }>((resolve) => viewer.emit('match:join', match.id, resolve as never));
    expect(ack.ok).toBe(true);
    let current = ack.data as PublicBattleState;
    const received: BattlePatch[] = [];
    (viewer as Socket).on('match:patch', (patch: BattlePatch) => received.push(patch));
    const caughtUp = async (): Promise<PublicBattleState> => {
      const target = (await getLiveMatchState(match.id)) as PublicBattleState;
      for (let waited = 0; waited < 60 && received.at(-1)?.version !== target.version; waited += 1) await new Promise((resolve) => setTimeout(resolve, 50));
      for (const patch of received.splice(0)) {
        const result = applyBattlePatch(current, patch);
        if (typeof result !== 'string') current = result;
      }
      return target;
    };

    // Going live reaches the live feed straight away.
    const wentLive = next<{ id: string; status: string }>(liveFeed, 'feed:match');
    expect((await act({ type: 'START' })).status).toBe(200);
    expect(await wentLive).toMatchObject({ id: match.id, status: 'LIVE' });
    const live = await caughtUp();
    expect(current).toMatchObject({ version: live.version, status: 'LIVE' });

    // Every score change arrives without a refresh, as a small patch, and rebuilds the exact scoreboard the server has.
    const alpha = await entryOf('Alpha');
    expect((await act({ type: 'ADD_KILL', entryId: alpha })).status).toBe(200);
    const afterKill = await caughtUp();
    expect(current.version).toBe(afterKill.version);
    expect(current.rows).toEqual(afterKill.rows);
    expect(current.rows.find((row) => row.name === 'Alpha')).toMatchObject({ kills: 1, totalPoints: 1, rank: 1 });

    expect((await act({ type: 'SET_PENALTY', entryId: alpha, points: 3, reason: 'Teaming up' })).status).toBe(200);
    const afterPenalty = await caughtUp();
    expect(current.rows).toEqual(afterPenalty.rows);
    expect(current.rows.find((row) => row.name === 'Alpha')).toMatchObject({ penaltyPoints: 3, totalPoints: -2, rank: 2 });
    for (const fragment of SECRET_FRAGMENTS) expect(JSON.stringify(current), fragment).not.toContain(fragment);

    // Pulling it back to a draft tells viewers it is gone.
    for (let undone = 0; undone < 3; undone += 1) expect((await act({ type: 'UNDO' })).status).toBe(200); // penalty, kill, go live
    const removed = next<{ matchId: string }>(viewer, 'match:removed');
    expect((await act({ type: 'UNDO' })).status).toBe(200); // publish -> back to a draft
    expect(await removed).toEqual({ matchId: match.id });
  });

  it('refuses a browser from another site, and accepts the configured origin', async () => {
    const previous = process.env.NODE_ENV;
    const env = process.env as Record<string, string | undefined>;
    env.NODE_ENV = 'production';
    env.APP_URL = 'https://vexora.example';
    const { resetEnvCacheForTests } = await import('@/lib/env');
    resetEnvCacheForTests();
    try {
      const { url, sockets } = await startServer();
      await expect(client(url, sockets, 'https://evil.example')).rejects.toBeTruthy();
      const own = await client(url, sockets, 'https://vexora.example');
      expect(own.connected).toBe(true);
    } finally {
      env.NODE_ENV = previous;
      env.APP_URL = ORIGIN;
      resetEnvCacheForTests();
    }
  });
});

describe('real-time efficiency', () => {
  it('sends a patch far smaller than the full scoreboard, for hundreds of viewers', async () => {
    const cookie = await session();
    const { match, act, entryOf } = await arrange(cookie);
    for (let index = 1; index <= 12; index += 1) {
      const response = await call(participantPost, `/api/admin/tournaments/${match.tournamentId}/participants`, { id: match.tournamentId }, { method: 'POST', body: { name: `Team ${String(index).padStart(2, '0')}`, members: PLAYERS('T').slice(0, 4) }, cookie });
      expect(response.status).toBe(201);
    }
    expect((await act({ type: 'START' })).status).toBe(200);
    const { url, sockets } = await startServer();
    const viewers = await Promise.all(Array.from({ length: 150 }, () => client(url, sockets)));
    const joined = await Promise.all(viewers.map((viewer) => new Promise<{ ok: boolean; data?: PublicBattleState }>((resolve) => viewer.emit('match:join', match.id, resolve as never))));
    expect(joined.every((ack) => ack.ok)).toBe(true);
    const full = JSON.stringify(joined[0]!.data).length;

    // The first change is either whole (first broadcast on a server) or already a patch; every change after it is a patch.
    const firstUpdate = Promise.all(viewers.map((viewer) => Promise.race([next(viewer, 'match:state' as never), next(viewer, 'match:patch' as never)])));
    expect((await act({ type: 'ADD_KILL', entryId: await entryOf('Team 03') })).status).toBe(200);
    await firstUpdate;
    const patches = Promise.all(viewers.map((viewer) => next<BattlePatch>(viewer, 'match:patch' as never)));
    expect((await act({ type: 'ADD_KILL', entryId: await entryOf('Team 03') })).status).toBe(200);
    const received = await patches;
    expect(received).toHaveLength(150);
    const size = JSON.stringify(received[0]).length;
    expect(size).toBeLessThan(full / 2);
    // The scored team plus the two rows whose "moved up/down" arrow just cleared; the other nine rows are not resent.
    const changed = received[0]!.rows.changed.map((row) => row.name);
    expect(changed).toContain('Team 03');
    expect(changed.length).toBeLessThanOrEqual(3);
    expect(received[0]!.rows.order).toHaveLength(12);
  });
});
