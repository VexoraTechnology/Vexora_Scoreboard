'use client';

// Real-time body of a battle-royale tournament page: live match, overall leaderboard, matches, roster and scoring table.
import Link from 'next/link';
import { useState } from 'react';
import { fromBoardRow, Leaderboard } from '@/components/battle/leaderboard';
import { ParticipantModal } from '@/components/battle/participant-modal';
import { RosterGrid } from '@/components/battle/roster-grid';
import { ScoringTable } from '@/components/battle/scoring-table';
import { MatchCardGrid } from '@/components/match/match-card';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { useFeed } from '@/lib/client/realtime-client';
import { selectLive } from '@/lib/match-lists';
import type { AnyMatchSummary, BattleStandingsPayload, PublicParticipantDTO, ScoringRuleDTO } from '@/lib/types';

export function BattleTournament({ tournament, initialMatches, initial, participants, rules }: { tournament: { id: string; slug: string; name: string }; initialMatches: AnyMatchSummary[]; initial: BattleStandingsPayload; participants: PublicParticipantDTO[]; rules: ScoringRuleDTO[] }) {
  const { matches, battleStandings } = useFeed({ scope: { type: 'tournament', tournamentId: tournament.id }, initialMatches, initialBattleStandings: initial });
  const board = battleStandings ?? initial;
  const [selected, setSelected] = useState<string | null>(null);
  const live = selectLive(matches);
  return (
    <div className="space-y-14">
      {live.length > 0 && (
        <section aria-labelledby="live-match">
          <SectionHeading id="live-match" title="Live match"><ConnectionBadge /></SectionHeading>
          <MatchCardGrid matches={live} large />
        </section>
      )}
      <section aria-labelledby="board">
        <SectionHeading id="board" title="Overall leaderboard"><Link href={`/tournaments/${tournament.slug}/standings`} className="btn btn-ghost btn-sm">Full page</Link></SectionHeading>
        <Leaderboard rows={board.rows.map(fromBoardRow)} mode={board.mode} variant="tournament" caption={`${tournament.name} overall leaderboard`} onSelect={setSelected} />
        <ParticipantModal row={board.rows.find((row) => row.participantId === selected) ?? null} onClose={() => setSelected(null)} />
      </section>
      <section aria-labelledby="matches">
        <SectionHeading id="matches" title="Matches" />
        {matches.length === 0 ? <EmptyState title="No matches scheduled yet">Matches appear here as soon as the organiser schedules them.</EmptyState> : <MatchCardGrid matches={[...matches].sort((a, b) => (a.kind === 'BATTLE' && b.kind === 'BATTLE' ? a.matchNumber - b.matchNumber : 0))} />}
      </section>
      <section aria-labelledby="roster"><SectionHeading id="roster" title="Roster" /><RosterGrid participants={participants} rows={board.rows} mode={board.mode} /></section>
      <section aria-labelledby="scoring"><SectionHeading id="scoring" title="Scoring" /><ScoringTable rules={rules} /></section>
    </div>
  );
}
