// Standings table. Eliminated teams keep their row (dimmed through the `standing-row` CSS rules in globals.css) and
// always sit below active teams; their "Eliminated" badge stays outside the dimmed cells so it is fully legible.
import { Crown } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { StandingBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import type { StandingRowDTO } from '@/lib/types';
import { cn, signed } from '@/lib/utils';

// Numeric column header: abbreviation on phones, full name on larger screens, full name always for screen readers.
function NumberHead({ short, long }: { short: string; long: string }) {
  return (
    <th scope="col" className="px-3 py-3 text-right font-semibold">
      <span className="sr-only">{long}</span>
      <span aria-hidden="true" className="md:hidden">
        {short}
      </span>
      <span aria-hidden="true" className="hidden md:inline">
        {long}
      </span>
    </th>
  );
}

// Ranked table; eliminated rows are dimmed by CSS but their badge sits outside the dimmed cells to stay readable.
export function StandingsTable({ rows, caption }: { rows: StandingRowDTO[]; caption: string }) {
  if (rows.length === 0) {
    return <EmptyState title="No teams registered yet">Teams will appear here once the organiser adds them to the tournament.</EmptyState>;
  }
  return (
    <div className="hud">
      <div className="overflow-x-auto" role="region" aria-label={`${caption}, scrollable`} tabIndex={0}>
        <table className="w-full min-w-[34rem] border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-edge text-sm text-mute">
              <th scope="col" className="w-16 px-3 py-3 font-semibold">
                Rank
              </th>
              <th scope="col" className="px-3 py-3 font-semibold">
                Team
              </th>
              <NumberHead short="MP" long="Matches played" />
              <NumberHead short="W" long="Wins" />
              <NumberHead short="L" long="Losses" />
              <NumberHead short="Pts" long="Points" />
              <NumberHead short="+/-" long="Map difference" />
              <th scope="col" className="hidden px-3 py-3 font-semibold md:table-cell">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.team.id} data-status={row.status} className="standing-row border-b border-edge/70 last:border-b-0">
                <td className="px-3 py-3">
                  <span className="cell font-display text-xl font-bold tabular-nums">{row.rank}</span>
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="cell flex min-w-0 items-center gap-3">
                      <TeamLogo name={row.team.name} tag={row.team.tag} logoUrl={row.team.logoUrl} size={38} className="cell-logo" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{row.team.name}</span>
                        <span className="block text-xs text-mute">{row.team.tag}</span>
                      </span>
                      {row.status === 'CHAMPION' && <Crown aria-hidden="true" className="size-5 shrink-0 text-gold" />}
                    </span>
                    {row.status !== 'ACTIVE' && <StandingBadge status={row.status} className="md:hidden" />}
                  </div>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <span className="cell">{row.matchesPlayed}</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <span className="cell">{row.wins}</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <span className="cell">{row.losses}</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <span className="cell font-display text-lg font-bold">{row.points}</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <span className={cn('cell', row.mapDifference > 0 && 'text-cyan', row.mapDifference < 0 && 'text-[#ff9db0]')}>{signed(row.mapDifference)}</span>
                </td>
                <td className="hidden px-3 py-3 md:table-cell">
                  <StandingBadge status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
