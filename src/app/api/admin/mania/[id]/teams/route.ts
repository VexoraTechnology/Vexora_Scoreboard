// Admin API: add a qualified team (name and logo) to a Mania tournament.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { addQualifiedTeam } from '@/lib/services/mania';
import { qualifiedTeamSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = adminRoute<{ id: string }>(async ({ req, params }) => json(await addQualifiedTeam(params.id, await readJson(req, qualifiedTeamSchema)), 201));
