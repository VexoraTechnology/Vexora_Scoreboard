// Pure battle-royale rules engine. Placements are DERIVED from elimination order (the k-th team out finishes at N - k + 1),
// so reviving or disqualifying someone re-numbers everyone automatically. No I/O: (state, action) in, (next state, event) out.
// Total points = placement + elimination + bonus - penalty. Penalties carry an organiser-only reason.
import { z } from 'zod';
import { conflict, unprocessable } from '@/lib/errors';
import type { BattleActionName, BattleMode, BoardStatus, MatchStatus } from '@/lib/types';

const MAX_PLACEMENT = 50;
const MAX_KILLS = 999;
export const MODE_LIMITS: Record<BattleMode, { maxParticipants: number; members: number }> = {
  SQUAD: { maxParticipants: 12, members: 4 },
  DUO: { maxParticipants: 24, members: 2 },
  SOLO: { maxParticipants: 50, members: 0 },
  CUSTOM: { maxParticipants: 50, members: 10 },
};

export interface ScoringRuleRow { placement: number; placementPoints: number; eliminationPoints: number; bonusPoints: number }

// Default table: 10/6/5/4/3, then 2 points for 6th to 10th, 1 point below, 1 point per elimination.
export function defaultScoringRules(count: number): ScoringRuleRow[] {
  return Array.from({ length: count }, (_, index) => {
    const placement = index + 1;
    const placementPoints = placement === 1 ? 10 : placement === 2 ? 6 : placement === 3 ? 5 : placement === 4 ? 4 : placement === 5 ? 3 : placement <= 10 ? 2 : 1;
    return { placement, placementPoints, eliminationPoints: 1, bonusPoints: 0 };
  });
}

export interface RuleIndex { byPlacement: Map<number, ScoringRuleRow>; last: ScoringRuleRow | undefined; baseKillPoints: number }

// Kills of a participant without a placement yet are valued at the rate of the first rule row.
export function indexRules(rules: readonly ScoringRuleRow[]): RuleIndex {
  const sorted = [...rules].sort((a, b) => a.placement - b.placement);
  return { byPlacement: new Map(sorted.map((rule) => [rule.placement, rule])), last: sorted.at(-1), baseKillPoints: sorted[0]?.eliminationPoints ?? 1 };
}

export const entryStateSchema = z.object({
  id: z.string(),
  participantId: z.string(),
  status: z.enum(['ALIVE', 'ELIMINATED', 'DISQUALIFIED']),
  kills: z.number().int().min(0).max(MAX_KILLS),
  manualBonus: z.number().int().min(-9999).max(9999),
  penaltyPoints: z.number().int().min(0).max(9999).default(0),
  penaltyReason: z.string().max(200).nullable().default(null),
  eliminationSeq: z.number().int().nullable(),
  placementOverride: z.number().int().min(1).max(MAX_PLACEMENT).nullable(),
  finalPlacement: z.number().int().min(1).max(MAX_PLACEMENT).nullable(),
});

// Also validates "before" snapshots read back from the audit log before an undo restores them.
export const battleStateSchema = z.object({
  status: z.enum(['DRAFT', 'UPCOMING', 'LIVE', 'PAUSED', 'FINISHED', 'CANCELLED']),
  nextEliminationSeq: z.number().int().min(1),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  previousRanks: z.record(z.string(), z.number().int()),
  entries: z.array(entryStateSchema).max(MAX_PLACEMENT),
});

export type EntryState = z.infer<typeof entryStateSchema>;
export type BattleState = z.infer<typeof battleStateSchema>;

export type BattleAction =
  | { type: 'PUBLISH' } | { type: 'START' } | { type: 'PAUSE' } | { type: 'RESUME' }
  | { type: 'ADD_KILL'; entryId: string; amount?: number }
  | { type: 'REMOVE_KILL'; entryId: string; amount?: number }
  | { type: 'SET_KILLS'; entryId: string; kills: number }
  | { type: 'ELIMINATE'; entryId: string } | { type: 'REVIVE'; entryId: string }
  | { type: 'SET_PLACEMENT'; entryId: string; placement: number | null }
  | { type: 'ADD_BONUS'; entryId: string; amount: number }
  | { type: 'SET_PENALTY'; entryId: string; points: number; reason: string | null }
  | { type: 'DISQUALIFY'; entryId: string } | { type: 'REINSTATE'; entryId: string }
  | { type: 'FINISH' } | { type: 'CANCEL' };

interface BattleEventDraft { action: Exclude<BattleActionName, 'UNDO'>; entryId: string | null; oldValue: number | null; newValue: number | null; reason?: string | null }

// Placement of every entry: elimination order, manual overrides, locked final placements; null while still alive.
export function resolvePlacements(state: Pick<BattleState, 'status' | 'entries'>): Map<string, number | null> {
  const result = new Map<string, number | null>();
  const competing = state.entries.filter((entry) => entry.status !== 'DISQUALIFIED');
  const eliminated = competing.filter((entry) => entry.status === 'ELIMINATED').sort((a, b) => (a.eliminationSeq ?? 0) - (b.eliminationSeq ?? 0));
  eliminated.forEach((entry, index) => result.set(entry.id, competing.length - index));
  const alive = competing.filter((entry) => entry.status === 'ALIVE');
  const survivor = alive.length === 1 && eliminated.length > 0 ? alive[0] : undefined;
  for (const entry of state.entries) {
    if (entry.status === 'DISQUALIFIED') result.set(entry.id, null);
    else if (state.status === 'FINISHED' && entry.finalPlacement !== null) result.set(entry.id, entry.finalPlacement);
    else if (entry.placementOverride !== null) result.set(entry.id, entry.placementOverride);
    else if (entry.status === 'ALIVE') result.set(entry.id, entry === survivor ? 1 : null);
  }
  return result;
}

export interface PointsBreakdown { placementPoints: number; killPoints: number; bonusPoints: number; penaltyPoints: number; total: number }

// Total points = placement points + elimination points + bonus points - penalty points.
export function pointsFor(entry: EntryState, placement: number | null, rules: RuleIndex): PointsBreakdown {
  if (entry.status === 'DISQUALIFIED') return { placementPoints: 0, killPoints: 0, bonusPoints: 0, penaltyPoints: 0, total: 0 };
  const row = placement === null ? undefined : (rules.byPlacement.get(placement) ?? rules.last);
  const placementPoints = row?.placementPoints ?? 0;
  const killPoints = entry.kills * (row?.eliminationPoints ?? rules.baseKillPoints);
  const bonusPoints = (row?.bonusPoints ?? 0) + entry.manualBonus;
  return { placementPoints, killPoints, bonusPoints, penaltyPoints: entry.penaltyPoints, total: placementPoints + killPoints + bonusPoints - entry.penaltyPoints };
}

export interface RankedEntry { entry: EntryState; placement: number | null; points: PointsBreakdown; status: BoardStatus; rank: number }

// Tournament boards (default): while live, winner, alive, eliminated, disqualified, each by points, kills, placement; finished: by points.
// By-points boards (standalone matches): everyone by total points, then elimination points, then placement points; only disqualified teams sink.
export function rankBattle(state: Pick<BattleState, 'status' | 'entries'>, rules: RuleIndex, byPoints = false): RankedEntry[] {
  const placements = resolvePlacements(state);
  const finished = state.status === 'FINISHED';
  const competing = state.entries.filter((entry) => entry.status !== 'DISQUALIFIED');
  const aliveEntries = competing.filter((entry) => entry.status === 'ALIVE');
  const survivor = !finished && aliveEntries.length === 1 && competing.some((entry) => entry.status === 'ELIMINATED') ? aliveEntries[0] : undefined;
  const rows = state.entries.map((entry) => {
    const placement = placements.get(entry.id) ?? null;
    const winner = finished ? placement === 1 && entry.status !== 'DISQUALIFIED' : entry === survivor;
    const status: BoardStatus = entry.status === 'DISQUALIFIED' ? 'DISQUALIFIED' : winner ? 'WINNER' : entry.status === 'ELIMINATED' ? 'ELIMINATED' : 'ALIVE';
    return { entry, placement, points: pointsFor(entry, placement, rules), status, rank: 0 };
  });
  const group = (row: (typeof rows)[number]): number => (row.status === 'DISQUALIFIED' ? 3 : byPoints || finished || row.status === 'WINNER' ? 0 : row.status === 'ALIVE' ? 1 : 2);
  const tieBreak = (a: (typeof rows)[number], b: (typeof rows)[number]): number =>
    byPoints ? b.points.killPoints - a.points.killPoints || b.points.placementPoints - a.points.placementPoints : b.entry.kills - a.entry.kills || (a.placement ?? 99) - (b.placement ?? 99);
  rows.sort((a, b) => group(a) - group(b) || b.points.total - a.points.total || tieBreak(a, b) || a.entry.participantId.localeCompare(b.entry.participantId));
  rows.forEach((row, index) => (row.rank = index + 1));
  return rows;
}

export const rankMap = (ranked: readonly RankedEntry[]): Record<string, number> => Object.fromEntries(ranked.map((row) => [row.entry.id, row.rank]));

function requireStatus(state: BattleState, allowed: readonly MatchStatus[], todo: string): void {
  if (!allowed.includes(state.status)) throw conflict(`Cannot ${todo} while the match is ${state.status.toLowerCase()}.`);
}
function entryOf(state: BattleState, entryId: string): EntryState {
  const entry = state.entries.find((candidate) => candidate.id === entryId);
  if (!entry) throw unprocessable('That participant is not part of this match.');
  return entry;
}
const patch = (state: BattleState, entryId: string, change: Partial<EntryState>): BattleState => ({ ...state, entries: state.entries.map((entry) => (entry.id === entryId ? { ...entry, ...change } : entry)) });
const draft = (action: BattleEventDraft['action'], entryId: string | null, oldValue: number | null = null, newValue: number | null = null): BattleEventDraft => ({ action, entryId, oldValue, newValue });

// Locks final placements: waiting alive entries take the free top slots by rank; duplicates are refused.
function finish(state: BattleState, rules: RuleIndex, now: Date, byPoints: boolean): BattleState {
  const placements = resolvePlacements(state);
  const competing = state.entries.filter((entry) => entry.status !== 'DISQUALIFIED');
  const taken = new Set([...placements.values()].filter((value): value is number => value !== null));
  const free = Array.from({ length: competing.length }, (_, index) => index + 1).filter((slot) => !taken.has(slot));
  rankBattle(state, rules, byPoints).filter((row) => row.entry.status === 'ALIVE' && row.placement === null).forEach((row, index) => placements.set(row.entry.id, free[index] ?? null));
  const used = new Map<number, number>();
  for (const entry of competing) {
    const placement = placements.get(entry.id);
    if (placement === null || placement === undefined) throw unprocessable('Every participant needs a placement before the match can be finished.');
    used.set(placement, (used.get(placement) ?? 0) + 1);
  }
  const clash = [...used.entries()].find(([, count]) => count > 1);
  if (clash) throw unprocessable(`Placement ${clash[0]} is assigned to more than one participant. Correct the placements before finishing.`);
  return {
    ...state,
    status: 'FINISHED',
    endedAt: now.toISOString(),
    entries: state.entries.map((entry) => (entry.status === 'DISQUALIFIED' ? entry : { ...entry, finalPlacement: placements.get(entry.id) ?? null, status: placements.get(entry.id) === 1 ? 'ALIVE' : 'ELIMINATED' })),
  };
}

export function reduceBattle(state: BattleState, action: BattleAction, now: Date, rules: RuleIndex, byPoints = false): { next: BattleState; event: BattleEventDraft } {
  switch (action.type) {
    case 'PUBLISH':
      requireStatus(state, ['DRAFT'], 'publish the match');
      if (state.entries.filter((entry) => entry.status !== 'DISQUALIFIED').length < 2) throw conflict('Add at least two teams before publishing the match.');
      return { next: { ...state, status: 'UPCOMING' }, event: draft('PUBLISH', null) };
    case 'START':
      requireStatus(state, ['DRAFT', 'UPCOMING'], 'start the match');
      if (state.entries.filter((entry) => entry.status !== 'DISQUALIFIED').length < 2) throw conflict('At least two participants are needed to start a match.');
      return { next: { ...state, status: 'LIVE', startedAt: now.toISOString() }, event: draft('START', null) };
    case 'PAUSE':
      requireStatus(state, ['LIVE'], 'pause the match');
      return { next: { ...state, status: 'PAUSED' }, event: draft('PAUSE', null) };
    case 'RESUME':
      requireStatus(state, ['PAUSED'], 'resume the match');
      return { next: { ...state, status: 'LIVE' }, event: draft('RESUME', null) };
    case 'ADD_KILL':
    case 'REMOVE_KILL': {
      requireStatus(state, ['LIVE'], 'change eliminations');
      const entry = entryOf(state, action.entryId);
      if (entry.status === 'DISQUALIFIED') throw conflict('Disqualified participants cannot earn eliminations.');
      const amount = action.amount ?? 1;
      if (!Number.isInteger(amount) || amount < 1 || amount > 20) throw unprocessable('Change eliminations by a whole number from 1 to 20.');
      const kills = entry.kills + (action.type === 'ADD_KILL' ? amount : -amount);
      if (kills < 0) throw conflict('Eliminations cannot go below 0.');
      if (kills > MAX_KILLS) throw conflict(`Eliminations cannot exceed ${MAX_KILLS}.`);
      return { next: patch(state, entry.id, { kills }), event: draft(action.type, entry.id, entry.kills, kills) };
    }
    case 'SET_KILLS': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'correct eliminations');
      const entry = entryOf(state, action.entryId);
      if (!Number.isInteger(action.kills) || action.kills < 0 || action.kills > MAX_KILLS) throw unprocessable(`Eliminations must be a whole number from 0 to ${MAX_KILLS}.`);
      if (entry.kills === action.kills) throw conflict(`Eliminations are already ${entry.kills}.`);
      return { next: patch(state, entry.id, { kills: action.kills }), event: draft('SET_KILLS', entry.id, entry.kills, action.kills) };
    }
    case 'ELIMINATE': {
      requireStatus(state, ['LIVE'], 'eliminate a participant');
      const entry = entryOf(state, action.entryId);
      if (entry.status !== 'ALIVE') throw conflict('Only a participant who is still alive can be eliminated.');
      if (state.entries.filter((candidate) => candidate.status === 'ALIVE').length < 2) throw conflict('Only one participant is left. They are the winner, so finish the match instead.');
      return { next: { ...patch(state, entry.id, { status: 'ELIMINATED', eliminationSeq: state.nextEliminationSeq }), nextEliminationSeq: state.nextEliminationSeq + 1 }, event: draft('ELIMINATE', entry.id) };
    }
    case 'REVIVE': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'revive a participant');
      const entry = entryOf(state, action.entryId);
      if (entry.status !== 'ELIMINATED') throw conflict('Only an eliminated participant can be revived.');
      return { next: patch(state, entry.id, { status: 'ALIVE', eliminationSeq: null }), event: draft('REVIVE', entry.id) };
    }
    case 'SET_PLACEMENT': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'correct a placement');
      const entry = entryOf(state, action.entryId);
      if (entry.status === 'DISQUALIFIED') throw conflict('Disqualified participants have no placement.');
      const limit = state.entries.filter((candidate) => candidate.status !== 'DISQUALIFIED').length;
      if (action.placement !== null && (!Number.isInteger(action.placement) || action.placement < 1 || action.placement > limit)) throw unprocessable(`Placement must be a whole number from 1 to ${limit}.`);
      if (entry.placementOverride === action.placement) throw conflict('That placement is already set.');
      return { next: patch(state, entry.id, { placementOverride: action.placement }), event: draft('SET_PLACEMENT', entry.id, entry.placementOverride, action.placement) };
    }
    case 'ADD_BONUS': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'change bonus points');
      const entry = entryOf(state, action.entryId);
      if (!Number.isInteger(action.amount) || action.amount === 0 || Math.abs(action.amount) > 999) throw unprocessable('Bonus must be a non-zero whole number up to 999 (negative values subtract).');
      const bonus = entry.manualBonus + action.amount;
      if (Math.abs(bonus) > 9999) throw conflict('Bonus points are out of range.');
      return { next: patch(state, entry.id, { manualBonus: bonus }), event: draft('ADD_BONUS', entry.id, entry.manualBonus, bonus) };
    }
    case 'SET_PENALTY': {
      requireStatus(state, ['LIVE', 'PAUSED', 'FINISHED'], 'change penalty points');
      const entry = entryOf(state, action.entryId);
      if (entry.status === 'DISQUALIFIED') throw conflict('Disqualified participants already score zero.');
      if (!Number.isInteger(action.points) || action.points < 0 || action.points > 9999) throw unprocessable('Penalty must be a whole number from 0 to 9999.');
      const reason = action.points === 0 ? null : (action.reason?.trim() || null);
      if (reason !== null && reason.length > 200) throw unprocessable('The penalty reason must be at most 200 characters.');
      if (action.points > 0 && reason === null) throw unprocessable('Give a reason for the penalty.');
      if (entry.penaltyPoints === action.points && entry.penaltyReason === reason) throw conflict('That penalty is already set.');
      return { next: patch(state, entry.id, { penaltyPoints: action.points, penaltyReason: reason }), event: { ...draft('SET_PENALTY', entry.id, entry.penaltyPoints, action.points), reason } };
    }
    case 'DISQUALIFY': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'disqualify a participant');
      const entry = entryOf(state, action.entryId);
      if (entry.status === 'DISQUALIFIED') throw conflict('This participant is already disqualified.');
      return { next: patch(state, entry.id, { status: 'DISQUALIFIED', eliminationSeq: null, placementOverride: null }), event: draft('DISQUALIFY', entry.id) };
    }
    case 'REINSTATE': {
      requireStatus(state, ['LIVE', 'PAUSED'], 'reinstate a participant');
      const entry = entryOf(state, action.entryId);
      if (entry.status !== 'DISQUALIFIED') throw conflict('Only a disqualified participant can be reinstated.');
      return { next: patch(state, entry.id, { status: 'ALIVE' }), event: draft('REINSTATE', entry.id) };
    }
    case 'FINISH':
      requireStatus(state, ['LIVE', 'PAUSED'], 'finish the match');
      return { next: finish(state, rules, now, byPoints), event: draft('FINISH', null) };
    case 'CANCEL':
      requireStatus(state, ['DRAFT', 'UPCOMING', 'LIVE', 'PAUSED'], 'cancel the match');
      return { next: { ...state, status: 'CANCELLED' }, event: draft('CANCEL', null) };
  }
}
