// Admin API: edit or delete one Mania tournament (deleting also removes its qualified teams).
import { notFound } from '@/lib/errors';
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteMania, getMania, updateMania } from '@/lib/services/mania';
import { maniaSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => {
  const mania = await getMania(params.id);
  if (!mania) throw notFound('Tournament');
  return mania;
});
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => updateMania(params.id, await readJson(req, maniaSchema)));
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteMania(params.id);
});
