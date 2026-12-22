'use client';

// Cinematic full-screen hero: arena floor, sweeping light beams, floating particles and scroll parallax, with the featured match beside the headline.
import { useScroll, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, type ReactNode } from 'react';
import { Countdown } from '@/components/home/countdown';
import { ParticleField } from '@/components/motion/particles';
import { Stagger, StaggerItem } from '@/components/motion/reveal';
import type { AnyMatchSummary } from '@/lib/types';

export function Hero({ liveCount, next, featured }: { liveCount: number; next: AnyMatchSummary | null; featured: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const floorY = useTransform(scrollYProgress, [0, 1], ['0%', '25%']);
  const beamsY = useTransform(scrollYProgress, [0, 1], ['0%', '40%']);
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '-12%']);
  return (
    <section ref={ref} aria-label="Welcome" className="relative isolate -mx-4 -mt-8 flex min-h-[min(calc(100dvh-4rem),56rem)] items-center overflow-hidden px-4 py-16 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <m.div style={{ y: beamsY }} className="absolute inset-x-[-10%] top-[-20%] h-[90%]">
          <div className="absolute left-[18%] top-0 h-full w-[34%] origin-top animate-beam bg-[conic-gradient(from_180deg_at_50%_0%,transparent_40%,rgb(34_230_255/0.35)_50%,transparent_60%)] blur-md" />
          <div className="absolute right-[12%] top-0 h-full w-[34%] origin-top animate-beam bg-[conic-gradient(from_180deg_at_50%_0%,transparent_40%,rgb(139_92_255/0.4)_50%,transparent_60%)] blur-md [animation-direction:alternate-reverse] [animation-duration:11s]" />
        </m.div>
        <m.div style={{ y: floorY }} className="absolute inset-x-[-20%] bottom-[-6%] h-[55%]"><div className="arena-floor absolute inset-0" /></m.div>
        <div className="absolute inset-0 bg-[radial-gradient(900px_500px_at_70%_30%,rgb(255_61_166/0.14),transparent_65%),radial-gradient(700px_420px_at_20%_70%,rgb(34_230_255/0.12),transparent_65%)]" />
        <ParticleField className="absolute inset-0 size-full" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_60%,var(--color-void))]" />
      </div>
      <m.div style={{ y: textY }} className="mx-auto grid w-full max-w-[1760px] items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <Stagger gap={0.09} delay={0.15} className="space-y-7">
          <StaggerItem>
            {liveCount > 0 ? (
              <Link href="/live" className="glass inline-flex items-center gap-3 px-4 py-2 transition-colors hover:border-live">
                <span aria-hidden="true" className="relative flex size-3"><span className="absolute inline-flex size-full animate-live-ping rounded-full bg-live" /><span className="relative inline-flex size-3 rounded-full bg-live" /></span>
                <span className="font-display text-xl font-bold uppercase tracking-wide">{liveCount} {liveCount === 1 ? 'match' : 'matches'} live now</span>
              </Link>
            ) : next ? (
              <Link href={`/match/${next.id}`} className="glass inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 transition-colors hover:border-cyan">
                <span className="font-display text-xl font-bold uppercase tracking-wide text-mute">Next match in</span>
                <Countdown target={next.scheduledAt} className="font-display text-2xl font-bold text-cyan" />
              </Link>
            ) : null}
          </StaggerItem>
          <StaggerItem><h1 className="max-w-4xl text-balance text-5xl sm:text-7xl xl:text-8xl"><span className="grad-text glow-text">Every elimination. The instant it lands.</span></h1></StaggerItem>
          <StaggerItem><p className="max-w-xl text-xl text-mute sm:text-2xl">Live battle-royale leaderboards and head-to-head scores from Vexora Esport. Squads, duos and solo players re-rank the moment the organiser enters a result.</p></StaggerItem>
          <StaggerItem className="flex flex-wrap gap-3">
            <Link href="/live" className="btn btn-primary btn-lg"><span aria-hidden="true" className="size-2.5 rounded-full bg-white shadow-[0_0_10px_#fff]" /> Watch live</Link>
            <Link href="/standings" className="btn btn-ghost btn-lg">View standings</Link>
            <Link href="/schedule" className="btn btn-ghost btn-lg">Schedule</Link>
          </StaggerItem>
        </Stagger>
        <m.div initial={{ opacity: 0, scale: 0.94, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.35, ease: [0.22, 0.8, 0.2, 1] }} className="relative mx-auto w-full max-w-xl">
          {featured ?? (
            <div className="relative animate-float">
              <div aria-hidden="true" className="absolute inset-8 rounded-full bg-gradient-to-br from-cyan/30 to-violet/40 blur-3xl" />
              <Image src="/logo.png" alt="Vexora Esport logo" width={720} height={720} unoptimized priority className="relative w-full drop-shadow-[0_0_40px_rgba(34,230,255,0.4)]" />
            </div>
          )}
        </m.div>
      </m.div>
    </section>
  );
}
