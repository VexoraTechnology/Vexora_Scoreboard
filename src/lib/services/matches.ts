// Write side of the match domain. Every scoring action runs inside one transaction that first locks the match row,
// so two organisers (or a double click) can never interleave updates and the audit log always shows exact old/new values.
import type { Prisma } from '@/generated/prisma/client';
import { db, type Tx } from '@/lib/db';
import {
  MAX_MAPS,
  reduceMatch,
  ruleStateSchema,
  type EventDraft,
  type MatchAction,
  type RuleState,
} from '@/lib/domain/match-rules';
import { standingsDelta } from '@/lib/domain/standings-rules';
import { conflict, notFound, unprocessable } from '@/lib/errors';
import { broadcastMatchChange, broadcastMatchRemoved, broadcastStandings } from '@/lib/realtime/broadcast';
import { getMatchState, matchInclude, toAdminMatch } from '@/lib/services/match-queries';
import { sideOfTeam, teamIdOfSide, toRuleState } from '@/lib/services/rule-state';
import { applyStandingsDelta } from '@/lib/services/standings';
import type { MatchActionInput, MatchCreateInput, MatchUpdateInput } from '@/lib/validation/schemas';
import type { AdminMatchDTO, AuditEventDTO, MatchActionResult, MatchFormat, MatchStatus } from '@/lib/types';

const PRESET_BEST_OF = { BO1: 1, BO3: 3, BO5: 5 } as const;

// Maps a format to its map count; custom formats need an odd number of maps.
function resolveBestOf(format: MatchFormat, custom: number | undefined): number {
  if (format !== 'CUSTOM') return PRESET_BEST_OF[format];
  if (custom === undefined || custom < 1 || custom > MAX_MAPS || custom % 2 === 0) {
    throw unprocessable(`Custom formats need an odd number of maps between 1 and ${MAX_MAPS}.`);
  }
  return custom;
}

const buildMapRows = (bestOf: number, names: ReadonlyArray<string | null> | undefined) =>
  Array.from({ length: bestOf }, (_, index) => ({ mapNumber: index + 1, mapName: names?.[index] ?? null }));

// SELECT ... FOR UPDATE on the match row: serialises concurrent organiser actions so audit values are exact.
async function lockMatch(tx: Tx, matchId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
  if (rows.length === 0) throw notFound('Match');
}

// Both teams must be registered in the match's tournament.
async function assertParticipants(tx: Tx, tournamentId: string, teamIds: string[]): Promise<void> {
  const tournament = await tx.tournament.findUnique({ where: { id: tournamentId }, select: { id: true } });
  if (!tournament) throw notFound('Tournament');
  const registered = await tx.tournamentTeam.count({ where: { tournamentId, teamId: { in: teamIds } } });
  if (registered !== new Set(teamIds).size) {
    throw unprocessable('Both teams must be registered in the selected tournament first.');
  }
}

// Creates a match with one map row per best-of slot, then announces it to viewers.
export async function createMatch(input: MatchCreateInput): Promise<AdminMatchDTO> {
  const bestOf = resolveBestOf(input.format, input.bestOf);
  if (input.mapNames && input.mapNames.length > bestOf) throw unprocessable(`This format only has ${bestOf} map(s).`);

  const created = await db().$transaction(async (tx) => {
    await assertParticipants(tx, input.tournamentId, [input.teamAId, input.teamBId]);
    return tx.match.create({
      data: {
        tournamentId: input.tournamentId,
        teamAId: input.teamAId,
        teamBId: input.teamBId,
        stage: input.stage,
        format: input.format,
        bestOf,
        scheduledAt: new Date(input.scheduledAt),
        streamUrl: input.streamUrl ?? null,
        maps: { create: buildMapRows(bestOf, input.mapNames) },
      },
      include: matchInclude,
    });
  });
  await broadcastMatchChange(created.id);
  return toAdminMatch(created);
}

// Edits a match under the same lock as scoring; structural changes are only allowed before kick-off.
export async function updateMatch(matchId: string, patch: MatchUpdateInput): Promise<AdminMatchDTO> {
  await db().$transaction(async (tx) => {
    await lockMatch(tx, matchId);
    const match = await tx.match.findUniqueOrThrow({ where: { id: matchId }, include: { maps: { orderBy: { mapNumber: 'asc' } } } });

    const teamAId = patch.teamAId ?? match.teamAId;
    const teamBId = patch.teamBId ?? match.teamBId;
    const format = patch.format ?? match.format;
    if (patch.bestOf !== undefined && format !== 'CUSTOM') {
      throw unprocessable('Choose the Custom format to set a custom number of maps.');
    }
    const bestOf = resolveBestOf(format, format === 'CUSTOM' ? (patch.bestOf ?? match.bestOf) : undefined);
    const teamsChanged = teamAId !== match.teamAId || teamBId !== match.teamBId;
    const formatChanged = format !== match.format || bestOf !== match.bestOf;

    if ((teamsChanged || formatChanged) && match.status !== 'UPCOMING') {
      throw conflict('Teams and format can only be changed before the match starts.');
    }
    if (teamAId === teamBId) throw unprocessable('Choose two different teams.');
    if (teamsChanged) await assertParticipants(tx, match.tournamentId, [teamAId, teamBId]);
    if (patch.mapNames && patch.mapNames.length > bestOf) throw unprocessable(`This format only has ${bestOf} map(s).`);

    const existingNames = match.maps.map((map) => map.mapName);
    if (formatChanged) {
      await tx.matchMap.deleteMany({ where: { matchId } });
      await tx.matchMap.createMany({ data: buildMapRows(bestOf, patch.mapNames ?? existingNames).map((row) => ({ ...row, matchId })) });
    } else if (patch.mapNames) {
      for (const map of match.maps) {
        await tx.matchMap.update({ where: { id: map.id }, data: { mapName: patch.mapNames[map.mapNumber - 1] ?? null } });
      }
    }

    await tx.match.update({
      where: { id: matchId },
      data: {
        teamAId,
        teamBId,
        format,
        bestOf,
        stage: patch.stage ?? match.stage,
        scheduledAt: patch.scheduledAt ? new Date(patch.scheduledAt) : match.scheduledAt,
        streamUrl: patch.streamUrl === undefined ? match.streamUrl : patch.streamUrl,
        version: { increment: 1 },
      },
    });
  });
  await broadcastMatchChange(matchId);
  const row = await db().match.findUniqueOrThrow({ where: { id: matchId }, include: matchInclude });
  return toAdminMatch(row);
}

// Atomic conditional delete: only upcoming or cancelled matches go.
export async function deleteMatch(matchId: string): Promise<void> {
  const match = await db().match.findUnique({ where: { id: matchId }, select: { tournamentId: true } });
  if (!match) throw notFound('Match');
  const removed = await db().match.deleteMany({ where: { id: matchId, status: { in: ['UPCOMING', 'CANCELLED'] } } });
  if (removed.count === 0) throw conflict('Only upcoming or cancelled matches can be deleted. Cancel the match first.');
  broadcastMatchRemoved(matchId, match.tournamentId);
}

// Admin match list with optional filters, newest schedule first.
export async function listAdminMatches(filter: { status?: MatchStatus; tournamentId?: string } = {}): Promise<AdminMatchDTO[]> {
  const rows = await db().match.findMany({
    where: { status: filter.status, tournamentId: filter.tournamentId },
    orderBy: { scheduledAt: 'desc' },
    take: 300,
    include: matchInclude,
  });
  return rows.map(toAdminMatch);
}

// One match with the raw fields the edit form needs.
export async function getAdminMatch(matchId: string): Promise<AdminMatchDTO | null> {
  const row = await db().match.findUnique({ where: { id: matchId }, include: matchInclude });
  return row ? toAdminMatch(row) : null;
}

// Full audit history including undone and undo entries, newest first.
export async function listAuditEvents(matchId: string, take = 100): Promise<AuditEventDTO[]> {
  const events = await db().scoreEvent.findMany({
    where: { matchId },
    orderBy: { id: 'desc' },
    take,
    include: {
      createdBy: { select: { name: true } },
      team: { select: { name: true } },
      map: { select: { mapNumber: true } },
      match: { select: { teamAId: true, teamBId: true } },
    },
  });
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    side: sideOfTeam(event.teamId, event.match),
    mapNumber: event.map?.mapNumber ?? null,
    teamName: event.team?.name ?? null,
    oldScore: event.oldScore,
    newScore: event.newScore,
    createdAt: event.createdAt.toISOString(),
    undoneAt: event.undoneAt ? event.undoneAt.toISOString() : null,
    createdBy: event.createdBy.name,
  }));
}

type LockedMatch = Prisma.MatchGetPayload<{ include: { maps: true; tournament: { select: { pointsPerWin: true } } } }>;

const sameMap = (a: RuleState['maps'][number], b: RuleState['maps'][number]): boolean =>
  a.status === b.status && a.scoreA === b.scoreA && a.scoreB === b.scoreB && a.winner === b.winner;

// Writes only what changed: map rows that differ, then the match row (always, to bump the version viewers use to order updates).
async function persistState(tx: Tx, match: LockedMatch, before: RuleState, after: RuleState): Promise<void> {
  const knownMaps = new Set(match.maps.map((map) => map.id));
  if (after.bestOf !== match.bestOf || after.maps.some((map) => !knownMaps.has(map.id)) || after.maps.length !== match.maps.length) {
    throw conflict('The match setup changed after that action, so it can no longer be undone.');
  }
  for (const map of after.maps) {
    const previous = before.maps.find((candidate) => candidate.id === map.id);
    if (previous && sameMap(previous, map)) continue;
    await tx.matchMap.update({
      where: { id: map.id },
      data: { status: map.status, teamAScore: map.scoreA, teamBScore: map.scoreB, winnerTeamId: teamIdOfSide(map.winner, match) },
    });
  }
  await tx.match.update({
    where: { id: match.id },
    data: {
      status: after.status,
      winnerTeamId: teamIdOfSide(after.winner, match),
      startedAt: after.startedAt ? new Date(after.startedAt) : null,
      finishedAt: after.finishedAt ? new Date(after.finishedAt) : null,
      version: { increment: 1 },
    },
  });
}

interface ActionOutcome {
  tournamentId: string;
  standingsChanged: boolean;
}

// The single entry point for organiser scoring actions, including UNDO (which restores the snapshot stored with the last event).
export async function performMatchAction(matchId: string, action: MatchActionInput, userId: string): Promise<MatchActionResult> {
  const now = new Date();

  const outcome = await db().$transaction(
    async (tx): Promise<ActionOutcome> => {
      await lockMatch(tx, matchId);
      const match = await tx.match.findUniqueOrThrow({
        where: { id: matchId },
        include: { maps: true, tournament: { select: { pointsPerWin: true } } },
      });
      const before = toRuleState(match);

      let after: RuleState;
      let draft: EventDraft | null = null;
      let undone: Prisma.ScoreEventGetPayload<Record<string, never>> | null = null;

      if (action.type === 'UNDO') {
        undone = await tx.scoreEvent.findFirst({ where: { matchId, undoneAt: null, action: { not: 'UNDO' } }, orderBy: { id: 'desc' } });
        if (!undone) throw conflict('There is nothing to undo.');
        const snapshot = ruleStateSchema.safeParse((undone.metadata as { before?: unknown } | null)?.before);
        if (!snapshot.success) throw conflict('That action cannot be undone automatically. Use the score correction tools instead.');
        after = snapshot.data;
      } else {
        ({ next: after, event: draft } = reduceMatch(before, action as MatchAction, now));
      }

      await persistState(tx, match, before, after);

      const delta = standingsDelta(before, after, match.tournament.pointsPerWin);
      if (delta) {
        await applyStandingsDelta(tx, match.tournamentId, match.teamAId, delta.a);
        await applyStandingsDelta(tx, match.tournamentId, match.teamBId, delta.b);
      }
      if (action.type === 'START_MATCH') {
        await tx.tournament.updateMany({ where: { id: match.tournamentId, status: 'UPCOMING' }, data: { status: 'ONGOING' } });
      }

      if (undone) {
        await tx.scoreEvent.update({ where: { id: undone.id }, data: { undoneAt: now } });
        await tx.scoreEvent.create({
          data: {
            matchId,
            mapId: undone.mapId,
            teamId: undone.teamId,
            action: 'UNDO',
            oldScore: undone.newScore,
            newScore: undone.oldScore,
            createdById: userId,
            metadata: { undoneEventId: undone.id },
          },
        });
      } else if (draft) {
        await tx.scoreEvent.create({
          data: {
            matchId,
            mapId: draft.mapNumber === null ? null : (after.maps.find((map) => map.number === draft.mapNumber)?.id ?? null),
            teamId: teamIdOfSide(draft.side, match),
            action: draft.action,
            oldScore: draft.oldScore,
            newScore: draft.newScore,
            createdById: userId,
            metadata: { before },
          },
        });
      }
      return { tournamentId: match.tournamentId, standingsChanged: delta !== null };
    },
    { timeout: 15_000, maxWait: 10_000 },
  );

  await broadcastMatchChange(matchId);
  if (outcome.standingsChanged) await broadcastStandings(outcome.tournamentId);

  const [state, audit] = await Promise.all([getMatchState(matchId), listAuditEvents(matchId)]);
  if (!state) throw notFound('Match');
  return { state, audit };
}
