import { describe, expect, it } from 'vitest';
import { defaultScoringRules, indexRules, pointsFor, rankBattle, reduceBattle, type BattleAction, type BattleState, type EntryState } from '@/lib/domain/battle-rules';

const NOW = new Date('2026-01-01T12:00:00.000Z');
const rules = indexRules(defaultScoringRules(12));
const entry = (index: number, overrides: Partial<EntryState> = {}): EntryState => ({ id: `e${index}`, participantId: `p${index}`, status: 'ALIVE', kills: 0, manualBonus: 0, penaltyPoints: 0, penaltyReason: null, eliminationSeq: null, placementOverride: null, finalPlacement: null, ...overrides });
const match = (count: number, status: BattleState['status'] = 'LIVE'): BattleState => ({ status, nextEliminationSeq: 1, startedAt: null, endedAt: null, previousRanks: {}, entries: Array.from({ length: count }, (_, index) => entry(index + 1)) });
const run = (state: BattleState, byPoints: boolean, ...actions: BattleAction[]): BattleState => actions.reduce((current, action) => reduceBattle(current, action, NOW, rules, byPoints).next, state);

describe('total = placement + elimination + bonus - penalty', () => {
  it('subtracts the penalty from the total and reports it in the breakdown', () => {
    expect(pointsFor(entry(1, { kills: 5, manualBonus: 2, penaltyPoints: 4 }), 3, rules)).toEqual({ placementPoints: 5, killPoints: 5, bonusPoints: 2, penaltyPoints: 4, total: 8 });
  });
  it('lets a penalty take the total below zero and still scores disqualified teams at zero', () => {
    expect(pointsFor(entry(1, { kills: 1, penaltyPoints: 9 }), null, rules).total).toBe(-8);
    expect(pointsFor(entry(1, { kills: 9, penaltyPoints: 3, status: 'DISQUALIFIED' }), null, rules).total).toBe(0);
  });
});

describe('penalties', () => {
  const penalty = (points: number, reason: string | null): BattleAction => ({ type: 'SET_PENALTY', entryId: 'e1', points, reason });
  it('stores the points and the reason, and can remove them again', () => {
    const state = run(match(3), false, penalty(5, '  Teaming up  '));
    expect(state.entries[0]).toMatchObject({ penaltyPoints: 5, penaltyReason: 'Teaming up' });
    const cleared = run(state, false, penalty(0, 'ignored'));
    expect(cleared.entries[0]).toMatchObject({ penaltyPoints: 0, penaltyReason: null });
  });
  it('records the old and new value and the reason on the audit event', () => {
    const { event } = reduceBattle(match(3), penalty(5, 'Stream sniping'), NOW, rules);
    expect(event).toMatchObject({ action: 'SET_PENALTY', entryId: 'e1', oldValue: 0, newValue: 5, reason: 'Stream sniping' });
  });
  it('needs a reason, a sane amount and a real change', () => {
    expect(() => run(match(3), false, penalty(5, null))).toThrow(/reason/i);
    expect(() => run(match(3), false, penalty(5, '   '))).toThrow(/reason/i);
    expect(() => run(match(3), false, penalty(-1, 'x'))).toThrow(/0 to 9999/);
    expect(() => run(match(3), false, penalty(10000, 'x'))).toThrow(/0 to 9999/);
    expect(() => run(match(3), false, penalty(0, null))).toThrow(/already set/i);
  });
  it('is allowed while live, paused and after the match ended, but not before it starts', () => {
    expect(() => run(match(3, 'PAUSED'), false, penalty(2, 'x'))).not.toThrow();
    expect(() => run(match(3, 'FINISHED'), false, penalty(2, 'x'))).not.toThrow();
    expect(() => run(match(3, 'UPCOMING'), false, penalty(2, 'x'))).toThrow();
    expect(() => run(match(3, 'DRAFT'), false, penalty(2, 'x'))).toThrow();
  });
  it('cannot be applied to a disqualified team', () => {
    const state = run(match(3), false, { type: 'DISQUALIFY', entryId: 'e1' });
    expect(() => run(state, false, penalty(2, 'x'))).toThrow(/disqualified/i);
  });
});

describe('draft, publish and go live', () => {
  it('goes draft -> upcoming (publish) -> live, or straight from draft to live', () => {
    expect(run(match(2, 'DRAFT'), true, { type: 'PUBLISH' }).status).toBe('UPCOMING');
    expect(run(match(2, 'DRAFT'), true, { type: 'START' }).status).toBe('LIVE');
    expect(run(match(2, 'DRAFT'), true, { type: 'PUBLISH' }, { type: 'START' }).status).toBe('LIVE');
  });
  it('needs two teams to publish or start, and only drafts can be published', () => {
    expect(() => run(match(1, 'DRAFT'), true, { type: 'PUBLISH' })).toThrow(/at least two/i);
    expect(() => run(match(1, 'DRAFT'), true, { type: 'START' })).toThrow(/at least two/i);
    expect(() => run(match(2, 'UPCOMING'), true, { type: 'PUBLISH' })).toThrow(/cannot publish/i);
  });
  it('can cancel a draft, and scoring is blocked until the match is live', () => {
    expect(run(match(2, 'DRAFT'), true, { type: 'CANCEL' }).status).toBe('CANCELLED');
    expect(() => run(match(2, 'DRAFT'), true, { type: 'ADD_KILL', entryId: 'e1' })).toThrow();
  });
  it('ends a live match: final placements are set and everything keeps its points', () => {
    const state = run(match(3), true, { type: 'ADD_KILL', entryId: 'e1' }, { type: 'FINISH' });
    expect(state.status).toBe('FINISHED');
    expect(state.entries.every((item) => item.finalPlacement !== null)).toBe(true);
  });
});

describe('ranking by total points (standalone matches)', () => {
  const live = (...overrides: Array<Partial<EntryState>>): BattleState => ({ ...match(0), entries: overrides.map((item, index) => entry(index + 1, item)) });
  const order = (state: BattleState, byPoints: boolean): string[] => rankBattle(state, rules, byPoints).map((row) => row.entry.id);

  it('keeps an eliminated team that scored more above a living team that scored less, and keeps its points', () => {
    const state = live({ status: 'ELIMINATED', eliminationSeq: 1, kills: 9 }, { kills: 1 });
    expect(order(state, true)).toEqual(['e1', 'e2']);
    // Out second of two: 6 placement points + 9 elimination points.
    expect(rankBattle(state, rules, true)[0]?.points.total).toBe(6 + 9);
    // Tournament boards keep the old behaviour: survivors first.
    expect(order(state, false)).toEqual(['e2', 'e1']);
  });
  it('breaks ties by elimination points, then by placement points', () => {
    // e1 and e2 both total 6: e1 has 6 elimination points, e2 has 1 plus 5 bonus.
    expect(order(live({ kills: 6 }, { kills: 1, manualBonus: 5 }), true)).toEqual(['e1', 'e2']);
    // Equal total and elimination points: the better placement points (alive teams are tied, so use overrides) win.
    const tied = live({ kills: 2, placementOverride: 4 }, { kills: 2, placementOverride: 1 });
    expect(order({ ...tied, status: 'FINISHED' }, true)).toEqual(['e2', 'e1']);
  });
  it('sinks disqualified teams and applies penalties to the order', () => {
    expect(order(live({ status: 'DISQUALIFIED', kills: 50 }, { kills: 3 }, { kills: 4, penaltyPoints: 3 }), true)).toEqual(['e2', 'e3', 'e1']);
  });
  it('recalculates the order after every score change', () => {
    let state = live({ kills: 3 }, { kills: 2 }, { kills: 1 });
    expect(order(state, true)).toEqual(['e1', 'e2', 'e3']);
    state = run(state, true, { type: 'ADD_KILL', entryId: 'e3' }, { type: 'ADD_KILL', entryId: 'e3' });
    expect(order(state, true)).toEqual(['e1', 'e3', 'e2']);
    state = run(state, true, { type: 'SET_PENALTY', entryId: 'e1', points: 10, reason: 'Unfair play' });
    expect(order(state, true)).toEqual(['e3', 'e2', 'e1']);
  });
});
