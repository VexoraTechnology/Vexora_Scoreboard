// Admin API: add many participants at once from a list of names.
import { adminRoute, readJson } from '@/lib/http/handler';
import { bulkCreateParticipants } from '@/lib/services/participants';
import { participantBulkSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = adminRoute<{ id: string }>(async ({ req, params }) => ({ added: await bulkCreateParticipants(params.id, (await readJson(req, participantBulkSchema)).names) }));
