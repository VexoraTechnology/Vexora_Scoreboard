// Feed cards for battle-royale matches: top three leaders, alive meter and status.
import Link from 'next/link';
import { MODE_META } from '@/components/battle/mode-theme';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import type { BattleSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

export function BattleCard({ match, large = false }: { match: BattleSummary; large?: boolean }) {
  const inPlay = match.status === 'LIVE' || match.status === 'PAUSED';
  const meta = MODE_META[match.mode];
  return (
    <Link href={`/match/${match.id}`} data-mode={match.mode} className={cn('hud hud-mode lift block', inPlay && 'hud-live hud-glow-live')}>
      <div className={cn('p-5', large && 'sm:p-7')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold uppercase">{match.standalone ? (match.title ?? match.tournament.name) : match.tournament.name}</p>
            <p className="text-mute">{match.standalone ? [match.game, match.modeLabel].filter(Boolean).join(', ') : `Match ${match.matchNumber}${match.mapName ? `, ${match.mapName}` : ''}`}</p>
          </div>
          <StatusBadge status={match.status} />
        </div>
        {match.leaders.length > 0 && match.status !== 'UPCOMING' ? (
          <ol className="mt-4 space-y-2">
            {match.leaders.map((leader, index) => (
              <li key={leader.participantId} className={cn('flex items-center gap-3', leader.status === 'ELIMINATED' && 'opacity-60')}>
                <span className={cn('score-num w-7 text-3xl', index === 0 && 'text-gold')}>{index + 1}</span>
                <TeamLogo name={leader.name} tag={leader.tag ?? undefined} logoUrl={leader.avatarUrl ?? leader.logoUrl} size={34} hex />
                <span className="min-w-0 flex-1 truncate font-display text-xl font-bold uppercase">{leader.name}</span>
                <span className="score-num text-3xl text-cyan">{leader.totalPoints}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-6 text-center text-mute">{match.status === 'CANCELLED' ? 'This match was cancelled' : <LocalTime iso={match.scheduledAt} />}</p>
        )}
        <div className="mt-5 flex items-center justify-between gap-3 text-sm">
          <span className={cn('chip', meta.border, meta.text)}>{meta.label}</span>
          {match.status !== 'UPCOMING' && match.status !== 'CANCELLED' ? <span className="font-semibold text-alive">{match.aliveCount} / {match.participantCount} alive</span> : <span className="text-mute">{match.participantCount} {meta.plural}</span>}
        </div>
      </div>
    </Link>
  );
}

export function BattleRowLine({ match }: { match: BattleSummary }) {
  const meta = MODE_META[match.mode];
  const leader = match.leaders[0];
  return (
    <Link href={`/match/${match.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-white/10 px-3 py-3 transition-colors last:border-b-0 hover:bg-cyan/10">
      <span className={cn('chip', meta.border, meta.text)}>{meta.label}</span>
      <span className="min-w-0 flex-1 truncate font-display text-xl font-bold uppercase">{match.standalone ? (match.title ?? match.tournament.name) : `${match.tournament.name}, match ${match.matchNumber}`}</span>
      {match.status === 'UPCOMING' ? <LocalTime iso={match.scheduledAt} className="text-sm text-mute" /> : <StatusBadge status={match.status} className="scale-90" />}
      {leader && match.status !== 'UPCOMING' && <span className="text-sm text-mute">Leader <span className="font-display text-lg font-bold uppercase text-ice">{leader.name}</span> <span className="font-display text-lg font-bold text-cyan">{leader.totalPoints}</span></span>}
    </Link>
  );
}
