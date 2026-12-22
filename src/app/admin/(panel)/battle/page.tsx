// Admin: battle-royale match list with create and delete.
import { BattleMatchManager } from '@/components/admin/battle-match-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listAdminBattleMatches } from '@/lib/services/battle';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Battle matches' };

export default async function AdminBattlePage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  await requireOrganiserPage();
  const [matches, tournaments, query] = await Promise.all([listAdminBattleMatches(), listTournaments(), searchParams]);
  return <BattleMatchManager matches={matches} tournaments={tournaments.filter((tournament) => tournament.mode !== 'VERSUS').map((tournament) => ({ id: tournament.id, name: tournament.name }))} autoOpen={query.new === '1'} />;
}
