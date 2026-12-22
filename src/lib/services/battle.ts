// Battle-royale write side. Every change runs in one transaction that locks the match row (SELECT ... FOR UPDATE), applies the pure
// rules engine, stores the new entry state plus an audit event with an undo snapshot, and bumps the version.
// After commit, the new state is broadcast to everyone watching.
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { db, type Tx } from '@/lib/db';
import { defaultScoringRules, entryStateSchema, MODE_LIMITS, rankBattle, rankMap, reduceBattle, type BattleState, type EntryState } from '@/lib/domain/battle-rules';
import { conflict, notFound, unprocessable } from '@/lib/errors';
import { uniqueSlug } from '@/lib/slug';
import { broadcastBattleChange, broadcastBattleRemoved } from '@/lib/realtime/broadcast';
import { battleInclude, getBattleState, rulesFor, toBattleState, type BattleMatchRow } from '@/lib/services/battle-queries';
import type { AdminBattleMatchDTO, BattleActionResult, BattleAuditEvent, BattleChange, BattleMode, MatchStatus, MemberStatDTO } from '@/lib/types';
import type { BattleActionInput, BattleMatchCreateInput, BattleMatchUpdateInput, StandaloneMatchCreateInput } from '@/lib/validation/schemas';

const snapshotSchema = z.object({
  match: z.object({ status: z.enum(['DRAFT', 'UPCOMING', 'LIVE', 'PAUSED', 'FINISHED', 'CANCELLED']), nextEliminationSeq: z.number().int().min(1), startedAt: z.string().nullable(), endedAt: z.string().nullable(), previousRanks: z.record(z.string(), z.number().int()) }),
  entries: z.array(entryStateSchema),
});
type Snapshot = z.infer<typeof snapshotSchema>;
const toDate = (value: string | null): Date | null => (value ? new Date(value) : null);
const alive = (state: BattleState): number => state.entries.filter((entry) => entry.status === 'ALIVE').length;

function toAdminDTO(row: BattleMatchRow): AdminBattleMatchDTO {
  return { id: row.id, tournamentId: row.tournamentId, tournamentName: row.tournament.name, mode: row.mode as BattleMode, matchNumber: row.matchNumber, mapName: row.mapName, title: row.title, modeLabel: row.modeLabel, game: row.tournament.game, standalone: row.tournament.standalone, status: row.status, scheduledAt: row.scheduledAt.toISOString(), streamUrl: row.streamUrl, participantCount: row.entries.filter((entry) => entry.status !== 'DISQUALIFIED').length, aliveCount: alive(toBattleState(row)) };
}

export async function getAdminBattleMatch(id: string): Promise<AdminBattleMatchDTO | null> {
  const row = await db().battleMatch.findUnique({ where: { id }, include: battleInclude });
  return row ? toAdminDTO(row) : null;
}

export async function listAdminBattleMatches(filter: { status?: MatchStatus; tournamentId?: string } = {}): Promise<AdminBattleMatchDTO[]> {
  const rows = await db().battleMatch.findMany({ where: { status: filter.status, tournamentId: filter.tournamentId }, include: battleInclude, orderBy: { scheduledAt: 'desc' }, take: 200 });
  return rows.map(toAdminDTO);
}

// Next match number of the tournament, with every active participant entered. The tournament row lock serialises numbering.
export async function createBattleMatch(input: BattleMatchCreateInput): Promise<AdminBattleMatchDTO> {
  const id = await db().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ mode: string }>>`SELECT mode::text AS mode FROM tournaments WHERE id = ${input.tournamentId} FOR UPDATE`;
    if (locked.length === 0) throw notFound('Tournament');
    if (locked[0]!.mode === 'VERSUS') throw unprocessable('Battle matches belong to squad, duo or solo tournaments.');
    const last = await tx.battleMatch.aggregate({ where: { tournamentId: input.tournamentId }, _max: { matchNumber: true } });
    const match = await tx.battleMatch.create({ data: { tournamentId: input.tournamentId, mode: locked[0]!.mode as BattleMode, matchNumber: (last._max.matchNumber ?? 0) + 1, mapName: input.mapName ?? null, scheduledAt: new Date(input.scheduledAt), streamUrl: input.streamUrl ?? null } });
    const participants = await tx.participant.findMany({ where: { tournamentId: input.tournamentId, status: { not: 'DISQUALIFIED' } }, select: { id: true } });
    await tx.battleEntry.createMany({ data: participants.map((participant) => ({ matchId: match.id, participantId: participant.id })) });
    return match.id;
  });
  await broadcastBattleChange(id);
  return (await getAdminBattleMatch(id))!;
}

// Creates the draft behind the two-step "new match" wizard: a hidden container tournament (so scoring, rosters and
// real-time reuse the tournament engine) plus one DRAFT match. Drafts are invisible to the public until published.
export async function createStandaloneMatch(input: StandaloneMatchCreateInput): Promise<AdminBattleMatchDTO> {
  const slug = await uniqueSlug(input.title, async (candidate) => (await db().tournament.count({ where: { slug: candidate } })) > 0);
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const id = await db().$transaction(async (tx) => {
    const tournament = await tx.tournament.create({
      data: { slug, name: input.title, game: input.gameName, format: 'BATTLE_ROYALE', mode: input.mode, standalone: true, status: 'ONGOING', startDate: today, endDate: today, scoringRules: { create: defaultScoringRules(MODE_LIMITS[input.mode].maxParticipants) } },
    });
    const match = await tx.battleMatch.create({ data: { tournamentId: tournament.id, mode: input.mode, matchNumber: 1, title: input.title, modeLabel: input.modeLabel ?? null, status: 'DRAFT', scheduledAt: now } });
    return match.id;
  });
  return (await getAdminBattleMatch(id))!;
}

export async function updateBattleMatch(id: string, patch: BattleMatchUpdateInput): Promise<AdminBattleMatchDTO> {
  await db().$transaction(async (tx) => {
    const match = await tx.battleMatch.findUnique({ where: { id }, include: { tournament: { select: { standalone: true } } } });
    if (!match) throw notFound('Match');
    const standaloneOnly = patch.title !== undefined || patch.gameName !== undefined || patch.mode !== undefined || patch.modeLabel !== undefined;
    if (standaloneOnly && !match.tournament.standalone) throw unprocessable('The name, game and mode can only be changed on matches created with the new-match wizard.');
    if (patch.mode !== undefined && patch.mode !== match.mode) {
      if (match.status !== 'DRAFT') throw conflict('The mode can only be changed while the match is a draft.');
      if ((await tx.participant.count({ where: { tournamentId: match.tournamentId } })) > 0) throw conflict('Remove all teams before changing the mode.');
      await tx.tournament.update({ where: { id: match.tournamentId }, data: { mode: patch.mode } });
      await tx.scoringRule.deleteMany({ where: { tournamentId: match.tournamentId } });
      await tx.scoringRule.createMany({ data: defaultScoringRules(MODE_LIMITS[patch.mode].maxParticipants).map((rule) => ({ tournamentId: match.tournamentId, ...rule })) });
    }
    if (patch.title !== undefined || patch.gameName !== undefined) await tx.tournament.update({ where: { id: match.tournamentId }, data: { name: patch.title, game: patch.gameName } });
    await tx.battleMatch.update({ where: { id }, data: { mapName: patch.mapName, scheduledAt: patch.scheduledAt ? new Date(patch.scheduledAt) : undefined, streamUrl: patch.streamUrl, title: patch.title, modeLabel: patch.modeLabel, mode: patch.mode, version: { increment: 1 } } });
  });
  await broadcastBattleChange(id);
  return (await getAdminBattleMatch(id))!;
}

// Tournament matches can be deleted while idle; standalone matches also once finished (the hidden container goes with them).
export async function deleteBattleMatch(id: string): Promise<void> {
  const match = await db().battleMatch.findUnique({ where: { id }, select: { status: true, tournamentId: true, tournament: { select: { standalone: true } } } });
  if (!match) throw notFound('Match');
  const standalone = match.tournament.standalone;
  const deletable: MatchStatus[] = standalone ? ['DRAFT', 'UPCOMING', 'CANCELLED', 'FINISHED'] : ['DRAFT', 'UPCOMING', 'CANCELLED'];
  if (!deletable.includes(match.status)) throw conflict(standalone ? 'End or cancel the match before deleting it.' : 'Only upcoming or cancelled matches can be deleted.');
  if (standalone) await db().tournament.delete({ where: { id: match.tournamentId } });
  else await db().battleMatch.delete({ where: { id } });
  await broadcastBattleRemoved(id, match.tournamentId);
}

export async function listBattleAudit(matchId: string, limit = 50): Promise<BattleAuditEvent[]> {
  const events = await db().battleEvent.findMany({ where: { matchId }, orderBy: { id: 'desc' }, take: limit, include: { participant: { select: { name: true } }, createdBy: { select: { name: true } } } });
  return events.map((event) => ({ id: event.id, action: event.action, participantName: event.participant?.name ?? null, oldValue: event.oldValue, newValue: event.newValue, pointsChange: event.pointsChange, reason: (event.metadata as { reason?: string | null } | null)?.reason ?? null, createdAt: event.createdAt.toISOString(), undoneAt: event.undoneAt?.toISOString() ?? null, createdBy: event.createdBy.name }));
}

// Entries for participants that joined after the match was created (only while it is still upcoming).
async function syncRoster(tx: Tx, row: BattleMatchRow): Promise<void> {
  const known = new Set(row.entries.map((entry) => entry.participantId));
  const missing = await tx.participant.findMany({ where: { tournamentId: row.tournamentId, status: { not: 'DISQUALIFIED' }, id: { notIn: [...known] } }, select: { id: true } });
  if (missing.length > 0) await tx.battleEntry.createMany({ data: missing.map((participant) => ({ matchId: row.id, participantId: participant.id })) });
}

const entryData = (entry: EntryState): Prisma.BattleEntryUncheckedUpdateInput => ({ status: entry.status, kills: entry.kills, manualBonus: entry.manualBonus, penaltyPoints: entry.penaltyPoints, penaltyReason: entry.penaltyReason, eliminationSeq: entry.eliminationSeq, placementOverride: entry.placementOverride, finalPlacement: entry.finalPlacement });
const sameEntry = (a: EntryState, b: EntryState): boolean => JSON.stringify(a) === JSON.stringify(b);

// Applies one organiser action atomically and returns the fresh leaderboard plus audit trail.
export async function performBattleAction(matchId: string, action: BattleActionInput, userId: string): Promise<BattleActionResult> {
  const change = await db().$transaction(async (tx): Promise<BattleChange | null> => {
    if ((await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM battle_matches WHERE id = ${matchId} FOR UPDATE`).length === 0) throw notFound('Match');
    let row = await tx.battleMatch.findUniqueOrThrow({ where: { id: matchId }, include: battleInclude });
    if (action.type === 'START' || action.type === 'PUBLISH') {
      await syncRoster(tx, row);
      row = await tx.battleMatch.findUniqueOrThrow({ where: { id: matchId }, include: battleInclude });
    }
    const rules = await rulesFor(tx, row.tournamentId);
    const before = toBattleState(row);
    const byPoints = row.tournament.standalone;
    const now = new Date();

    if (action.type === 'UNDO') {
      const last = await tx.battleEvent.findFirst({ where: { matchId, undoneAt: null, action: { not: 'UNDO' } }, orderBy: { id: 'desc' } });
      if (!last) throw conflict('There is nothing to undo.');
      const snapshot = snapshotSchema.parse((last.metadata as { before?: unknown } | null)?.before);
      await tx.battleMatch.update({ where: { id: matchId }, data: { status: snapshot.match.status, nextEliminationSeq: snapshot.match.nextEliminationSeq, startedAt: toDate(snapshot.match.startedAt), endedAt: toDate(snapshot.match.endedAt), previousRanks: snapshot.match.previousRanks, version: { increment: 1 } } });
      for (const entry of snapshot.entries) await tx.battleEntry.update({ where: { id: entry.id }, data: entryData(entry) });
      await tx.battleEvent.update({ where: { id: last.id }, data: { undoneAt: now } });
      await tx.battleEvent.create({ data: { matchId, participantId: last.participantId, action: 'UNDO', createdById: userId } });
      return null;
    }

    const { next, event } = reduceBattle(before, action, now, rules, byPoints);
    const ranksBefore = rankMap(rankBattle(before, rules, byPoints));
    const rankedAfter = rankBattle(next, rules, byPoints);
    const changed = next.entries.filter((entry) => !sameEntry(entry, before.entries.find((candidate) => candidate.id === entry.id)!));
    const snapshot: Snapshot = {
      match: { status: before.status, nextEliminationSeq: before.nextEliminationSeq, startedAt: before.startedAt, endedAt: before.endedAt, previousRanks: before.previousRanks },
      entries: changed.map((entry) => before.entries.find((candidate) => candidate.id === entry.id)!),
    };
    for (const entry of changed) await tx.battleEntry.update({ where: { id: entry.id }, data: entryData(entry) });
    await tx.battleMatch.update({ where: { id: matchId }, data: { status: next.status, nextEliminationSeq: next.nextEliminationSeq, startedAt: toDate(next.startedAt), endedAt: toDate(next.endedAt), previousRanks: ranksBefore, version: { increment: 1 } } });

    const pointsOf = (state: BattleState, entryId: string | null): number | null => (entryId ? (rankBattle(state, rules, byPoints).find((item) => item.entry.id === entryId)?.points.total ?? null) : null);
    const entry = event.entryId ? row.entries.find((candidate) => candidate.id === event.entryId) : undefined;
    const pointsBefore = pointsOf(before, event.entryId);
    const pointsAfter = pointsOf(next, event.entryId);
    const rankAfter = rankedAfter.find((item) => item.entry.id === event.entryId);
    await tx.battleEvent.create({
      data: { matchId, participantId: entry?.participantId ?? null, action: event.action, oldValue: event.oldValue, newValue: event.action === 'ELIMINATE' ? (rankAfter?.placement ?? null) : event.newValue, pointsChange: pointsBefore !== null && pointsAfter !== null ? pointsAfter - pointsBefore : null, createdById: userId, metadata: { before: snapshot, ...(event.reason !== undefined ? { reason: event.reason } : {}), rankFrom: event.entryId ? (ranksBefore[event.entryId] ?? null) : null, rankTo: rankAfter?.rank ?? null } },
    });
    if (!entry || !rankAfter) return null;
    return { tournamentId: row.tournamentId, matchId, participantId: entry.participantId, participantType: entry.participant.type, placement: rankAfter.placement, kills: rankAfter.entry.kills, totalPoints: rankAfter.points.total, status: rankAfter.status, rank: rankAfter.rank };
  });

  await broadcastBattleChange(matchId, change);
  const [state, audit] = await Promise.all([getBattleState(matchId), listBattleAudit(matchId, 30)]);
  return { state: { ...state!, change }, audit };
}

// Optional per-player stats (eliminations, damage, survival time) for a match.
export async function updateMemberStats(matchId: string, memberId: string, input: { kills?: number; damage?: number; survivalSeconds?: number; status?: 'ACTIVE' | 'ELIMINATED' | 'DISQUALIFIED' }): Promise<void> {
  const member = await db().participantMember.findUnique({ where: { id: memberId }, select: { participantId: true } });
  const entry = member ? await db().battleEntry.findUnique({ where: { matchId_participantId: { matchId, participantId: member.participantId } }, select: { id: true } }) : null;
  if (!member || !entry) throw notFound('Player in this match');
  await db().battleMemberStat.upsert({ where: { entryId_memberId: { entryId: entry.id, memberId } }, create: { entryId: entry.id, memberId, ...input }, update: input });
}

// Every player of the match with their optional stats (zeros until the organiser records something).
export async function listMemberStats(matchId: string): Promise<MemberStatDTO[]> {
  const entries = await db().battleEntry.findMany({ where: { matchId }, include: { stats: true, participant: { include: { members: { orderBy: { sortOrder: 'asc' } } } } } });
  return entries.flatMap((entry) =>
    entry.participant.members.map((member) => {
      const stat = entry.stats.find((candidate) => candidate.memberId === member.id);
      return { participantId: entry.participantId, memberId: member.id, playerName: member.playerName, role: member.role, kills: stat?.kills ?? 0, damage: stat?.damage ?? 0, survivalSeconds: stat?.survivalSeconds ?? 0, status: stat?.status ?? 'ACTIVE' };
    }),
  );
}
