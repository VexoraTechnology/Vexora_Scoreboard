// Read side of battle-royale matches: rows to the public leaderboard state, summaries, timeline and tournament board.
// Totals, ranks and placements are derived on every read from the match entries and the scoring table.
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { db, type Tx } from '@/lib/db';
import { buildTournamentBoard } from '@/lib/domain/battle-board';
import { defaultScoringRules, indexRules, MODE_LIMITS, rankBattle, type BattleState, type EntryState, type RankedEntry, type RuleIndex } from '@/lib/domain/battle-rules';
import { parseStreamUrl } from '@/lib/stream';
import type { BattleChange, BattleMode, BattleRow, BattleStandingsPayload, BattleSummary, BattleTimelineEvent, PublicBattleState } from '@/lib/types';

type Client = ReturnType<typeof db> | Tx;
const BATTLE_TIMELINE_LIMIT = 40;

export const battleInclude = {
  tournament: { select: { id: true, slug: true, name: true, game: true, logoUrl: true, standalone: true } },
  entries: { include: { participant: { include: { members: { select: { id: true } } } } } },
} satisfies Prisma.BattleMatchInclude;
export type BattleMatchRow = Prisma.BattleMatchGetPayload<{ include: typeof battleInclude }>;

const ranksSchema = z.record(z.string(), z.number().int()).catch({});
const metaSchema = z.object({ rankFrom: z.number().nullable().optional(), rankTo: z.number().nullable().optional() });

export async function rulesFor(client: Client, tournamentId: string): Promise<RuleIndex> {
  const rows = await client.scoringRule.findMany({ where: { tournamentId } });
  return indexRules(rows.length > 0 ? rows : defaultScoringRules(MODE_LIMITS.SOLO.maxParticipants));
}

const toEntryState = (entry: BattleMatchRow['entries'][number]): EntryState => ({
  id: entry.id, participantId: entry.participantId, status: entry.status, kills: entry.kills, manualBonus: entry.manualBonus, penaltyPoints: entry.penaltyPoints, penaltyReason: entry.penaltyReason, eliminationSeq: entry.eliminationSeq, placementOverride: entry.placementOverride, finalPlacement: entry.finalPlacement,
});

export const toBattleState = (row: BattleMatchRow): BattleState => ({
  status: row.status,
  nextEliminationSeq: row.nextEliminationSeq,
  startedAt: row.startedAt?.toISOString() ?? null,
  endedAt: row.endedAt?.toISOString() ?? null,
  previousRanks: ranksSchema.parse(row.previousRanks),
  entries: row.entries.map(toEntryState),
});

const countAlive = (ranked: readonly RankedEntry[]): number => ranked.filter((entry) => entry.status === 'ALIVE' || entry.status === 'WINNER').length;

function toRows(row: BattleMatchRow, ranked: readonly RankedEntry[], previous: Record<string, number>): BattleRow[] {
  const byEntry = new Map(row.entries.map((entry) => [entry.id, entry.participant]));
  return ranked.map((item) => {
    const participant = byEntry.get(item.entry.id)!;
    const previousRank = previous[item.entry.id] ?? item.rank;
    return {
      entryId: item.entry.id, participantId: participant.id, participantType: participant.type, name: participant.name, tag: participant.tag, logoUrl: participant.logoUrl, avatarUrl: participant.avatarUrl, region: participant.region,
      rank: item.rank, previousRank, movement: previousRank - item.rank, placement: item.placement, kills: item.entry.kills,
      placementPoints: item.points.placementPoints, killPoints: item.points.killPoints, bonusPoints: item.points.bonusPoints, penaltyPoints: item.points.penaltyPoints, totalPoints: item.points.total, status: item.status, memberCount: participant.members.length,
    };
  });
}

async function getTimeline(client: Client, matchId: string, take = BATTLE_TIMELINE_LIMIT): Promise<BattleTimelineEvent[]> {
  const events = await client.battleEvent.findMany({
    where: { matchId, undoneAt: null, action: { not: 'UNDO' } },
    orderBy: { id: 'desc' },
    take,
    select: { id: true, action: true, participantId: true, oldValue: true, newValue: true, pointsChange: true, createdAt: true, metadata: true, participant: { select: { name: true } } },
  });
  return events.map((event) => {
    const meta = metaSchema.safeParse(event.metadata);
    return { id: event.id, action: event.action, participantId: event.participantId, name: event.participant?.name ?? null, oldValue: event.oldValue, newValue: event.newValue, pointsChange: event.pointsChange, rankFrom: meta.success ? (meta.data.rankFrom ?? null) : null, rankTo: meta.success ? (meta.data.rankTo ?? null) : null, createdAt: event.createdAt.toISOString() };
  });
}

function buildPublicState(row: BattleMatchRow, rules: RuleIndex, timeline: BattleTimelineEvent[], change: BattleChange | null = null): PublicBattleState {
  const state = toBattleState(row);
  const ranked = rankBattle(state, rules, row.tournament.standalone);
  const { id, slug, name, game, logoUrl } = row.tournament;
  return {
    kind: 'BATTLE', id: row.id, version: row.version, status: row.status, mode: row.mode as BattleMode, matchNumber: row.matchNumber, mapName: row.mapName, title: row.title, modeLabel: row.modeLabel, standalone: row.tournament.standalone,
    scheduledAt: row.scheduledAt.toISOString(), startedAt: state.startedAt, finishedAt: state.endedAt, tournament: { id, slug, name, game, logoUrl },
    participantCount: ranked.filter((item) => item.status !== 'DISQUALIFIED').length, aliveCount: countAlive(ranked),
    rows: toRows(row, ranked, state.previousRanks), timeline, change, stream: row.streamUrl ? parseStreamUrl(row.streamUrl) : null, updatedAt: row.updatedAt.toISOString(),
  };
}

// Spectators never see drafts: a draft match answers as if it did not exist.
export async function getPublicBattleState(matchId: string): Promise<PublicBattleState | null> {
  const state = await getBattleState(matchId);
  return state && state.status !== 'DRAFT' ? state : null;
}

export async function getBattleState(matchId: string): Promise<PublicBattleState | null> {
  const row = await db().battleMatch.findUnique({ where: { id: matchId }, include: battleInclude });
  if (!row) return null;
  const [rules, timeline] = await Promise.all([rulesFor(db(), row.tournamentId), getTimeline(db(), matchId)]);
  return buildPublicState(row, rules, timeline);
}

export const toBattleSummaryFromState = (state: PublicBattleState): BattleSummary => ({
  kind: 'BATTLE', id: state.id, version: state.version, status: state.status, mode: state.mode, matchNumber: state.matchNumber, mapName: state.mapName, title: state.title, modeLabel: state.modeLabel, standalone: state.standalone, game: state.tournament.game, scheduledAt: state.scheduledAt, startedAt: state.startedAt, finishedAt: state.finishedAt,
  tournament: { id: state.tournament.id, slug: state.tournament.slug, name: state.tournament.name }, participantCount: state.participantCount, aliveCount: state.aliveCount,
  leaders: state.rows.slice(0, 3).map((row) => ({ participantId: row.participantId, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, totalPoints: row.totalPoints, kills: row.kills, status: row.status })),
});

// Summaries for feeds; scoring tables are loaded once per tournament.
async function listBattleSummaries(args: { where?: Prisma.BattleMatchWhereInput; orderBy: Prisma.BattleMatchOrderByWithRelationInput; take: number }): Promise<BattleSummary[]> {
  const rows = await db().battleMatch.findMany({ where: args.where, orderBy: args.orderBy, take: args.take, include: battleInclude });
  const tables = new Map<string, RuleIndex>();
  for (const id of new Set(rows.map((row) => row.tournamentId))) tables.set(id, await rulesFor(db(), id));
  return rows.map((row) => toBattleSummaryFromState(buildPublicState(row, tables.get(row.tournamentId)!, [])));
}

export async function getBattleLiveFeed(): Promise<BattleSummary[]> {
  const [live, upcoming, recent] = await Promise.all([
    listBattleSummaries({ where: { status: { in: ['LIVE', 'PAUSED'] } }, orderBy: { scheduledAt: 'asc' }, take: 24 }),
    listBattleSummaries({ where: { status: 'UPCOMING' }, orderBy: { scheduledAt: 'asc' }, take: 12 }),
    listBattleSummaries({ where: { status: 'FINISHED' }, orderBy: { endedAt: 'desc' }, take: 8 }),
  ]);
  return [...live, ...upcoming, ...recent];
}
export const getBattleTournamentFeed = (tournamentId: string): Promise<BattleSummary[]> => listBattleSummaries({ where: { tournamentId, status: { not: 'DRAFT' } }, orderBy: { matchNumber: 'asc' }, take: 300 });
export const getBattleScheduleFeed = (): Promise<BattleSummary[]> => listBattleSummaries({ where: { status: { in: ['LIVE', 'PAUSED', 'UPCOMING'] } }, orderBy: { scheduledAt: 'asc' }, take: 200 });

// Overall leaderboard of a squad/duo/solo tournament; null for head-to-head tournaments.
export async function getBattleStandings(tournamentId: string): Promise<BattleStandingsPayload | null> {
  const tournament = await db().tournament.findUnique({ where: { id: tournamentId }, select: { mode: true, status: true, standalone: true } });
  if (!tournament || tournament.mode === 'VERSUS') return null;
  // A standalone match that is still a draft has no public leaderboard.
  if (tournament.standalone && (await db().battleMatch.count({ where: { tournamentId, status: { not: 'DRAFT' } } })) === 0) return null;
  const [participants, matches, rules] = await Promise.all([
    db().participant.findMany({ where: { tournamentId }, orderBy: { sortOrder: 'asc' } }),
    db().battleMatch.findMany({ where: { tournamentId, status: { in: ['FINISHED', 'LIVE', 'PAUSED'] } }, include: battleInclude, orderBy: { matchNumber: 'asc' } }),
    rulesFor(db(), tournamentId),
  ]);
  const board = buildTournamentBoard({
    participants: participants.map((participant) => ({ id: participant.id, type: participant.type, name: participant.name, tag: participant.tag, logoUrl: participant.logoUrl, avatarUrl: participant.avatarUrl, region: participant.region, status: participant.status })),
    matches: matches.map((match) => ({ matchNumber: match.matchNumber, status: match.status, state: toBattleState(match) })),
    rules,
    tournamentStatus: tournament.status,
  });
  const live = matches.find((match) => match.status === 'LIVE' || match.status === 'PAUSED');
  return { tournamentId, mode: tournament.mode as BattleMode, liveMatchId: live?.id ?? null, rows: board.rows };
}
