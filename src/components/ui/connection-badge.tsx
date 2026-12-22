'use client';

// Shows whether live updates are flowing. "Reconnecting..." appears the moment the connection drops,
// and the page resyncs automatically when it returns.
import { Loader2, Radio } from 'lucide-react';
import { useConnectionStatus } from '@/lib/client/realtime-client';
import { cn } from '@/lib/utils';

// Live-update indicator that flips to Reconnecting... as soon as the socket drops.
export function ConnectionBadge({ className }: { className?: string }) {
  const status = useConnectionStatus();
  const connected = status === 'connected';
  return (
    <span
      role="status"
      className={cn(
        'chip',
        connected ? 'border-cyan/40 bg-cyan/8 text-cyan' : 'border-gold/60 bg-gold/10 text-gold',
        className,
      )}
    >
      {connected ? <Radio aria-hidden="true" className="size-3.5" /> : <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />}
      {status === 'connected' ? 'Live updates on' : status === 'connecting' ? 'Connecting...' : 'Reconnecting...'}
    </span>
  );
}
