import { describe, expect, it } from 'vitest';
import {
  decidedWinner,
  mapWins,
  reduceMatch,
  ruleStateSchema,
  winsNeeded,
  type MatchAction,
  type RuleState,
} from '@/lib/domain/match-rules';

const NOW = new Date('2026-01-01T12:00:00.000Z');

const newMatch = (bestOf = 3): RuleState => ({
  status: 'UPCOMING',
  winner: null,
  startedAt: null,
  finishedAt: null,
  bestOf,
  maps: Array.from({ length: bestOf }, (_, index) => ({
    id: `map-${index + 1}`,
    number: index + 1,
    status: 'PENDING' as const,
    scoreA: 0,
    scoreB: 0,
    winner: null,
  })),
});

const run = (state: RuleState, ...actions: MatchAction[]): RuleState =>
  actions.reduce((current, action) => reduceMatch(current, action, NOW).next, state);

const live = (bestOf = 3): RuleState => run(newMatch(bestOf), { type: 'START_MATCH' });

describe('series maths', () => {
  it('needs a strict majority of maps', () => {
    expect([1, 3, 5, 7].map(winsNeeded)).toEqual([1, 2, 3, 4]);
  });

  it('counts only finished maps with a winner', () => {
    const state = live();
    state.maps[0] = { ...state.maps[0]!, status: 'FINISHED', winner: 'A' };
    state.maps[1] = { ...state.maps[1]!, status: 'LIVE', scoreA: 12, winner: null };
    expect(mapWins(state.maps)).toEqual({ a: 1, b: 0 });
    expect(decidedWinner(state)).toBeNull();
  });
});

describe('starting, pausing and resuming', () => {
  it('starts the match and puts the first map live', () => {
    const { next, event } = reduceMatch(newMatch(), { type: 'START_MATCH' }, NOW);
    expect(next.status).toBe('LIVE');
    expect(next.startedAt).toBe(NOW.toISOString());
    expect(next.maps.map((map) => map.status)).toEqual(['LIVE', 'PENDING', 'PENDING']);
    expect(event).toMatchObject({ action: 'START_MATCH', mapNumber: 1 });
  });

  it('cannot start twice or start a finished match', () => {
    expect(() => run(live(), { type: 'START_MATCH' })).toThrow(/cannot start the match while the match is live/i);
  });

  it('pauses and resumes', () => {
    const paused = run(live(), { type: 'PAUSE_MATCH' });
    expect(paused.status).toBe('PAUSED');
    expect(run(paused, { type: 'RESUME_MATCH' }).status).toBe('LIVE');
  });

  it('rejects pause when not live and resume when not paused', () => {
    expect(() => run(newMatch(), { type: 'PAUSE_MATCH' })).toThrow(/cannot pause/i);
    expect(() => run(live(), { type: 'RESUME_MATCH' })).toThrow(/cannot resume/i);
  });
});

describe('scoring', () => {
  it('increments either team on the live map and reports old/new values', () => {
    const first = reduceMatch(live(), { type: 'SCORE_INCREMENT', side: 'A' }, NOW);
    expect(first.next.maps[0]).toMatchObject({ scoreA: 1, scoreB: 0 });
    expect(first.event).toMatchObject({ action: 'SCORE_INCREMENT', side: 'A', mapNumber: 1, oldScore: 0, newScore: 1 });
    const second = reduceMatch(first.next, { type: 'SCORE_INCREMENT', side: 'B' }, NOW);
    expect(second.next.maps[0]).toMatchObject({ scoreA: 1, scoreB: 1 });
  });

  it('decrements but never below zero', () => {
    const state = run(live(), { type: 'SCORE_INCREMENT', side: 'A' });
    expect(run(state, { type: 'SCORE_DECREMENT', side: 'A' }).maps[0]?.scoreA).toBe(0);
    expect(() => run(live(), { type: 'SCORE_DECREMENT', side: 'B' })).toThrow(/below 0/);
  });

  it('caps scores at 999', () => {
    const state = live();
    state.maps[0] = { ...state.maps[0]!, scoreA: 999 };
    expect(() => run(state, { type: 'SCORE_INCREMENT', side: 'A' })).toThrow(/above 999/);
  });

  it('blocks +/- while paused, upcoming, finished or cancelled', () => {
    expect(() => run(run(live(), { type: 'PAUSE_MATCH' }), { type: 'SCORE_INCREMENT', side: 'A' })).toThrow(/while the match is paused/);
    expect(() => run(newMatch(), { type: 'SCORE_INCREMENT', side: 'A' })).toThrow(/while the match is upcoming/);
    const cancelled = run(live(), { type: 'CANCEL_MATCH' });
    expect(() => run(cancelled, { type: 'SCORE_INCREMENT', side: 'A' })).toThrow(/while the match is cancelled/);
  });

  it('corrects a score to an exact value, also while paused', () => {
    const paused = run(live(), { type: 'PAUSE_MATCH' });
    const { next, event } = reduceMatch(paused, { type: 'SCORE_SET', side: 'B', score: 11 }, NOW);
    expect(next.maps[0]?.scoreB).toBe(11);
    expect(event).toMatchObject({ action: 'SCORE_SET', side: 'B', oldScore: 0, newScore: 11 });
  });

  it('rejects invalid or unchanged corrections', () => {
    expect(() => run(live(), { type: 'SCORE_SET', side: 'A', score: -1 })).toThrow(/whole number/);
    expect(() => run(live(), { type: 'SCORE_SET', side: 'A', score: 1.5 })).toThrow(/whole number/);
    expect(() => run(live(), { type: 'SCORE_SET', side: 'A', score: 1000 })).toThrow(/whole number/);
    expect(() => run(live(), { type: 'SCORE_SET', side: 'A', score: 0 })).toThrow(/already has a score of 0/);
  });
});

describe('ending maps', () => {
  it('records the map winner and moves to the next map', () => {
    const state = run(live(), { type: 'SCORE_INCREMENT', side: 'A' });
    const { next, event } = reduceMatch(state, { type: 'END_MAP', winner: 'A' }, NOW);
    expect(next.maps.map((map) => map.status)).toEqual(['FINISHED', 'LIVE', 'PENDING']);
    expect(next.maps[0]).toMatchObject({ winner: 'A', scoreA: 1 });
    expect(event).toMatchObject({ action: 'END_MAP', side: 'A', mapNumber: 1, oldScore: 0, newScore: 1 });
  });

  it('does not start another map once the series is decided', () => {
    const state = run(live(), { type: 'END_MAP', winner: 'A' }, { type: 'END_MAP', winner: 'A' });
    expect(state.maps.map((map) => map.status)).toEqual(['FINISHED', 'FINISHED', 'PENDING']);
    expect(decidedWinner(state)).toBe('A');
    expect(state.status).toBe('LIVE');
    expect(() => run(state, { type: 'SCORE_INCREMENT', side: 'A' })).toThrow(/no map is being played/i);
  });

  it('plays a full best of 5 to a 3-2 result', () => {
    const state = run(
      live(5),
      { type: 'END_MAP', winner: 'A' },
      { type: 'END_MAP', winner: 'B' },
      { type: 'END_MAP', winner: 'A' },
      { type: 'END_MAP', winner: 'B' },
      { type: 'END_MAP', winner: 'B' },
    );
    expect(mapWins(state.maps)).toEqual({ a: 2, b: 3 });
    expect(decidedWinner(state)).toBe('B');
  });

  it('cannot end a map while paused', () => {
    expect(() => run(run(live(), { type: 'PAUSE_MATCH' }), { type: 'END_MAP', winner: 'A' })).toThrow(/cannot end a map/i);
  });
});

describe('selecting a map', () => {
  it('switches the live map and keeps the previous scores', () => {
    const state = run(live(), { type: 'SCORE_INCREMENT', side: 'A' }, { type: 'SELECT_MAP', mapNumber: 2 });
    expect(state.maps.map((map) => map.status)).toEqual(['PENDING', 'LIVE', 'PENDING']);
    expect(state.maps[0]?.scoreA).toBe(1);
  });

  it('rejects unknown, finished, current and post-decision selections', () => {
    expect(() => run(live(), { type: 'SELECT_MAP', mapNumber: 9 })).toThrow(/does not exist/);
    expect(() => run(live(), { type: 'SELECT_MAP', mapNumber: 1 })).toThrow(/already the current map/);
    const afterFirst = run(live(), { type: 'END_MAP', winner: 'A' });
    expect(() => run(afterFirst, { type: 'SELECT_MAP', mapNumber: 1 })).toThrow(/already finished/);
    const decided = run(afterFirst, { type: 'END_MAP', winner: 'A' });
    expect(() => run(decided, { type: 'SELECT_MAP', mapNumber: 3 })).toThrow(/already decided/);
  });
});

describe('finishing and cancelling', () => {
  it('finishes with the decided series winner', () => {
    const decided = run(live(), { type: 'END_MAP', winner: 'B' }, { type: 'END_MAP', winner: 'B' });
    const { next, event } = reduceMatch(decided, { type: 'FINISH_MATCH' }, NOW);
    expect(next).toMatchObject({ status: 'FINISHED', winner: 'B', finishedAt: NOW.toISOString() });
    expect(event).toMatchObject({ action: 'FINISH_MATCH', side: 'B' });
  });

  it('rejects a winner that contradicts a decided series', () => {
    const decided = run(live(), { type: 'END_MAP', winner: 'B' }, { type: 'END_MAP', winner: 'B' });
    expect(() => run(decided, { type: 'FINISH_MATCH', winner: 'A' })).toThrow(/already won the series/);
  });

  it('finishes early with the leader, or an explicit winner when tied', () => {
    const leading = run(live(), { type: 'END_MAP', winner: 'A' });
    expect(run(leading, { type: 'FINISH_MATCH' }).winner).toBe('A');
    const tied = run(live(), { type: 'END_MAP', winner: 'A' }, { type: 'END_MAP', winner: 'B' });
    expect(() => run(tied, { type: 'FINISH_MATCH' })).toThrow(/series is tied/i);
    expect(run(tied, { type: 'FINISH_MATCH', winner: 'B' }).winner).toBe('B');
  });

  it('voids an unfinished live map when the match is finished', () => {
    const state = run(live(), { type: 'END_MAP', winner: 'A' }, { type: 'SCORE_INCREMENT', side: 'B' });
    const finished = run(state, { type: 'FINISH_MATCH' });
    expect(finished.maps[1]).toMatchObject({ status: 'PENDING', scoreB: 1 });
    expect(mapWins(finished.maps)).toEqual({ a: 1, b: 0 });
  });

  it('cancels an upcoming or live match but never a finished one', () => {
    expect(run(newMatch(), { type: 'CANCEL_MATCH' }).status).toBe('CANCELLED');
    expect(run(live(), { type: 'CANCEL_MATCH' }).maps.some((map) => map.status === 'LIVE')).toBe(false);
    const finished = run(live(), { type: 'END_MAP', winner: 'A' }, { type: 'FINISH_MATCH' });
    expect(() => run(finished, { type: 'CANCEL_MATCH' })).toThrow(/cannot cancel/i);
  });
});

describe('snapshot schema', () => {
  it('round-trips a valid state and rejects corrupted data', () => {
    const state = live();
    expect(ruleStateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(ruleStateSchema.safeParse({ ...state, status: 'EXPLODED' }).success).toBe(false);
    expect(ruleStateSchema.safeParse({ ...state, maps: [{ id: 'x' }] }).success).toBe(false);
  });
});
