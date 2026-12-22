// Pure selectors that split a flat list of match summaries into the sections shown on the home, live and tournament pages.
import type { AnyMatchSummary as MatchSummary } from '@/lib/types';

// A match counts as in play while live or paused.
export const isInPlay = (match: MatchSummary): boolean => match.status === 'LIVE' || match.status === 'PAUSED';

const byScheduled = (a: MatchSummary, b: MatchSummary): number => a.scheduledAt.localeCompare(b.scheduledAt);

// Matches in play, soonest schedule first.
export const selectLive = (matches: readonly MatchSummary[]): MatchSummary[] => matches.filter(isInPlay).sort(byScheduled);

// Next fixtures, soonest first, optionally limited.
export const selectUpcoming = (matches: readonly MatchSummary[], limit = Infinity): MatchSummary[] =>
  matches.filter((match) => match.status === 'UPCOMING').sort(byScheduled).slice(0, limit);

// Latest finished matches, newest first, optionally limited.
export const selectRecent = (matches: readonly MatchSummary[], limit = Infinity): MatchSummary[] =>
  matches
    .filter((match) => match.status === 'FINISHED')
    .sort((a, b) => (b.finishedAt ?? b.scheduledAt).localeCompare(a.finishedAt ?? a.scheduledAt))
    .slice(0, limit);

// Groups matches by stage name; stages are ordered by their earliest scheduled match so rounds read left to right.
export function groupByStage(matches: readonly MatchSummary[]): Array<{ stage: string; matches: MatchSummary[] }> {
  const groups = new Map<string, MatchSummary[]>();
  for (const match of [...matches].sort(byScheduled)) {
    const stage = match.kind === 'VERSUS' ? match.stage : 'Battle matches';
    groups.set(stage, [...(groups.get(stage) ?? []), match]);
  }
  return [...groups.entries()]
    .map(([stage, items]) => ({ stage, matches: items }))
    .sort((a, b) => (a.matches[0]?.scheduledAt ?? '').localeCompare(b.matches[0]?.scheduledAt ?? ''));
}
