// Admin: tournament list.
import { TournamentManager } from '@/components/admin/tournament-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tournaments' };

// Tournament list; ?new=1 opens the create dialog.
export default async function AdminTournamentsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  await requireOrganiserPage();
  const [tournaments, query] = await Promise.all([listTournaments(), searchParams]);
  return <TournamentManager tournaments={tournaments} autoOpen={query.new === '1'} />;
}
