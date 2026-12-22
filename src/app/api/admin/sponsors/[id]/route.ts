// Admin API: edit or remove one sponsor.
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteSponsor, updateSponsor } from '@/lib/services/content';
import { sponsorSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => updateSponsor(params.id, await readJson(req, sponsorSchema.partial())));

export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteSponsor(params.id);
});
