'use client';

// The organiser's live battle-royale control room. Big touch targets, one validated action per tap, instant feedback from the API
// response, a spectator-identical preview, search and filters, confirmation modals for the risky steps, and Undo that is always visible.
import { ArrowLeft, Ban, ExternalLink, Flag, HeartPulse, Minus, Pause, Pencil, Play, Plus, Search, Skull, Undo2, Users, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { fromBattleRow, Leaderboard } from '@/components/battle/leaderboard';
import { AnimatedScore } from '@/components/ui/animated-score';
import { MemberStatsDialog } from '@/components/admin/member-stats-dialog';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FullscreenLoader } from '@/components/ui/fullscreen-loader';
import { BoardBadge, StatusBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import { useMatchRealtime } from '@/lib/client/realtime-client';
import { describeBattleEvent } from '@/lib/battle-format';
import type { BattleActionInput } from '@/lib/validation/schemas';
import type { BattleActionResult, BattleAuditEvent, BattleRow, PublicBattleState } from '@/lib/types';
import { cn } from '@/lib/utils';

// roster: player names per team (organiser-only, never sent to the public). reasons: penalty reasons per entry (organiser-only too).
interface Props { initial: PublicBattleState; initialAudit: BattleAuditEvent[]; initialStreamUrl: string | null; roster: Record<string, string[]>; reasons: Record<string, string>; teamsHref: string | null }
type Dialogs = { type: 'finish' } | { type: 'cancel' } | { type: 'dq'; row: BattleRow } | { type: 'details' } | { type: 'players'; row: BattleRow } | null;
type Filter = 'ALL' | 'ALIVE' | 'OUT';

const isOut = (row: BattleRow): boolean => row.status === 'ELIMINATED' || row.status === 'DISQUALIFIED';

// One participant card: rank, identity, points, big kill controls and the correction actions.
function ParticipantControl({ row, total, state, busy, players, reason, onAct, onDq, onPlayers, onPenalty }: { row: BattleRow; total: number; state: PublicBattleState['status']; busy: boolean; players: string[]; reason: string; onAct: (action: BattleActionInput, success?: string) => Promise<boolean>; onDq: (row: BattleRow) => void; onPlayers: (row: BattleRow) => void; onPenalty: (row: BattleRow, points: number, reason: string) => Promise<boolean> }) {
  const [kills, setKills] = useState('');
  const [bonus, setBonus] = useState('');
  const [penalty, setPenalty] = useState({ points: '', reason: '' });
  const scoreable = state === 'LIVE' || state === 'PAUSED' || state === 'FINISHED';
  const live = state === 'LIVE';
  const editable = state === 'LIVE' || state === 'PAUSED';
  const dq = row.status === 'DISQUALIFIED';
  const setExact = (event: FormEvent): void => {
    event.preventDefault();
    const value = Number(kills);
    if (kills.trim() === '' || !Number.isInteger(value) || value < 0 || value > 999) return;
    void onAct({ type: 'SET_KILLS', entryId: row.entryId, kills: value }, 'Eliminations corrected').then((ok) => ok && setKills(''));
  };
  const setBonusExact = (event: FormEvent): void => {
    event.preventDefault();
    const value = Number(bonus);
    if (bonus.trim() === '' || !Number.isInteger(value) || value < -999 || value > 999 || value === row.bonusPoints) return;
    void onAct({ type: 'ADD_BONUS', entryId: row.entryId, amount: value - row.bonusPoints }, `Bonus set to ${value}`).then((ok) => ok && setBonus(''));
  };
  const applyPenalty = (event: FormEvent): void => {
    event.preventDefault();
    const points = Number(penalty.points);
    if (penalty.points.trim() === '' || !Number.isInteger(points) || points < 0 || points > 9999 || (points > 0 && !penalty.reason.trim())) return;
    void onPenalty(row, points, penalty.reason.trim()).then((ok) => ok && setPenalty({ points: '', reason: '' }));
  };
  return (
    <li data-status={row.status} className={cn('hud', row.status === 'WINNER' && 'hud-glow')}>
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="score-num w-10 text-center text-4xl">{row.rank}</span>
          <TeamLogo name={row.name} tag={row.tag ?? undefined} logoUrl={row.avatarUrl ?? row.logoUrl} size={44} hex className={cn(isOut(row) && 'grayscale')} />
          <div className={cn('min-w-0 flex-1', isOut(row) && 'opacity-60')}>
            <p className="truncate font-display text-2xl font-bold uppercase leading-tight">{row.name}</p>
            <p className="text-sm text-mute">{row.placement ? `Placement #${row.placement}` : 'Still in the match'}, {row.placementPoints} place + {row.killPoints} kills{row.bonusPoints ? ` + ${row.bonusPoints} bonus` : ''}{row.penaltyPoints ? ` - ${row.penaltyPoints} penalty` : ''}</p>
            {row.penaltyPoints > 0 && reason && <p className="text-sm text-[#ff9db0]">Penalty reason (organiser only): {reason}</p>}
            {players.length > 0 && <ul aria-label={`Players in ${row.name}`} className="mt-1.5 flex flex-wrap gap-1.5">{players.map((name, index) => <li key={`${name}-${index}`} className="chip border-white/15 text-xs normal-case tracking-normal text-mute">{name}</li>)}</ul>}
          </div>
          <BoardBadge status={row.status} />
          <AnimatedScore value={row.totalPoints} label={`${row.name} points`} className="text-5xl text-cyan" />
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <button type="button" className="btn btn-ghost btn-lg" aria-label={`Remove one elimination from ${row.name}`} disabled={busy || !live || dq || row.kills === 0} onClick={() => void onAct({ type: 'REMOVE_KILL', entryId: row.entryId })}><Minus aria-hidden="true" className="size-6" /></button>
          <div className="text-center"><p className="score-num text-5xl">{row.kills}</p><p className="text-xs font-semibold uppercase tracking-widest text-mute">Eliminations</p></div>
          <button type="button" className="btn btn-alive btn-lg" aria-label={`Add one elimination to ${row.name}`} disabled={busy || !live || dq} onClick={() => void onAct({ type: 'ADD_KILL', entryId: row.entryId })}><Plus aria-hidden="true" className="size-6" /></button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {row.status === 'ELIMINATED' ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !editable} onClick={() => void onAct({ type: 'REVIVE', entryId: row.entryId }, `${row.name} revived`)}><HeartPulse aria-hidden="true" className="size-4" /> Revive</button>
          ) : (
            <button type="button" className="btn btn-danger btn-sm" disabled={busy || !live || dq || row.status === 'WINNER'} onClick={() => void onAct({ type: 'ELIMINATE', entryId: row.entryId }, `${row.name} eliminated`)}><Skull aria-hidden="true" className="size-4" /> Eliminate</button>
          )}
          {dq ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !editable} onClick={() => void onAct({ type: 'REINSTATE', entryId: row.entryId }, `${row.name} reinstated`)}>Reinstate</button>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !editable} onClick={() => onDq(row)}><Ban aria-hidden="true" className="size-4" /> Disqualify</button>
          )}
          <label className="text-xs font-semibold text-mute">Placement
            <select className="input mt-1 min-h-9 w-28 py-1" disabled={busy || !editable || dq} value={row.placement ?? ''} onChange={(event) => void onAct({ type: 'SET_PLACEMENT', entryId: row.entryId, placement: event.target.value === '' ? null : Number(event.target.value) })}>
              <option value="">Auto</option>
              {Array.from({ length: total }, (_, index) => <option key={index + 1} value={index + 1}>#{index + 1}</option>)}
            </select>
          </label>
          {row.memberCount > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPlayers(row)}><Users aria-hidden="true" className="size-4" /> Players</button>}
          <form onSubmit={setExact} className="flex items-end gap-1">
            <label className="text-xs font-semibold text-mute">Set kills<input type="number" min={0} max={999} className="input mt-1 min-h-9 w-20 py-1" value={kills} disabled={busy || !editable || dq} onChange={(event) => setKills(event.target.value)} /></label>
            <button type="submit" className="btn btn-ghost btn-sm" disabled={busy || !editable || dq || kills === ''}>Set</button>
          </form>
          <form onSubmit={setBonusExact} className="flex items-end gap-1">
            <label className="text-xs font-semibold text-mute">Set bonus<input type="number" min={-999} max={999} className="input mt-1 min-h-9 w-20 py-1" value={bonus} placeholder={String(row.bonusPoints)} disabled={busy || !editable || dq} onChange={(event) => setBonus(event.target.value)} /></label>
            <button type="submit" className="btn btn-ghost btn-sm" disabled={busy || !editable || dq || bonus === ''}>Set</button>
          </form>
          <div className="flex gap-1" role="group" aria-label={`Bonus points for ${row.name}`}>
            {[-1, 1, 5].map((amount) => <button key={amount} type="button" className="btn btn-ghost btn-sm" disabled={busy || !editable || dq} onClick={() => void onAct({ type: 'ADD_BONUS', entryId: row.entryId, amount }, `Bonus ${amount > 0 ? '+' : ''}${amount}`)}>{amount > 0 ? `+${amount}` : amount} bonus</button>)}
          </div>
        </div>
        <form onSubmit={applyPenalty} className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3" aria-label={`Penalty for ${row.name}`}>
          <label className="text-xs font-semibold text-mute">Penalty points<input type="number" min={0} max={9999} className="input mt-1 min-h-9 w-24 py-1" value={penalty.points} placeholder={String(row.penaltyPoints)} disabled={busy || !scoreable || dq} onChange={(event) => setPenalty((current) => ({ ...current, points: event.target.value }))} /></label>
          <label className="min-w-48 flex-1 text-xs font-semibold text-mute">Reason (unfair play)<input type="text" maxLength={200} className="input mt-1 min-h-9 py-1" value={penalty.reason} placeholder={row.penaltyPoints > 0 ? reason : 'Teaming, stream sniping, ...'} disabled={busy || !scoreable || dq} onChange={(event) => setPenalty((current) => ({ ...current, reason: event.target.value }))} /></label>
          <button type="submit" className="btn btn-danger btn-sm" disabled={busy || !scoreable || dq || penalty.points === '' || (Number(penalty.points) > 0 && !penalty.reason.trim())}>Apply penalty</button>
          {row.penaltyPoints > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !scoreable || dq} onClick={() => void onPenalty(row, 0, '')}>Remove penalty</button>}
        </form>
      </div>
    </li>
  );
}

function DetailsForm({ matchId, initialStreamUrl, state, onDone }: { matchId: string; initialStreamUrl: string | null; state: PublicBattleState; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const local = (iso: string): string => new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const [values, setValues] = useState({ mapName: state.mapName ?? '', scheduledAt: local(state.scheduledAt), streamUrl: initialStreamUrl ?? '' });
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      await api(`/api/admin/battle/${matchId}`, { method: 'PATCH', body: { mapName: values.mapName.trim() || null, scheduledAt: new Date(values.scheduledAt).toISOString(), streamUrl: values.streamUrl.trim() || null } });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Map" error={error?.issueFor('mapName')}><input className="input" value={values.mapName} maxLength={40} onChange={(event) => setValues({ ...values, mapName: event.target.value })} /></Field>
      <Field label="Scheduled start" error={error?.issueFor('scheduledAt')}><input type="datetime-local" required className="input" value={values.scheduledAt} onChange={(event) => setValues({ ...values, scheduledAt: event.target.value })} /></Field>
      <Field label="Stream link" error={error?.issueFor('streamUrl')}><input className="input" value={values.streamUrl} onChange={(event) => setValues({ ...values, streamUrl: event.target.value })} /></Field>
      {error && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">Save details</button></div>
    </form>
  );
}

export function BattleControlPanel({ initial, initialAudit, initialStreamUrl, roster, reasons: initialReasons, teamsHref }: Props) {
  const { state, applyState, removed } = useMatchRealtime(initial);
  const run = useAction();
  const [audit, setAudit] = useState(initialAudit);
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [reasons, setReasons] = useState(initialReasons);

  const perform = async (action: BattleActionInput, success?: string): Promise<boolean> => {
    setBusy(true);
    const result = await run(() => api<BattleActionResult>(`/api/admin/battle/${state.id}/actions`, { method: 'POST', body: action }), success);
    setBusy(false);
    if (!result) return false;
    applyState(result.state);
    setAudit(result.audit);
    return true;
  };
  const penalise = async (row: BattleRow, points: number, reason: string): Promise<boolean> => {
    const ok = await perform({ type: 'SET_PENALTY', entryId: row.entryId, points, reason: reason || null }, points > 0 ? `${row.name} penalised by ${points}` : 'Penalty removed');
    if (ok) setReasons((current) => ({ ...current, [row.entryId]: points > 0 ? reason : '' }));
    return ok;
  };
  const confirm = async (action: BattleActionInput, success: string): Promise<void> => {
    setFinishing(action.type === 'FINISH');
    await perform(action, success);
    setFinishing(false);
    setDialog(null);
  };

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return state.rows.filter((row) => (filter === 'ALL' || (filter === 'ALIVE' ? !isOut(row) : isOut(row))) && (term === '' || row.name.toLowerCase().includes(term) || (row.tag ?? '').toLowerCase().includes(term)));
  }, [state.rows, query, filter]);
  const canUndo = audit.some((event) => event.undoneAt === null && event.action !== 'UNDO');
  const total = state.participantCount;
  const leader = state.rows[0];

  return (
    <div className="space-y-6" data-mode={state.mode}>
      {finishing && <FullscreenLoader label="Locking final placements" />}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/battle" className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-cyan"><ArrowLeft aria-hidden="true" className="size-4" /> All matches</Link>
          <h1 className="mt-2 text-5xl">{state.standalone ? (state.title ?? state.tournament.name) : `${state.tournament.name}, match ${state.matchNumber}`}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-mute">{state.standalone ? `${state.tournament.game}, ${state.modeLabel ?? state.mode.toLowerCase()}` : (state.mapName ?? 'No map set')}<StatusBadge status={state.status} /><ConnectionBadge /></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {teamsHref && <Link href={teamsHref} className="btn btn-ghost btn-sm"><Users aria-hidden="true" className="size-4" /> Edit teams</Link>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog({ type: 'details' })}><Pencil aria-hidden="true" className="size-4" /> Match details</button>
          <Link href={`/match/${state.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm"><ExternalLink aria-hidden="true" className="size-4" /> Public page<span className="sr-only"> (opens in a new tab)</span></Link>
        </div>
      </div>
      {removed && <p role="alert" className="border border-live/60 bg-live/10 px-4 py-3 font-semibold text-[#ff9db0]">This match was deleted in another window.</p>}

      <section aria-label="Match controls" className="hud hud-mode"><div className="flex flex-wrap items-center gap-3 p-4">
        {state.status === 'DRAFT' && <button type="button" className="btn btn-ghost btn-lg" disabled={busy} onClick={() => void perform({ type: 'PUBLISH' }, 'Published as upcoming')}>Publish as upcoming</button>}
        {(state.status === 'DRAFT' || state.status === 'UPCOMING') && <button type="button" className="btn btn-alive btn-lg" disabled={busy} onClick={() => void perform({ type: 'START' }, 'The match is live')}><Play aria-hidden="true" className="size-6" /> Go live</button>}
        {state.status === 'LIVE' && <button type="button" className="btn btn-ghost btn-lg" disabled={busy} onClick={() => void perform({ type: 'PAUSE' }, 'Match paused')}><Pause aria-hidden="true" className="size-6" /> Pause</button>}
        {state.status === 'PAUSED' && <button type="button" className="btn btn-alive btn-lg" disabled={busy} onClick={() => void perform({ type: 'RESUME' }, 'Match resumed')}><Play aria-hidden="true" className="size-6" /> Resume</button>}
        {(state.status === 'LIVE' || state.status === 'PAUSED') && <button type="button" className="btn btn-gold btn-lg" disabled={busy} onClick={() => setDialog({ type: 'finish' })}><Flag aria-hidden="true" className="size-6" /> End match</button>}
        {(state.status === 'DRAFT' || state.status === 'UPCOMING' || state.status === 'LIVE' || state.status === 'PAUSED') && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setDialog({ type: 'cancel' })}><XCircle aria-hidden="true" className="size-4" /> Cancel match</button>}
        <button type="button" className="btn btn-ghost btn-lg ml-auto" disabled={busy || !canUndo} onClick={() => void perform({ type: 'UNDO' }, 'Last action undone')}><Undo2 aria-hidden="true" className="size-6" /> Undo last</button>
      </div>
      <dl className="grid grid-cols-3 gap-px border-t border-white/10 bg-white/10 text-center">
        <div className="bg-void/80 px-3 py-3"><dt className="text-xs font-semibold uppercase tracking-widest text-mute">Alive</dt><dd className="text-4xl"><AnimatedScore value={state.aliveCount} label="Alive" className="text-alive" /> <span className="text-xl text-mute">/ {total}</span></dd></div>
        <div className="bg-void/80 px-3 py-3"><dt className="text-xs font-semibold uppercase tracking-widest text-mute">Eliminations</dt><dd className="text-4xl"><AnimatedScore value={state.rows.reduce((sum, row) => sum + row.kills, 0)} label="Eliminations" /></dd></div>
        <div className="bg-void/80 px-3 py-3"><dt className="text-xs font-semibold uppercase tracking-widest text-mute">Leader</dt><dd className="truncate font-display text-3xl font-bold uppercase text-gold">{leader?.name ?? '-'}</dd></div>
      </dl></section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="participants-heading" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="participants-heading" className="text-3xl">Participants</h2>
            <label className="relative ml-auto block w-full sm:w-72"><span className="sr-only">Search participants</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" /><input type="search" className="input pl-9" placeholder="Search team or player" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </div>
          <div className="flex gap-2" role="group" aria-label="Filter participants">
            {([['ALL', 'All'], ['ALIVE', 'Alive'], ['OUT', 'Out']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={cn('btn btn-sm', filter === key ? 'btn-primary' : 'btn-ghost')}>{label}</button>)}
          </div>
          <ul className="space-y-3">
            {rows.map((row) => <ParticipantControl key={row.entryId} row={row} total={total} state={state.status} busy={busy} players={roster[row.participantId] ?? []} reason={reasons[row.entryId] ?? ''} onPenalty={penalise} onAct={perform} onDq={(target) => setDialog({ type: 'dq', row: target })} onPlayers={(target) => setDialog({ type: 'players', row: target })} />)}
          </ul>
          {rows.length === 0 && <p className="border border-dashed border-edge-hi px-4 py-8 text-center text-mute">No participants match.</p>}
        </section>

        <aside aria-label="Preview and history" className="space-y-6 2xl:sticky 2xl:top-4 2xl:self-start">
          <section aria-labelledby="preview-heading" className="space-y-3">
            <h2 id="preview-heading" className="text-3xl">Spectator preview</h2>
            <p className="text-sm text-mute">Exactly what viewers see on the public page.</p>
            <Leaderboard rows={state.rows.map(fromBattleRow)} mode={state.mode} variant="match" caption="Spectator preview leaderboard" />
          </section>
          <section aria-labelledby="audit-heading" className="hud">
            <h2 id="audit-heading" className="border-b border-white/10 px-4 py-3 text-2xl">History</h2>
            <div className="max-h-80 overflow-y-auto" role="region" aria-label="Score history, scrollable" tabIndex={0}><ol className="divide-y divide-white/5">
              {audit.length === 0 && <li className="px-4 py-6 text-center text-mute">No actions yet.</li>}
              {audit.map((event) => {
                const text = describeBattleEvent({ action: event.action, name: event.participantName, oldValue: event.oldValue, newValue: event.newValue, pointsChange: event.pointsChange });
                return <li key={event.id} className={cn('px-4 py-2', event.undoneAt && 'opacity-50')}><p className={cn('font-display text-lg font-bold uppercase', event.undoneAt && 'line-through')}>{text.title}</p><p className="text-sm text-mute">{[text.detail, event.undoneAt ? 'undone' : null, event.createdBy].filter(Boolean).join(', ')}</p></li>;
              })}
            </ol></div>
          </section>
        </aside>
      </div>

      <ConfirmDialog open={dialog?.type === 'finish'} title="End this match?" message="Final placements are locked. Anyone still alive is placed by their current ranking. You can still undo this step." confirmLabel="End match" pending={busy} onConfirm={() => void confirm({ type: 'FINISH' }, 'Match ended')} onCancel={() => setDialog(null)} />
      <ConfirmDialog open={dialog?.type === 'cancel'} title="Cancel this match?" message="The match is marked as cancelled and no longer counts towards the leaderboard." confirmLabel="Cancel match" danger pending={busy} onConfirm={() => void confirm({ type: 'CANCEL' }, 'Match cancelled')} onCancel={() => setDialog(null)} />
      <ConfirmDialog open={dialog?.type === 'dq'} title={`Disqualify ${dialog?.type === 'dq' ? dialog.row.name : ''}?`} message="They score zero points in this match and move to the bottom, marked as disqualified. You can reinstate them later." confirmLabel="Disqualify" danger pending={busy} onConfirm={() => dialog?.type === 'dq' && void confirm({ type: 'DISQUALIFY', entryId: dialog.row.entryId }, `${dialog.row.name} disqualified`)} onCancel={() => setDialog(null)} />
      <MemberStatsDialog matchId={state.id} participantId={dialog?.type === 'players' ? dialog.row.participantId : ''} participantName={dialog?.type === 'players' ? dialog.row.name : ''} open={dialog?.type === 'players'} onClose={() => setDialog(null)} />
      <Dialog open={dialog?.type === 'details'} onClose={() => setDialog(null)} title="Match details">
        <DetailsForm matchId={state.id} initialStreamUrl={initialStreamUrl} state={state} onDone={() => { setDialog(null); window.location.reload(); }} />
      </Dialog>
    </div>
  );
}
