'use client';

// Top Scores: feature players with a photo, kills, points, an MVP badge and notes. Reorder them, show or hide each one, or remove it.
// Players can be picked from the rosters already entered, or typed in.
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import type { TopPerformerDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

interface RosterHit { playerName: string; teamName: string; photoUrl: string | null }

function PerformerForm({ initial, onDone }: { initial?: TopPerformerDTO; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const [values, setValues] = useState({ playerName: initial?.playerName ?? '', teamName: initial?.teamName ?? '', photoUrl: initial?.photoUrl ?? (null as string | null), kills: String(initial?.kills ?? 0), points: String(initial?.points ?? 0), isMvp: initial?.isMvp ?? false, notes: initial?.notes ?? '', isVisible: initial?.isVisible ?? true });
  const [hits, setHits] = useState<RosterHit[]>([]);
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));

  // Suggest players from the rosters while typing a new name (organiser-only endpoint).
  useEffect(() => {
    if (initial || values.playerName.trim().length < 2) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetch(`/api/admin/top-scores/players?q=${encodeURIComponent(values.playerName.trim())}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : { players: [] }))
        .then((data: { players?: RosterHit[] }) => setHits(data.players ?? []))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [values.playerName, initial]);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const body = { playerName: values.playerName, teamName: values.teamName, photoUrl: values.photoUrl, kills: Number(values.kills), points: Number(values.points), isMvp: values.isMvp, notes: values.notes.trim() || null, isVisible: values.isVisible };
      if (initial) await api(`/api/admin/top-scores/${initial.id}`, { method: 'PATCH', body });
      else await api('/api/admin/top-scores', { method: 'POST', body });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Player name" error={error?.issueFor('playerName')}>
          <input required className="input" maxLength={40} value={values.playerName} onChange={(event) => set('playerName', event.target.value)} autoComplete="off" />
        </Field>
        <Field label="Team" error={error?.issueFor('teamName')}><input required className="input" maxLength={60} value={values.teamName} onChange={(event) => set('teamName', event.target.value)} /></Field>
      </div>
      {!initial && values.playerName.trim().length >= 2 && hits.length > 0 && (
        <div role="group" aria-label="Players from your rosters" className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-mute">From your rosters</p>
          <ul className="flex flex-wrap gap-2">
            {hits.map((hit, index) => <li key={`${hit.playerName}-${hit.teamName}-${index}`}><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setValues((current) => ({ ...current, playerName: hit.playerName, teamName: hit.teamName, photoUrl: current.photoUrl ?? hit.photoUrl })); setHits([]); }}>{hit.playerName}, {hit.teamName}</button></li>)}
          </ul>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field label="Kills" error={error?.issueFor('kills')}><input type="number" min={0} max={9999} required className="input" value={values.kills} onChange={(event) => set('kills', event.target.value)} /></Field>
        <Field label="Points" error={error?.issueFor('points')}><input type="number" min={0} max={99999} required className="input" value={values.points} onChange={(event) => set('points', event.target.value)} /></Field>
      </div>
      <ImageField label="Photo or team logo" name={values.playerName} tag="" value={values.photoUrl} onChange={(value) => set('photoUrl', value)} error={error?.issueFor('photoUrl')} />
      <Field label="Notes" error={error?.issueFor('notes')} hint="Optional, up to 300 characters. For example: 18-kill final, best clutch of the month."><textarea className="input min-h-20" maxLength={300} value={values.notes} onChange={(event) => set('notes', event.target.value)} /></Field>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={values.isMvp} onChange={(event) => set('isMvp', event.target.checked)} /> MVP</label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={values.isVisible} onChange={(event) => set('isVisible', event.target.checked)} /> Show on the public page</label>
      </div>
      {error && !['playerName', 'teamName', 'kills', 'points', 'photoUrl', 'notes'].some((field) => error.issueFor(field)) && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : initial ? 'Save changes' : 'Add player'}</button></div>
    </form>
  );
}

export function TopScoresManager({ performers }: { performers: TopPerformerDTO[] }) {
  const router = useRouter();
  const act = useAction();
  const [form, setForm] = useState<{ performer?: TopPerformerDTO } | null>(null);
  const [doomed, setDoomed] = useState<TopPerformerDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const done = (): void => {
    setForm(null);
    router.refresh();
  };
  const move = async (index: number, direction: -1 | 1): Promise<void> => {
    const ids = performers.map((performer) => performer.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy(true);
    const result = await act(() => api('/api/admin/top-scores/reorder', { method: 'POST', body: { ids } }));
    setBusy(false);
    if (result !== undefined) router.refresh();
  };
  const toggle = async (performer: TopPerformerDTO): Promise<void> => {
    setBusy(true);
    const result = await act(() => api(`/api/admin/top-scores/${performer.id}`, { method: 'PATCH', body: { isVisible: !performer.isVisible } }), performer.isVisible ? `${performer.playerName} hidden` : `${performer.playerName} is now shown`);
    setBusy(false);
    if (result !== undefined) router.refresh();
  };
  const remove = async (): Promise<void> => {
    if (!doomed) return;
    setBusy(true);
    const result = await act(() => api(`/api/admin/top-scores/${doomed.id}`, { method: 'DELETE' }), `${doomed.playerName} removed`);
    setBusy(false);
    setDoomed(null);
    if (result !== undefined) router.refresh();
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-5xl">Top Scores</h1><p className="mt-1 max-w-2xl text-mute">Only the players you add here appear on the public Top Scores page, in this order. Hidden players stay saved but are not shown.</p></div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({})}><Plus aria-hidden="true" className="size-4" /> Add player</button>
      </div>
      {performers.length === 0 ? <p className="border border-dashed border-edge-hi px-4 py-10 text-center text-mute">No featured players yet. Add the first one.</p> : (
        <div className="hud">
          <ol className="divide-y divide-white/10">
            {performers.map((performer, index) => (
              <li key={performer.id} className={cn('flex flex-wrap items-center gap-3 px-3 py-3 sm:px-4', !performer.isVisible && 'opacity-60')}>
                <span className="score-num w-8 text-center text-3xl">{index + 1}</span>
                <TeamLogo name={performer.playerName} logoUrl={performer.photoUrl} size={44} hex />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-display text-2xl font-bold uppercase leading-tight">{performer.playerName}{performer.isMvp && <span className="chip border-gold/60 text-gold"><Star aria-hidden="true" className="size-3" /> MVP</span>}{!performer.isVisible && <span className="chip border-edge-hi text-mute">Hidden</span>}</p>
                  <p className="truncate text-sm text-mute">{performer.teamName}, {performer.kills} kills, {performer.points} points{performer.notes ? `, ${performer.notes}` : ''}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${performer.playerName} up`} disabled={busy || index === 0} onClick={() => void move(index, -1)}><ArrowUp aria-hidden="true" className="size-4" /></button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${performer.playerName} down`} disabled={busy || index === performers.length - 1} onClick={() => void move(index, 1)}><ArrowDown aria-hidden="true" className="size-4" /></button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-pressed={performer.isVisible} aria-label={performer.isVisible ? `Hide ${performer.playerName}` : `Show ${performer.playerName}`} disabled={busy} onClick={() => void toggle(performer)}>{performer.isVisible ? <Eye aria-hidden="true" className="size-4" /> : <EyeOff aria-hidden="true" className="size-4" />}</button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Edit ${performer.playerName}`} onClick={() => setForm({ performer })}><Pencil aria-hidden="true" className="size-4" /></button>
                  <button type="button" className="btn btn-danger btn-sm" aria-label={`Remove ${performer.playerName}`} onClick={() => setDoomed(performer)}><Trash2 aria-hidden="true" className="size-4" /></button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      <Dialog open={form !== null} onClose={() => setForm(null)} title={form?.performer ? 'Edit player' : 'Add a featured player'}>{form && <PerformerForm initial={form.performer} onDone={done} />}</Dialog>
      <ConfirmDialog open={doomed !== null} title={`Remove ${doomed?.playerName ?? 'player'}?`} message="The player is deleted from Top Scores. To keep them saved but off the public page, hide them instead." confirmLabel="Remove player" danger pending={busy} onConfirm={() => void remove()} onCancel={() => setDoomed(null)} />
    </div>
  );
}
