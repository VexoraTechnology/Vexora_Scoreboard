// Pure standings maths: how a finished match changes the table, and how rows are ranked.
// The delta approach lets undo reverse a result exactly, and manual organiser edits survive later matches.
import type { StandingStatus } from '@/lib/types';
import { mapWins, type RuleState } from '@/lib/domain/match-rules';

export interface StandingDelta {
  matchesPlayed: number;
  wins: number;
  losses: number;
  points: number;
  mapDifference: number;
}

interface MatchContribution {
  a: StandingDelta;
  b: StandingDelta;
}

const zero = (): StandingDelta => ({ matchesPlayed: 0, wins: 0, losses: 0, points: 0, mapDifference: 0 });

// What a match is worth to each team. Only finished matches with a winner count.
export function matchContribution(state: RuleState, pointsPerWin: number): MatchContribution {
  if (state.status !== 'FINISHED' || !state.winner) return { a: zero(), b: zero() };
  const { a, b } = mapWins(state.maps);
  const aWon = state.winner === 'A';
  return {
    a: { matchesPlayed: 1, wins: aWon ? 1 : 0, losses: aWon ? 0 : 1, points: aWon ? pointsPerWin : 0, mapDifference: a - b },
    b: { matchesPlayed: 1, wins: aWon ? 0 : 1, losses: aWon ? 1 : 0, points: aWon ? 0 : pointsPerWin, mapDifference: b - a },
  };
}

const subtract = (next: StandingDelta, prev: StandingDelta): StandingDelta => ({
  matchesPlayed: next.matchesPlayed - prev.matchesPlayed,
  wins: next.wins - prev.wins,
  losses: next.losses - prev.losses,
  points: next.points - prev.points,
  mapDifference: next.mapDifference - prev.mapDifference,
});

const isZero = (delta: StandingDelta): boolean => Object.values(delta).every((value) => value === 0);

// Change to apply to the standings when a match moves from `before` to `after`; null when nothing changes.
export function standingsDelta(before: RuleState, after: RuleState, pointsPerWin: number): MatchContribution | null {
  const previous = matchContribution(before, pointsPerWin);
  const next = matchContribution(after, pointsPerWin);
  const a = subtract(next.a, previous.a);
  const b = subtract(next.b, previous.b);
  return isZero(a) && isZero(b) ? null : { a, b };
}

export interface RankableStanding {
  teamName: string;
  matchesPlayed: number;
  wins: number;
  points: number;
  mapDifference: number;
  status: StandingStatus;
}

// Champion first, then active teams, then eliminated teams; each group by points, map difference, wins, name.
const GROUP_ORDER: Record<StandingStatus, number> = { CHAMPION: 0, ACTIVE: 1, ELIMINATED: 2 };

// Ordering rule: champion, then active teams, then eliminated; each group by points, map difference, wins, name.
function compareStandings(a: RankableStanding, b: RankableStanding): number {
  return (
    GROUP_ORDER[a.status] - GROUP_ORDER[b.status] ||
    b.points - a.points ||
    b.mapDifference - a.mapDifference ||
    b.wins - a.wins ||
    a.teamName.localeCompare(b.teamName, 'en')
  );
}

const hasRecord = (row: RankableStanding): boolean => row.matchesPlayed > 0 || row.points !== 0 || row.mapDifference !== 0;

const sameRecord = (a: RankableStanding, b: RankableStanding): boolean =>
  a.status === b.status && a.points === b.points && a.mapDifference === b.mapDifference && a.wins === b.wins;

// Competition ranking (1, 1, 3): teams with an identical record share a rank; teams without a record are ordered by name.
export function rankStandings<T extends RankableStanding>(rows: readonly T[]): Array<T & { rank: number }> {
  const sorted = [...rows].sort(compareStandings);
  let lastRank = 0;
  return sorted.map((row, index) => {
    const previous = sorted[index - 1];
    const tied = previous !== undefined && hasRecord(previous) && hasRecord(row) && sameRecord(previous, row);
    const rank = tied ? lastRank : index + 1;
    lastRank = rank;
    return { ...row, rank };
  });
}
