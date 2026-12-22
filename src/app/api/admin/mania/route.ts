// Admin API: list and create Monthly / Weekly Mania tournaments.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createMania, listManias } from '@/lib/services/mania';
import { maniaSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => ({ tournaments: await listManias() }));
export const POST = adminRoute(async ({ req }) => json(await createMania(await readJson(req, maniaSchema)), 201));
