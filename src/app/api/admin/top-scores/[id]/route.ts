// Admin API: edit, show or hide, and remove one featured player.
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteTopPerformer, setTopPerformerVisibility, updateTopPerformer } from '@/lib/services/top-performers';
import { topPerformerSchema, topPerformerVisibilitySchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// A body with only isVisible toggles visibility; a full body edits the player.
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => {
  const body: unknown = await req.clone().json().catch(() => ({}));
  if (typeof body === 'object' && body !== null && Object.keys(body).length === 1 && 'isVisible' in body) return setTopPerformerVisibility(params.id, (await readJson(req, topPerformerVisibilitySchema)).isVisible);
  return updateTopPerformer(params.id, await readJson(req, topPerformerSchema));
});
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteTopPerformer(params.id);
});
