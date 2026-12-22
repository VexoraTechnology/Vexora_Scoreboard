'use client';

// Overall leaderboard of a battle-royale tournament (finished matches plus the live match). Click a row for roster and breakdown.
import { useState } from 'react';
import { fromBoardRow, Leaderboard } from '@/components/battle/leaderboard';
import { ParticipantModal } from '@/components/battle/participant-modal';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { useFeed } from '@/lib/client/realtime-client';
import type { BattleStandingsPayload } from '@/lib/types';

export function BattleStandings({ tournamentId, tournamentName, initial }: { tournamentId: string; tournamentName: string; initial: BattleStandingsPayload }) {
  const { battleStandings } = useFeed({ scope: { type: 'tournament', tournamentId }, initialMatches: [], initialBattleStandings: initial });
  const board = battleStandings ?? initial;
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><ConnectionBadge /></div>
      <Leaderboard rows={board.rows.map(fromBoardRow)} mode={board.mode} variant="tournament" caption={`${tournamentName} overall leaderboard`} onSelect={setSelected} />
      <p className="text-sm text-mute">Select a row for match-by-match points. Eliminated and disqualified participants stay listed, dimmed, below those still in contention.</p>
      <ParticipantModal row={board.rows.find((row) => row.participantId === selected) ?? null} onClose={() => setSelected(null)} />
    </div>
  );
}
