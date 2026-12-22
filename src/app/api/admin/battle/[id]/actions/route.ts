// Admin API: the live battle-royale scoring endpoint (eliminations, placements, bonus, disqualification, undo ...).
import { adminRoute, readJson } from '@/lib/http/handler';
import { performBattleAction } from '@/lib/services/battle';
import { battleActionSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = adminRoute<{ id: string }>(async ({ req, params, user }) => performBattleAction(params.id, await readJson(req, battleActionSchema), user.id));
