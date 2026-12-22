// Admin API: list and create battle-royale matches.
import { z } from 'zod';
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createBattleMatch, listAdminBattleMatches } from '@/lib/services/battle';
import { MATCH_STATUSES } from '@/lib/types';
import { battleMatchCreateSchema, idSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

const filterSchema = z.object({ status: z.enum(MATCH_STATUSES).optional(), tournamentId: idSchema.optional() });

export const GET = adminRoute(async ({ req }) => {
  const query = new URL(req.url).searchParams;
  return { matches: await listAdminBattleMatches(filterSchema.parse({ status: query.get('status') ?? undefined, tournamentId: query.get('tournamentId') ?? undefined })) };
});

export const POST = adminRoute(async ({ req }) => json(await createBattleMatch(await readJson(req, battleMatchCreateSchema)), 201));
