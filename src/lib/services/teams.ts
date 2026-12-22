// Team management. Teams with match history cannot be deleted (they can be archived instead) so results stay intact.
import { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { conflict, notFound } from '@/lib/errors';
import { socialLinksSchema, type TeamCreateInput, type TeamUpdateInput } from '@/lib/validation/schemas';
import type { TeamDTO } from '@/lib/types';

interface TeamRow {
  id: string;
  name: string;
  tag: string;
  logoUrl: string | null;
  region: string;
  socialLinks: Prisma.JsonValue;
  status: TeamDTO['status'];
}

// Row to JSON; malformed stored social links degrade to none instead of failing the page.
export function toTeamDTO(team: TeamRow): TeamDTO {
  const links = socialLinksSchema.safeParse(team.socialLinks);
  return {
    id: team.id,
    name: team.name,
    tag: team.tag,
    logoUrl: team.logoUrl,
    region: team.region,
    socialLinks: links.success ? links.data : {},
    status: team.status,
  };
}

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

// Active teams by default; archived ones on request.
export async function listTeams(options: { includeArchived?: boolean } = {}): Promise<TeamDTO[]> {
  const rows = await db().team.findMany({
    where: options.includeArchived ? undefined : { status: 'ACTIVE' },
    orderBy: { name: 'asc' },
  });
  return rows.map(toTeamDTO);
}

// Creates a team; a unique-name violation becomes a friendly 409.
export async function createTeam(input: TeamCreateInput): Promise<TeamDTO> {
  try {
    const row = await db().team.create({
      data: {
        name: input.name,
        tag: input.tag,
        region: input.region,
        logoUrl: input.logoUrl ?? null,
        socialLinks: input.socialLinks ?? {},
        status: input.status,
      },
    });
    return toTeamDTO(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('A team with this name already exists.');
    throw error;
  }
}

// Updates a team, including archiving and restoring.
export async function updateTeam(id: string, patch: TeamUpdateInput): Promise<TeamDTO> {
  try {
    const row = await db().team.update({
      where: { id },
      data: {
        name: patch.name,
        tag: patch.tag,
        region: patch.region,
        logoUrl: patch.logoUrl,
        socialLinks: patch.socialLinks,
        status: patch.status,
      },
    });
    return toTeamDTO(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict('A team with this name already exists.');
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') throw notFound('Team');
    throw error;
  }
}

// Refuses to delete a team with match history (archive it instead).
export async function deleteTeam(id: string): Promise<void> {
  const team = await db().team.findUnique({ where: { id }, select: { id: true } });
  if (!team) throw notFound('Team');
  const matches = await db().match.count({ where: { OR: [{ teamAId: id }, { teamBId: id }] } });
  if (matches > 0) throw conflict('This team has matches and cannot be deleted. Archive it instead.');
  await db().team.delete({ where: { id } });
}
