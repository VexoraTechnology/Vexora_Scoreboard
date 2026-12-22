// Live timeline of score events, newest first, in plain language.
import { LocalTime } from '@/components/ui/local-time';
import { describeEvent } from '@/lib/format';
import type { TimelineEventDTO } from '@/lib/types';

// Newest-first list of score events in plain language.
export function Timeline({ events, names }: { events: TimelineEventDTO[]; names: { A: string; B: string } }) {
  if (events.length === 0) {
    return <p className="px-4 py-8 text-center text-mute">Score events will appear here as the match unfolds.</p>;
  }
  return (
    <ol className="divide-y divide-edge">
      {events.map((event) => {
        const text = describeEvent(event, names);
        return (
          <li key={event.id} className="flex items-start gap-4 px-4 py-3">
            <LocalTime iso={event.createdAt} variant="time" className="w-12 shrink-0 pt-0.5 font-display text-sm text-mute" />
            <div className="min-w-0">
              <p className="font-semibold">{text.title}</p>
              {text.detail && <p className="text-sm text-mute">{text.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
