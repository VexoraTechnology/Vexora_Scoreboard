// Admin API: edit or remove one qualified team at any time.
import { adminRoute, readJson } from '@/lib/http/handler';
import { removeQualifiedTeam, updateQualifiedTeam } from '@/lib/services/mania';
import { qualifiedTeamSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string; teamId: string }>(async ({ req, params }) => updateQualifiedTeam(params.id, params.teamId, await readJson(req, qualifiedTeamSchema)));
export const DELETE = adminRoute<{ id: string; teamId: string }>(async ({ params }) => {
  await removeQualifiedTeam(params.id, params.teamId);
});
