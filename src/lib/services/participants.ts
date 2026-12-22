// Battle-royale rosters (squads, duos, solo players) and the tournament scoring table.
import { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { defaultScoringRules, MODE_LIMITS } from '@/lib/domain/battle-rules';
import { conflict, notFound, unprocessable } from '@/lib/errors';
import { broadcastBattleStandingsFor } from '@/lib/realtime/broadcast';
import type { BattleMode, ParticipantDTO, PublicParticipantDTO, ScoringRuleDTO } from '@/lib/types';
import type { RosterRow } from '@/lib/roster-csv';
import { socialLinksSchema, type ParticipantInput, type ScoringRulesInput } from '@/lib/validation/schemas';

const include = { members: { orderBy: { sortOrder: 'asc' } } } satisfies Prisma.ParticipantInclude;
type Row = Prisma.ParticipantGetPayload<{ include: typeof include }>;

const toParticipantDTO = (row: Row): ParticipantDTO => ({
  id: row.id, type: row.type, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, region: row.region,
  socialLinks: socialLinksSchema.safeParse(row.socialLinks).data ?? {}, status: row.status,
  members: row.members.map((member) => ({ id: member.id, playerName: member.playerName, playerAvatarUrl: member.playerAvatarUrl, role: member.role, status: member.status })),
});

async function battleTournament(tournamentId: string): Promise<{ mode: BattleMode }> {
  const tournament = await db().tournament.findUnique({ where: { id: tournamentId }, select: { mode: true } });
  if (!tournament) throw notFound('Tournament');
  if (tournament.mode === 'VERSUS') throw unprocessable('Participants are only used in squad, duo and solo tournaments.');
  return { mode: tournament.mode };
}

export const defaultRulesFor = (mode: BattleMode): ScoringRuleDTO[] => defaultScoringRules(MODE_LIMITS[mode].maxParticipants);

// Organiser view: includes every player of every team.
export async function listParticipants(tournamentId: string): Promise<ParticipantDTO[]> {
  return (await db().participant.findMany({ where: { tournamentId }, include, orderBy: { sortOrder: 'asc' } })).map(toParticipantDTO);
}

// Spectator view: teams only. Players are not even queried, so they cannot leak through a page, a payload or a serialised prop.
export async function listPublicParticipants(tournamentId: string): Promise<PublicParticipantDTO[]> {
  const rows = await db().participant.findMany({ where: { tournamentId }, include: { _count: { select: { members: true } } }, orderBy: { sortOrder: 'asc' } });
  return rows.map((row) => ({ id: row.id, type: row.type, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, region: row.region, socialLinks: socialLinksSchema.safeParse(row.socialLinks).data ?? {}, status: row.status, memberCount: row._count.members }));
}

// Teams added while the match is still a draft are entered into it straight away (idempotent).
async function syncDraftEntries(tournamentId: string): Promise<void> {
  const drafts = await db().battleMatch.findMany({ where: { tournamentId, status: 'DRAFT' }, select: { id: true } });
  if (drafts.length === 0) return;
  const participants = await db().participant.findMany({ where: { tournamentId, status: { not: 'DISQUALIFIED' } }, select: { id: true } });
  await db().battleEntry.createMany({ data: drafts.flatMap((match) => participants.map((participant) => ({ matchId: match.id, participantId: participant.id }))), skipDuplicates: true });
}

// Unique (tournament, name) violations become a friendly 409.
const duplicateName = (error: unknown): unknown => (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' ? conflict('A participant with this name already exists in this tournament.') : error);

const memberData = (members: NonNullable<ParticipantInput['members']>) => members.map((member, index) => ({ playerName: member.playerName, playerAvatarUrl: member.playerAvatarUrl ?? null, role: member.role ?? null, status: member.status ?? 'ACTIVE', sortOrder: index }));

export async function createParticipant(tournamentId: string, input: ParticipantInput): Promise<ParticipantDTO> {
  const { mode } = await battleTournament(tournamentId);
  const limits = MODE_LIMITS[mode];
  const members = input.members ?? [];
  if (members.length > limits.members) throw unprocessable(limits.members === 0 ? 'Solo participants have no team members.' : `A ${mode.toLowerCase()} can have at most ${limits.members} players.`);
  const count = await db().participant.count({ where: { tournamentId } });
  if (count >= limits.maxParticipants) throw conflict(`This ${mode.toLowerCase()} tournament is full (${limits.maxParticipants} participants).`);
  const row = await db().participant.create({
    data: { tournamentId, type: mode, name: input.name, tag: input.tag ?? null, logoUrl: input.logoUrl ?? null, avatarUrl: input.avatarUrl ?? null, region: input.region ?? null, socialLinks: input.socialLinks ?? {}, sortOrder: count, members: { create: memberData(members) } },
    include,
  }).catch((error: unknown) => {
    throw duplicateName(error);
  });
  await syncDraftEntries(tournamentId);
  await broadcastBattleStandingsFor(tournamentId);
  return toParticipantDTO(row);
}

// Creates many participants from names, skipping duplicates; the whole call fails if the roster would overflow.
export async function bulkCreateParticipants(tournamentId: string, names: string[]): Promise<number> {
  const { mode } = await battleTournament(tournamentId);
  const existing = await db().participant.findMany({ where: { tournamentId }, select: { name: true } });
  const known = new Set(existing.map((participant) => participant.name.toLowerCase()));
  const fresh = [...new Set(names)].filter((name) => !known.has(name.toLowerCase()));
  if (existing.length + fresh.length > MODE_LIMITS[mode].maxParticipants) throw conflict(`A ${mode.toLowerCase()} tournament holds at most ${MODE_LIMITS[mode].maxParticipants} participants.`);
  await db().participant.createMany({ data: fresh.map((name, index) => ({ tournamentId, type: mode, name, sortOrder: existing.length + index })) });
  await syncDraftEntries(tournamentId);
  await broadcastBattleStandingsFor(tournamentId);
  return fresh.length;
}

export async function updateParticipant(tournamentId: string, participantId: string, patch: Partial<ParticipantInput>): Promise<ParticipantDTO> {
  const { mode } = await battleTournament(tournamentId);
  if (patch.members && patch.members.length > MODE_LIMITS[mode].members) throw unprocessable(`A ${mode.toLowerCase()} can have at most ${MODE_LIMITS[mode].members} players.`);
  await db().$transaction(async (tx) => {
    const current = await tx.participant.findFirst({ where: { id: participantId, tournamentId }, select: { id: true } });
    if (!current) throw notFound('Participant');
    await tx.participant.update({ where: { id: participantId }, data: { name: patch.name, tag: patch.tag, logoUrl: patch.logoUrl, avatarUrl: patch.avatarUrl, region: patch.region, socialLinks: patch.socialLinks, status: patch.status } });
    if (patch.members) {
      await tx.participantMember.deleteMany({ where: { participantId } });
      await tx.participantMember.createMany({ data: memberData(patch.members).map((member) => ({ ...member, participantId })) });
    }
  }).catch((error: unknown) => {
    throw duplicateName(error);
  });
  await broadcastBattleStandingsFor(tournamentId);
  return toParticipantDTO(await db().participant.findUniqueOrThrow({ where: { id: participantId }, include }));
}

// Participants that already played (or are playing) stay; entries in upcoming matches are removed with them.
export async function deleteParticipant(tournamentId: string, participantId: string): Promise<void> {
  const played = await db().battleEntry.count({ where: { participantId, match: { status: { notIn: ['DRAFT', 'UPCOMING'] } } } });
  if (played > 0) throw conflict('This participant has matches on record. Disqualify them instead of deleting.');
  if ((await db().participant.deleteMany({ where: { id: participantId, tournamentId } })).count === 0) throw notFound('Participant');
  await broadcastBattleStandingsFor(tournamentId);
}

export async function getScoringRules(tournamentId: string): Promise<ScoringRuleDTO[]> {
  const rows = await db().scoringRule.findMany({ where: { tournamentId }, orderBy: { placement: 'asc' } });
  if (rows.length > 0) return rows.map(({ placement, placementPoints, eliminationPoints, bonusPoints }) => ({ placement, placementPoints, eliminationPoints, bonusPoints }));
  const tournament = await db().tournament.findUnique({ where: { id: tournamentId }, select: { mode: true } });
  if (!tournament) throw notFound('Tournament');
  return tournament.mode === 'VERSUS' ? [] : defaultRulesFor(tournament.mode);
}

// Replaces the table (placements must run 1..N without gaps). Locked once the first match has started.
export async function replaceScoringRules(tournamentId: string, input: ScoringRulesInput): Promise<ScoringRuleDTO[]> {
  await battleTournament(tournamentId);
  const sorted = [...input.rules].sort((a, b) => a.placement - b.placement);
  if (sorted.some((rule, index) => rule.placement !== index + 1)) throw unprocessable('Placements must run from 1 without gaps or duplicates.');
  await db().$transaction(async (tx) => {
    if ((await tx.battleMatch.count({ where: { tournamentId, status: { notIn: ['DRAFT', 'UPCOMING'] } } })) > 0) throw conflict('Scoring cannot change after the first match has started.');
    await tx.scoringRule.deleteMany({ where: { tournamentId } });
    await tx.scoringRule.createMany({ data: sorted.map((rule) => ({ tournamentId, ...rule })) });
  });
  await broadcastBattleStandingsFor(tournamentId);
  return getScoringRules(tournamentId);
}

// Creates participants from parsed CSV rows. Duplicate names are skipped, and the whole import is refused if it would overflow the roster.
export async function importParticipants(tournamentId: string, rows: RosterRow[]): Promise<{ added: number; skipped: string[] }> {
  const { mode } = await battleTournament(tournamentId);
  const limits = MODE_LIMITS[mode];
  const existing = await db().participant.findMany({ where: { tournamentId }, select: { name: true } });
  const known = new Set(existing.map((participant) => participant.name.toLowerCase()));
  const fresh: RosterRow[] = [];
  const skipped: string[] = [];
  for (const row of rows) {
    if (known.has(row.name.toLowerCase())) skipped.push(row.name);
    else {
      known.add(row.name.toLowerCase());
      fresh.push(row);
    }
  }
  if (existing.length + fresh.length > limits.maxParticipants) throw conflict(`A ${mode.toLowerCase()} tournament holds ${limits.maxParticipants} participants and this one has ${existing.length}; the file adds ${fresh.length} new ones.`);
  await db().$transaction(async (tx) => {
    for (const [index, row] of fresh.entries()) {
      await tx.participant.create({ data: { tournamentId, type: mode, name: row.name, tag: row.tag, region: row.region, sortOrder: existing.length + index, members: { create: memberData(row.members.slice(0, limits.members)) } } });
    }
  });
  await syncDraftEntries(tournamentId);
  await broadcastBattleStandingsFor(tournamentId);
  return { added: fresh.length, skipped };
}
