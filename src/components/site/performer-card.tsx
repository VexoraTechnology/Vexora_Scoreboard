'use client';

// One featured player: spotlight card (React Bits) with count-up stats. Both effects respect reduced motion on their own.
import { Star } from 'lucide-react';
import CountUp from '@/components/bits/CountUp';
import SpotlightCard from '@/components/bits/SpotlightCard';
import { TeamLogo } from '@/components/ui/team-logo';
import type { TopPerformerDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

export function PerformerCard({ performer, rank }: { performer: TopPerformerDTO; rank: number }) {
  return (
    <SpotlightCard spotlightColor="rgba(34, 230, 255, 0.35)" intensity={0.2} style={{ borderRadius: 0, padding: 0 }} className="h-full">
      <article aria-label={`${performer.playerName}, ${performer.teamName}`} className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start gap-4">
          <span aria-hidden="true" className={cn('score-num w-10 shrink-0 text-center text-5xl', rank === 1 && 'text-gold')}>{rank}</span>
          <TeamLogo name={performer.playerName} logoUrl={performer.photoUrl} size={64} hex />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-3xl font-bold uppercase leading-tight">{performer.playerName}</h2>
            <p className="truncate text-mute">{performer.teamName}</p>
            {performer.isMvp && <p className="chip mt-2 border-gold/60 text-gold"><Star aria-hidden="true" className="size-3" /> MVP</p>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-center">
          <div className="glass px-3 py-2"><dt className="text-sm uppercase tracking-widest text-mute">Kills</dt><dd className="score-num text-4xl"><CountUp to={performer.kills} duration={1.2} /></dd></div>
          <div className="glass px-3 py-2"><dt className="text-sm uppercase tracking-widest text-mute">Points</dt><dd className="score-num text-4xl text-cyan"><CountUp to={performer.points} duration={1.2} /></dd></div>
        </dl>
        {performer.notes && <p className="text-mute">{performer.notes}</p>}
      </article>
    </SpotlightCard>
  );
}
