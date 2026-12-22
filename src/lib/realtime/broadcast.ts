// Server-side publisher for the real-time channel. The Socket.IO server registers itself on globalThis because
// Next.js bundles route handlers separately from the custom server, so module-level singletons would not be shared.
// Publishing never throws: a failed broadcast must not turn a successful score update into an error for the organiser.
import type { Server } from 'socket.io';
import { rooms, type ClientToServerEvents, type ServerToClientEvents } from '@/lib/realtime/events';
import { getBattleState, getBattleStandings, toBattleSummaryFromState } from '@/lib/services/battle-queries';
import { getMatchState, toSummaryFromState } from '@/lib/services/match-queries';
import { diffBattle } from '@/lib/realtime/patch';
import type { BattleChange, PublicBattleState } from '@/lib/types';
import { getStandings } from '@/lib/services/standings';

export type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents>;

const globalForIo = globalThis as typeof globalThis & { __vexoraIo?: RealtimeServer };

// Stores the Socket.IO server on globalThis; Next route bundles cannot share module state with the custom server.
export const registerIo = (io: RealtimeServer | undefined): void => {
  globalForIo.__vexoraIo = io;
};

// The registered server, or undefined when running without sockets (tests, scripts).
const getIo = (): RealtimeServer | undefined => globalForIo.__vexoraIo;

// Publishes full match state to the match room and a summary to the feeds. Failures are logged, never thrown.
export async function broadcastMatchChange(matchId: string): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    const state = await getMatchState(matchId);
    if (!state) return;
    io.to(rooms.match(matchId)).emit('match:state', state);
    io.to(rooms.feedLive).to(rooms.feedTournament(state.tournament.id)).emit('feed:match', toSummaryFromState(state));
  } catch (error) {
    console.error('[realtime] failed to broadcast match change', error);
  }
}

// Tells every interested room a match no longer exists.
export function broadcastMatchRemoved(matchId: string, tournamentId: string): void {
  lastSent.delete(matchId);
  getIo()
    ?.to(rooms.match(matchId))
    .to(rooms.feedLive)
    .to(rooms.feedTournament(tournamentId))
    .emit('match:removed', { matchId });
}

// Publishes the re-ranked standings to the tournament feed.
export async function broadcastStandings(tournamentId: string): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    io.to(rooms.feedTournament(tournamentId)).emit('standings:state', { tournamentId, rows: await getStandings(tournamentId) });
  } catch (error) {
    console.error('[realtime] failed to broadcast standings', error);
  }
}

// Publishes the battle-royale leaderboard of a tournament (no-op for head-to-head tournaments).
export async function broadcastBattleStandingsFor(tournamentId: string): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    const payload = await getBattleStandings(tournamentId);
    if (payload) io.to(rooms.feedTournament(tournamentId)).emit('battle:standings', payload);
  } catch (error) {
    console.error('[realtime] failed to broadcast battle standings', error);
  }
}

// Publishes a battle match (full leaderboard with the latest change) and the tournament board.
// The last state sent per live match on this instance, so the next update can be sent as a small patch. Bounded, and cleared when a match ends.
const lastSent = new Map<string, PublicBattleState>();
const MAX_TRACKED_MATCHES = 200;

export async function broadcastBattleChange(matchId: string, change: BattleChange | null = null): Promise<void> {
  const io = getIo();
  if (!io) return;
  try {
    const state = await getBattleState(matchId);
    if (!state) return;
    if (state.status === 'DRAFT') {
      broadcastMatchRemoved(matchId, state.tournament.id); // drafts are organiser-only: viewers of an un-published match are told it is gone
      return;
    }
    const message = { ...state, change };
    const previous = lastSent.get(matchId);
    const patch = previous ? diffBattle(previous, message) : null;
    // Consecutive version -> a patch with only what changed. First message, a missed version or another instance in between -> the full state.
    if (patch) io.to(rooms.match(matchId)).emit('match:patch', patch);
    else io.to(rooms.match(matchId)).emit('match:state', message);
    if (state.status === 'FINISHED' || state.status === 'CANCELLED') lastSent.delete(matchId);
    else if (!previous || state.version > previous.version) {
      lastSent.set(matchId, message);
      if (lastSent.size > MAX_TRACKED_MATCHES) lastSent.delete(lastSent.keys().next().value as string);
    }
    io.to(rooms.feedLive).to(rooms.feedTournament(state.tournament.id)).emit('feed:match', toBattleSummaryFromState(state));
    await broadcastBattleStandingsFor(state.tournament.id);
  } catch (error) {
    console.error('[realtime] failed to broadcast battle change', error);
  }
}

export async function broadcastBattleRemoved(matchId: string, tournamentId: string): Promise<void> {
  broadcastMatchRemoved(matchId, tournamentId);
  await broadcastBattleStandingsFor(tournamentId);
}
