// Match summary components used on the home page, live page, tournament page and schedule.
// MatchCard is the large scoreboard-style card; MatchRow is the compact one-line version.
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import { matchFormatLabel } from '@/lib/format';
import { BattleCard, BattleRowLine } from '@/components/battle/battle-card';
import type { AnyMatchSummary, MatchSummary, Side, TeamBrief } from '@/lib/types';
import { cn } from '@/lib/utils';

// Series score strings; empty for matches that have not produced a score.
function scoreText(match: MatchSummary): { a: string; b: string } {
  return match.status === 'UPCOMING' || match.status === 'CANCELLED'
    ? { a: '', b: '' }
    : { a: String(match.seriesScoreA), b: String(match.seriesScoreB) };
}

// Team column of a match card, dimmed when it lost and badged when it won.
function CardTeam({ team, won, lost, size }: { team: TeamBrief; won: boolean; lost: boolean; size: number }) {
  return (
    <div className={cn('flex min-w-0 flex-col items-center gap-2 text-center', lost && 'opacity-60')}>
      <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={size} className={won ? 'drop-shadow-[0_0_14px_rgba(255,200,87,0.55)]' : undefined} />
      <p className="line-clamp-2 text-balance font-display text-base font-semibold leading-tight sm:text-lg">{team.name}</p>
      {won && (
        <span className="chip border-gold/70 bg-gold/15 text-gold">
          <Trophy aria-hidden="true" className="size-3" />
          Winner
        </span>
      )}
    </div>
  );
}

// Large scoreboard-style card linking to the live page.
export function MatchCard({ match: any, large = false }: { match: AnyMatchSummary; large?: boolean }) {
  if (any.kind === 'BATTLE') return <BattleCard match={any} large={large} />;
  const match = any;
  const inPlay = match.status === 'LIVE' || match.status === 'PAUSED';
  const finished = match.status === 'FINISHED';
  const score = scoreText(match);
  const winner: Side | null = finished ? match.winner : null;

  return (
    <Link
      href={`/match/${match.id}`}
      className={cn('hud lift block', inPlay && 'hud-live hud-glow-live')}
    >
      <div className={cn('p-4 sm:p-5', large && 'sm:p-7')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold">{match.tournament.name}</p>
            <p className="truncate text-sm text-mute">{match.stage}</p>
          </div>
          <StatusBadge status={match.status} />
        </div>

        <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          <CardTeam team={match.teamA} won={winner === 'A'} lost={winner === 'B'} size={large ? 84 : 60} />
          <div className="text-center">
            {score.a === '' ? (
              <span className="score-num text-3xl text-mute">VS</span>
            ) : (
              <p className={cn('score-num flex items-center gap-2 text-cyan', large ? 'text-6xl sm:text-7xl' : 'text-5xl')}>
                <span>{score.a}</span>
                <span className="text-[0.55em] text-edge-hi">-</span>
                <span>{score.b}</span>
              </p>
            )}
            <p className="mt-1 text-xs text-mute">{matchFormatLabel(match.format, match.bestOf)}</p>
          </div>
          <CardTeam team={match.teamB} won={winner === 'B'} lost={winner === 'A'} size={large ? 84 : 60} />
        </div>

        <div className="mt-5 border-t border-edge pt-3 text-center text-sm">
          {match.currentMap ? (
            <p className="flex flex-wrap items-center justify-center gap-x-3">
              <span className="text-mute">
                Map {match.currentMap.number}
                {match.currentMap.name ? ` ${match.currentMap.name}` : ''}
              </span>
              <span className="score-num text-xl text-cyan">
                {match.currentMap.scoreA} - {match.currentMap.scoreB}
              </span>
            </p>
          ) : match.status === 'UPCOMING' ? (
            <LocalTime iso={match.scheduledAt} className="text-mute" />
          ) : match.status === 'CANCELLED' ? (
            <span className="text-mute">This match was cancelled</span>
          ) : finished && winner ? (
            <span className="text-mute">{winner === 'A' ? match.teamA.name : match.teamB.name} won the series</span>
          ) : (
            <span className="text-mute">Waiting for the next map</span>
          )}
        </div>
      </div>
    </Link>
  );
}

// Compact two-line row used in fixture and result lists.
export function MatchRow({ match: any }: { match: AnyMatchSummary }) {
  if (any.kind === 'BATTLE') return <BattleRowLine match={any} />;
  const match = any;
  const score = scoreText(match);
  const winner = match.status === 'FINISHED' ? match.winner : null;
  return (
    <Link
      href={`/match/${match.id}`}
      className="block border-b border-edge px-3 py-3 transition-colors last:border-b-0 hover:bg-volt/10"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className={cn('flex min-w-0 items-center justify-end gap-2', winner === 'B' && 'opacity-60')}>
          <span className="line-clamp-2 text-right font-semibold leading-tight">{match.teamA.name}</span>
          <TeamLogo name={match.teamA.name} tag={match.teamA.tag} logoUrl={match.teamA.logoUrl} size={32} />
        </div>
        <div className="score-num min-w-16 text-center text-xl text-cyan">{score.a === '' ? <span className="text-mute">vs</span> : `${score.a} - ${score.b}`}</div>
        <div className={cn('flex min-w-0 items-center gap-2', winner === 'A' && 'opacity-60')}>
          <TeamLogo name={match.teamB.name} tag={match.teamB.tag} logoUrl={match.teamB.logoUrl} size={32} />
          <span className="line-clamp-2 font-semibold leading-tight">{match.teamB.name}</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-mute">
        {match.status === 'UPCOMING' ? <LocalTime iso={match.scheduledAt} /> : <StatusBadge status={match.status} className="scale-90" />}
        <span>{match.stage}</span>
      </div>
    </Link>
  );
}

// List wrapper with an empty-state message.
export function MatchRows({ matches, empty }: { matches: AnyMatchSummary[]; empty: string }) {
  if (matches.length === 0) return <p className="border border-dashed border-edge-hi px-4 py-8 text-center text-mute">{empty}</p>;
  return (
    <div className="hud">
      <div className="py-1">
        {matches.map((match) => (
          <MatchRow key={match.id} match={match} />
        ))}
      </div>
    </div>
  );
}

// Responsive grid of match cards.
export function MatchCardGrid({ matches, large = false }: { matches: AnyMatchSummary[]; large?: boolean }) {
  return (
    <div className={cn('grid grid-cols-1 gap-5', large ? 'lg:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3')}>
      {matches.map((match) => (
        <MatchCard key={match.id} match={match} large={large} />
      ))}
    </div>
  );
}
