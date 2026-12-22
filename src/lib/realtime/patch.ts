// Delta updates for a live battle scoreboard. After the first full state, viewers only receive what changed: the rows and timeline
// entries whose content differs, the new order, and any changed match fields. A viewer that misses a version simply asks for the
// full state again, so a lost message can never leave a scoreboard wrong. Pure functions: the server builds the patch, the browser applies it.
import type { BattleRow, BattleTimelineEvent, PublicBattleState } from '@/lib/types';

type Fields = Omit<PublicBattleState, 'kind' | 'id' | 'version' | 'rows' | 'timeline'>;

export interface BattlePatch {
  matchId: string;
  fromVersion: number;
  version: number;
  fields: Partial<Fields>;
  rows: { order: string[]; changed: BattleRow[] };
  timeline: { order: number[]; changed: BattleTimelineEvent[] };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function diffList<T, K extends string | number>(previous: T[], next: T[], key: (item: T) => K): { order: K[]; changed: T[] } {
  const before = new Map(previous.map((item) => [key(item), item]));
  return { order: next.map(key), changed: next.filter((item) => !same(before.get(key(item)), item)) };
}

// Null when the two states are not consecutive versions of the same match (the caller then sends the full state).
export function diffBattle(previous: PublicBattleState, next: PublicBattleState): BattlePatch | null {
  if (previous.id !== next.id || previous.version + 1 !== next.version) return null;
  const fields: Partial<Fields> = {};
  for (const name of Object.keys(next) as Array<keyof PublicBattleState>) {
    if (name === 'kind' || name === 'id' || name === 'version' || name === 'rows' || name === 'timeline') continue;
    if (!same(previous[name], next[name])) (fields as Record<string, unknown>)[name] = next[name];
  }
  return { matchId: next.id, fromVersion: previous.version, version: next.version, fields, rows: diffList(previous.rows, next.rows, (row) => row.entryId), timeline: diffList(previous.timeline, next.timeline, (event) => event.id) };
}

// 'stale' = already have this or a newer version (ignore it); 'gap' = a version was missed (ask for the full state).
export function applyBattlePatch(state: PublicBattleState, patch: BattlePatch): PublicBattleState | 'stale' | 'gap' {
  if (state.id !== patch.matchId || patch.version <= state.version) return 'stale';
  if (patch.fromVersion !== state.version) return 'gap';
  const rowsById = new Map(state.rows.map((row) => [row.entryId, row]));
  for (const row of patch.rows.changed) rowsById.set(row.entryId, row);
  const eventsById = new Map(state.timeline.map((event) => [event.id, event]));
  for (const event of patch.timeline.changed) eventsById.set(event.id, event);
  const rows = patch.rows.order.map((id) => rowsById.get(id));
  const timeline = patch.timeline.order.map((id) => eventsById.get(id));
  if (rows.some((row) => row === undefined) || timeline.some((event) => event === undefined)) return 'gap';
  return { ...state, ...patch.fields, version: patch.version, rows: rows as BattleRow[], timeline: timeline as BattleTimelineEvent[] };
}
