import { describe, expect, it } from 'vitest';
import { buildTournamentBoard } from '@/lib/domain/battle-board';
import { defaultScoringRules, indexRules, pointsFor, rankBattle, reduceBattle, resolvePlacements, type BattleAction, type BattleState, type EntryState } from '@/lib/domain/battle-rules';
import { groupRules } from '@/lib/scoring-format';
import { parsePrize, sumPrizes } from '@/lib/prize';

const NOW = new Date('2026-01-01T12:00:00.000Z');
const rules = indexRules(defaultScoringRules(12));
const entry = (index: number, overrides: Partial<EntryState> = {}): EntryState => ({ id: `e${index}`, participantId: `p${index}`, status: 'ALIVE', kills: 0, manualBonus: 0, penaltyPoints: 0, penaltyReason: null, eliminationSeq: null, placementOverride: null, finalPlacement: null, ...overrides });
const match = (count = 12, status: BattleState['status'] = 'LIVE'): BattleState => ({ status, nextEliminationSeq: 1, startedAt: null, endedAt: null, previousRanks: {}, entries: Array.from({ length: count }, (_, index) => entry(index + 1)) });
const run = (state: BattleState, ...actions: BattleAction[]): BattleState => actions.reduce((current, action) => reduceBattle(current, action, NOW, rules).next, state);

describe('scoring table', () => {
  it('uses the default battle-royale points', () => {
    expect(defaultScoringRules(12).map((row) => row.placementPoints)).toEqual([10, 6, 5, 4, 3, 2, 2, 2, 2, 2, 1, 1]);
  });
  it('total = placement points + elimination points + bonus points', () => {
    expect(pointsFor(entry(1, { kills: 5, manualBonus: 2 }), 3, rules)).toEqual({ placementPoints: 5, killPoints: 5, bonusPoints: 2, penaltyPoints: 0, total: 12 });
    expect(pointsFor(entry(1, { kills: 5 }), null, rules).total).toBe(5);
    expect(pointsFor(entry(1, { kills: 9, status: 'DISQUALIFIED' }), null, rules).total).toBe(0);
    const custom = indexRules(defaultScoringRules(4).map((row) => (row.placement === 1 ? { ...row, bonusPoints: 3 } : row)));
    expect(pointsFor(entry(1, { kills: 2 }), 1, custom).total).toBe(10 + 2 + 3);
  });
  it('groups equal rows into ranges and formats prizes', () => {
    expect(groupRules(defaultScoringRules(12)).map((range) => [range.from, range.to])).toEqual([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 10], [11, 12]]);
    expect(parsePrize('₹5,00,000')).toEqual({ symbol: '₹', amount: 500000 });
    expect(parsePrize('$2.5k')).toEqual({ symbol: '$', amount: 2500 });
    expect(parsePrize('Trophy')).toBeNull();
    expect(sumPrizes(['$1,000', '$500', '₹100', null])).toEqual({ symbol: '$', amount: 1500 });
  });
});

describe('placements derive from elimination order', () => {
  it('numbers eliminations from last place up and crowns the survivor', () => {
    let state = run(match(4), { type: 'ELIMINATE', entryId: 'e2' }, { type: 'ELIMINATE', entryId: 'e4' });
    expect([resolvePlacements(state).get('e2'), resolvePlacements(state).get('e4')]).toEqual([4, 3]);
    state = run(state, { type: 'ELIMINATE', entryId: 'e1' });
    expect([resolvePlacements(state).get('e1'), resolvePlacements(state).get('e3')]).toEqual([2, 1]);
  });
  it('re-numbers on revive and disqualification, and honours manual overrides', () => {
    let state = run(match(4), { type: 'ELIMINATE', entryId: 'e1' }, { type: 'ELIMINATE', entryId: 'e2' }, { type: 'REVIVE', entryId: 'e1' });
    expect(resolvePlacements(state).get('e2')).toBe(4);
    state = run(state, { type: 'DISQUALIFY', entryId: 'e4' });
    expect(resolvePlacements(state).get('e2')).toBe(3);
    expect(resolvePlacements(state).get('e4')).toBeNull();
    expect(resolvePlacements(run(match(4), { type: 'ELIMINATE', entryId: 'e1' }, { type: 'SET_PLACEMENT', entryId: 'e1', placement: 2 })).get('e1')).toBe(2);
  });
});

describe('ranking and actions', () => {
  it('keeps eliminated below alive (even with more points), disqualified last, and crowns the sole survivor', () => {
    const state = run(match(4), { type: 'ADD_KILL', entryId: 'e1', amount: 6 }, { type: 'ELIMINATE', entryId: 'e1' }, { type: 'ADD_KILL', entryId: 'e2' }, { type: 'DISQUALIFY', entryId: 'e4' });
    expect(rankBattle(state, rules).map((row) => [row.entry.id, row.status, row.rank])).toEqual([['e2', 'ALIVE', 1], ['e3', 'ALIVE', 2], ['e1', 'ELIMINATED', 3], ['e4', 'DISQUALIFIED', 4]]);
    const won = run(match(3), { type: 'ELIMINATE', entryId: 'e1' }, { type: 'ELIMINATE', entryId: 'e2' });
    expect(rankBattle(won, rules)[0]).toMatchObject({ status: 'WINNER', placement: 1 });
  });
  it('enforces status and bounds', () => {
    expect(() => reduceBattle(match(1, 'UPCOMING'), { type: 'START' }, NOW, rules)).toThrow(/at least two/i);
    expect(() => run(match(3, 'UPCOMING'), { type: 'ADD_KILL', entryId: 'e1' })).toThrow(/upcoming/);
    expect(() => run(match(3, 'PAUSED'), { type: 'ADD_KILL', entryId: 'e1' })).toThrow(/paused/);
    expect(() => run(match(2), { type: 'REMOVE_KILL', entryId: 'e1' })).toThrow(/below 0/);
    expect(() => run(match(2), { type: 'SET_KILLS', entryId: 'e1', kills: 0 })).toThrow(/already 0/);
    expect(() => run(match(2), { type: 'ELIMINATE', entryId: 'e1' }, { type: 'ELIMINATE', entryId: 'e2' })).toThrow(/winner/i);
    expect(() => run(match(3), { type: 'ELIMINATE', entryId: 'e1' }, { type: 'ELIMINATE', entryId: 'e1' })).toThrow(/still alive/i);
    expect(() => run(match(4), { type: 'SET_PLACEMENT', entryId: 'e1', placement: 9 })).toThrow(/1 to 4/);
    expect(() => run(match(4), { type: 'ADD_BONUS', entryId: 'e1', amount: 0 })).toThrow(/non-zero/);
    expect(run(match(4), { type: 'ADD_BONUS', entryId: 'e1', amount: 5 }, { type: 'ADD_BONUS', entryId: 'e1', amount: -2 }).entries[0]?.manualBonus).toBe(3);
    expect(() => run(run(match(3), { type: 'DISQUALIFY', entryId: 'e1' }), { type: 'ADD_KILL', entryId: 'e1' })).toThrow(/disqualified/i);
  });
  it('finishing locks placements (waiting teams take free top slots by rank) and refuses clashes', () => {
    const done = run(match(4), { type: 'ELIMINATE', entryId: 'e4' }, { type: 'ADD_KILL', entryId: 'e2', amount: 3 }, { type: 'ADD_KILL', entryId: 'e1' }, { type: 'FINISH' });
    expect(Object.fromEntries(done.entries.map((row) => [row.id, row.finalPlacement]))).toEqual({ e1: 2, e2: 1, e3: 3, e4: 4 });
    expect(() => run(match(4), { type: 'ELIMINATE', entryId: 'e4' }, { type: 'SET_PLACEMENT', entryId: 'e1', placement: 4 }, { type: 'FINISH' })).toThrow(/Placement 4 is assigned to more than one/);
    expect(() => run(done, { type: 'CANCEL' })).toThrow(/cannot cancel/i);
  });
});

describe('tournament board', () => {
  const participants = ['A', 'B', 'C'].map((name, index) => ({ id: `p${index + 1}`, type: 'SQUAD' as const, name, tag: null, logoUrl: null, avatarUrl: null, region: null, status: 'ACTIVE' as const }));
  const finished = (kills: number[], placements: number[]): BattleState => ({ ...match(3, 'FINISHED'), entries: kills.map((count, index) => entry(index + 1, { kills: count, finalPlacement: placements[index]!, status: placements[index] === 1 ? 'ALIVE' : 'ELIMINATED' })) });
  it('adds finished matches and the live one, with movement against the previous standings', () => {
    const live = run(match(3), { type: 'ADD_KILL', entryId: 'e2', amount: 9 }, { type: 'ELIMINATE', entryId: 'e3' });
    const board = buildTournamentBoard({ participants, matches: [{ matchNumber: 1, status: 'FINISHED', state: finished([2, 0, 0], [1, 2, 3]) }, { matchNumber: 2, status: 'LIVE', state: live }], rules, tournamentStatus: 'ONGOING' });
    const byName = Object.fromEntries(board.rows.map((row) => [row.name, row]));
    expect(board.rows.map((row) => row.name)).toEqual(['B', 'A', 'C']);
    expect(byName.A).toMatchObject({ totalPoints: 12, kills: 2, wins: 1, matchesPlayed: 2 });
    expect(byName.B).toMatchObject({ totalPoints: 15, rank: 1, previousRank: 2, movement: 1 });
    expect(byName.C).toMatchObject({ status: 'ELIMINATED', currentPlacement: 3 });
  });
  it('marks tournament-level disqualification and the champion of a completed event', () => {
    const done = buildTournamentBoard({ participants: [{ ...participants[0]!, status: 'DISQUALIFIED' }, participants[1]!, participants[2]!], matches: [{ matchNumber: 1, status: 'FINISHED', state: finished([1, 3, 0], [2, 1, 3]) }], rules, tournamentStatus: 'COMPLETED' });
    expect(done.rows[0]).toMatchObject({ name: 'B', status: 'WINNER' });
    expect(done.rows.at(-1)).toMatchObject({ name: 'A', status: 'DISQUALIFIED' });
  });
});
