// Admin API: optional per-player stats for every player of a match.
import { adminRoute } from '@/lib/http/handler';
import { listMemberStats } from '@/lib/services/battle';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ stats: await listMemberStats(params.id) }));
