import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { attachRealtime, type Realtime } from '../../server/socket';
import { resetEnvCacheForTests } from '@/lib/env';
import type { ClientToServerEvents, ServerToClientEvents } from '@/lib/realtime/events';
import { deleteMatch, performMatchAction } from '@/lib/services/matches';
import { updateStanding } from '@/lib/services/tournaments';
import type { MatchSummary, PublicMatchState, StandingsPayload } from '@/lib/types';
import { createOrganiser, createTestMatch, createTournamentWithTeams } from '../helpers/test-db';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const open: Array<{ realtime?: Realtime; http?: HttpServer; sockets: ClientSocket[] }> = [];

async function startServer(): Promise<{ realtime: Realtime; url: string; sockets: ClientSocket[] }> {
  const http = createServer();
  const realtime = await attachRealtime(http);
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const sockets: ClientSocket[] = [];
  open.push({ realtime, http, sockets });
  return { realtime, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, sockets };
}

async function client(url: string, sockets: ClientSocket[]): Promise<ClientSocket> {
  const socket: ClientSocket = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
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

const silent = (socket: ClientSocket, event: keyof ServerToClientEvents, ms = 400): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    let received = false;
    (socket as Socket).once(event, () => {
      received = true;
    });
    setTimeout(() => resolve(!received), ms);
  });

const joinMatch = (socket: ClientSocket, matchId: string) =>
  new Promise<Parameters<Parameters<ClientToServerEvents['match:join']>[1]>[0]>((resolve) => socket.emit('match:join', matchId, resolve));

afterEach(async () => {
  for (const entry of open.splice(0)) {
    entry.sockets.forEach((socket) => socket.disconnect());
    await entry.realtime?.close();
  }
});

async function arrange() {
  const organiser = await createOrganiser();
  const { tournament, teams } = await createTournamentWithTeams(3);
  const match = await createTestMatch(tournament.id, teams[0]!.id, teams[1]!.id);
  const act = (action: Parameters<typeof performMatchAction>[1]) => performMatchAction(match.id, action, organiser.id);
  return { tournament, teams, match, act };
}

describe('match rooms', () => {
  it('returns the current state when joining and rejects unknown or malformed ids', async () => {
    const { match } = await arrange();
    const { url, sockets } = await startServer();
    const socket = await client(url, sockets);

    const ok = await joinMatch(socket, match.id);
    expect(ok.ok && ok.data).toMatchObject({ id: match.id, status: 'UPCOMING' });
    expect(await joinMatch(socket, 'does-not-exist')).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(await joinMatch(socket, '../bad id!')).toEqual({ ok: false, error: 'INVALID' });
  });

  it('pushes every score change to viewers of that match only, with increasing versions', async () => {
    const { match, act, teams, tournament } = await arrange();
    const other = await createTestMatch(tournament.id, teams[1]!.id, teams[2]!.id);
    const { url, sockets } = await startServer();
    const viewer = await client(url, sockets);
    const bystander = await client(url, sockets);
    await joinMatch(viewer, match.id);
    await joinMatch(bystander, other.id);

    const started = next<PublicMatchState>(viewer, 'match:state');
    await act({ type: 'START_MATCH' });
    const first = await started;
    expect(first.status).toBe('LIVE');

    const scored = next<PublicMatchState>(viewer, 'match:state');
    await act({ type: 'SCORE_INCREMENT', side: 'A' });
    const second = await scored;
    expect(second.maps[0]).toMatchObject({ scoreA: 1 });
    expect(second.version).toBeGreaterThan(first.version);
    expect(second.timeline[0]).toMatchObject({ action: 'SCORE_INCREMENT', newScore: 1 });
    expect(await silent(bystander, 'match:state')).toBe(true);
  });

  it('lets a reconnecting viewer resync the latest state it missed', async () => {
    const { match, act } = await arrange();
    const { url, sockets } = await startServer();
    const viewer = await client(url, sockets);
    await joinMatch(viewer, match.id);
    viewer.disconnect();

    await act({ type: 'START_MATCH' });
    await act({ type: 'SCORE_INCREMENT', side: 'B' });

    viewer.connect();
    await new Promise<void>((resolve) => viewer.once('connect', resolve));
    const resync = await joinMatch(viewer, match.id);
    expect(resync.ok && (resync.data as PublicMatchState).maps[0]).toMatchObject({ scoreB: 1 });
  });

  it('ignores any attempt by a viewer to push data', async () => {
    const { match, act } = await arrange();
    const { url, sockets } = await startServer();
    const attacker = await client(url, sockets);
    await joinMatch(attacker, match.id);
    await act({ type: 'START_MATCH' });
    const untyped = attacker as unknown as Socket;
    untyped.emit('match:update', { matchId: match.id, scoreA: 99 });
    untyped.emit('score:set', { matchId: match.id, side: 'A', score: 99 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const state = await joinMatch(attacker, match.id);
    expect(state.ok && (state.data as PublicMatchState).maps[0]).toMatchObject({ scoreA: 0, scoreB: 0 });
  });

  it('announces a removed match', async () => {
    const { match } = await arrange();
    const { url, sockets } = await startServer();
    const viewer = await client(url, sockets);
    await joinMatch(viewer, match.id);
    const removed = next<{ matchId: string }>(viewer, 'match:removed');
    await deleteMatch(match.id);
    expect(await removed).toEqual({ matchId: match.id });
  });
});

describe('feed rooms', () => {
  it('sends match summaries to the live feed and the tournament feed', async () => {
    const { match, act, tournament } = await arrange();
    const { url, sockets } = await startServer();
    const live = await client(url, sockets);
    const scoped = await client(url, sockets);

    const liveAck = await new Promise<{ ok: boolean; data?: { matches: Array<{ id: string }> } }>((resolve) => live.emit('feed:join', { type: 'live' }, resolve));
    expect(liveAck.ok && liveAck.data?.matches.map((entry) => entry.id)).toEqual([match.id]);
    const tournamentAck = await new Promise<{ ok: boolean; data?: { standings: StandingsPayload | null } }>((resolve) =>
      scoped.emit('feed:join', { type: 'tournament', tournamentId: tournament.id }, resolve),
    );
    expect(tournamentAck.ok && tournamentAck.data?.standings?.rows).toHaveLength(3);

    const liveUpdate = next<MatchSummary>(live, 'feed:match');
    const scopedUpdate = next<MatchSummary>(scoped, 'feed:match');
    await act({ type: 'START_MATCH' });
    expect(await liveUpdate).toMatchObject({ id: match.id, status: 'LIVE', currentMap: { number: 1 } });
    expect(await scopedUpdate).toMatchObject({ id: match.id, status: 'LIVE' });
  });

  it('streams standings changes, with eliminated teams ordered last', async () => {
    const { tournament, teams } = await arrange();
    const { url, sockets } = await startServer();
    const viewer = await client(url, sockets);
    await new Promise((resolve) => viewer.emit('feed:join', { type: 'tournament', tournamentId: tournament.id }, resolve));

    const update = next<StandingsPayload>(viewer, 'standings:state');
    await updateStanding(tournament.id, teams[0]!.id, { isEliminated: true });
    const payload = await update;
    expect(payload.tournamentId).toBe(tournament.id);
    expect(payload.rows.at(-1)).toMatchObject({ isEliminated: true, status: 'ELIMINATED' });
    expect(payload.rows.at(-1)?.team.id).toBe(teams[0]!.id);
  });

  it('rejects malformed feed scopes', async () => {
    const { url, sockets } = await startServer();
    const viewer = await client(url, sockets);
    const ack = await new Promise((resolve) => (viewer as unknown as Socket).emit('feed:join', { type: 'everything' }, resolve));
    expect(ack).toEqual({ ok: false, error: 'INVALID' });
  });
});

const REDIS_URL = process.env.TEST_REDIS_URL;

describe.skipIf(!REDIS_URL)('redis adapter', () => {
  it('delivers broadcasts to viewers connected to a different app instance', async () => {
    process.env.REDIS_URL = REDIS_URL;
    resetEnvCacheForTests();
    try {
      const { match, act } = await arrange();
      const instanceA = await startServer();
      const instanceB = await startServer(); // registers itself as the publisher used by the admin API
      const viewerOnA = await client(instanceA.url, instanceA.sockets);
      await joinMatch(viewerOnA, match.id);

      const received = next<PublicMatchState>(viewerOnA, 'match:state', 6000);
      await act({ type: 'START_MATCH' });
      expect((await received).status).toBe('LIVE');
      expect(instanceB.url).not.toBe(instanceA.url);
    } finally {
      delete process.env.REDIS_URL;
      resetEnvCacheForTests();
    }
  });
});
