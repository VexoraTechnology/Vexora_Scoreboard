// Collapses a per-placement scoring table into readable ranges ("6th to 10th: 2 points").
import type { ScoringRuleDTO } from '@/lib/types';

interface RuleRange { from: number; to: number; placementPoints: number; eliminationPoints: number; bonusPoints: number }

export function groupRules(rules: readonly ScoringRuleDTO[]): RuleRange[] {
  const ranges: RuleRange[] = [];
  for (const rule of [...rules].sort((a, b) => a.placement - b.placement)) {
    const last = ranges.at(-1);
    if (last && last.to === rule.placement - 1 && last.placementPoints === rule.placementPoints && last.eliminationPoints === rule.eliminationPoints && last.bonusPoints === rule.bonusPoints) last.to = rule.placement;
    else ranges.push({ from: rule.placement, to: rule.placement, placementPoints: rule.placementPoints, eliminationPoints: rule.eliminationPoints, bonusPoints: rule.bonusPoints });
  }
  return ranges;
}

export const ordinal = (value: number): string => {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  return `${value}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[value % 10] ?? 'th'}`;
};
