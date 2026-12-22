'use client';

// Team/player detail: totals, the roster with roles, and an expandable match-by-match points breakdown.
import { Dialog } from '@/components/ui/dialog';
import { BoardBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import type { TournamentBoardRow } from '@/lib/types';

export function ParticipantModal({ row, onClose }: { row: TournamentBoardRow | null; onClose: () => void }) {
  return (
    <Dialog open={row !== null} onClose={onClose} title={row?.name ?? 'Participant'} className="sm:max-w-2xl">
      {row && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <TeamLogo name={row.name} tag={row.tag ?? undefined} logoUrl={row.avatarUrl ?? row.logoUrl} size={84} hex />
            <div className="space-y-2"><BoardBadge status={row.status} /><p className="text-mute">{[row.tag, row.region].filter(Boolean).join(', ') || 'Vexora Esport participant'}</p></div>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['Rank', `#${row.rank}`], ['Points', row.totalPoints], ['Eliminations', row.kills], ['Matches', row.matchesPlayed]] as const).map(([label, value]) => (
              <div key={label} className="glass px-3 py-2"><dt className="text-sm uppercase tracking-widest text-mute">{label}</dt><dd className="score-num text-4xl">{value}</dd></div>
            ))}
          </dl>
                    <details open className="glass">
            <summary className="cursor-pointer px-4 py-3 font-display text-2xl font-bold uppercase">Match-by-match points</summary>
            {row.breakdown.length === 0 ? <p className="px-4 pb-4 text-mute">No matches played yet.</p> : (
              <div className="overflow-x-auto px-4 pb-4">
                <table className="w-full text-left">
                  <caption className="sr-only">Points by match</caption>
                  <thead><tr className="text-sm uppercase tracking-widest text-mute"><th scope="col" className="py-2">Match</th><th scope="col" className="py-2 text-center">Placement</th><th scope="col" className="py-2 text-center">Kills</th><th scope="col" className="py-2 text-right">Points</th></tr></thead>
                  <tbody>
                    {row.breakdown.map((item) => (
                      <tr key={item.matchNumber} className="border-t border-white/10">
                        <th scope="row" className="py-2 font-display text-xl font-bold">#{item.matchNumber}</th>
                        <td className="py-2 text-center font-display text-xl">{item.placement ? `#${item.placement}` : '-'}</td>
                        <td className="py-2 text-center font-display text-xl">{item.kills}</td>
                        <td className="py-2 text-right font-display text-2xl font-bold text-cyan">{item.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        </div>
      )}
    </Dialog>
  );
}
