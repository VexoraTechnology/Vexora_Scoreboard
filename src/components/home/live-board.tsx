'use client';

// The /live page: every match in play as a large live card, plus what is coming next.
import { MatchCardGrid, MatchRows } from '@/components/match/match-card';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { useFeed } from '@/lib/client/realtime-client';
import { selectLive, selectUpcoming } from '@/lib/match-lists';
import type { AnyMatchSummary } from '@/lib/types';

// Live page body: every match in play plus the next fixtures.
export function LiveBoard({ initial }: { initial: AnyMatchSummary[] }) {
  const { matches } = useFeed({ scope: { type: 'live' }, initialMatches: initial });
  const live = selectLive(matches);
  const upcoming = selectUpcoming(matches, 6);

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-bold sm:text-5xl">Live scores</h1>
        <ConnectionBadge />
      </div>
      <section aria-labelledby="board-live">
        <SectionHeading id="board-live" title="Matches in play" />
        {live.length > 0 ? (
          <MatchCardGrid matches={live} large />
        ) : (
          <EmptyState title="Nothing is live at the moment">Scores update here instantly when a match starts. The next fixtures are listed below.</EmptyState>
        )}
      </section>
      <section aria-labelledby="board-next">
        <SectionHeading id="board-next" title="Up next" />
        <MatchRows matches={upcoming} empty="No upcoming matches are scheduled yet." />
      </section>
    </div>
  );
}
