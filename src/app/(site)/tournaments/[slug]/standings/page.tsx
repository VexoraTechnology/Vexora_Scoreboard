// Standings page: ranked table with eliminated teams dimmed and listed below active teams, updating in real time.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BattleStandings } from '@/components/battle/battle-standings';
import { LiveStandings } from '@/components/standings/live-standings';
import { getBattleStandings } from '@/lib/services/battle-queries';
import { getStandings } from '@/lib/services/standings';
import { getTournamentBySlug } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';

const loadTournament = cache(getTournamentBySlug);

// Page title from the tournament name.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tournament = await loadTournament((await params).slug);
  return { title: tournament ? `${tournament.name} standings` : 'Standings' };
}

// Standings page with server-rendered initial rows; LiveStandings applies real-time updates.
export default async function StandingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const tournament = await loadTournament((await params).slug);
  if (!tournament) notFound();
  const battle = tournament.mode === 'VERSUS' ? null : await getBattleStandings(tournament.id);
  const rows = battle ? [] : await getStandings(tournament.id);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/tournaments/${tournament.slug}`} className="text-mute hover:text-cyan">
          {tournament.name}
        </Link>
        <h1 className="mt-1 text-6xl sm:text-7xl">Standings</h1>
      </div>
      {battle ? <BattleStandings tournamentId={tournament.id} tournamentName={tournament.name} initial={battle} /> : <LiveStandings tournamentId={tournament.id} tournamentName={tournament.name} initialRows={rows} />}
    </div>
  );
}
