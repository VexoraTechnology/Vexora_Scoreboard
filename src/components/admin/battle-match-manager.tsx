'use client';

// Battle-royale match list: filter by status, create (next match number, every active participant entered) and delete idle matches.
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { MODE_META } from '@/components/battle/mode-theme';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import type { AdminBattleMatchDTO, MatchStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

interface TournamentOption { id: string; name: string }
const nextHour = (): string => {
  const date = new Date(Date.now() + 3_600_000);
  date.setMinutes(0, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function CreateForm({ tournaments, onDone }: { tournaments: TournamentOption[]; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const [values, setValues] = useState({ tournamentId: tournaments[0]?.id ?? '', mapName: '', scheduledAt: nextHour(), streamUrl: '' });
  const set = (key: keyof typeof values, value: string): void => setValues((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      await api('/api/admin/battle', { method: 'POST', body: { tournamentId: values.tournamentId, mapName: values.mapName.trim() || null, scheduledAt: new Date(values.scheduledAt).toISOString(), streamUrl: values.streamUrl.trim() || null } });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Tournament" error={error?.issueFor('tournamentId')}><select required className="input" value={values.tournamentId} onChange={(event) => set('tournamentId', event.target.value)}>{tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}</select></Field>
      <Field label="Map" error={error?.issueFor('mapName')}><input className="input" value={values.mapName} maxLength={40} onChange={(event) => set('mapName', event.target.value)} placeholder="Bermuda, Erangel..." /></Field>
      <Field label="Scheduled start" error={error?.issueFor('scheduledAt')}><input type="datetime-local" required className="input" value={values.scheduledAt} onChange={(event) => set('scheduledAt', event.target.value)} /></Field>
      <Field label="Stream link (optional)" error={error?.issueFor('streamUrl')} hint="Twitch or YouTube link."><input className="input" value={values.streamUrl} onChange={(event) => set('streamUrl', event.target.value)} /></Field>
      {error && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Creating...' : 'Create match'}</button></div>
    </form>
  );
}

export function BattleMatchManager({ matches, tournaments, autoOpen }: { matches: AdminBattleMatchDTO[]; tournaments: TournamentOption[]; autoOpen: boolean }) {
  const router = useRouter();
  const run = useAction();
  const [creating, setCreating] = useState(autoOpen && tournaments.length > 0);
  const [doomed, setDoomed] = useState<AdminBattleMatchDTO | null>(null);
  const [filter, setFilter] = useState<'ALL' | MatchStatus>('ALL');
  const visible = matches.filter((match) => filter === 'ALL' || match.status === filter);
  const remove = async (): Promise<void> => {
    if (!doomed) return;
    const result = await run(() => api(`/api/admin/battle/${doomed.id}`, { method: 'DELETE' }), 'Match deleted');
    setDoomed(null);
    if (result !== undefined) router.refresh();
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-5xl">Matches</h1><p className="mt-1 text-mute">Create a match, add its teams and players, go live and score it in real time.</p></div>
        <div className="flex flex-wrap gap-2"><Link href="/admin/battle/new" className="btn btn-primary"><Plus aria-hidden="true" className="size-4" /> New match</Link><button type="button" className="btn btn-ghost" disabled={tournaments.length === 0} onClick={() => setCreating(true)}>Add to a tournament</button></div>
      </div>
      {tournaments.length === 0 && <EmptyState title="No battle-royale tournament yet">Create a tournament with squad, duo or solo mode first.</EmptyState>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {(['ALL', 'LIVE', 'PAUSED', 'UPCOMING', 'FINISHED', 'CANCELLED'] as const).map((status) => <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)} className={cn('btn btn-sm', filter === status ? 'btn-primary' : 'btn-ghost')}>{status === 'ALL' ? 'All' : status[0] + status.slice(1).toLowerCase()}</button>)}
      </div>
      {visible.length === 0 ? <EmptyState title="No matches here">Create a match to start scoring.</EmptyState> : (
        <div className="hud"><ul>
          {visible.map((match) => (
            <li key={match.id} className="flex flex-wrap items-center gap-3 border-b border-edge px-4 py-3 last:border-b-0">
              <span className={cn('chip', MODE_META[match.mode].border, MODE_META[match.mode].text)}>{MODE_META[match.mode].label}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-display text-xl font-bold uppercase">{match.standalone ? (match.title ?? match.tournamentName) : `${match.tournamentName}, match ${match.matchNumber}`}</p><p className="text-sm text-mute">{match.standalone ? <>{match.game}, {match.modeLabel ?? match.mode.toLowerCase()}, <LocalTime iso={match.scheduledAt} /></> : <>{match.mapName ?? 'No map'}, <LocalTime iso={match.scheduledAt} /></>}</p></div>
              <span className="text-sm text-mute">{match.aliveCount} / {match.participantCount} alive</span>
              <StatusBadge status={match.status} />
              <Link href={match.status === 'DRAFT' && match.standalone ? `/admin/battle/new?match=${match.id}` : `/admin/battle/${match.id}`} className="btn btn-primary btn-sm">{match.status === 'DRAFT' ? 'Continue setup' : match.status === 'FINISHED' ? 'Review' : match.status === 'UPCOMING' ? 'Open and go live' : 'Open scoring'}</Link>
              {(match.status === 'DRAFT' || match.status === 'UPCOMING' || match.status === 'CANCELLED' || (match.status === 'FINISHED' && match.standalone)) && <button type="button" className="btn btn-danger btn-sm" aria-label={`Delete match ${match.matchNumber}`} onClick={() => setDoomed(match)}><Trash2 aria-hidden="true" className="size-4" /></button>}
            </li>
          ))}
        </ul></div>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="New battle match" description="Every active participant of the tournament is entered automatically.">
        <CreateForm tournaments={tournaments} onDone={() => { setCreating(false); router.refresh(); }} />
      </Dialog>
      <ConfirmDialog open={doomed !== null} title="Delete this match?" message="The match and its history are removed permanently." confirmLabel="Delete match" danger onConfirm={() => void remove()} onCancel={() => setDoomed(null)} />
    </div>
  );
}
