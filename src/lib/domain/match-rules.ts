// Pure match rules engine. Given the current match state and an organiser action it returns the next state plus the
// audit event to record. Nothing here touches the database or the clock, so every scoring rule is deterministic,
// exhaustively unit-testable, and identical for live scoring, undo and seeding.
import { z } from 'zod';
import { conflict, unprocessable } from '@/lib/errors';
import type { ScoreAction, Side } from '@/lib/types';

export const MAX_SCORE = 999;
export const MAX_MAPS = 15;

const sideSchema = z.enum(['A', 'B']);

// The same schema validates "before" snapshots read back from the audit log before an undo restores them.
export const ruleStateSchema = z.object({
  status: z.enum(['UPCOMING', 'LIVE', 'PAUSED', 'FINISHED', 'CANCELLED']),
  winner: sideSchema.nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  bestOf: z.number().int().min(1).max(MAX_MAPS),
  maps: z
    .array(
      z.object({
        id: z.string(),
        number: z.number().int().min(1).max(MAX_MAPS),
        status: z.enum(['PENDING', 'LIVE', 'FINISHED']),
        scoreA: z.number().int().min(0).max(MAX_SCORE),
        scoreB: z.number().int().min(0).max(MAX_SCORE),
        winner: sideSchema.nullable(),
      }),
    )
    .max(MAX_MAPS),
});

export type RuleState = z.infer<typeof ruleStateSchema>;
type MapState = RuleState['maps'][number];

export type MatchAction =
  | { type: 'START_MATCH' }
  | { type: 'PAUSE_MATCH' }
  | { type: 'RESUME_MATCH' }
  | { type: 'SCORE_INCREMENT'; side: Side }
  | { type: 'SCORE_DECREMENT'; side: Side }
  | { type: 'SCORE_SET'; side: Side; score: number }
  | { type: 'SELECT_MAP'; mapNumber: number }
  | { type: 'END_MAP'; winner: Side }
  | { type: 'FINISH_MATCH'; winner?: Side }
  | { type: 'CANCEL_MATCH' };

export interface EventDraft {
  action: Exclude<ScoreAction, 'UNDO'>;
  side: Side | null;
  mapNumber: number | null;
  oldScore: number | null;
  newScore: number | null;
}

interface Transition {
  next: RuleState;
  event: EventDraft;
}

// A series needs a strict majority of maps: best of 3 -> 2, best of 5 -> 3.
export const winsNeeded = (bestOf: number): number => Math.floor(bestOf / 2) + 1;

// Counts finished maps won by each side; unfinished or voided maps never count.
export function mapWins(maps: readonly MapState[]): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (const map of maps) {
    if (map.status !== 'FINISHED') continue;
    if (map.winner === 'A') a += 1;
    else if (map.winner === 'B') b += 1;
  }
  return { a, b };
}

// The side that has reached a majority of maps, or null while the series is open.
export function decidedWinner(state: Pick<RuleState, 'maps' | 'bestOf'>): Side | null {
  const { a, b } = mapWins(state.maps);
  const needed = winsNeeded(state.bestOf);
  if (a >= needed) return 'A';
  if (b >= needed) return 'B';
  return null;
}

// The map currently being played, if any.
const findLiveMap = (maps: readonly MapState[]): MapState | undefined => maps.find((map) => map.status === 'LIVE');

const draft = (action: EventDraft['action'], extra: Partial<Omit<EventDraft, 'action'>> = {}): EventDraft => ({
  action,
  side: null,
  mapNumber: null,
  oldScore: null,
  newScore: null,
  ...extra,
});

const replaceMap = (maps: readonly MapState[], id: string, patch: Partial<MapState>): MapState[] =>
  maps.map((map) => (map.id === id ? { ...map, ...patch } : map));

// Guards an action against the wrong match status with a readable message.
function requireStatus(state: RuleState, allowed: readonly RuleState['status'][], todo: string): void {
  if (!allowed.includes(state.status)) {
    throw conflict(`Cannot ${todo} while the match is ${state.status.toLowerCase()}.`);
  }
}

// Scoring needs a map in play; otherwise tells the organiser what to do next.
function requireLiveMap(state: RuleState): MapState {
  const map = findLiveMap(state.maps);
  if (!map) throw conflict('No map is being played right now. Finish the match or select a map.');
  return map;
}

// Scores are whole numbers from 0 to 999.
function assertValidScore(score: number): void {
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    throw unprocessable(`Score must be a whole number between 0 and ${MAX_SCORE}.`);
  }
}

// The match state machine: (state, action, now) in, (next state, audit event) out, no I/O. Used by scoring, undo and the seed.
export function reduceMatch(state: RuleState, action: MatchAction, now: Date): Transition {
  switch (action.type) {
    case 'START_MATCH': {
      requireStatus(state, ['UPCOMING'], 'start the match');
      const first = state.maps.find((map) => map.status === 'PENDING');
      if (!first) throw conflict('This match has no maps to play.');
      return {
        next: { ...state, status: 'LIVE', startedAt: now.toISOString(), maps: replaceMap(state.maps, first.id, { status: 'LIVE' }) },
        event: draft('START_MATCH', { mapNumber: first.number }),
      };
    }

    case 'PAUSE_MATCH': {
      requireStatus(state, ['LIVE'], 'pause the match');
      return { next: { ...state, status: 'PAUSED' }, event: draft('PAUSE_MATCH') };
    }

    case 'RESUME_MATCH': {
      requireStatus(state, ['PAUSED'], 'resume the match');
      return { next: { ...state, status: 'LIVE' }, event: draft('RESUME_MATCH') };
    }

    case 'SCORE_INCREMENT':
    case 'SCORE_DECREMENT': {
      requireStatus(state, ['LIVE'], 'change the score');
      const map = requireLiveMap(state);
      const key = action.side === 'A' ? 'scoreA' : 'scoreB';
      const oldScore = map[key];
      const delta = action.type === 'SCORE_INCREMENT' ? 1 : -1;
      const newScore = oldScore + delta;
      if (newScore < 0) throw conflict('A score cannot go below 0.');
      if (newScore > MAX_SCORE) throw conflict(`A score cannot go above ${MAX_SCORE}.`);
      return {
        next: { ...state, maps: replaceMap(state.maps, map.id, { [key]: newScore }) },
        event: draft(action.type, { side: action.side, mapNumber: map.number, oldScore, newScore }),
      };
    }

    case 'SCORE_SET': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'correct the score');
      assertValidScore(action.score);
      const map = requireLiveMap(state);
      const key = action.side === 'A' ? 'scoreA' : 'scoreB';
      const oldScore = map[key];
      if (oldScore === action.score) throw conflict(`Team ${action.side} already has a score of ${oldScore}.`);
      return {
        next: { ...state, maps: replaceMap(state.maps, map.id, { [key]: action.score }) },
        event: draft('SCORE_SET', { side: action.side, mapNumber: map.number, oldScore, newScore: action.score }),
      };
    }

    case 'SELECT_MAP': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'select a map');
      if (decidedWinner(state)) throw conflict('The series is already decided. Finish the match instead.');
      const target = state.maps.find((map) => map.number === action.mapNumber);
      if (!target) throw unprocessable(`Map ${action.mapNumber} does not exist in this match.`);
      if (target.status === 'FINISHED') throw conflict(`Map ${target.number} is already finished.`);
      if (target.status === 'LIVE') throw conflict(`Map ${target.number} is already the current map.`);
      const maps = state.maps.map((map) => {
        if (map.id === target.id) return { ...map, status: 'LIVE' as const };
        return map.status === 'LIVE' ? { ...map, status: 'PENDING' as const } : map;
      });
      return { next: { ...state, maps }, event: draft('SELECT_MAP', { mapNumber: target.number }) };
    }

    case 'END_MAP': {
      requireStatus(state, ['LIVE'], 'end a map');
      const map = requireLiveMap(state);
      const before = mapWins(state.maps);
      let maps = replaceMap(state.maps, map.id, { status: 'FINISHED', winner: action.winner });
      const after = mapWins(maps);
      if (!decidedWinner({ maps, bestOf: state.bestOf })) {
        const upcoming = maps.find((candidate) => candidate.status === 'PENDING');
        if (upcoming) maps = replaceMap(maps, upcoming.id, { status: 'LIVE' });
      }
      const key = action.winner === 'A' ? 'a' : 'b';
      return {
        next: { ...state, maps },
        event: draft('END_MAP', { side: action.winner, mapNumber: map.number, oldScore: before[key], newScore: after[key] }),
      };
    }

    case 'FINISH_MATCH': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'finish the match');
      const decided = decidedWinner(state);
      const { a, b } = mapWins(state.maps);
      let winner: Side;
      if (decided) {
        if (action.winner && action.winner !== decided) {
          throw conflict(`Team ${decided} has already won the series. Undo the last map result first if it was recorded incorrectly.`);
        }
        winner = decided;
      } else if (action.winner) {
        winner = action.winner;
      } else if (a !== b) {
        winner = a > b ? 'A' : 'B';
      } else {
        throw unprocessable('The series is tied. Choose the winning team to finish the match.');
      }
      // An unfinished map is voided: it returns to pending and never counts toward results or standings.
      const maps = state.maps.map((map) => (map.status === 'LIVE' ? { ...map, status: 'PENDING' as const } : map));
      return {
        next: { ...state, status: 'FINISHED', winner, finishedAt: now.toISOString(), maps },
        event: draft('FINISH_MATCH', { side: winner }),
      };
    }

    case 'CANCEL_MATCH': {
      requireStatus(state, ['UPCOMING', 'LIVE', 'PAUSED'], 'cancel the match');
      const maps = state.maps.map((map) => (map.status === 'LIVE' ? { ...map, status: 'PENDING' as const } : map));
      return { next: { ...state, status: 'CANCELLED', maps }, event: draft('CANCEL_MATCH') };
    }
  }
}
