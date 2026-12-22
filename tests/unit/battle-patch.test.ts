import { describe, expect, it } from 'vitest';
import { applyBattlePatch, diffBattle } from '@/lib/realtime/patch';
import type { BattleRow, BattleTimelineEvent, PublicBattleState } from '@/lib/types';

const row = (index: number, over: Partial<BattleRow> = {}): BattleRow => ({ entryId: `e${index}`, participantId: `p${index}`, rank: index, name: `Team ${index}`, tag: null, logoUrl: null, hex: null, placement: null, kills: 0, placementPoints: 0, killPoints: 0, bonusPoints: 0, penaltyPoints: 0, totalPoints: 0, status: 'ALIVE', memberCount: 4, ...over } as BattleRow);
const event = (id: number): BattleTimelineEvent => ({ id, action: 'ADD_KILL', participantId: 'p1', name: 'Team 1', oldValue: 0, newValue: 1, pointsChange: 1, rankFrom: 1, rankTo: 1, createdAt: '2026-01-01T00:00:00.000Z' });
const state = (version: number, rows: BattleRow[], timeline: BattleTimelineEvent[] = [], over: Partial<PublicBattleState> = {}): PublicBattleState =>
  ({ kind: 'BATTLE', id: 'm1', version, status: 'LIVE', mode: 'SQUAD', matchNumber: 1, mapName: null, title: null, modeLabel: null, standalone: true, scheduledAt: '2026-01-01T00:00:00.000Z', startedAt: null, finishedAt: null, tournament: { id: 't', slug: 's', name: 'N', game: 'G', logoUrl: null }, participantCount: rows.length, aliveCount: rows.length, rows, timeline, change: null, stream: null, updatedAt: '2026-01-01T00:00:00.000Z', ...over }) as PublicBattleState;

const teams = Array.from({ length: 12 }, (_, index) => row(index + 1));

describe('battle patches', () => {
  it('apply(previous, diff(previous, next)) reproduces next exactly', () => {
    const previous = state(5, teams, [event(1)]);
    const moved = [row(2, { rank: 1, kills: 3, totalPoints: 3 }), row(1, { rank: 2 }), ...teams.slice(2)];
    const next = state(6, moved, [event(2), event(1)], { change: { tournamentId: 't', matchId: 'm1' } as never, updatedAt: '2026-01-01T00:00:05.000Z' });
    const patch = diffBattle(previous, next)!;
    expect(applyBattlePatch(previous, patch)).toEqual(next);
  });

  it('sends only what changed: two rows, one new event, no unchanged rows', () => {
    const previous = state(5, teams, [event(1)]);
    const next = state(6, [row(2, { rank: 1, kills: 3, totalPoints: 3 }), row(1, { rank: 2 }), ...teams.slice(2)], [event(2), event(1)]);
    const patch = diffBattle(previous, next)!;
    expect(patch.rows.changed.map((item) => item.entryId)).toEqual(['e2', 'e1']);
    expect(patch.rows.order).toHaveLength(12);
    expect(patch.timeline.changed.map((item) => item.id)).toEqual([2]);
    expect(Object.keys(patch.fields)).toEqual(['updatedAt'].filter((key) => key in patch.fields).length ? ['updatedAt'] : []);
    expect(JSON.stringify(patch).length).toBeLessThan(JSON.stringify(next).length / 3);
  });

  it('carries changed match fields such as the status and counts', () => {
    const previous = state(5, teams);
    const next = state(6, teams, [], { status: 'FINISHED', aliveCount: 1, finishedAt: '2026-01-01T01:00:00.000Z' });
    expect(diffBattle(previous, next)!.fields).toEqual({ status: 'FINISHED', aliveCount: 1, finishedAt: '2026-01-01T01:00:00.000Z' });
  });

  it('is only built for consecutive versions of the same match', () => {
    expect(diffBattle(state(5, teams), state(7, teams))).toBeNull();
    expect(diffBattle(state(5, teams), state(5, teams))).toBeNull();
    expect(diffBattle(state(5, teams), state(6, teams, [], { id: 'other' }))).toBeNull();
  });

  it('ignores a patch it already has, and asks for the full state when a version was missed', () => {
    const v5 = state(5, teams);
    const v6 = state(6, [row(1, { kills: 1, totalPoints: 1 }), ...teams.slice(1)]);
    const v7 = state(7, [row(1, { kills: 2, totalPoints: 2 }), ...teams.slice(1)]);
    const patch6 = diffBattle(v5, v6)!;
    const patch7 = diffBattle(v6, v7)!;
    expect(applyBattlePatch(v6, patch6)).toBe('stale'); // already applied
    expect(applyBattlePatch(v7, patch6)).toBe('stale'); // older than what we have
    expect(applyBattlePatch(v5, patch7)).toBe('gap'); // skipped version 6
    expect(applyBattlePatch(state(5, teams, [], { id: 'other' }), patch6)).toBe('stale'); // a different match
  });

  it('asks for the full state when a row it needs is unknown', () => {
    const previous = state(5, teams.slice(0, 11));
    const next = state(6, teams);
    const patch = diffBattle(previous, next)!;
    expect(patch.rows.changed.map((item) => item.entryId)).toEqual(['e12']);
    expect(applyBattlePatch(previous, patch)).toEqual(next); // new rows are carried in the patch
    expect(applyBattlePatch(state(5, teams.slice(0, 10)), patch)).toBe('gap'); // but a row we never had and was not resent
  });
});
