// Admin API: list and create teams.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createTeam, listTeams } from '@/lib/services/teams';
import { teamCreateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Lists active teams (?archived=1 includes archived ones).
export const GET = adminRoute(async ({ req }) => ({
  teams: await listTeams({ includeArchived: new URL(req.url).searchParams.get('archived') === '1' }),
}));

// Creates a team; duplicate names return 409.
export const POST = adminRoute(async ({ req }) => json(await createTeam(await readJson(req, teamCreateSchema)), 201));
