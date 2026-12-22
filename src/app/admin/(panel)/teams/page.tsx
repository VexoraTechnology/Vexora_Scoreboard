// Admin: team directory.
import { TeamManager } from '@/components/admin/team-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listTeams } from '@/lib/services/teams';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Teams' };

// Team directory including archived teams; ?new=1 opens the create dialog.
export default async function AdminTeamsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  await requireOrganiserPage();
  const [teams, query] = await Promise.all([listTeams({ includeArchived: true }), searchParams]);
  return <TeamManager teams={teams} autoOpen={query.new === '1'} />;
}
