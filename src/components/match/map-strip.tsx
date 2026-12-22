// Per-map results strip: finished maps with scores and winners, the live map highlighted, the rest marked upcoming.
import { StatusBadge } from '@/components/ui/status-badge';
import type { PublicMatchState } from '@/lib/types';
import { cn } from '@/lib/utils';

// Per-map results: finished scores and winners, the live map highlighted, unplayed maps labelled.
export function MapStrip({ state }: { state: PublicMatchState }) {
  const over = state.status === 'FINISHED' || state.status === 'CANCELLED';
  const nameOf = (side: 'A' | 'B' | null) => (side === 'A' ? state.teamA.tag : side === 'B' ? state.teamB.tag : '');
  return (
    <ol aria-label="Maps" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {state.maps.map((map) => {
        const live = map.status === 'LIVE' && (state.status === 'LIVE' || state.status === 'PAUSED');
        const played = map.status === 'FINISHED';
        return (
          <li
            key={map.id}
            aria-current={live ? 'step' : undefined}
            className={cn('border bg-panel/80 px-4 py-3', live ? 'border-live/70' : played ? 'border-edge-hi' : 'border-edge text-mute')}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-display font-semibold">
                Map {map.number}
                {map.name ? <span className="ml-2 font-sans font-medium text-mute">{map.name}</span> : null}
              </p>
              {live && <StatusBadge status="LIVE" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              {played || live ? (
                <p className={cn('score-num text-2xl', live ? 'text-cyan' : 'text-ice')}>
                  {map.scoreA} - {map.scoreB}
                </p>
              ) : (
                <p className="text-sm">{over ? 'Not played' : 'Upcoming'}</p>
              )}
              {played && map.winner && <p className="text-sm text-mute">{nameOf(map.winner)} won</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
