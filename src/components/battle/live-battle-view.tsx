'use client';

// Public battle-royale match page: broadcast header, big live leaderboard, timeline, stream and sharing.
// Starts from the server-rendered state, then follows the match over the socket (and resyncs after every reconnect).
import { Crown, Maximize2, Minimize2, Pause, Tv } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { BattleTimeline } from '@/components/battle/battle-timeline';
import { fromBattleRow, Leaderboard } from '@/components/battle/leaderboard';
import { MODE_META } from '@/components/battle/mode-theme';
import { ShareButtons } from '@/components/match/share-buttons';
import { StreamEmbed } from '@/components/match/stream-embed';
import { celebrate } from '@/components/motion/confetti';
import { AnimatedScore } from '@/components/ui/animated-score';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Switch } from '@/components/ui/switch';
import { useBigScreen, useFullscreen } from '@/lib/client/hooks';
import { useMatchRealtime } from '@/lib/client/realtime-client';
import type { PublicBattleState } from '@/lib/types';
import { cn } from '@/lib/utils';

function Stat({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('glass px-4 py-3', wide && 'col-span-2 lg:col-span-1')}>
      <p className="text-sm font-semibold uppercase tracking-widest text-mute">{label}</p>
      <div className="mt-1 text-4xl">{children}</div>
    </div>
  );
}

export function LiveBattleView({ initial, fallbackOrigin }: { initial: PublicBattleState; fallbackOrigin: string }) {
  const { state, removed } = useMatchRealtime(initial);
  const [bigScreen, setBigScreen] = useBigScreen();
  const fullscreen = useFullscreen();
  const meta = MODE_META[state.mode];
  const previous = useRef(state.status);

  useEffect(() => {
    if (previous.current !== 'FINISHED' && state.status === 'FINISHED') void celebrate();
    previous.current = state.status;
  }, [state.status]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('screen')) setBigScreen(true);
    return () => setBigScreen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leader = state.rows[0];
  const title = state.standalone ? (state.title ?? state.tournament.name) : `${state.tournament.name} match ${state.matchNumber}`;
  return (
    <div className="space-y-6" data-mode={state.mode}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {state.standalone ? <span className="block truncate font-display text-xl font-bold uppercase">{state.tournament.game}</span> : <Link href={`/tournaments/${state.tournament.slug}`} className="block truncate font-display text-xl font-bold uppercase hover:text-cyan">{state.tournament.name}</Link>}
          <p className="text-mute">{state.standalone ? `${state.modeLabel ?? meta.label} mode` : `${meta.label} mode, ${meta.shape}`}</p>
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
      {removed && <p role="status" className="border border-live/60 bg-live/10 px-4 py-3 text-center font-display text-xl font-bold uppercase text-[#ff9db0]">This match was removed by the organiser.</p>}
      <section aria-label="Match header" className={cn('hud hud-mode', state.status === 'LIVE' ? 'hud-glow-live' : 'hud-glow')}>
        <div className="grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:items-center">
          <div className="col-span-2 lg:col-span-1">
            <h1 className="text-5xl sm:text-7xl"><span className="grad-text">{state.standalone ? (state.title ?? state.tournament.name) : `Match ${state.matchNumber}`}</span></h1>
            <p className="mt-2 text-xl text-mute">{state.mapName ? `Map: ${state.mapName}` : state.standalone ? state.tournament.game : 'Map to be announced'}</p>
          </div>
          <Stat label="Alive"><span className="flex items-end gap-1"><AnimatedScore value={state.aliveCount} label="Alive" className="text-alive" /><span className="pb-1 text-2xl text-mute">/ {state.participantCount}</span></span></Stat>
          <Stat label="Eliminations"><AnimatedScore value={state.rows.reduce((sum, row) => sum + row.kills, 0)} label="Total eliminations" /></Stat>
          <Stat label="Leader" wide><span className="block truncate text-3xl text-gold">{leader?.name ?? '-'}</span><span className="text-lg text-mute">{leader ? `${leader.totalPoints} points` : ''}</span></Stat>
        </div>
      </section>
      {state.status === 'PAUSED' && <p role="status" className="flex items-center justify-center gap-3 border border-gold/60 bg-gold/10 px-4 py-3 font-display text-xl font-bold uppercase text-gold"><Pause aria-hidden="true" className="size-5" /> Match paused, play resumes shortly</p>}
      {state.status === 'FINISHED' && leader && <p role="status" className="flex items-center justify-center gap-3 border border-gold/70 bg-gradient-to-r from-gold/25 via-gold/10 to-gold/25 px-4 py-4 font-display text-2xl font-bold uppercase text-gold"><Crown aria-hidden="true" className="size-6" /> {leader.name} wins the match</p>}
      {state.status === 'CANCELLED' && <p role="status" className="border border-live/60 bg-live/10 px-4 py-3 text-center font-display text-xl font-bold uppercase text-[#ff9db0]">This match was cancelled.</p>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Leaderboard rows={state.rows.map(fromBattleRow)} mode={state.mode} variant="match" caption={`${title} leaderboard`} />
        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          {state.stream && <StreamEmbed stream={state.stream} title={`${title} live stream`} />}
          <section aria-labelledby="timeline-heading" className="hud">
            <h2 id="timeline-heading" className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-2xl"><Tv aria-hidden="true" className="size-5 text-cyan" /> Match timeline</h2>
            <div className="max-h-[34rem] overflow-y-auto" role="region" aria-label="Timeline events, scrollable" tabIndex={0}><BattleTimeline events={state.timeline} /></div>
          </section>
        </aside>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ShareButtons path={`/match/${state.id}`} text={`${title} live on Vexora Esport`} fallbackOrigin={fallbackOrigin} />
        <Switch checked={bigScreen} onChange={setBigScreen} label="Big-screen mode" hint="Hides the site chrome and scales everything up" className="w-80" />
      </div>
      <div className="sr-only" aria-live="polite">{leader ? `${leader.name} leads with ${leader.totalPoints} points. ${state.aliveCount} of ${state.participantCount} still alive.` : ''}</div>
    </div>
  );
}
