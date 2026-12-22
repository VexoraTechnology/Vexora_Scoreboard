'use client';

// Monthly / Weekly Mania pages: create a tournament page, then add or remove its qualified teams (name and logo) at any time.
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import type { ManiaDTO, QualifiedTeamDTO } from '@/lib/types';
import { MANIA_TYPES } from '@/lib/validation/schemas';

type Choice = (typeof MANIA_TYPES)[number] | 'custom';

function ManiaForm({ initial, onDone }: { initial?: ManiaDTO; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const known = MANIA_TYPES.find((type) => type === initial?.type);
  const [choice, setChoice] = useState<Choice>(known ?? (initial ? 'custom' : 'Monthly Mania'));
  const [values, setValues] = useState({ name: initial?.name ?? '', custom: known ? '' : (initial?.type ?? ''), description: initial?.description ?? '', startDate: initial?.startDate ?? '', endDate: initial?.endDate ?? '' });
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const body = { name: values.name, type: choice === 'custom' ? values.custom : choice, description: values.description.trim() || null, startDate: values.startDate || null, endDate: values.endDate || null };
      if (initial) await api(`/api/admin/mania/${initial.id}`, { method: 'PATCH', body });
      else await api('/api/admin/mania', { method: 'POST', body });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Type" error={error?.issueFor('type')}>
        <select className="input" value={choice} onChange={(event) => setChoice(event.target.value as Choice)}>
          {MANIA_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          <option value="custom">Custom name...</option>
        </select>
      </Field>
      {choice === 'custom' && <Field label="Custom type name" error={error?.issueFor('type')}><input required className="input" maxLength={40} value={values.custom} onChange={(event) => set('custom', event.target.value)} placeholder="Festival Mania" /></Field>}
      <Field label="Tournament name" error={error?.issueFor('name')}><input required className="input" maxLength={80} value={values.name} onChange={(event) => set('name', event.target.value)} placeholder="December Monthly Mania" /></Field>
      <Field label="Description" error={error?.issueFor('description')} hint="Optional. Shown under the name on the public page."><textarea className="input min-h-24" maxLength={600} value={values.description} onChange={(event) => set('description', event.target.value)} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Start date" error={error?.issueFor('startDate')}><input type="date" className="input" value={values.startDate} onChange={(event) => set('startDate', event.target.value)} /></Field>
        <Field label="End date" error={error?.issueFor('endDate')}><input type="date" className="input" value={values.endDate} onChange={(event) => set('endDate', event.target.value)} /></Field>
      </div>
      {error && !['type', 'name', 'description', 'startDate', 'endDate'].some((field) => error.issueFor(field)) && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : initial ? 'Save changes' : 'Create tournament'}</button></div>
    </form>
  );
}

function TeamForm({ maniaId, initial, onDone }: { maniaId: string; initial?: QualifiedTeamDTO; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const [teamName, setTeamName] = useState(initial?.teamName ?? '');
  const [logoUrl, setLogoUrl] = useState<string | null>(initial?.logoUrl ?? null);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      if (initial) await api(`/api/admin/mania/${maniaId}/teams/${initial.id}`, { method: 'PATCH', body: { teamName, logoUrl } });
      else await api(`/api/admin/mania/${maniaId}/teams`, { method: 'POST', body: { teamName, logoUrl } });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Team name" error={error?.issueFor('teamName')}><input required className="input" maxLength={60} value={teamName} onChange={(event) => setTeamName(event.target.value)} /></Field>
      <ImageField label="Team logo" name={teamName} tag="" value={logoUrl} onChange={setLogoUrl} error={error?.issueFor('logoUrl')} />
      {error && !error.issueFor('teamName') && !error.issueFor('logoUrl') && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : initial ? 'Save team' : 'Add team'}</button></div>
    </form>
  );
}

const range = (mania: ManiaDTO): string => [mania.startDate, mania.endDate].filter(Boolean).join(' to ');

export function ManiaManager({ tournaments }: { tournaments: ManiaDTO[] }) {
  const router = useRouter();
  const act = useAction();
  const [form, setForm] = useState<{ mania?: ManiaDTO } | null>(null);
  const [team, setTeam] = useState<{ mania: ManiaDTO; team?: QualifiedTeamDTO } | null>(null);
  const [doomed, setDoomed] = useState<{ mania: ManiaDTO; team?: QualifiedTeamDTO } | null>(null);
  const [working, setWorking] = useState(false);
  const refresh = (): void => {
    setForm(null);
    setTeam(null);
    router.refresh();
  };
  const remove = async (): Promise<void> => {
    if (!doomed) return;
    setWorking(true);
    const path = doomed.team ? `/api/admin/mania/${doomed.mania.id}/teams/${doomed.team.id}` : `/api/admin/mania/${doomed.mania.id}`;
    const result = await act(() => api(path, { method: 'DELETE' }), doomed.team ? 'Team removed' : 'Tournament deleted');
    setWorking(false);
    setDoomed(null);
    if (result !== undefined) router.refresh();
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-5xl">Monthly and Weekly Mania</h1><p className="mt-1 text-mute">Pages that list the teams that qualified. Add or remove teams whenever the line-up changes.</p></div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({})}><Plus aria-hidden="true" className="size-4" /> New tournament</button>
      </div>
      {tournaments.length === 0 && <p className="border border-dashed border-edge-hi px-4 py-10 text-center text-mute">No Mania tournaments yet. Create one, then add the qualified teams.</p>}
      {tournaments.map((mania) => (
        <section key={mania.id} aria-labelledby={`mania-${mania.id}`} className="hud">
          <div className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2"><span className="chip border-gold/60 text-gold">{mania.type}</span>{range(mania) && <span className="text-sm text-mute">{range(mania)}</span>}</p>
                <h2 id={`mania-${mania.id}`} className="mt-1 text-3xl">{mania.name}</h2>
                {mania.description && <p className="mt-1 max-w-2xl text-mute">{mania.description}</p>}
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ mania })}><Pencil aria-hidden="true" className="size-4" /> Edit</button>
                <button type="button" className="btn btn-danger btn-sm" aria-label={`Delete ${mania.name}`} onClick={() => setDoomed({ mania })}><Trash2 aria-hidden="true" className="size-4" /></button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3"><h3 className="text-2xl">Qualified teams ({mania.teams.length})</h3><button type="button" className="btn btn-primary btn-sm" onClick={() => setTeam({ mania })}><Plus aria-hidden="true" className="size-4" /> Add team</button></div>
            {mania.teams.length === 0 ? <p className="border border-dashed border-edge-hi px-4 py-6 text-center text-mute">No qualified teams yet.</p> : (
              <ul className="grid grid-cols-1 gap-px bg-white/5 sm:grid-cols-2 xl:grid-cols-3">
                {mania.teams.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 bg-void/70 px-3 py-2.5">
                    <TeamLogo name={item.teamName} logoUrl={item.logoUrl} size={40} hex />
                    <span className="min-w-0 flex-1 truncate font-display text-xl font-bold uppercase">{item.teamName}</span>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label={`Edit ${item.teamName}`} onClick={() => setTeam({ mania, team: item })}><Pencil aria-hidden="true" className="size-4" /></button>
                    <button type="button" className="btn btn-danger btn-sm" aria-label={`Remove ${item.teamName}`} onClick={() => setDoomed({ mania, team: item })}><Trash2 aria-hidden="true" className="size-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}
      <Dialog open={form !== null} onClose={() => setForm(null)} title={form?.mania ? 'Edit tournament' : 'New tournament'}>{form && <ManiaForm initial={form.mania} onDone={refresh} />}</Dialog>
      <Dialog open={team !== null} onClose={() => setTeam(null)} title={team?.team ? 'Edit team' : 'Add qualified team'} description={team?.mania.name}>{team && <TeamForm maniaId={team.mania.id} initial={team.team} onDone={refresh} />}</Dialog>
      <ConfirmDialog open={doomed !== null} title={doomed?.team ? `Remove ${doomed.team.teamName}?` : `Delete ${doomed?.mania.name ?? 'tournament'}?`} message={doomed?.team ? 'The team disappears from the public page straight away. You can add it again later.' : 'The tournament and its list of qualified teams are deleted. This cannot be undone.'} confirmLabel={doomed?.team ? 'Remove team' : 'Delete tournament'} danger pending={working} onConfirm={() => void remove()} onCancel={() => setDoomed(null)} />
    </div>
  );
}
