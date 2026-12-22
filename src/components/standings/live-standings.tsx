'use client';

// Standings that update the instant the organiser finishes a match or marks a team eliminated.
import { StandingsTable } from '@/components/standings/standings-table';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { useFeed } from '@/lib/client/realtime-client';
import type { StandingRowDTO } from '@/lib/types';

// Standings table that swaps in each server broadcast the moment it arrives.
export function LiveStandings({ tournamentId, tournamentName, initialRows }: { tournamentId: string; tournamentName: string; initialRows: StandingRowDTO[] }) {
  const { standings } = useFeed({ scope: { type: 'tournament', tournamentId }, initialMatches: [], initialStandings: initialRows });
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ConnectionBadge />
      </div>
      <StandingsTable rows={standings ?? initialRows} caption={`${tournamentName} standings`} />
      <p className="text-sm text-mute">Eliminated teams stay in the table, dimmed and listed below the teams still in contention.</p>
    </div>
  );
}
