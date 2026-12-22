'use client';

// Scoring table editor (placement, elimination and bonus points per placement). Locked once the first match has started.
import { Lock, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAction } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { defaultScoringRules, MODE_LIMITS } from '@/lib/domain/battle-rules';
import { ordinal } from '@/lib/scoring-format';
import type { BattleMode, ScoringRuleDTO } from '@/lib/types';

export function ScoringEditor({ tournamentId, rules, locked, mode }: { tournamentId: string; rules: ScoringRuleDTO[]; locked: boolean; mode: BattleMode }) {
  const router = useRouter();
  const run = useAction();
  const [rows, setRows] = useState(rules);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(rows) !== JSON.stringify(rules);
  const setValue = (placement: number, key: 'placementPoints' | 'eliminationPoints' | 'bonusPoints', raw: string): void => setRows((current) => current.map((row) => (row.placement === placement ? { ...row, [key]: Number.isFinite(Number(raw)) ? Math.trunc(Number(raw)) : 0 } : row)));
  const setAllKills = (raw: string): void => setRows((current) => current.map((row) => ({ ...row, eliminationPoints: Math.max(0, Math.min(100, Math.trunc(Number(raw)) || 0)) })));
  const save = async (): Promise<void> => {
    setSaving(true);
    const result = await run(() => api(`/api/admin/tournaments/${tournamentId}/scoring`, { method: 'PUT', body: { rules: rows } }), 'Scoring saved');
    setSaving(false);
    if (result !== undefined) router.refresh();
  };
  return (
    <div className="hud">
      <div className="space-y-4 p-5 sm:p-7">
        {locked && <p className="flex items-center gap-2 border border-gold/50 bg-gold/10 px-3 py-2 text-gold"><Lock aria-hidden="true" className="size-4" /> Scoring is locked because a match has started.</p>}
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold">Points per elimination (all rows)<input type="number" min={0} max={100} disabled={locked} defaultValue={rows[0]?.eliminationPoints ?? 1} onChange={(event) => setAllKills(event.target.value)} className="input mt-1 w-40" /></label>
          <button type="button" className="btn btn-ghost btn-sm" disabled={locked} onClick={() => setRows(defaultScoringRules(MODE_LIMITS[mode].maxParticipants))}><RotateCcw aria-hidden="true" className="size-4" /> Reset to default</button>
        </div>
        <div className="max-h-96 overflow-y-auto" role="region" aria-label="Scoring rows, scrollable" tabIndex={0}>
          <table className="w-full text-left">
            <caption className="sr-only">Scoring table</caption>
            <thead className="sticky top-0 bg-panel"><tr className="text-sm text-mute"><th scope="col" className="px-2 py-2">Placement</th><th scope="col" className="px-2 py-2">Placement points</th><th scope="col" className="px-2 py-2">Per elimination</th><th scope="col" className="px-2 py-2">Bonus</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.placement} className="border-t border-white/5">
                  <th scope="row" className="px-2 py-1.5 font-display text-xl font-bold">{ordinal(row.placement)}</th>
                  {(['placementPoints', 'eliminationPoints', 'bonusPoints'] as const).map((key) => (
                    <td key={key} className="px-2 py-1.5"><input type="number" aria-label={`${ordinal(row.placement)} ${key}`} disabled={locked} value={row[key]} onChange={(event) => setValue(row.placement, key, event.target.value)} className="input w-28" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end"><button type="button" className="btn btn-primary" disabled={locked || !dirty || saving} onClick={() => void save()}>{saving ? 'Saving...' : 'Save scoring'}</button></div>
      </div>
    </div>
  );
}
