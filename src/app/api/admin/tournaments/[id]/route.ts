// Admin API: read, update (including status and champion) and delete one tournament.
import { notFound } from '@/lib/errors';
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteTournament, getTournamentById, updateTournament } from '@/lib/services/tournaments';
import { tournamentUpdateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Reads one tournament with its registered teams.
export const GET = adminRoute<{ id: string }>(async ({ params }) => {
  const tournament = await getTournamentById(params.id);
  if (!tournament) throw notFound('Tournament');
  return tournament;
});

// Updates details, status and champion in one transaction.
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) =>
  updateTournament(params.id, await readJson(req, tournamentUpdateSchema)),
);

// Deletes a tournament unless a match is currently live.
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteTournament(params.id);
});
