// Admin: the live score control panel for one match.
import { notFound } from 'next/navigation';
import { ScoreControlPanel } from '@/components/admin/score-control-panel';
import { requireOrganiserPage } from '@/lib/auth/page';
import { getAdminMatch, listAuditEvents } from '@/lib/services/matches';
import { getMatchState } from '@/lib/services/match-queries';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Live scoring' };

// Loads state, editable fields and audit history for one match and renders the live score control panel.
export default async function ScoringPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganiserPage();
  const { id } = await params;
  const [state, admin, audit] = await Promise.all([getMatchState(id), getAdminMatch(id), listAuditEvents(id)]);
  if (!state || !admin) notFound();
  return <ScoreControlPanel initial={state} initialAudit={audit} initialStreamUrl={admin.streamUrl} />;
}
