// Admin API: audit history of a battle-royale match.
import { adminRoute } from '@/lib/http/handler';
import { listBattleAudit } from '@/lib/services/battle';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ audit: await listBattleAudit(params.id, 200) }));
