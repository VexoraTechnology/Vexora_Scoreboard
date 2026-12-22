'use client';

// Roster management for battle-royale tournaments: add, bulk import, edit, disqualify and delete squads, duos or solo players.
import { Ban, FileUp, Pencil, Plus, Trash2, Upload, Users, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import { MODE_LIMITS } from '@/lib/domain/battle-rules';
import type { BattleMode, ParticipantDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

interface MemberDraft { playerName: string; role: string }

// Create/edit form for one participant (members only for squads and duos).
function ParticipantForm({ tournamentId, mode, initial, onDone }: { tournamentId: string; mode: BattleMode; initial?: ParticipantDTO; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const slots = MODE_LIMITS[mode].members;
  const [values, setValues] = useState({ name: initial?.name ?? '', tag: initial?.tag ?? '', region: initial?.region ?? '', logoUrl: initial?.logoUrl ?? (null as string | null), avatarUrl: initial?.avatarUrl ?? (null as string | null) });
  // Player rows can be added and removed up to the mode's limit. New squads and duos start with a full set; custom teams start with three.
  const [members, setMembers] = useState<MemberDraft[]>(() => {
    const existing = (initial?.members ?? []).map((member) => ({ playerName: member.playerName, role: member.role ?? '' }));
    return existing.length > 0 ? existing : Array.from({ length: mode === 'CUSTOM' ? Math.min(slots, 3) : slots }, () => ({ playerName: '', role: '' }));
  });
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const body = { name: values.name, tag: values.tag.trim() || null, region: values.region.trim() || null, logoUrl: values.logoUrl, avatarUrl: values.avatarUrl, members: members.filter((member) => member.playerName.trim()).map((member) => ({ playerName: member.playerName.trim(), role: member.role.trim() || null })) };
      if (initial) await api(`/api/admin/tournaments/${tournamentId}/participants/${initial.id}`, { method: 'PATCH', body });
      else await api(`/api/admin/tournaments/${tournamentId}/participants`, { method: 'POST', body });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label={mode === 'SOLO' ? 'Player name' : 'Team name'} error={error?.issueFor('name')} className="sm:col-span-2"><input required className="input" value={values.name} maxLength={60} onChange={(event) => set('name', event.target.value)} /></Field>
        <Field label="Tag" error={error?.issueFor('tag')} hint="Up to 6 characters"><input className="input" value={values.tag} maxLength={6} onChange={(event) => set('tag', event.target.value)} /></Field>
      </div>
      <Field label="Region" error={error?.issueFor('region')}><input className="input" value={values.region} maxLength={40} onChange={(event) => set('region', event.target.value)} /></Field>
      {slots > 0 && (
        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Players ({members.length} of {slots})</legend>
          {members.map((member, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] gap-3">
              <input aria-label={`Player ${index + 1} name`} className="input" placeholder={`Player ${index + 1}`} value={member.playerName} maxLength={40} onChange={(event) => setMembers((current) => current.map((item, at) => (at === index ? { ...item, playerName: event.target.value } : item)))} />
              <input aria-label={`Player ${index + 1} role`} className="input" placeholder="Role" value={member.role} maxLength={30} onChange={(event) => setMembers((current) => current.map((item, at) => (at === index ? { ...item, role: event.target.value } : item)))} />
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove player ${index + 1}`} onClick={() => setMembers((current) => current.filter((_, at) => at !== index))}><X aria-hidden="true" className="size-4" /></button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" disabled={members.length >= slots} onClick={() => setMembers((current) => [...current, { playerName: '', role: '' }])}><Plus aria-hidden="true" className="size-4" /> Add player</button>
        </fieldset>
      )}
      <ImageField label={mode === 'SOLO' ? 'Player avatar' : 'Team logo'} name={values.name} tag={values.tag} value={mode === 'SOLO' ? values.avatarUrl : values.logoUrl} onChange={(value) => set(mode === 'SOLO' ? 'avatarUrl' : 'logoUrl', value)} error={error?.issueFor('logoUrl') ?? error?.issueFor('avatarUrl')} />
      {error && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : initial ? 'Save changes' : 'Add to roster'}</button></div>
    </form>
  );
}

export function RosterManager({ tournamentId, mode, participants }: { tournamentId: string; mode: BattleMode; participants: ParticipantDTO[] }) {
  const router = useRouter();
  const run = useAction();
  const max = MODE_LIMITS[mode].maxParticipants;
  const [dialog, setDialog] = useState<{ type: 'add' } | { type: 'bulk' } | { type: 'import' } | { type: 'edit'; participant: ParticipantDTO } | null>(null);
  const [csv, setCsv] = useState('');
  const [report, setReport] = useState<{ added: number; skipped: string[]; errors: string[] } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'dq'; participant: ParticipantDTO } | null>(null);
  const [bulk, setBulk] = useState('');
  const [working, setWorking] = useState(false);
  const refresh = (): void => {
    setDialog(null);
    router.refresh();
  };

  const confirmAction = async (): Promise<void> => {
    if (!confirm) return;
    setWorking(true);
    const { kind, participant } = confirm;
    const path = `/api/admin/tournaments/${tournamentId}/participants/${participant.id}`;
    const result = kind === 'delete' ? await run(() => api(path, { method: 'DELETE' }), 'Participant deleted') : await run(() => api(path, { method: 'PATCH', body: { status: participant.status === 'DISQUALIFIED' ? 'ACTIVE' : 'DISQUALIFIED' } }), participant.status === 'DISQUALIFIED' ? 'Participant reinstated' : 'Participant disqualified');
    setWorking(false);
    setConfirm(null);
    if (result !== undefined) router.refresh();
  };
  const readFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (file.size > 200_000) {
      setReport({ added: 0, skipped: [], errors: ['The file is larger than 200 KB.'] });
      return;
    }
    setCsv(await file.text());
    setReport(null);
  };
  const runImport = async (): Promise<void> => {
    setWorking(true);
    const result = await run(() => api<{ added: number; skipped: string[]; errors: string[] }>(`/api/admin/tournaments/${tournamentId}/participants/import`, { method: 'POST', body: { csv } }), 'Roster imported');
    setWorking(false);
    if (result) {
      setReport(result);
      router.refresh();
    }
  };
  const bulkAdd = async (): Promise<void> => {
    const names = bulk.split('\n').map((line) => line.trim()).filter(Boolean);
    setWorking(true);
    const result = await run(() => api<{ added: number }>(`/api/admin/tournaments/${tournamentId}/participants/bulk`, { method: 'POST', body: { names } }), 'Participants added');
    setWorking(false);
    if (result) {
      setBulk('');
      refresh();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-2xl font-bold uppercase"><Users aria-hidden="true" className="size-5 text-cyan" /> {participants.length} / {max} {mode === 'SOLO' ? 'players' : mode === 'DUO' ? 'duos' : mode === 'CUSTOM' ? 'teams' : 'squads'}</p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={participants.length >= max} onClick={() => setDialog({ type: 'import' })}><FileUp aria-hidden="true" className="size-4" /> Import CSV</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={participants.length >= max} onClick={() => setDialog({ type: 'bulk' })}><Upload aria-hidden="true" className="size-4" /> Bulk add names</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={participants.length >= max} onClick={() => setDialog({ type: 'add' })}><Plus aria-hidden="true" className="size-4" /> Add participant</button>
        </div>
      </div>
      {participants.length === 0 ? <p className="border border-dashed border-edge-hi px-4 py-8 text-center text-mute">No participants yet. Add them one by one or paste a list of names.</p> : (
        <div className="hud"><ul className="grid grid-cols-1 gap-px bg-white/5 lg:grid-cols-2">
          {participants.map((participant) => (
            <li key={participant.id} className={cn('flex items-center gap-3 bg-void/70 px-4 py-3', participant.status === 'DISQUALIFIED' && 'opacity-60')}>
              <TeamLogo name={participant.name} tag={participant.tag ?? undefined} logoUrl={participant.avatarUrl ?? participant.logoUrl} size={44} hex />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl font-bold uppercase leading-tight">{participant.name}{participant.status === 'DISQUALIFIED' && <span className="chip ml-2 border-live text-[#ff9db0]">DQ</span>}</p>
                <p className="truncate text-sm text-mute">{participant.members.map((member) => member.playerName).join(', ') || participant.tag || 'No players listed'}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Edit ${participant.name}`} onClick={() => setDialog({ type: 'edit', participant })}><Pencil aria-hidden="true" className="size-4" /></button>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`${participant.status === 'DISQUALIFIED' ? 'Reinstate' : 'Disqualify'} ${participant.name}`} onClick={() => setConfirm({ kind: 'dq', participant })}><Ban aria-hidden="true" className="size-4" /></button>
              <button type="button" className="btn btn-danger btn-sm" aria-label={`Delete ${participant.name}`} onClick={() => setConfirm({ kind: 'delete', participant })}><Trash2 aria-hidden="true" className="size-4" /></button>
            </li>
          ))}
        </ul></div>
      )}
      <Dialog open={dialog?.type === 'add' || dialog?.type === 'edit'} onClose={() => setDialog(null)} title={dialog?.type === 'edit' ? 'Edit participant' : 'Add participant'}>
        {(dialog?.type === 'add' || dialog?.type === 'edit') && <ParticipantForm tournamentId={tournamentId} mode={mode} initial={dialog.type === 'edit' ? dialog.participant : undefined} onDone={refresh} />}
      </Dialog>
      <Dialog open={dialog?.type === 'bulk'} onClose={() => setDialog(null)} title="Bulk add names" description="One name per line. Duplicates are skipped. You can add logos and players afterwards.">
        <div className="space-y-4">
          <textarea aria-label="Participant names, one per line" className="input min-h-56 font-mono" value={bulk} onChange={(event) => setBulk(event.target.value)} placeholder={'Player one\nPlayer two\nPlayer three'} />
          <div className="flex justify-end"><button type="button" className="btn btn-primary" disabled={working || !bulk.trim()} onClick={() => void bulkAdd()}>Add names</button></div>
        </div>
      </Dialog>
      <Dialog open={dialog?.type === 'import'} onClose={() => { setDialog(null); setCsv(''); setReport(null); }} title="Import roster CSV" description="Export approved entries from the Vexora Registration Desk, or use any CSV with these columns: team_name, tag, region, player_1, role_1 ... player_4, role_4.">
        <div className="space-y-4">
          <label className="block text-sm font-semibold">CSV file
            <input type="file" accept=".csv,text/csv" className="input mt-1" onChange={(event) => void readFile(event.target.files?.[0])} />
          </label>
          <textarea aria-label="Or paste CSV text" className="input min-h-40 font-mono text-sm" value={csv} onChange={(event) => { setCsv(event.target.value); setReport(null); }} placeholder="team_name,tag,region,player_1,role_1,player_2,role_2" />
          {report && (
            <div role="status" className="space-y-1 border border-edge-hi bg-white/5 px-3 py-2 text-sm">
              <p className="font-semibold text-alive">{report.added} added{report.skipped.length > 0 ? `, ${report.skipped.length} already on the roster` : ''}</p>
              {report.errors.map((message) => <p key={message} className="text-[#ff9db0]">{message}</p>)}
            </div>
          )}
          <div className="flex justify-end"><button type="button" className="btn btn-primary" disabled={working || csv.trim().length < 10} onClick={() => void runImport()}>{working ? 'Importing...' : 'Import roster'}</button></div>
        </div>
      </Dialog>
      <ConfirmDialog open={confirm !== null} title={confirm?.kind === 'delete' ? `Delete ${confirm.participant.name}?` : confirm?.participant.status === 'DISQUALIFIED' ? `Reinstate ${confirm?.participant.name}?` : `Disqualify ${confirm?.participant.name}?`} message={confirm?.kind === 'delete' ? 'Participants with matches on record cannot be deleted; disqualify them instead.' : confirm?.participant.status === 'DISQUALIFIED' ? 'They return to the leaderboard and join upcoming matches.' : 'They are removed from upcoming matches and shown as disqualified on the leaderboard.'} confirmLabel={confirm?.kind === 'delete' ? 'Delete' : confirm?.participant.status === 'DISQUALIFIED' ? 'Reinstate' : 'Disqualify'} danger={confirm?.kind === 'delete' || confirm?.participant.status !== 'DISQUALIFIED'} pending={working} onConfirm={() => void confirmAction()} onCancel={() => setConfirm(null)} />
    </div>
  );
}
