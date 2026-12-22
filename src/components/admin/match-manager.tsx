'use client';

// Match list with filters, a create/edit dialog and per-row actions (open scoring, edit, delete).
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MatchForm } from '@/components/admin/match-form';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { useAction, useToast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { MATCH_STATUS_LABEL } from '@/lib/format';
import type { TournamentOption } from '@/lib/services/dashboard';
import { MATCH_STATUSES, type AdminMatchDTO, type MatchStatus } from '@/lib/types';

interface Props {
  matches: AdminMatchDTO[];
  tournaments: TournamentOption[];
  autoOpen: boolean;
}

// Match table with client-side filters and the create, edit and delete flows.
export function MatchManager({ matches, tournaments, autoOpen }: Props) {
  const router = useRouter();
  const run = useAction();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ match?: AdminMatchDTO } | null>(autoOpen ? {} : null);
  const [deleting, setDeleting] = useState<AdminMatchDTO | null>(null);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState<MatchStatus | ''>('');
  const [tournamentId, setTournamentId] = useState('');

  const visible = matches.filter((match) => (!status || match.status === status) && (!tournamentId || match.tournament.id === tournamentId));

  const remove = async (): Promise<void> => {
    if (!deleting) return;
    setWorking(true);
    const result = await run(() => api(`/api/admin/matches/${deleting.id}`, { method: 'DELETE' }), 'Match deleted');
    setWorking(false);
    setDeleting(null);
    if (result !== undefined) router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Matches</h1>
          <p className="mt-1 text-mute">Schedule matches, then open one to run live scoring.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDialog({})}>
          <Plus aria-hidden="true" className="size-4" />
          New match
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm text-mute">
          Status
          <select className="input min-h-10 w-auto py-1" value={status} onChange={(event) => setStatus(event.target.value as MatchStatus | '')}>
            <option value="">All</option>
            {MATCH_STATUSES.map((value) => (
              <option key={value} value={value}>
                {MATCH_STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-mute">
          Tournament
          <select className="input min-h-10 w-auto max-w-64 py-1" value={tournamentId} onChange={(event) => setTournamentId(event.target.value)}>
            <option value="">All</option>
            {tournaments.map((tournament) => (
              <option key={tournament.id} value={tournament.id}>
                {tournament.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <EmptyState title={matches.length === 0 ? 'No matches yet' : 'No matches match these filters'}>
          {matches.length === 0 ? 'Create a tournament, register teams, then schedule the first match.' : 'Clear a filter to see more.'}
        </EmptyState>
      ) : (
        <div className="hud">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left">
              <caption className="sr-only">All matches</caption>
              <thead>
                <tr className="border-b border-edge text-sm text-mute">
                  <th scope="col" className="px-4 py-3 font-semibold">Scheduled</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Match</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Score</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((match) => (
                  <tr key={match.id} className="border-b border-edge/70 last:border-b-0">
                    <td className="px-4 py-3 text-sm text-mute">
                      <LocalTime iso={match.scheduledAt} />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-display font-semibold">
                        {match.teamA.name} <span className="text-mute">vs</span> {match.teamB.name}
                      </p>
                      <p className="text-sm text-mute">
                        {match.tournament.name}, {match.stage}
                      </p>
                    </td>
                    <td className="score-num px-4 py-3 text-2xl text-cyan">{match.status === 'UPCOMING' || match.status === 'CANCELLED' ? <span className="text-mute">-</span> : `${match.seriesScoreA} - ${match.seriesScoreB}`}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={match.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Link href={`/admin/matches/${match.id}`} className="btn btn-primary btn-sm">
                          {match.status === 'LIVE' || match.status === 'PAUSED' ? 'Open scoring' : 'Open'}
                          <span className="sr-only">
                            {' '}
                            {match.teamA.name} vs {match.teamB.name}
                          </span>
                        </Link>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog({ match })}>
                          <Pencil aria-hidden="true" className="size-4" />
                          Edit
                          <span className="sr-only">
                            {' '}
                            {match.teamA.name} vs {match.teamB.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={match.status !== 'UPCOMING' && match.status !== 'CANCELLED'}
                          title={match.status !== 'UPCOMING' && match.status !== 'CANCELLED' ? 'Only upcoming or cancelled matches can be deleted' : undefined}
                          onClick={() => setDeleting(match)}
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          Delete
                          <span className="sr-only">
                            {' '}
                            {match.teamA.name} vs {match.teamB.name}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={dialog !== null} onClose={() => setDialog(null)} title={dialog?.match ? 'Edit match' : 'New match'} className="sm:max-w-3xl">
        <MatchForm
          tournaments={tournaments}
          match={dialog?.match}
          onCancel={() => setDialog(null)}
          onDone={() => {
            toast.success(dialog?.match ? 'Match saved' : 'Match created');
            setDialog(null);
            router.refresh();
          }}
        />
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this match?"
        message={deleting ? `${deleting.teamA.name} vs ${deleting.teamB.name} will be removed permanently.` : ''}
        confirmLabel="Delete match"
        danger
        pending={working}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
