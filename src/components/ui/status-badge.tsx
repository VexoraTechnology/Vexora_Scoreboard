// Status pills. LIVE carries the red pulsing "on air" dot; every status has a text label so colour is never the only cue.
import { Ban, Crown, Skull } from 'lucide-react';
import { MATCH_STATUS_LABEL } from '@/lib/format';
import type { BoardStatus, MatchStatus, StandingStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const MATCH_STYLES: Record<MatchStatus, string> = {
  DRAFT: 'border-dashed border-edge-hi bg-white/5 text-mute',
  UPCOMING: 'border-volt/60 bg-volt/10 text-[#8fb8ff]',
  LIVE: 'border-live/70 bg-live/12 text-[#ff9db0]',
  PAUSED: 'border-gold/60 bg-gold/10 text-gold',
  FINISHED: 'border-edge-hi bg-white/5 text-mute',
  CANCELLED: 'border-edge-hi bg-white/5 text-mute line-through decoration-mute/60',
};

// Match status pill; LIVE gets the pulsing red on-air dot.
export function StatusBadge({ status, className }: { status: MatchStatus; className?: string }) {
  return (
    <span className={cn('chip', MATCH_STYLES[status], className)}>
      {status === 'LIVE' && (
        <span aria-hidden="true" className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-live-ping rounded-full bg-live" />
          <span className="relative inline-flex size-2 rounded-full bg-live" />
        </span>
      )}
      {MATCH_STATUS_LABEL[status]}
    </span>
  );
}

// Kept outside the dimmed cell wrapper in the standings table, so "Eliminated" stays fully readable.
export function StandingBadge({ status, className }: { status: StandingStatus; className?: string }) {
  if (status === 'ELIMINATED') {
    return <span className={cn('chip border-live/60 bg-live/10 text-[#ff9db0]', className)}>Eliminated</span>;
  }
  if (status === 'CHAMPION') {
    return (
      <span className={cn('chip border-gold/70 bg-gold/15 text-gold', className)}>
        <Crown aria-hidden="true" className="size-3.5" />
        Champion
      </span>
    );
  }
  return <span className={cn('chip border-cyan/40 bg-cyan/8 text-cyan', className)}>Active</span>;
}

// Leaderboard statuses: green Alive, red Eliminated, gold Winner, solid red Disqualified.
export function BoardBadge({ status, className }: { status: BoardStatus; className?: string }) {
  if (status === 'WINNER') return <span className={cn('chip border-gold/80 bg-gold/20 text-gold shadow-[0_0_16px_rgba(255,201,77,0.35)]', className)}><Crown aria-hidden="true" className="size-3.5" />Winner</span>;
  if (status === 'ELIMINATED') return <span className={cn('chip border-live/70 bg-live/12 text-[#ff9db0]', className)}><Skull aria-hidden="true" className="size-3.5" />Eliminated</span>;
  if (status === 'DISQUALIFIED') return <span className={cn('chip border-live bg-live/35 text-white', className)}><Ban aria-hidden="true" className="size-3.5" />Disqualified</span>;
  return <span className={cn('chip border-alive/60 bg-alive/10 text-alive', className)}><span aria-hidden="true" className="size-2 rounded-full bg-alive shadow-[0_0_8px_#2dff9b]" />Alive</span>;
}
