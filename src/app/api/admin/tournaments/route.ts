// Admin API: list and create tournaments.
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createTournament, listTournaments } from '@/lib/services/tournaments';
import { tournamentCreateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Lists tournaments, ongoing first.
export const GET = adminRoute(async () => ({ tournaments: await listTournaments() }));

// Creates a tournament with a unique, URL-safe slug.
export const POST = adminRoute(async ({ req }) => json(await createTournament(await readJson(req, tournamentCreateSchema)), 201));
