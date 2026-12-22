// Admin: manage one tournament (details, teams, standings, deletion).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { TournamentEditor } from '@/components/admin/tournament-editor';
import { requireOrganiserPage } from '@/lib/auth/page';
import { db } from '@/lib/db';
import { getScoringRules, listParticipants } from '@/lib/services/participants';
import { getStandings } from '@/lib/services/standings';
import { listTeams } from '@/lib/services/teams';
import { getTournamentById } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Manage tournament' };

// Loads everything the tournament editor needs; the points rule is locked once any match has finished.
export default async function AdminTournamentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrganiserPage();
  const { id } = await params;
  const tournament = await getTournamentById(id);
  if (!tournament) notFound();
  const battle = tournament.mode !== 'VERSUS';
  const [standings, allTeams, finishedMatches, participants, rules, startedBattles] = await Promise.all([
    battle ? Promise.resolve([]) : getStandings(id),
    battle ? Promise.resolve([]) : listTeams(),
    db().match.count({ where: { tournamentId: id, status: 'FINISHED' } }),
    battle ? listParticipants(id) : Promise.resolve([]),
    battle ? getScoringRules(id) : Promise.resolve([]),
    db().battleMatch.count({ where: { tournamentId: id, status: { not: 'UPCOMING' } } }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/tournaments" className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-cyan">
          <ArrowLeft aria-hidden="true" className="size-4" />
          All tournaments
        </Link>
        <h1 className="mt-2 text-5xl">{tournament.name}</h1>
        <p className="mt-1 text-mute">
          <Link href={`/tournaments/${tournament.slug}`} target="_blank" rel="noopener noreferrer" className="hover:text-cyan">
            View public page<span className="sr-only"> (opens in a new tab)</span>
          </Link>
        </p>
      </div>
      <TournamentEditor
        tournament={tournament}
        standings={standings}
        allTeams={allTeams}
        lockPoints={finishedMatches > 0}
        championTeamId={standings.find((row) => row.status === 'CHAMPION')?.team.id ?? null}
        participants={participants}
        rules={rules}
        scoringLocked={startedBattles > 0}
      />
    </div>
  );
}
