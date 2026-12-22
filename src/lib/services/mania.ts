// Monthly / Weekly Mania pages: a name, a type, dates and the teams that qualified (name and logo only, never rosters).
import { db } from '@/lib/db';
import { conflict, notFound } from '@/lib/errors';
import type { ManiaDTO, QualifiedTeamDTO } from '@/lib/types';
import type { ManiaInput, QualifiedTeamInput } from '@/lib/validation/schemas';

const include = { teams: { orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] } };
type Row = Awaited<ReturnType<typeof loadAll>>[number];

const day = (value: string | null | undefined): Date | null => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const dateOnly = (value: Date | null): string | null => (value ? value.toISOString().slice(0, 10) : null);
const toTeam = (team: Row['teams'][number]): QualifiedTeamDTO => ({ id: team.id, teamName: team.teamName, logoUrl: team.logoUrl, sortOrder: team.sortOrder });
const toDTO = (row: Row): ManiaDTO => ({ id: row.id, name: row.name, type: row.type, description: row.description, startDate: dateOnly(row.startDate), endDate: dateOnly(row.endDate), teams: row.teams.map(toTeam) });
const loadAll = () => db().maniaTournament.findMany({ include, orderBy: [{ startDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }] });

export async function listManias(): Promise<ManiaDTO[]> {
  return (await loadAll()).map(toDTO);
}

export async function getMania(id: string): Promise<ManiaDTO | null> {
  const row = await db().maniaTournament.findUnique({ where: { id }, include });
  return row ? toDTO(row) : null;
}

export async function createMania(input: ManiaInput): Promise<ManiaDTO> {
  const row = await db().maniaTournament.create({ data: { name: input.name, type: input.type, description: input.description ?? null, startDate: day(input.startDate), endDate: day(input.endDate) }, include });
  return toDTO(row);
}

export async function updateMania(id: string, input: ManiaInput): Promise<ManiaDTO> {
  if (!(await db().maniaTournament.count({ where: { id } }))) throw notFound('Tournament');
  const row = await db().maniaTournament.update({ where: { id }, data: { name: input.name, type: input.type, description: input.description ?? null, startDate: day(input.startDate), endDate: day(input.endDate) }, include });
  return toDTO(row);
}

export async function deleteMania(id: string): Promise<void> {
  const { count } = await db().maniaTournament.deleteMany({ where: { id } });
  if (count === 0) throw notFound('Tournament');
}

// Teams can be added and removed at any time; names are unique within a tournament, ignoring case.
async function assertFreeName(maniaId: string, teamName: string, exceptId?: string): Promise<void> {
  const clash = await db().qualifiedTeam.findFirst({ where: { maniaId, teamName: { equals: teamName, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  if (clash) throw conflict(`${teamName} is already on this tournament.`);
}

export async function addQualifiedTeam(maniaId: string, input: QualifiedTeamInput): Promise<QualifiedTeamDTO> {
  if (!(await db().maniaTournament.count({ where: { id: maniaId } }))) throw notFound('Tournament');
  await assertFreeName(maniaId, input.teamName);
  const last = await db().qualifiedTeam.aggregate({ where: { maniaId }, _max: { sortOrder: true } });
  return toTeam(await db().qualifiedTeam.create({ data: { maniaId, teamName: input.teamName, logoUrl: input.logoUrl ?? null, sortOrder: (last._max.sortOrder ?? -1) + 1 } }));
}

export async function updateQualifiedTeam(maniaId: string, teamId: string, input: QualifiedTeamInput): Promise<QualifiedTeamDTO> {
  if (!(await db().qualifiedTeam.count({ where: { id: teamId, maniaId } }))) throw notFound('Team');
  await assertFreeName(maniaId, input.teamName, teamId);
  return toTeam(await db().qualifiedTeam.update({ where: { id: teamId }, data: { teamName: input.teamName, logoUrl: input.logoUrl ?? null } }));
}

export async function removeQualifiedTeam(maniaId: string, teamId: string): Promise<void> {
  const { count } = await db().qualifiedTeam.deleteMany({ where: { id: teamId, maniaId } });
  if (count === 0) throw notFound('Team');
}
