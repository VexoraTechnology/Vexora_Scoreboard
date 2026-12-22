// /tournaments: every tournament grouped by status.
import type { Metadata } from 'next';
import { TournamentGrid } from '@/components/tournament/tournament-card';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tournaments' };

// Lists every tournament grouped by status (ongoing, upcoming, completed).
export default async function TournamentsPage() {
  const tournaments = await listTournaments();
  const groups = [
    { title: 'Ongoing', items: tournaments.filter((item) => item.status === 'ONGOING') },
    { title: 'Upcoming', items: tournaments.filter((item) => item.status === 'UPCOMING') },
    { title: 'Completed', items: tournaments.filter((item) => item.status === 'COMPLETED') },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="space-y-10">
      <h1 className="text-4xl font-bold sm:text-5xl">Tournaments</h1>
      {groups.length === 0 && <EmptyState title="No tournaments yet">The first Vexora Esport tournament will appear here.</EmptyState>}
      {groups.map((group) => (
        <section key={group.title} aria-labelledby={`group-${group.title}`}>
          <SectionHeading id={`group-${group.title}`} title={group.title} />
          <TournamentGrid tournaments={group.items} />
        </section>
      ))}
    </div>
  );
}
