// Contract of the real-time channel. Shared by the Socket.IO server and the browser client so both sides are
// type-checked against the same event names and payloads. Viewers can only join rooms; there is no client-to-server
// event that changes data, so scores can only ever be written through the authenticated admin API.
import type { BattlePatch } from '@/lib/realtime/patch';
import type { AnyMatchSummary, BattleStandingsPayload, LiveMatchState, StandingsPayload } from '@/lib/types';
import type { FeedScope } from '@/lib/validation/schemas';

export type Ack<T> = { ok: true; data: T } | { ok: false; error: 'NOT_FOUND' | 'INVALID' | 'LIMIT' | 'SERVER_ERROR' };

export interface FeedSnapshot {
  matches: AnyMatchSummary[];
  standings: StandingsPayload | null;
  battleStandings: BattleStandingsPayload | null;
}

export interface ServerToClientEvents {
  'match:state': (state: LiveMatchState) => void;
  // Battle scoreboards: after the first full state, only what changed (see patch.ts). A viewer that misses one asks for the full state.
  'match:patch': (patch: BattlePatch) => void;
  'match:removed': (payload: { matchId: string }) => void;
  'feed:match': (summary: AnyMatchSummary) => void;
  'standings:state': (payload: StandingsPayload) => void;
  'battle:standings': (payload: BattleStandingsPayload) => void;
}

export interface ClientToServerEvents {
  'match:join': (matchId: string, ack: (response: Ack<LiveMatchState>) => void) => void;
  'match:leave': (matchId: string) => void;
  'feed:join': (scope: FeedScope, ack: (response: Ack<FeedSnapshot>) => void) => void;
  'feed:leave': (scope: FeedScope) => void;
}

export const rooms = {
  match: (matchId: string) => `match:${matchId}`,
  feedLive: 'feed:live',
  feedTournament: (tournamentId: string) => `feed:tournament:${tournamentId}`,
  feed: (scope: FeedScope) => (scope.type === 'live' ? 'feed:live' : `feed:tournament:${scope.tournamentId}`),
} as const;
