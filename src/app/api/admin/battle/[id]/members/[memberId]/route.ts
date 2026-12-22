// Admin API: optional per-player stats for a match (eliminations, damage, survival time, status).
import { adminRoute, readJson } from '@/lib/http/handler';
import { updateMemberStats } from '@/lib/services/battle';
import { memberStatsSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string; memberId: string }>(async ({ req, params }) => {
  await updateMemberStats(params.id, params.memberId, await readJson(req, memberStatsSchema));
});
