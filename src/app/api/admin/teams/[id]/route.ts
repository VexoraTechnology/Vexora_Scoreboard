// Admin API: update or delete one team.
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteTeam, updateTeam } from '@/lib/services/teams';
import { teamUpdateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Updates a team, including archiving.
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => updateTeam(params.id, await readJson(req, teamUpdateSchema)));

// Deletes a team that has no matches.
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteTeam(params.id);
});
