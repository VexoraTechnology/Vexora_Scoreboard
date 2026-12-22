// Admin API: list every featured player (including hidden ones) and add a new one.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createTopPerformer, listTopPerformers } from '@/lib/services/top-performers';
import { topPerformerSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => ({ performers: await listTopPerformers({ visibleOnly: false }) }));
export const POST = adminRoute(async ({ req }) => json(await createTopPerformer(await readJson(req, topPerformerSchema)), 201));
