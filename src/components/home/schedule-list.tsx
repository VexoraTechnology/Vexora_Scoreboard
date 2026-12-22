'use client';

// Schedule grouped by calendar day in the viewer's own time zone (UTC until hydration), kept current by the live feed.
import { MatchRows } from '@/components/match/match-card';
import { EmptyState } from '@/components/ui/empty-state';
import { useViewerTimeZone } from '@/lib/client/hooks';
import { useFeed } from '@/lib/client/realtime-client';
import { dayKey, formatDayHeading } from '@/lib/format';
import type { AnyMatchSummary } from '@/lib/types';

// Groups pending matches by calendar day in the viewer's zone; merge mode keeps the long list intact across resyncs.
export function ScheduleList({ initial }: { initial: AnyMatchSummary[] }) {
  const { matches } = useFeed({ scope: { type: 'live' }, initialMatches: initial, replace: false });
  const timeZone = useViewerTimeZone();

  const pending = matches
    .filter((match) => match.status === 'UPCOMING' || match.status === 'LIVE' || match.status === 'PAUSED')
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  if (pending.length === 0) {
    return <EmptyState title="No matches scheduled">Check back soon. New fixtures appear here as soon as the organiser adds them.</EmptyState>;
  }

  const days = new Map<string, AnyMatchSummary[]>();
  for (const match of pending) {
    const key = dayKey(match.scheduledAt, timeZone);
    days.set(key, [...(days.get(key) ?? []), match]);
  }

  return (
    <div className="space-y-10">
      {[...days.entries()].map(([key, items]) => (
        <section key={key} aria-labelledby={`day-${key}`}>
          <h2 id={`day-${key}`} className="mb-3 text-xl font-bold">
            {formatDayHeading(items[0]!.scheduledAt, timeZone)}
          </h2>
          <MatchRows matches={items} empty="" />
        </section>
      ))}
    </div>
  );
}
