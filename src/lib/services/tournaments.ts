// Tournament management: CRUD, team registration, champion handling and manual standings control.
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { defaultScoringRules, MODE_LIMITS } from '@/lib/domain/battle-rules';
import { matchContribution, type StandingDelta } from '@/lib/domain/standings-rules';
import { conflict, notFound, unprocessable } from '@/lib/errors';
import { broadcastStandings } from '@/lib/realtime/broadcast';
import { toRuleState } from '@/lib/services/rule-state';
import { getStandings } from '@/lib/services/standings';
import { toTeamDTO } from '@/lib/services/teams';
import { uniqueSlug } from '@/lib/slug';
import type { StandingRowDTO, TournamentBrief, TournamentDetail, TournamentMode, TournamentStatus } from '@/lib/types';
import type { StandingUpdateInput, TournamentCreateInput, TournamentUpdateInput } from '@/lib/validation/schemas';

const detailInclude = {
  _count: { select: { teams: true, participants: true } },
  teams: { include: { team: true } },
} satisfies Prisma.TournamentInclude;

type TournamentRow = Prisma.TournamentGetPayload<{ include: typeof detailInclude }>;

const dateOnly = (date: Date): string => date.toISOString().slice(0, 10);
const parseDate = (value: string): Date => new Date(`${value}T00:00:00Z`);

// Row to the list/card shape.
function toBrief(row: TournamentRow): TournamentBrief {
  return {
    id: row.id,
    mode: row.mode,
    slug: row.slug,
    name: row.name,
    game: row.game,
    logoUrl: row.logoUrl,
    format: row.format,
    status: row.status,
    startDate: dateOnly(row.startDate),
    endDate: dateOnly(row.endDate),
    prizePool: row.prizePool,
    teamCount: row.mode === 'VERSUS' ? row._count.teams : row._count.participants,
  };
}

// Row to the full shape with registered teams.
function toDetail(row: TournamentRow): TournamentDetail {
  return {
    ...toBrief(row),
    rules: row.rules,
    pointsPerWin: row.pointsPerWin,
    teams: row.teams.map((entry) => toTeamDTO(entry.team)).sort((a, b) => a.name.localeCompare(b.name, 'en')),
  };
}

const STATUS_ORDER: Record<TournamentStatus, number> = { ONGOING: 0, UPCOMING: 1, COMPLETED: 2 };

// Ongoing first, then upcoming by start date, then completed with the most recent first.
function sortTournaments<T extends { status: TournamentStatus; startDate: string; endDate: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    return a.status === 'COMPLETED' ? b.endDate.localeCompare(a.endDate) : a.startDate.localeCompare(b.startDate);
  });
}

// Optionally filtered by status; ongoing first.
export async function listTournaments(filter: { statuses?: TournamentStatus[] } = {}): Promise<TournamentBrief[]> {
  const rows = await db().tournament.findMany({
    where: { standalone: false, ...(filter.statuses ? { status: { in: filter.statuses } } : {}) },
    include: detailInclude,
  });
  return sortTournaments(rows.map(toBrief));
}

// Public lookup by URL slug.
export async function getTournamentBySlug(slug: string): Promise<TournamentDetail | null> {
  const row = await db().tournament.findUnique({ where: { slug }, include: detailInclude });
  return row && !row.standalone ? toDetail(row) : null; // wizard-made matches have no tournament page
}

// Admin lookup by id.
export async function getTournamentById(id: string): Promise<TournamentDetail | null> {
  const row = await db().tournament.findUnique({ where: { id }, include: detailInclude });
  return row ? toDetail(row) : null;
}

// Lookup that throws a 404 when missing.
async function requireDetail(id: string): Promise<TournamentDetail> {
  const detail = await getTournamentById(id);
  if (!detail) throw notFound('Tournament');
  return detail;
}

// Creates a tournament with a collision-free slug.
export async function createTournament(args: Omit<TournamentCreateInput, 'mode'> & { mode?: TournamentMode }): Promise<TournamentDetail> {
  const input = { ...args, mode: args.mode ?? 'VERSUS' };
  if (input.mode !== 'VERSUS' && input.format !== 'BATTLE_ROYALE') throw unprocessable('Squad, duo and solo tournaments use the battle royale format.');
  if (input.mode === 'VERSUS' && input.format === 'BATTLE_ROYALE') throw unprocessable('Choose squad, duo or solo mode for a battle royale tournament.');
  const slug = await uniqueSlug(input.name, async (candidate) => (await db().tournament.count({ where: { slug: candidate } })) > 0);
  const row = await db().tournament.create({
    data: {
      slug,
      name: input.name,
      game: input.game,
      format: input.format,
      startDate: parseDate(input.startDate),
      endDate: parseDate(input.endDate),
      prizePool: input.prizePool ?? null,
      status: input.status,
      rules: input.rules ?? null,
      logoUrl: input.logoUrl ?? null,
      pointsPerWin: input.pointsPerWin,
      mode: input.mode,
      ...(input.mode === 'VERSUS' ? {} : { scoringRules: { create: defaultScoringRules(MODE_LIMITS[input.mode].maxParticipants) } }),
    },
  });
  return requireDetail(row.id);
}

// Transactional update: validates dates and the points lock, and keeps exactly one champion only while completed.
export async function updateTournament(id: string, patch: TournamentUpdateInput): Promise<TournamentDetail> {
  await db().$transaction(async (tx) => {
    const current = await tx.tournament.findUnique({ where: { id } });
    if (!current) throw notFound('Tournament');

    const start = patch.startDate ?? dateOnly(current.startDate);
    const end = patch.endDate ?? dateOnly(current.endDate);
    if (end < start) throw unprocessable('End date must be on or after the start date.');

    if (patch.pointsPerWin !== undefined && patch.pointsPerWin !== current.pointsPerWin) {
      const finished = await tx.match.count({ where: { tournamentId: id, status: 'FINISHED' } });
      if (finished > 0) throw conflict('Points per win cannot change after matches have finished. Edit the standings manually instead.');
    }

    const status = patch.status ?? current.status;
    if (patch.championTeamId) {
      if (status !== 'COMPLETED') throw unprocessable('Set the tournament to Completed before choosing a champion.');
      const registered = await tx.tournamentTeam.count({ where: { tournamentId: id, teamId: patch.championTeamId } });
      if (registered === 0) throw unprocessable('The champion must be a team registered in this tournament.');
    }

    await tx.tournament.update({
      where: { id },
      data: {
        name: patch.name,
        game: patch.game,
        format: patch.format,
        startDate: patch.startDate ? parseDate(patch.startDate) : undefined,
        endDate: patch.endDate ? parseDate(patch.endDate) : undefined,
        prizePool: patch.prizePool,
        status: patch.status,
        rules: patch.rules,
        logoUrl: patch.logoUrl,
        pointsPerWin: patch.pointsPerWin,
      },
    });

    // The champion title only exists while the tournament is completed, and there is only ever one champion.
    if (status !== 'COMPLETED' || patch.championTeamId !== undefined) {
      await tx.standing.updateMany({ where: { tournamentId: id, status: 'CHAMPION' }, data: { status: 'ACTIVE' } });
    }
    if (status === 'COMPLETED' && patch.championTeamId) {
      await tx.standing.update({
        where: { tournamentId_teamId: { tournamentId: id, teamId: patch.championTeamId } },
        data: { status: 'CHAMPION', isEliminated: false },
      });
    }
  });
  await broadcastStandings(id);
  return requireDetail(id);
}

// Deletes a tournament (cascading) unless a head-to-head or battle match is in play.
export async function deleteTournament(id: string): Promise<void> {
  const [versusInPlay, battleInPlay] = await Promise.all([
    db().match.count({ where: { tournamentId: id, status: { in: ['LIVE', 'PAUSED'] } } }),
    db().battleMatch.count({ where: { tournamentId: id, status: { in: ['LIVE', 'PAUSED'] } } }),
  ]);
  if (versusInPlay + battleInPlay > 0) throw conflict('Finish or cancel the live matches before deleting this tournament.');
  const removed = await db().tournament.deleteMany({ where: { id } });
  if (removed.count === 0) throw notFound('Tournament');
}

// Replaces the set of registered teams. New teams get a standings row; removing a team that already has matches is refused.
export async function setTournamentTeams(id: string, teamIds: string[]): Promise<TournamentDetail> {
  await db().$transaction(async (tx) => {
    const tournament = await tx.tournament.findUnique({ where: { id }, select: { id: true } });
    if (!tournament) throw notFound('Tournament');

    const current = await tx.tournamentTeam.findMany({ where: { tournamentId: id }, select: { teamId: true } });
    const currentIds = new Set(current.map((entry) => entry.teamId));
    const wanted = new Set(teamIds);
    const toAdd = teamIds.filter((teamId) => !currentIds.has(teamId));
    const toRemove = [...currentIds].filter((teamId) => !wanted.has(teamId));

    if (toAdd.length > 0) {
      const found = await tx.team.count({ where: { id: { in: toAdd }, status: 'ACTIVE' } });
      if (found !== toAdd.length) throw unprocessable('One or more selected teams do not exist or are archived.');
    }
    if (toRemove.length > 0) {
      const withMatches = await tx.match.count({
        where: { tournamentId: id, OR: [{ teamAId: { in: toRemove } }, { teamBId: { in: toRemove } }] },
      });
      if (withMatches > 0) throw conflict('Some teams you removed already have matches. Delete or cancel those matches first.');
    }

    await tx.tournamentTeam.createMany({ data: toAdd.map((teamId) => ({ tournamentId: id, teamId })) });
    await tx.standing.createMany({ data: toAdd.map((teamId) => ({ tournamentId: id, teamId })) });
    await tx.tournamentTeam.deleteMany({ where: { tournamentId: id, teamId: { in: toRemove } } });
    await tx.standing.deleteMany({ where: { tournamentId: id, teamId: { in: toRemove } } });
  });
  await broadcastStandings(id);
  return requireDetail(id);
}

// Manual override of a standings row. Marking a team eliminated keeps it in the table but moves it below active teams.
export async function updateStanding(tournamentId: string, teamId: string, patch: StandingUpdateInput): Promise<StandingRowDTO[]> {
  const key = { tournamentId_teamId: { tournamentId, teamId } };
  const current = await db().standing.findUnique({ where: key });
  if (!current) throw notFound('Standing');

  let status = current.status;
  let isEliminated = current.isEliminated;
  if (patch.isEliminated === true) {
    if (current.status === 'CHAMPION') throw conflict('Remove the champion title before eliminating this team.');
    status = 'ELIMINATED';
    isEliminated = true;
  } else if (patch.isEliminated === false && current.status === 'ELIMINATED') {
    status = 'ACTIVE';
    isEliminated = false;
  }

  await db().standing.update({
    where: key,
    data: {
      matchesPlayed: patch.matchesPlayed,
      wins: patch.wins,
      losses: patch.losses,
      points: patch.points,
      mapDifference: patch.mapDifference,
      status,
      isEliminated,
    },
  });
  await broadcastStandings(tournamentId);
  return getStandings(tournamentId);
}

const emptyTotals = (): StandingDelta => ({ matchesPlayed: 0, wins: 0, losses: 0, points: 0, mapDifference: 0 });

// Accumulates a delta into a per-team running total.
function addTo(totals: Map<string, StandingDelta>, teamId: string, delta: StandingDelta): void {
  const sum = totals.get(teamId) ?? emptyTotals();
  sum.matchesPlayed += delta.matchesPlayed;
  sum.wins += delta.wins;
  sum.losses += delta.losses;
  sum.points += delta.points;
  sum.mapDifference += delta.mapDifference;
  totals.set(teamId, sum);
}

// Rebuilds every row from finished matches (discarding manual edits); elimination and champion flags are kept.
export async function recalculateStandings(tournamentId: string): Promise<StandingRowDTO[]> {
  await db().$transaction(async (tx) => {
    const tournament = await tx.tournament.findUnique({ where: { id: tournamentId }, select: { pointsPerWin: true } });
    if (!tournament) throw notFound('Tournament');

    const finished = await tx.match.findMany({ where: { tournamentId, status: 'FINISHED' }, include: { maps: true } });
    const totals = new Map<string, StandingDelta>();
    for (const match of finished) {
      const contribution = matchContribution(toRuleState(match), tournament.pointsPerWin);
      addTo(totals, match.teamAId, contribution.a);
      addTo(totals, match.teamBId, contribution.b);
    }

    const rows = await tx.standing.findMany({ where: { tournamentId }, select: { teamId: true } });
    for (const row of rows) {
      const total = totals.get(row.teamId) ?? emptyTotals();
      await tx.standing.update({
        where: { tournamentId_teamId: { tournamentId, teamId: row.teamId } },
        data: {
          matchesPlayed: total.matchesPlayed,
          wins: total.wins,
          losses: total.losses,
          points: total.points,
          mapDifference: total.mapDifference,
        },
      });
    }
  });
  await broadcastStandings(tournamentId);
  return getStandings(tournamentId);
}
