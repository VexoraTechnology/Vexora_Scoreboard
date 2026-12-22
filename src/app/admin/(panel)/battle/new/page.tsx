// Admin: two-step wizard for a new match (details, then teams and players), finishing with save draft / publish / go live.
import { notFound, redirect } from 'next/navigation';
import { MatchWizard } from '@/components/admin/match-wizard';
import { requireOrganiserPage } from '@/lib/auth/page';
import { getAdminBattleMatch } from '@/lib/services/battle';
import { listParticipants } from '@/lib/services/participants';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New match' };

export default async function NewMatchPage({ searchParams }: { searchParams: Promise<{ match?: string }> }) {
  await requireOrganiserPage();
  const { match: matchId } = await searchParams;
  if (!matchId) return <MatchWizard />;
  const match = await getAdminBattleMatch(matchId);
  if (!match || !match.standalone) notFound();
  if (match.status !== 'DRAFT' && match.status !== 'UPCOMING') redirect(`/admin/battle/${match.id}`);
  return <MatchWizard match={match} participants={await listParticipants(match.tournamentId)} />;
}
