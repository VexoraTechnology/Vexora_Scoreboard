// Admin API: current ranked standings of a tournament.
import { adminRoute } from '@/lib/http/handler';
import { getStandings } from '@/lib/services/standings';

export const dynamic = 'force-dynamic';

// Returns the ranked standings.
export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ rows: await getStandings(params.id) }));
