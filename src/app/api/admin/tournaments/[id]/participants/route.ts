// Admin API: list and create battle-royale participants (squad, duo or solo) with their member slots.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createParticipant, listParticipants } from '@/lib/services/participants';
import { participantSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>(async ({ params }) => ({ participants: await listParticipants(params.id) }));

export const POST = adminRoute<{ id: string }>(async ({ req, params }) => json(await createParticipant(params.id, await readJson(req, participantSchema)), 201));
