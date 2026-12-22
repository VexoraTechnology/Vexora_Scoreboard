// Read model for the organiser dashboard and the admin pickers.
import { db } from '@/lib/db';
import { matchInclude, teamBriefSelect, toAdminMatch } from '@/lib/services/match-queries';
import type { AdminMatchDTO, TeamBrief, TournamentStatus } from '@/lib/types';

interface DashboardData {
  counts: { tournaments: number; teams: number; live: number; upcoming: number };
  live: AdminMatchDTO[];
  upcoming: AdminMatchDTO[];
  recent: AdminMatchDTO[];
}

// Counters and the three match lists of the organiser dashboard, fetched in parallel.
export async function getDashboardData(): Promise<DashboardData> {
  const [tournaments, teams, upcomingCount, live, upcoming, recent] = await Promise.all([
    db().tournament.count(),
    db().team.count({ where: { status: 'ACTIVE' } }),
    db().match.count({ where: { status: 'UPCOMING' } }),
    db().match.findMany({ where: { status: { in: ['LIVE', 'PAUSED'] } }, orderBy: { scheduledAt: 'asc' }, include: matchInclude }),
    db().match.findMany({ where: { status: 'UPCOMING' }, orderBy: { scheduledAt: 'asc' }, take: 6, include: matchInclude }),
    db().match.findMany({ where: { status: 'FINISHED' }, orderBy: { finishedAt: 'desc' }, take: 5, include: matchInclude }),
  ]);
  return {
    counts: { tournaments, teams, live: live.length, upcoming: upcomingCount },
    live: live.map(toAdminMatch),
    upcoming: upcoming.map(toAdminMatch),
    recent: recent.map(toAdminMatch),
  };
}

export interface TournamentOption {
  id: string;
  name: string;
  status: TournamentStatus;
  teams: TeamBrief[];
}

// Tournaments with their registered teams: the match form only offers teams that belong to the chosen tournament.
export async function listTournamentOptions(): Promise<TournamentOption[]> {
  const rows = await db().tournament.findMany({
    orderBy: [{ startDate: 'desc' }, { name: 'asc' }],
    select: { id: true, name: true, status: true, teams: { select: { team: { select: teamBriefSelect } } } },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    teams: row.teams.map((entry) => entry.team).sort((a, b) => a.name.localeCompare(b.name, 'en')),
  }));
}
