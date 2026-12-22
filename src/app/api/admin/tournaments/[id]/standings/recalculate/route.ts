// Admin API: rebuild the standings from finished matches (discards manual edits, keeps elimination flags).
import { adminRoute } from '@/lib/http/handler';
import { recalculateStandings } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';

// Rebuilds standings from finished matches.
export const POST = adminRoute<{ id: string }>(async ({ params }) => ({ rows: await recalculateStandings(params.id) }));
