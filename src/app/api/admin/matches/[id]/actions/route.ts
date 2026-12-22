// Admin API: the live scoring endpoint. One validated action per request (score +/-, set, end map, finish, undo ...);
// the response carries the new public state and audit trail so the control panel updates instantly.
import { adminRoute, readJson } from '@/lib/http/handler';
import { performMatchAction } from '@/lib/services/matches';
import { matchActionSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Live scoring endpoint: the body must match the strict action union; the user id comes from the session, never from the client.
export const POST = adminRoute<{ id: string }>(async ({ req, params, user }) =>
  performMatchAction(params.id, await readJson(req, matchActionSchema), user.id),
);
