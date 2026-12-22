'use client';

// Optional per-player stats for one participant: eliminations, damage, survival time and status. Saved player by player.
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { useAction } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { MemberStatDTO } from '@/lib/types';

const STATUSES = ['ACTIVE', 'ELIMINATED', 'DISQUALIFIED'] as const;

function MemberRow({ matchId, stat }: { matchId: string; stat: MemberStatDTO }) {
  const run = useAction();
  const [values, setValues] = useState({ kills: String(stat.kills), damage: String(stat.damage), survivalSeconds: String(stat.survivalSeconds), status: stat.status });
  const [saving, setSaving] = useState(false);
  const save = async (): Promise<void> => {
    setSaving(true);
    await run(() => api(`/api/admin/battle/${matchId}/members/${stat.memberId}`, { method: 'PATCH', body: { kills: Number(values.kills) || 0, damage: Number(values.damage) || 0, survivalSeconds: Number(values.survivalSeconds) || 0, status: values.status } }), `${stat.playerName} saved`);
    setSaving(false);
  };
  const number = (key: 'kills' | 'damage' | 'survivalSeconds', label: string, max: number) => (
    <label className="text-xs font-semibold text-mute">{label}
      <input type="number" min={0} max={max} className="input mt-1 min-h-9 py-1" value={values[key]} onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
    </label>
  );
  return (
    <li className="space-y-3 border border-edge-hi bg-white/5 p-3">
      <p className="font-display text-xl font-bold uppercase">{stat.playerName}{stat.role ? <span className="ml-2 text-sm text-mute">{stat.role}</span> : null}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {number('kills', 'Eliminations', 999)}
        {number('damage', 'Damage', 100000)}
        {number('survivalSeconds', 'Survival (s)', 7200)}
        <label className="text-xs font-semibold text-mute">Status
          <select className="input mt-1 min-h-9 py-1" value={values.status} onChange={(event) => setValues({ ...values, status: event.target.value as MemberStatDTO['status'] })}>
            {STATUSES.map((status) => <option key={status} value={status}>{status[0] + status.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
      </div>
      <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => void save()}>{saving ? 'Saving...' : 'Save player'}</button>
    </li>
  );
}

export function MemberStatsDialog({ matchId, participantId, participantName, open, onClose }: { matchId: string; participantId: string; participantName: string; open: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<MemberStatDTO[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    void api<{ stats: MemberStatDTO[] }>(`/api/admin/battle/${matchId}/members`).then((result) => current && setRows(result.stats.filter((stat) => stat.participantId === participantId)));
    return () => {
      current = false;
    };
  }, [open, matchId, participantId]);
  return (
    <Dialog open={open} onClose={onClose} title={`${participantName} players`} description="Optional stats for this match. They do not change the team's points.">
      {rows === null ? <p className="text-mute">Loading players...</p> : rows.length === 0 ? <p className="text-mute">This participant has no players listed.</p> : <ul className="space-y-3">{rows.map((stat) => <MemberRow key={stat.memberId} matchId={matchId} stat={stat} />)}</ul>}
    </Dialog>
  );
}
