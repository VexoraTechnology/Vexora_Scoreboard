// Admin API: save the display order of the featured players.
import { adminRoute, readJson } from '@/lib/http/handler';
import { reorderTopPerformers } from '@/lib/services/top-performers';
import { reorderSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = adminRoute(async ({ req }) => ({ performers: await reorderTopPerformers((await readJson(req, reorderSchema)).ids) }));
