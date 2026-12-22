'use client';

// Live countdown to a start time (ticks every second; dashes during server render, "Starting" once reached).
import { useNow } from '@/lib/client/hooks';

export function Countdown({ target, className }: { target: string; className?: string }) {
  const now = useNow();
  const left = Math.max(0, new Date(target).getTime() - now);
  const parts = [Math.floor(left / 86_400_000), Math.floor(left / 3_600_000) % 24, Math.floor(left / 60_000) % 60, Math.floor(left / 1000) % 60];
  const labels = ['d', 'h', 'm', 's'];
  return (
    <time dateTime={target} className={className} aria-label={now === 0 ? 'Countdown' : left === 0 ? 'Starting now' : `Starts in ${parts[0]} days ${parts[1]} hours ${parts[2]} minutes`}>
      {now === 0 ? '-- : -- : --' : left === 0 ? 'Starting' : parts.map((value, index) => (index === 0 && value === 0 ? null : <span key={labels[index]} className="mr-1.5 tabular-nums">{String(value).padStart(2, '0')}<span className="text-mute">{labels[index]}</span></span>))}
    </time>
  );
}
