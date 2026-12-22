// Admin: match list with create/edit/delete.
import { MatchManager } from '@/components/admin/match-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listTournamentOptions } from '@/lib/services/dashboard';
import { listAdminMatches } from '@/lib/services/matches';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Matches' };

// Match list; ?new=1 opens the create dialog straight away (used by the dashboard shortcut).
export default async function AdminMatchesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  await requireOrganiserPage();
  const [matches, tournaments, query] = await Promise.all([listAdminMatches(), listTournamentOptions(), searchParams]);
  return <MatchManager matches={matches} tournaments={tournaments} autoOpen={query.new === '1'} />;
}
