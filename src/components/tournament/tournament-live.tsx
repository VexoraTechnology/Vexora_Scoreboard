'use client';

// Real-time body of a tournament page: live matches, standings, bracket/stages, upcoming and completed matches.
import Link from 'next/link';
import { MatchCardGrid, MatchRows } from '@/components/match/match-card';
import { StandingsTable } from '@/components/standings/standings-table';
import { StageColumns } from '@/components/tournament/stage-columns';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { useFeed } from '@/lib/client/realtime-client';
import { groupByStage, selectLive, selectRecent, selectUpcoming } from '@/lib/match-lists';
import type { AnyMatchSummary, StandingRowDTO } from '@/lib/types';

interface Props {
  tournament: { id: string; slug: string; name: string };
  initialMatches: AnyMatchSummary[];
  initialStandings: StandingRowDTO[];
}

// Real-time tournament body fed by one socket room: live matches, standings, stages, upcoming and completed.
export function TournamentLive({ tournament, initialMatches, initialStandings }: Props) {
  const { matches, standings } = useFeed({ scope: { type: 'tournament', tournamentId: tournament.id }, initialMatches, initialStandings });
  const live = selectLive(matches);
  const upcoming = selectUpcoming(matches);
  const recent = selectRecent(matches);
  const stages = groupByStage(matches.filter((match) => match.status !== 'CANCELLED'));

  return (
    <div className="space-y-14">
      <div className="flex justify-end">
        <ConnectionBadge />
      </div>

      <section aria-labelledby="t-live">
        <SectionHeading id="t-live" title="Live matches" />
        {live.length > 0 ? (
          <MatchCardGrid matches={live} />
        ) : (
          <EmptyState title="No matches are live right now">Check the upcoming matches below, scores appear here the moment a match starts.</EmptyState>
        )}
      </section>

      <section aria-labelledby="t-standings">
        <SectionHeading id="t-standings" title="Standings">
          <Link href={`/tournaments/${tournament.slug}/standings`} className="btn btn-ghost btn-sm">
            Open full standings
          </Link>
        </SectionHeading>
        <StandingsTable rows={standings ?? initialStandings} caption={`${tournament.name} standings`} />
      </section>

      <section aria-labelledby="t-bracket">
        <SectionHeading id="t-bracket" title="Bracket and stages" />
        <StageColumns stages={stages} />
      </section>

      <div className="grid grid-cols-1 gap-12 xl:grid-cols-2">
        <section aria-labelledby="t-upcoming">
          <SectionHeading id="t-upcoming" title="Upcoming matches" />
          <MatchRows matches={upcoming} empty="No upcoming matches are scheduled." />
        </section>
        <section aria-labelledby="t-results">
          <SectionHeading id="t-results" title="Completed matches" />
          <MatchRows matches={recent} empty="No matches have finished yet." />
        </section>
      </div>
    </div>
  );
}
