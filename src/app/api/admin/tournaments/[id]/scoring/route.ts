// Admin API: read and replace the tournament's scoring table (allowed before the first match starts).
import { adminRoute, readJson } from '@/lib/http/handler';
import { getScoringRules, replaceScoringRules } from '@/lib/services/participants';
import { scoringRulesSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ rules: await getScoringRules(params.id) }));

export const PUT = adminRoute<{ id: string }>(async ({ req, params }) => ({ rules: await replaceScoringRules(params.id, await readJson(req, scoringRulesSchema)) }));
