// Plain-language text for battle-royale timeline entries.
import type { BattleActionName } from '@/lib/types';

interface BattleText { title: string; detail: string | null; tone: 'good' | 'bad' | 'neutral' | 'gold' }
interface Entry { action: BattleActionName; name: string | null; oldValue: number | null; newValue: number | null; pointsChange?: number | null }

const signed = (value: number | null | undefined): string => (value === null || value === undefined ? '' : value > 0 ? `+${value}` : String(value));

export function describeBattleEvent(event: Entry): BattleText {
  const who = event.name ?? 'Participant';
  const points = event.pointsChange ? `${signed(event.pointsChange)} pts` : null;
  const join = (...parts: Array<string | null>): string | null => parts.filter(Boolean).join(', ') || null;
  switch (event.action) {
    case 'PUBLISH': return { title: 'Match published', detail: 'Now visible as upcoming', tone: 'good' };
    case 'START': return { title: 'Match started', detail: null, tone: 'good' };
    case 'PAUSE': return { title: 'Match paused', detail: null, tone: 'neutral' };
    case 'RESUME': return { title: 'Match resumed', detail: null, tone: 'good' };
    case 'ADD_KILL': return { title: `${who} scored an elimination`, detail: join(`Eliminations ${event.oldValue} to ${event.newValue}`, points), tone: 'good' };
    case 'REMOVE_KILL': return { title: `${who} lost an elimination`, detail: join(`Eliminations ${event.oldValue} to ${event.newValue}`, points), tone: 'neutral' };
    case 'SET_KILLS': return { title: `${who} eliminations corrected`, detail: `${event.oldValue} to ${event.newValue}`, tone: 'neutral' };
    case 'ELIMINATE': return { title: `${who} eliminated`, detail: join(event.newValue ? `Placed #${event.newValue}` : null, points), tone: 'bad' };
    case 'REVIVE': return { title: `${who} is back in the match`, detail: null, tone: 'good' };
    case 'SET_PLACEMENT': return { title: `${who} placement set`, detail: event.newValue ? `Now #${event.newValue}` : 'Placement cleared', tone: 'neutral' };
    case 'ADD_BONUS': return { title: `${who} bonus points`, detail: `${signed((event.newValue ?? 0) - (event.oldValue ?? 0))} bonus`, tone: 'gold' };
    case 'SET_PENALTY': return { title: `${who} penalty`, detail: join(event.newValue ? `Penalty ${event.newValue}` : 'Penalty removed', points), tone: 'bad' };
    case 'DISQUALIFY': return { title: `${who} disqualified`, detail: null, tone: 'bad' };
    case 'REINSTATE': return { title: `${who} reinstated`, detail: null, tone: 'good' };
    case 'FINISH': return { title: 'Match finished', detail: 'Final placements locked', tone: 'gold' };
    case 'CANCEL': return { title: 'Match cancelled', detail: null, tone: 'bad' };
    case 'UNDO': return { title: `Undo for ${who}`, detail: null, tone: 'neutral' };
  }
}
