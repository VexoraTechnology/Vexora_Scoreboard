// /standings: jumps to the standings of the most relevant tournament (ongoing first, then upcoming, then the latest completed).
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/empty-state';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Standings' };

// Redirects to the most relevant tournament's standings, or shows an empty state when none exist.
export default async function StandingsIndexPage() {
  const [featured] = await listTournaments();
  if (featured) redirect(`/tournaments/${featured.slug}/standings`);
  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-bold">Standings</h1>
      <EmptyState title="No tournaments yet">
        Standings appear here once a tournament is created.{' '}
        <Link href="/" className="text-cyan underline">
          Back to home
        </Link>
      </EmptyState>
    </div>
  );
}
