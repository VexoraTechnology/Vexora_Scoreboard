// Standings read model and the atomic delta writer used when a match result is recorded or reversed.
import { db, type Tx } from '@/lib/db';
import { rankStandings, type StandingDelta } from '@/lib/domain/standings-rules';
import type { StandingRowDTO } from '@/lib/types';

const teamSelect = { id: true, name: true, tag: true, logoUrl: true } as const;

// Reads and ranks a tournament's standings (champion, active, then eliminated).
export async function getStandings(tournamentId: string): Promise<StandingRowDTO[]> {
  const rows = await db().standing.findMany({ where: { tournamentId }, include: { team: { select: teamSelect } } });
  return rankStandings(rows.map((row) => ({ ...row, teamName: row.team.name }))).map((row) => ({
    rank: row.rank,
    team: row.team,
    matchesPlayed: row.matchesPlayed,
    wins: row.wins,
    losses: row.losses,
    points: row.points,
    mapDifference: row.mapDifference,
    status: row.status,
    isEliminated: row.isEliminated,
  }));
}

// A single UPDATE keeps the change atomic under concurrency; counters are clamped at zero so a reversal after a
// manual correction can never violate the non-negative constraints.
export async function applyStandingsDelta(tx: Tx, tournamentId: string, teamId: string, delta: StandingDelta): Promise<void> {
  await tx.$executeRaw`
    UPDATE standings SET
      matches_played = GREATEST(matches_played + ${delta.matchesPlayed}::int, 0),
      wins = GREATEST(wins + ${delta.wins}::int, 0),
      losses = GREATEST(losses + ${delta.losses}::int, 0),
      points = points + ${delta.points}::int,
      map_difference = map_difference + ${delta.mapDifference}::int
    WHERE tournament_id = ${tournamentId} AND team_id = ${teamId}`;
}
