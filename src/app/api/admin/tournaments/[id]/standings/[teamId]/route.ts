// Admin API: manual standings edit and elimination toggle for one team.
import { adminRoute, readJson } from '@/lib/http/handler';
import { updateStanding } from '@/lib/services/tournaments';
import { standingUpdateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Manual standings edit and elimination toggle for one team; returns the re-ranked table.
export const PATCH = adminRoute<{ id: string; teamId: string }>(async ({ req, params }) => ({
  rows: await updateStanding(params.id, params.teamId, await readJson(req, standingUpdateSchema)),
}));
