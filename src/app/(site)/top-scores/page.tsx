// /top-scores: the players the organiser chose to feature, in the organiser's order. Hidden players are never read.
import type { Metadata } from 'next';
import { PageTitle } from '@/components/site/page-title';
import { PerformerCard } from '@/components/site/performer-card';
import { RevealGroup } from '@/components/site/reveal-group';
import { listTopPerformers } from '@/lib/services/top-performers';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Top Scores', description: 'The standout Vexora Esport players: kills, points and MVPs.' };

export default async function TopScoresPage() {
  const performers = await listTopPerformers({ visibleOnly: true });
  return (
    <div className="space-y-8">
      <header>
        <PageTitle text="Top Scores" className="text-4xl font-bold sm:text-6xl" />
        <p className="mt-2 max-w-2xl text-mute">The players who stood out, picked by the organisers.</p>
      </header>
      {performers.length === 0 ? <p className="border border-dashed border-edge-hi px-4 py-12 text-center text-mute">The standout players will be featured here soon.</p> : (
        <RevealGroup as="ol" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {performers.map((performer, index) => <li key={performer.id} data-reveal><PerformerCard performer={performer} rank={index + 1} /></li>)}
        </RevealGroup>
      )}
    </div>
  );
}
