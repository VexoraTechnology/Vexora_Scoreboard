// Bridges database rows and the pure rules engine (RuleState), keeping side letters (A/B) and team ids in sync.
import type { RuleState } from '@/lib/domain/match-rules';
import type { Side } from '@/lib/types';

interface MatchTeams {
  teamAId: string;
  teamBId: string;
}

// Translates a team id to side A or B.
export function sideOfTeam(teamId: string | null | undefined, match: MatchTeams): Side | null {
  if (!teamId) return null;
  if (teamId === match.teamAId) return 'A';
  if (teamId === match.teamBId) return 'B';
  return null;
}

// Translates side A or B back to a team id.
export function teamIdOfSide(side: Side | null | undefined, match: MatchTeams): string | null {
  if (side === 'A') return match.teamAId;
  if (side === 'B') return match.teamBId;
  return null;
}

interface MatchRowForRules extends MatchTeams {
  status: RuleState['status'] | 'DRAFT';
  winnerTeamId: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  bestOf: number;
  maps: Array<{
    id: string;
    mapNumber: number;
    status: RuleState['maps'][number]['status'];
    teamAScore: number;
    teamBScore: number;
    winnerTeamId: string | null;
  }>;
}

// Database rows to the pure rules-engine state, maps ordered by number.
export function toRuleState(match: MatchRowForRules): RuleState {
  return {
    status: match.status === 'DRAFT' ? 'UPCOMING' : match.status,
    winner: sideOfTeam(match.winnerTeamId, match),
    startedAt: match.startedAt ? match.startedAt.toISOString() : null,
    finishedAt: match.finishedAt ? match.finishedAt.toISOString() : null,
    bestOf: match.bestOf,
    maps: [...match.maps]
      .sort((a, b) => a.mapNumber - b.mapNumber)
      .map((map) => ({
        id: map.id,
        number: map.mapNumber,
        status: map.status,
        scoreA: map.teamAScore,
        scoreB: map.teamBScore,
        winner: sideOfTeam(map.winnerTeamId, match),
      })),
  };
}
