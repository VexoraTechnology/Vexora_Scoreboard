// Admin: the live control room for one match (draft, upcoming, live or finished).
import { notFound } from 'next/navigation';
import { BattleControlPanel } from '@/components/admin/battle-control-panel';
import { requireOrganiserPage } from '@/lib/auth/page';
import { db } from '@/lib/db';
import { getAdminBattleMatch, listBattleAudit } from '@/lib/services/battle';
import { getBattleState } from '@/lib/services/battle-queries';
import { listParticipants } from '@/lib/services/participants';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Control room' };

export default async function BattleScoringPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganiserPage();
  const { id } = await params;
  const [state, admin, audit] = await Promise.all([getBattleState(id), getAdminBattleMatch(id), listBattleAudit(id, 30)]);
  if (!state || !admin) notFound();
  // Players and penalty reasons are organiser-only: they are read here, on the server, behind the admin session, and never go to the public payload.
  const [participants, entries] = await Promise.all([listParticipants(admin.tournamentId), db().battleEntry.findMany({ where: { matchId: id, penaltyPoints: { gt: 0 } }, select: { id: true, penaltyReason: true } })]);
  const roster = Object.fromEntries(participants.map((participant) => [participant.id, participant.members.map((member) => member.playerName)]));
  const reasons = Object.fromEntries(entries.map((entry) => [entry.id, entry.penaltyReason ?? '']));
  const editable = admin.standalone && (admin.status === 'DRAFT' || admin.status === 'UPCOMING');
  return <BattleControlPanel initial={state} initialAudit={audit} initialStreamUrl={admin.streamUrl} roster={roster} reasons={reasons} teamsHref={editable ? `/admin/battle/new?match=${admin.id}` : null} />;
}
