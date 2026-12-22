// Read-only scoring table (placement, elimination and bonus points) for tournament, mode and rules pages.
import { groupRules, ordinal } from '@/lib/scoring-format';
import type { ScoringRuleDTO } from '@/lib/types';

export function ScoringTable({ rules }: { rules: ScoringRuleDTO[] }) {
  const ranges = groupRules(rules);
  const kill = rules[0]?.eliminationPoints ?? 1;
  if (ranges.length === 0) return <p className="text-mute">The scoring table will be published before the first match.</p>;
  return (
    <div className="hud">
      <div className="overflow-x-auto" role="region" aria-label="Scoring table, scrollable" tabIndex={0}>
        <table className="w-full text-left">
          <caption className="sr-only">Placement points. Each elimination is worth {kill} {kill === 1 ? 'point' : 'points'}.</caption>
          <thead>
            <tr className="border-b border-white/10 text-sm uppercase tracking-widest text-mute">
              <th scope="col" className="px-4 py-3">Placement</th>
              <th scope="col" className="px-4 py-3 text-right">Placement points</th>
              <th scope="col" className="px-4 py-3 text-right">Per elimination</th>
              <th scope="col" className="px-4 py-3 text-right">Bonus</th>
            </tr>
          </thead>
          <tbody>
            {ranges.map((range) => (
              <tr key={range.from} className="border-b border-white/5 transition-colors last:border-b-0 hover:bg-cyan/10">
                <th scope="row" className="px-4 py-2.5 font-display text-2xl font-bold uppercase">{range.from === range.to ? ordinal(range.from) : range.to === rules.length ? `${ordinal(range.from)} and below` : `${ordinal(range.from)} to ${ordinal(range.to)}`}</th>
                <td className="px-4 py-2.5 text-right font-display text-3xl font-bold text-cyan">{range.placementPoints}</td>
                <td className="px-4 py-2.5 text-right font-display text-2xl">{range.eliminationPoints}</td>
                <td className="px-4 py-2.5 text-right font-display text-2xl text-mute">{range.bonusPoints === 0 ? '-' : `+${range.bonusPoints}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-white/10 px-4 py-3 text-sm text-mute">Total points = placement points + elimination points + bonus points.</p>
    </div>
  );
}
