import { describe, expect, it } from 'vitest';
import type { RuleState } from '@/lib/domain/match-rules';
import { matchContribution, rankStandings, standingsDelta, type RankableStanding } from '@/lib/domain/standings-rules';

const state = (overrides: Partial<RuleState>): RuleState => ({
  status: 'LIVE',
  winner: null,
  startedAt: null,
  finishedAt: null,
  bestOf: 3,
  maps: [
    { id: '1', number: 1, status: 'FINISHED', scoreA: 13, scoreB: 5, winner: 'A' },
    { id: '2', number: 2, status: 'FINISHED', scoreA: 13, scoreB: 9, winner: 'A' },
    { id: '3', number: 3, status: 'PENDING', scoreA: 0, scoreB: 0, winner: null },
  ],
  ...overrides,
});

const finished = state({ status: 'FINISHED', winner: 'A' });

describe('match contribution', () => {
  it('is zero until the match is finished', () => {
    expect(matchContribution(state({}), 3)).toEqual({
      a: { matchesPlayed: 0, wins: 0, losses: 0, points: 0, mapDifference: 0 },
      b: { matchesPlayed: 0, wins: 0, losses: 0, points: 0, mapDifference: 0 },
    });
  });

  it('awards points to the winner and tracks map difference for both teams', () => {
    expect(matchContribution(finished, 3)).toEqual({
      a: { matchesPlayed: 1, wins: 1, losses: 0, points: 3, mapDifference: 2 },
      b: { matchesPlayed: 1, wins: 0, losses: 1, points: 0, mapDifference: -2 },
    });
  });

  it('honours custom points per win', () => {
    expect(matchContribution(finished, 2).a.points).toBe(2);
  });
});

describe('standings delta', () => {
  it('applies the full contribution when a match finishes and exactly reverses it on undo', () => {
    const forward = standingsDelta(state({}), finished, 3);
    const backward = standingsDelta(finished, state({}), 3);
    expect(forward?.a.points).toBe(3);
    expect(backward?.a.points).toBe(-3);
    expect(backward?.b.mapDifference).toBe(2);
  });

  it('is null when nothing changes', () => {
    expect(standingsDelta(state({}), state({ status: 'PAUSED' }), 3)).toBeNull();
    expect(standingsDelta(finished, finished, 3)).toBeNull();
  });
});

const row = (teamName: string, extra: Partial<RankableStanding> = {}): RankableStanding => ({
  teamName,
  matchesPlayed: 1,
  wins: 1,
  points: 3,
  mapDifference: 1,
  status: 'ACTIVE',
  ...extra,
});

describe('ranking', () => {
  it('sorts by points, then map difference, then wins, then name', () => {
    const ranked = rankStandings([
      row('Delta', { points: 3, mapDifference: 1 }),
      row('Alpha', { points: 6, mapDifference: 0 }),
      row('Bravo', { points: 3, mapDifference: 2 }),
      row('Charlie', { points: 3, mapDifference: 1, wins: 2 }),
    ]);
    expect(ranked.map((entry) => entry.teamName)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 2, 3, 4]);
  });

  it('keeps eliminated teams below active teams regardless of their points', () => {
    const ranked = rankStandings([
      row('Out', { status: 'ELIMINATED', points: 99 }),
      row('In', { points: 1 }),
      row('Also in', { points: 2 }),
    ]);
    expect(ranked.map((entry) => entry.teamName)).toEqual(['Also in', 'In', 'Out']);
    expect(ranked.at(-1)?.rank).toBe(3);
  });

  it('puts the champion first', () => {
    const ranked = rankStandings([row('Runner up', { points: 30 }), row('Champs', { status: 'CHAMPION', points: 12 })]);
    expect(ranked[0]?.teamName).toBe('Champs');
  });

  it('shares a rank only between teams with identical records', () => {
    const ranked = rankStandings([row('A'), row('B'), row('C', { points: 0, wins: 0, mapDifference: -1 })]);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 1, 3]);
  });

  it('orders teams without a record by name instead of tying them all for first', () => {
    const empty = (name: string) => row(name, { matchesPlayed: 0, wins: 0, points: 0, mapDifference: 0 });
    expect(rankStandings([empty('Zed'), empty('Ace')]).map((entry) => [entry.teamName, entry.rank])).toEqual([
      ['Ace', 1],
      ['Zed', 2],
    ]);
  });
});
