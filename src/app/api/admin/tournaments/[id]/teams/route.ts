// Admin API: replace the set of teams registered in a tournament (creates/removes their standings rows).
import { adminRoute, readJson } from '@/lib/http/handler';
import { setTournamentTeams } from '@/lib/services/tournaments';
import { tournamentTeamsSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Replaces the registered team set; teams that already have matches cannot be removed.
export const PUT = adminRoute<{ id: string }>(async ({ req, params }) => {
  const { teamIds } = await readJson(req, tournamentTeamsSchema);
  return setTournamentTeams(params.id, teamIds);
});
