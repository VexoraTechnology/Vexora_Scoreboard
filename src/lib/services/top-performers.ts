// Top Scores: players the organiser chooses to feature. Only visible rows ever reach the public page.
import { db } from '@/lib/db';
import { notFound, unprocessable } from '@/lib/errors';
import type { TopPerformerDTO } from '@/lib/types';
import type { TopPerformerInput } from '@/lib/validation/schemas';

type Row = Awaited<ReturnType<ReturnType<typeof db>['topPerformer']['findMany']>>[number];
const toDTO = (row: Row): TopPerformerDTO => ({ id: row.id, playerName: row.playerName, teamName: row.teamName, photoUrl: row.photoUrl, kills: row.kills, points: row.points, isMvp: row.isMvp, notes: row.notes, displayOrder: row.displayOrder, isVisible: row.isVisible });
const order = [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }];

// visibleOnly is what the public page uses; the organiser list shows hidden rows too.
export async function listTopPerformers(options: { visibleOnly: boolean }): Promise<TopPerformerDTO[]> {
  return (await db().topPerformer.findMany({ where: options.visibleOnly ? { isVisible: true } : undefined, orderBy: order })).map(toDTO);
}

export async function createTopPerformer(input: TopPerformerInput): Promise<TopPerformerDTO> {
  const last = await db().topPerformer.aggregate({ _max: { displayOrder: true } });
  return toDTO(await db().topPerformer.create({ data: { playerName: input.playerName, teamName: input.teamName, photoUrl: input.photoUrl ?? null, kills: input.kills, points: input.points, isMvp: input.isMvp, notes: input.notes ?? null, isVisible: input.isVisible, displayOrder: (last._max.displayOrder ?? -1) + 1 } }));
}

export async function updateTopPerformer(id: string, input: TopPerformerInput): Promise<TopPerformerDTO> {
  if (!(await db().topPerformer.count({ where: { id } }))) throw notFound('Performer');
  return toDTO(await db().topPerformer.update({ where: { id }, data: { playerName: input.playerName, teamName: input.teamName, photoUrl: input.photoUrl ?? null, kills: input.kills, points: input.points, isMvp: input.isMvp, notes: input.notes ?? null, isVisible: input.isVisible } }));
}

export async function setTopPerformerVisibility(id: string, isVisible: boolean): Promise<TopPerformerDTO> {
  if (!(await db().topPerformer.count({ where: { id } }))) throw notFound('Performer');
  return toDTO(await db().topPerformer.update({ where: { id }, data: { isVisible } }));
}

export async function deleteTopPerformer(id: string): Promise<void> {
  const { count } = await db().topPerformer.deleteMany({ where: { id } });
  if (count === 0) throw notFound('Performer');
}

// The full list of ids in its new order (the admin screen always sends every row it shows).
export async function reorderTopPerformers(ids: string[]): Promise<TopPerformerDTO[]> {
  if (new Set(ids).size !== ids.length) throw unprocessable('Each performer can appear only once.');
  const existing = await db().topPerformer.count({ where: { id: { in: ids } } });
  if (existing !== ids.length) throw notFound('Performer');
  await db().$transaction(ids.map((id, index) => db().topPerformer.update({ where: { id }, data: { displayOrder: index } })));
  return listTopPerformers({ visibleOnly: false });
}

// Lets the organiser pick a player from the rosters they already entered instead of typing the name again. Organiser-only.
export async function findRosterPlayers(query: string): Promise<Array<{ playerName: string; teamName: string; photoUrl: string | null }>> {
  const term = query.trim();
  if (term.length < 2) return [];
  const rows = await db().participantMember.findMany({ where: { playerName: { contains: term, mode: 'insensitive' } }, include: { participant: { select: { name: true, logoUrl: true } } }, orderBy: { playerName: 'asc' }, take: 8 });
  return rows.map((row) => ({ playerName: row.playerName, teamName: row.participant.name, photoUrl: row.playerAvatarUrl ?? row.participant.logoUrl }));
}
