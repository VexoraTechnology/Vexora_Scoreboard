import { describe, expect, it } from 'vitest';
import { groupByStage, isInPlay, selectLive, selectRecent, selectUpcoming } from '@/lib/match-lists';
import { summary } from '../helpers/fixtures';

const matches = [
  summary({ id: 'live-late', status: 'LIVE', scheduledAt: '2026-12-02T18:00:00.000Z' }),
  summary({ id: 'paused', status: 'PAUSED', scheduledAt: '2026-12-02T12:00:00.000Z' }),
  summary({ id: 'up-2', status: 'UPCOMING', scheduledAt: '2026-12-04T12:00:00.000Z', stage: 'Semifinal' }),
  summary({ id: 'up-1', status: 'UPCOMING', scheduledAt: '2026-12-03T12:00:00.000Z', stage: 'Group Stage' }),
  summary({ id: 'done-old', status: 'FINISHED', finishedAt: '2026-12-01T10:00:00.000Z', scheduledAt: '2026-12-01T08:00:00.000Z' }),
  summary({ id: 'done-new', status: 'FINISHED', finishedAt: '2026-12-02T10:00:00.000Z', scheduledAt: '2026-12-02T08:00:00.000Z' }),
  summary({ id: 'cancelled', status: 'CANCELLED' }),
];

describe('match list selectors', () => {
  it('treats live and paused matches as in play, ordered by schedule', () => {
    expect(isInPlay(matches[1]!)).toBe(true);
    expect(selectLive(matches).map((match) => match.id)).toEqual(['paused', 'live-late']);
  });

  it('orders upcoming matches soonest first and honours the limit', () => {
    expect(selectUpcoming(matches).map((match) => match.id)).toEqual(['up-1', 'up-2']);
    expect(selectUpcoming(matches, 1).map((match) => match.id)).toEqual(['up-1']);
  });

  it('orders recent results newest first and leaves out cancelled matches', () => {
    expect(selectRecent(matches).map((match) => match.id)).toEqual(['done-new', 'done-old']);
  });

  it('groups by stage with stages ordered by their earliest match', () => {
    const groups = groupByStage([
      summary({ id: 'f', stage: 'Final', scheduledAt: '2026-12-10T12:00:00.000Z' }),
      summary({ id: 'g1', stage: 'Group Stage', scheduledAt: '2026-12-01T12:00:00.000Z' }),
      summary({ id: 'g2', stage: 'Group Stage', scheduledAt: '2026-12-02T12:00:00.000Z' }),
      summary({ id: 's', stage: 'Semifinal', scheduledAt: '2026-12-08T12:00:00.000Z' }),
    ]);
    expect(groups.map((group) => group.stage)).toEqual(['Group Stage', 'Semifinal', 'Final']);
    expect(groups[0]?.matches.map((match) => match.id)).toEqual(['g1', 'g2']);
  });
});
