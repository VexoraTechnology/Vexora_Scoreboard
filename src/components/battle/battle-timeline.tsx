'use client';

// Match timeline: eliminations, kills and rank changes slide in at the top as they happen.
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { LocalTime } from '@/components/ui/local-time';
import { describeBattleEvent } from '@/lib/battle-format';
import type { BattleTimelineEvent } from '@/lib/types';
import { cn } from '@/lib/utils';

const TONE = { good: 'bg-alive', bad: 'bg-live', neutral: 'bg-mute', gold: 'bg-gold' } as const;

export function BattleTimeline({ events }: { events: BattleTimelineEvent[] }) {
  if (events.length === 0) return <p className="px-4 py-8 text-center text-mute">Eliminations and rank changes appear here as the match unfolds.</p>;
  return (
    <ol className="divide-y divide-white/5">
      <AnimatePresence initial={false}>
        {events.map((event) => {
          const text = describeBattleEvent(event);
          const moved = event.rankFrom !== null && event.rankTo !== null && event.rankFrom !== event.rankTo;
          return (
            <m.li key={event.id} layout initial={{ opacity: 0, x: 30, backgroundColor: 'rgba(34,230,255,0.18)' }} animate={{ opacity: 1, x: 0, backgroundColor: 'rgba(34,230,255,0)' }} transition={{ duration: 0.5 }} className="flex items-start gap-3 px-4 py-3">
              <span aria-hidden="true" className={cn('mt-1.5 h-8 w-1 shrink-0', TONE[text.tone])} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-bold uppercase leading-tight">{text.title}</p>
                {text.detail && <p className="text-sm text-mute">{text.detail}</p>}
                {moved && <p className="text-sm font-semibold text-cyan">Rank #{event.rankFrom} to #{event.rankTo}</p>}
              </div>
              <LocalTime iso={event.createdAt} variant="time" className="shrink-0 pt-0.5 font-display text-sm text-mute" />
            </m.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}
