// Admin API: edit or delete one participant.
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteParticipant, updateParticipant } from '@/lib/services/participants';
import { participantSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string; pid: string }>(async ({ req, params }) => updateParticipant(params.id, params.pid, await readJson(req, participantSchema.partial())));

export const DELETE = adminRoute<{ id: string; pid: string }>(async ({ params }) => {
  await deleteParticipant(params.id, params.pid);
});
