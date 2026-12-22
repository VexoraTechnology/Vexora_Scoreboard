// Tournament summary card for the home page and tournament list.
import Link from 'next/link';
import { Calendar, Trophy, Users } from 'lucide-react';
import { TeamLogo } from '@/components/ui/team-logo';
import { formatDateRange, formatPrizePool } from '@/lib/format';
import { MODE_META } from '@/components/battle/mode-theme';
import { TiltCard } from '@/components/motion/tilt-card';
import type { TournamentBrief, TournamentStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

export const TOURNAMENT_STATUS_LABEL: Record<TournamentStatus, string> = { UPCOMING: 'Upcoming', ONGOING: 'Ongoing', COMPLETED: 'Completed' };
export const FORMAT_LABEL: Record<TournamentBrief['format'], string> = {
  SINGLE_ELIMINATION: 'Single elimination',
  DOUBLE_ELIMINATION: 'Double elimination',
  ROUND_ROBIN: 'Round robin',
  GROUP_STAGE: 'Group stage',
  SWISS: 'Swiss',
  BATTLE_ROYALE: 'Battle royale',
};

// Up to three initials used as the logo fallback.
export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

// Status pill for a tournament.
export function TournamentStatusChip({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={cn(
        'chip',
        status === 'ONGOING' && 'border-live/70 bg-live/12 text-[#ff9db0]',
        status === 'UPCOMING' && 'border-volt/60 bg-volt/10 text-[#8fb8ff]',
        status === 'COMPLETED' && 'border-edge-hi bg-white/5 text-mute',
      )}
    >
      {TOURNAMENT_STATUS_LABEL[status]}
    </span>
  );
}

// Summary card: logo, game, dates, prize pool, team count and format.
export function ModeChip({ mode }: { mode: TournamentBrief['mode'] }) {
  if (mode === 'VERSUS') return <span className="chip border-volt/60 text-[#8fb8ff]">Versus</span>;
  return <span className={cn('chip', MODE_META[mode].border, MODE_META[mode].text)}>{MODE_META[mode].label}</span>;
}

export function TournamentCard({ tournament, tilt = false }: { tournament: TournamentBrief; tilt?: boolean }) {
  const card = (
    <Link href={`/tournaments/${tournament.slug}`} data-mode={tournament.mode} className={cn('hud lift block', tournament.mode !== 'VERSUS' && 'hud-mode')}>
      <div className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start gap-4">
          <TeamLogo name={tournament.name} tag={initials(tournament.name)} logoUrl={tournament.logoUrl} size={56} />
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-xl font-bold leading-tight">{tournament.name}</h3>
            <p className="mt-1 text-mute">{tournament.game}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <TournamentStatusChip status={tournament.status} />
            <ModeChip mode={tournament.mode} />
          </div>
        </div>
        <dl className="mt-auto grid grid-cols-1 gap-2 text-sm text-mute">
          <div className="flex items-center gap-2">
            <Calendar aria-hidden="true" className="size-4 shrink-0 text-volt" />
            <dt className="sr-only">Dates</dt>
            <dd>{formatDateRange(tournament.startDate, tournament.endDate)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Trophy aria-hidden="true" className="size-4 shrink-0 text-gold" />
            <dt className="sr-only">Prize pool</dt>
            <dd>{formatPrizePool(tournament.prizePool)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Users aria-hidden="true" className="size-4 shrink-0 text-violet" />
            <dt className="sr-only">Teams</dt>
            <dd>
              {tournament.teamCount} {tournament.mode === 'SOLO' ? 'players' : tournament.mode === 'DUO' ? 'duos' : tournament.mode === 'SQUAD' ? 'squads' : 'teams'}, {FORMAT_LABEL[tournament.format].toLowerCase()}
            </dd>
          </div>
        </dl>
      </div>
    </Link>
  );
  return tilt ? <TiltCard className="h-full">{card}</TiltCard> : card;
}

// Responsive grid of tournament cards.
export function TournamentGrid({ tournaments }: { tournaments: TournamentBrief[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      {tournaments.map((tournament) => (
        <TournamentCard key={tournament.id} tournament={tournament} />
      ))}
    </div>
  );
}
