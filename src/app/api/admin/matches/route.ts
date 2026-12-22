// Admin API: list matches (optionally filtered) and create a match with its maps.
import { z } from 'zod';
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createMatch, listAdminMatches } from '@/lib/services/matches';
import { MATCH_STATUSES } from '@/lib/types';
import { idSchema, matchCreateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

const filterSchema = z.object({ status: z.enum(MATCH_STATUSES).optional(), tournamentId: idSchema.optional() });

// Lists matches, optionally filtered by status and tournament (validated query parameters).
export const GET = adminRoute(async ({ req }) => {
  const params = new URL(req.url).searchParams;
  const filter = filterSchema.parse({
    status: params.get('status') ?? undefined,
    tournamentId: params.get('tournamentId') ?? undefined,
  });
  return { matches: await listAdminMatches(filter) };
});

// Creates a match and its maps after verifying both teams are registered in the tournament.
export const POST = adminRoute(async ({ req }) => json(await createMatch(await readJson(req, matchCreateSchema)), 201));
