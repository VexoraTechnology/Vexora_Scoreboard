// Home page sections: game modes, tournament carousel, podium, stats strip and sponsor marquee.
import { ArrowRight, Crown } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { MODE_META } from '@/components/battle/mode-theme';
import { CountUp } from '@/components/motion/count-up';
import { Reveal } from '@/components/motion/reveal';
import { TournamentCard } from '@/components/tournament/tournament-card';
import { TeamLogo } from '@/components/ui/team-logo';
import type { HomeData, Podium as PodiumData } from '@/lib/services/home';
import type { BattleMode, TournamentBrief } from '@/lib/types';
import { cn } from '@/lib/utils';

export function ModeCards() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {(['SQUAD', 'DUO', 'SOLO'] as BattleMode[]).map((mode, index) => {
        const meta = MODE_META[mode];
        return (
          <Reveal key={mode} delay={index * 0.08} scale>
            <Link href={`/modes/${mode.toLowerCase()}`} data-mode={mode} className="hud hud-mode lift group block h-full">
              <div className="relative h-full overflow-hidden p-6">
                <div aria-hidden="true" className={cn('absolute -right-10 -top-10 size-44 rounded-full opacity-25 blur-3xl transition-opacity duration-500 group-hover:opacity-60', meta.bg)} />
                <p className={cn('font-display text-lg font-bold uppercase tracking-[0.25em]', meta.text)}>{meta.shape}</p>
                <h3 className="mt-2 text-6xl">{meta.label}</h3>
                <p className="mt-3 text-mute">{meta.blurb}</p>
                <span className={cn('mt-5 inline-flex items-center gap-2 font-display text-xl font-bold uppercase transition-all group-hover:gap-3', meta.text)}>Explore {meta.label.toLowerCase()} <ArrowRight aria-hidden="true" className="size-5" /></span>
              </div>
            </Link>
          </Reveal>
        );
      })}
    </div>
  );
}

export function TournamentCarousel({ tournaments }: { tournaments: TournamentBrief[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" role="list" aria-label="Active and upcoming tournaments">
      {tournaments.map((tournament) => (
        <div key={tournament.id} role="listitem" className="w-[85vw] max-w-sm shrink-0 snap-start sm:w-96"><TournamentCard tournament={tournament} tilt /></div>
      ))}
    </div>
  );
}

const PODIUM = [
  { place: 2, height: 'h-44', ring: 'from-[#e3eaf7] to-[#8f9ab0]', text: 'text-[#dfe6f5]' },
  { place: 1, height: 'h-60', ring: 'from-[#ffe08a] to-[#ffae1f]', text: 'text-gold' },
  { place: 3, height: 'h-36', ring: 'from-[#f0b27a] to-[#a8642c]', text: 'text-[#e1a46a]' },
] as const;

export function Podium({ podium }: { podium: PodiumData }) {
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-3 items-end gap-3 sm:gap-6">
      {PODIUM.map((slot, index) => {
        const entry = podium.entries.find((candidate) => candidate.rank === slot.place) ?? podium.entries[slot.place - 1];
        if (!entry) return <div key={slot.place} />;
        return (
          <Reveal key={slot.place} delay={[0.25, 0.05, 0.4][index]}>
            <div className="flex flex-col items-center gap-3 text-center">
              {slot.place === 1 && <Crown aria-hidden="true" className="size-9 text-gold drop-shadow-[0_0_14px_rgba(255,201,77,0.8)]" />}
              <span className={cn('hex inline-flex bg-gradient-to-br p-[3px]', slot.ring)}><TeamLogo name={entry.name} tag={entry.tag ?? undefined} logoUrl={entry.avatarUrl ?? entry.logoUrl} size={slot.place === 1 ? 92 : 68} className="hex bg-panel" /></span>
              <p className="line-clamp-2 font-display text-xl font-bold uppercase leading-tight sm:text-2xl">{entry.name}</p>
              <div className={cn('hud w-full', slot.height)}>
                <div className="flex h-full flex-col items-center justify-center gap-1 p-2">
                  <span className={cn('score-num text-6xl sm:text-7xl', slot.text)}>{slot.place}</span>
                  <span className="score-num text-3xl text-cyan">{entry.points}</span>
                  <span className="text-sm text-mute">{entry.detail}</span>
                </div>
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}

export function StatsStrip({ stats }: { stats: HomeData['stats'] }) {
  const items = [{ label: 'Tournaments hosted', value: stats.tournaments, prefix: '' }, { label: 'Teams and players registered', value: stats.competitors, prefix: '' }, { label: 'Matches played', value: stats.matches, prefix: '' }, ...(stats.prize ? [{ label: 'Prize pool', value: stats.prize.amount, prefix: stats.prize.symbol }] : [])];
  return (
    <dl className={cn('grid grid-cols-2 gap-px bg-white/10', items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((item) => (
        <div key={item.label} className="bg-void/80 px-5 py-7 text-center backdrop-blur">
          <dd className="score-num text-5xl text-cyan glow-text sm:text-7xl"><CountUp value={item.value} prefix={item.prefix} /></dd>
          <dt className="mt-2 text-sm font-semibold uppercase tracking-widest text-mute">{item.label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function SponsorMarquee({ sponsors }: { sponsors: HomeData['sponsors'] }) {
  if (sponsors.length === 0) return null;
  const loop = [...sponsors, ...sponsors];
  return (
    <section aria-label="Partners" className="marquee relative overflow-hidden border-y border-white/10 py-6 [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
      <ul className="marquee-track items-center">
        {loop.map((sponsor, index) => {
          const content = sponsor.logoUrl ? <Image src={sponsor.logoUrl} alt={sponsor.name} width={160} height={48} unoptimized className="h-10 w-auto max-w-40 object-contain opacity-70 grayscale transition-all hover:opacity-100 hover:grayscale-0" /> : <span className="font-display text-3xl font-bold uppercase tracking-widest text-mute transition-colors hover:text-cyan">{sponsor.name}</span>;
          return (
            <li key={`${sponsor.id}-${index}`} aria-hidden={index >= sponsors.length} className="mr-14 shrink-0">
              {sponsor.websiteUrl ? <a href={sponsor.websiteUrl} target="_blank" rel="noopener noreferrer" tabIndex={index >= sponsors.length ? -1 : 0}>{content}<span className="sr-only"> (opens in a new tab)</span></a> : content}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
