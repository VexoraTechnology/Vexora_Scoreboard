'use client';

// Renders a moment in the viewer's own time zone. Server HTML and hydration use UTC (so they match exactly),
// then the viewer's zone takes over on the client.
import { formatDateTime, formatTime } from '@/lib/format';
import { useViewerTimeZone } from '@/lib/client/hooks';

// Shows a moment in the viewer's time zone; UTC during server render keeps hydration identical.
export function LocalTime({ iso, variant = 'datetime', className }: { iso: string; variant?: 'datetime' | 'time'; className?: string }) {
  const timeZone = useViewerTimeZone();
  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {variant === 'time' ? formatTime(iso, timeZone) : formatDateTime(iso, timeZone)}
    </time>
  );
}
