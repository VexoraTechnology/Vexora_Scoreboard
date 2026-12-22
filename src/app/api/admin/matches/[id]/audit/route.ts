// Admin API: full audit history (who changed which score, when, from what to what) for a match.
import { adminRoute } from '@/lib/http/handler';
import { listAuditEvents } from '@/lib/services/matches';

export const dynamic = 'force-dynamic';

// Returns the full audit history for one match (admin only).
export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ audit: await listAuditEvents(params.id, 200) }));
