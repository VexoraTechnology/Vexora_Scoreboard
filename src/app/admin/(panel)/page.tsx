// Organiser dashboard: animated key numbers with trend sparklines, matches in play (both formats) with one-click scoring, and what is next.
import { Plus } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MODE_META } from '@/components/battle/mode-theme';
import { CountUp } from '@/components/motion/count-up';
import { Stagger, StaggerItem } from '@/components/motion/reveal';
import { EmptyState } from '@/components/ui/empty-state';
import { LocalTime } from '@/components/ui/local-time';
import { Sparkline } from '@/components/ui/sparkline';
import { StatusBadge } from '@/components/ui/status-badge';
import { requireOrganiserPage } from '@/lib/auth/page';
import { matchActivitySeries } from '@/lib/services/activity';
import { listAdminBattleMatches } from '@/lib/services/battle';
import { unreadMessageCount } from '@/lib/services/content';
import { getDashboardData } from '@/lib/services/dashboard';
import type { AdminBattleMatchDTO, AdminMatchDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

function MatchList({ children }: { children: ReactNode }) {
  return <div className="hud"><ul>{children}</ul></div>;
}

function MatchLine({ match, action }: { match: AdminMatchDTO; action: string }) {
  const started = match.status !== 'UPCOMING';
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3 last:border-b-0">
      <div className="min-w-0"><p className="truncate font-display text-xl font-bold uppercase">{match.teamA.name} <span className="text-mute">vs</span> {match.teamB.name}</p><p className="truncate text-sm text-mute">{match.tournament.name}, {match.stage}</p></div>
      <div className="flex items-center gap-3">
        {started ? <span className="score-num text-3xl text-cyan">{match.seriesScoreA} - {match.seriesScoreB}</span> : <LocalTime iso={match.scheduledAt} className="text-sm text-mute" />}
        <StatusBadge status={match.status} />
        <Link href={`/admin/matches/${match.id}`} className="btn btn-primary btn-sm">{action}</Link>
      </div>
    </li>
  );
}

function BattleLine({ match, action }: { match: AdminBattleMatchDTO; action: string }) {
  const meta = MODE_META[match.mode];
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3 last:border-b-0">
      <div className="flex min-w-0 items-center gap-3"><span className={cn('chip', meta.border, meta.text)}>{meta.label}</span><div className="min-w-0"><p className="truncate font-display text-xl font-bold uppercase">{match.tournamentName}, match {match.matchNumber}</p><p className="truncate text-sm text-mute">{match.mapName ?? 'No map'}</p></div></div>
      <div className="flex items-center gap-3">
        {match.status === 'UPCOMING' ? <LocalTime iso={match.scheduledAt} className="text-sm text-mute" /> : <span className="font-semibold text-alive">{match.aliveCount} / {match.participantCount} alive</span>}
        <StatusBadge status={match.status} />
        <Link href={`/admin/battle/${match.id}`} className="btn btn-primary btn-sm">{action}</Link>
      </div>
    </li>
  );
}

export default async function DashboardPage() {
  await requireOrganiserPage();
  const [data, battles, series, unread] = await Promise.all([getDashboardData(), listAdminBattleMatches(), matchActivitySeries(), unreadMessageCount()]);
  const liveBattles = battles.filter((match) => match.status === 'LIVE' || match.status === 'PAUSED');
  const upcomingBattles = battles.filter((match) => match.status === 'UPCOMING').slice(-4).reverse();
  const stats = [
    { label: 'Live matches', value: data.counts.live + liveBattles.length, color: '#ff2d55', accent: 'text-live' },
    { label: 'Upcoming matches', value: data.counts.upcoming + battles.filter((match) => match.status === 'UPCOMING').length, color: '#3b82ff', accent: 'text-volt' },
    { label: 'Tournaments', value: data.counts.tournaments, color: '#8b5cff', accent: 'text-violet' },
    { label: 'Unread messages', value: unread, color: '#22e6ff', accent: 'text-cyan' },
  ];
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-6xl"><span className="grad-text">Control room</span></h1><p className="mt-1 text-mute">Run live scoring, schedule matches and manage tournaments.</p></div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/battle?new=1" className="btn btn-primary"><Plus aria-hidden="true" className="size-4" /> New battle match</Link>
          <Link href="/admin/matches?new=1" className="btn btn-ghost">New head-to-head match</Link>
          <Link href="/admin/tournaments?new=1" className="btn btn-ghost">New tournament</Link>
        </div>
      </div>
      <Stagger>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {stats.map((stat) => (
            <StaggerItem key={stat.label}>
              <div className="hud lift h-full"><div className="p-5">
                <p className="text-sm font-semibold uppercase tracking-widest text-mute">{stat.label}</p>
                <p className={cn('score-num mt-2 text-6xl', stat.accent)}><CountUp value={stat.value} /></p>
                <Sparkline data={series} color={stat.color} className="mt-3 h-8 w-full" />
              </div></div>
            </StaggerItem>
          ))}
        </div>
      </Stagger>
      <section aria-labelledby="live-heading">
        <h2 id="live-heading" className="mb-3 text-4xl">Matches in play</h2>
        {data.live.length + liveBattles.length > 0 ? <MatchList>{liveBattles.map((match) => <BattleLine key={match.id} match={match} action="Open control room" />)}{data.live.map((match) => <MatchLine key={match.id} match={match} action="Open scoring" />)}</MatchList> : <EmptyState title="No matches are live">Start a match from the lists below.</EmptyState>}
      </section>
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-2">
        <section aria-labelledby="next-heading">
          <h2 id="next-heading" className="mb-3 text-4xl">Up next</h2>
          {data.upcoming.length + upcomingBattles.length > 0 ? <MatchList>{upcomingBattles.map((match) => <BattleLine key={match.id} match={match} action="Open" />)}{data.upcoming.map((match) => <MatchLine key={match.id} match={match} action="Open" />)}</MatchList> : <EmptyState title="Nothing scheduled">Create a match to get started.</EmptyState>}
        </section>
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="mb-3 text-4xl">Latest results</h2>
          {data.recent.length + battles.filter((match) => match.status === 'FINISHED').length > 0 ? <MatchList>{battles.filter((match) => match.status === 'FINISHED').slice(0, 3).map((match) => <BattleLine key={match.id} match={match} action="Review" />)}{data.recent.map((match) => <MatchLine key={match.id} match={match} action="Review" />)}</MatchList> : <EmptyState title="No finished matches yet" />}
        </section>
      </div>
    </div>
  );
}
