// Admin API: step 1 of the new-match wizard. Creates a draft match, which stays hidden from the public until it is published.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createStandaloneMatch } from '@/lib/services/battle';
import { standaloneMatchCreateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = adminRoute(async ({ req }) => json(await createStandaloneMatch(await readJson(req, standaloneMatchCreateSchema)), 201));
