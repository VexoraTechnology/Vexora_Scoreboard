// Admin API: read, edit and delete one battle-royale match.
import { notFound } from '@/lib/errors';
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteBattleMatch, getAdminBattleMatch, updateBattleMatch } from '@/lib/services/battle';
import { battleMatchUpdateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => {
  const match = await getAdminBattleMatch(params.id);
  if (!match) throw notFound('Match');
  return match;
});

export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => updateBattleMatch(params.id, await readJson(req, battleMatchUpdateSchema)));

export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteBattleMatch(params.id);
});
