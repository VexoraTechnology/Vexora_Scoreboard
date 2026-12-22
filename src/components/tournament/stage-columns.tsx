// Bracket / group-stage view: one column per stage (Group A, Quarterfinal, Final ...), ordered by schedule,
// each listing its matches with scores and the winner highlighted. Scrolls sideways on small screens.
import Link from 'next/link';
import { EmptyState } from '@/components/ui/empty-state';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import type { AnyMatchSummary, MatchSummary, Side } from '@/lib/types';
import { cn } from '@/lib/utils';

// One team line inside a bracket card; the winner is highlighted.
function TeamLine({ match, side }: { match: MatchSummary; side: Side }) {
  const team = side === 'A' ? match.teamA : match.teamB;
  const score = side === 'A' ? match.seriesScoreA : match.seriesScoreB;
  const started = match.status !== 'UPCOMING' && match.status !== 'CANCELLED';
  const won = match.status === 'FINISHED' && match.winner === side;
  const lost = match.status === 'FINISHED' && match.winner !== null && match.winner !== side;
  return (
    <div className={cn('flex items-center gap-3 border-l-2 px-3 py-2', won ? 'border-cyan bg-cyan/8' : 'border-transparent', lost && 'opacity-55')}>
      <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={26} />
      <span className={cn('min-w-0 flex-1 truncate', won ? 'font-bold' : 'font-medium')}>{team.name}</span>
      <span className="score-num text-lg tabular-nums">{started ? score : ''}</span>
    </div>
  );
}

// Bracket/group view: one column per stage in schedule order, scrolling sideways on small screens.
export function StageColumns({ stages: all }: { stages: Array<{ stage: string; matches: AnyMatchSummary[] }> }) {
  const stages = all.map(({ stage, matches }) => ({ stage, matches: matches.filter((match): match is MatchSummary => match.kind === 'VERSUS') })).filter((group) => group.matches.length > 0);
  if (stages.length === 0) {
    return <EmptyState title="The bracket is not set yet">Matches will be laid out by stage as soon as the organiser schedules them.</EmptyState>;
  }
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
      <ol className="flex gap-5">
        {stages.map(({ stage, matches }) => (
          <li key={stage} className="w-72 shrink-0 sm:w-80">
            <h3 className="mb-3 font-display text-lg font-bold">{stage}</h3>
            <ul className="space-y-3">
              {matches.map((match) => (
                <li key={match.id}>
                  <Link
                    href={`/match/${match.id}`}
                    className={cn('block border bg-panel/80 transition-colors hover:border-cyan', match.status === 'LIVE' ? 'border-live/70' : 'border-edge')}
                  >
                    <TeamLine match={match} side="A" />
                    <div className="border-t border-edge/70" />
                    <TeamLine match={match} side="B" />
                    <div className="flex items-center justify-between gap-2 border-t border-edge/70 px-3 py-1.5 text-xs text-mute">
                      {match.status === 'UPCOMING' ? <LocalTime iso={match.scheduledAt} /> : <StatusBadge status={match.status} className="scale-90" />}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
