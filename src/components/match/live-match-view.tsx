'use client';

// The public live match page: scoreboard, status banners, maps, stream, timeline and sharing.
// It receives server-rendered initial state, then follows the match over the real-time channel.
import { Maximize2, Minimize2, Pause } from 'lucide-react';
import Link from 'next/link';
import { MapStrip } from '@/components/match/map-strip';
import { Scoreboard } from '@/components/match/scoreboard';
import { ShareButtons } from '@/components/match/share-buttons';
import { StreamEmbed } from '@/components/match/stream-embed';
import { Timeline } from '@/components/match/timeline';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { useFullscreen } from '@/lib/client/hooks';
import { useMatchRealtime } from '@/lib/client/realtime-client';
import type { PublicMatchState } from '@/lib/types';
import { cn } from '@/lib/utils';

// Prominent status strip (paused, finished, cancelled, removed).
function Banner({ tone, children }: { tone: 'warn' | 'danger' | 'gold'; children: React.ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-center justify-center gap-3 border px-4 py-3 text-center font-display text-lg font-semibold',
        tone === 'warn' && 'border-gold/60 bg-gold/10 text-gold',
        tone === 'danger' && 'border-live/60 bg-live/10 text-[#ff9db0]',
        tone === 'gold' && 'border-gold/60 bg-gold/10 text-gold',
      )}
    >
      {children}
    </div>
  );
}

// Sentence for the screen-reader live region, so score changes are announced without moving focus.
function announcement(state: PublicMatchState): string {
  const current = state.maps.find((map) => map.number === state.currentMapNumber);
  const map = current ? ` Map ${current.number}: ${current.scoreA} to ${current.scoreB}.` : '';
  return `${state.teamA.name} ${state.seriesScoreA}, ${state.teamB.name} ${state.seriesScoreB}.${map} Match ${state.status.toLowerCase()}.`;
}

// The public match page: follows the match over the socket and renders scoreboard, maps, stream, timeline and sharing.
export function LiveMatchView({ initial, fallbackOrigin }: { initial: PublicMatchState; fallbackOrigin: string }) {
  const { state, removed } = useMatchRealtime(initial);
  const fullscreen = useFullscreen();
  const names = { A: state.teamA.name, B: state.teamB.name };
  const winnerName = state.winner ? names[state.winner] : null;
  const title = `${state.teamA.name} vs ${state.teamB.name}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/tournaments/${state.tournament.slug}`} className="block truncate font-display text-lg font-bold hover:text-cyan">
            {state.tournament.name}
          </Link>
          <p className="text-mute">{state.stage}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={state.status} />
          <ConnectionBadge />
          {fullscreen.supported && (
            <button type="button" onClick={() => void fullscreen.toggle()} className="btn btn-ghost btn-sm" aria-pressed={fullscreen.active}>
              {fullscreen.active ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
              {fullscreen.active ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
        </div>
      </div>

      {removed && <Banner tone="danger">This match was removed by the organiser.</Banner>}

      <Scoreboard state={state} />

      {state.status === 'PAUSED' && (
        <Banner tone="warn">
          <Pause aria-hidden="true" className="size-5" />
          Match paused. Play will resume shortly.
        </Banner>
      )}
      {state.status === 'FINISHED' && winnerName && (
        <Banner tone="gold">
          {winnerName} win the match {state.winner === 'A' ? `${state.seriesScoreA} - ${state.seriesScoreB}` : `${state.seriesScoreB} - ${state.seriesScoreA}`}
        </Banner>
      )}
      {state.status === 'CANCELLED' && <Banner tone="danger">This match was cancelled.</Banner>}

      <MapStrip state={state} />

      <div className={cn('grid grid-cols-1 gap-6', state.stream && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
        {state.stream && <StreamEmbed stream={state.stream} title={`${title} live stream`} />}
        <section aria-labelledby="timeline-heading" className={cn('hud', !state.stream && 'mx-auto w-full max-w-4xl')}>
          <h2 id="timeline-heading" className="border-b border-edge px-4 py-3 text-lg font-bold">
            Match timeline
          </h2>
          <div className="max-h-[32rem] overflow-y-auto" role="region" aria-label="Timeline events, scrollable" tabIndex={0}>
            <Timeline events={state.timeline} names={names} />
          </div>
        </section>
      </div>

      <ShareButtons path={`/match/${state.id}`} text={`${title} live on Vexora Esport`} fallbackOrigin={fallbackOrigin} />

      <div className="sr-only" aria-live="polite">
        {announcement(state)}
      </div>
    </div>
  );
}
