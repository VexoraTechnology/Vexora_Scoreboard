'use client';

// Tournament management screen: details, team registration, manual standings (with elimination toggle and recalculation)
// and deletion. Every change refreshes the server data and broadcasts to viewers through the API.
import { Crown, Skull } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RosterManager } from '@/components/admin/roster-manager';
import { ScoringEditor } from '@/components/admin/scoring-editor';
import { TournamentForm } from '@/components/admin/tournament-form';
import { ConfirmDialog } from '@/components/ui/dialog';
import { StandingBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction, useToast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import type { ParticipantDTO, ScoringRuleDTO, StandingRowDTO, TeamDTO, TournamentDetail } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  tournament: TournamentDetail;
  standings: StandingRowDTO[];
  allTeams: TeamDTO[];
  lockPoints: boolean;
  championTeamId: string | null;
  participants?: ParticipantDTO[];
  rules?: ScoringRuleDTO[];
  scoringLocked?: boolean;
}

// Checkbox grid that registers or removes teams in one save.
function TeamsPicker({ tournament, allTeams }: { tournament: TournamentDetail; allTeams: TeamDTO[] }) {
  const router = useRouter();
  const run = useAction();
  const options = [...allTeams, ...tournament.teams.filter((team) => !allTeams.some((candidate) => candidate.id === team.id))].sort((a, b) =>
    a.name.localeCompare(b.name, 'en'),
  );
  const registered = tournament.teams.map((team) => team.id);
  const [selected, setSelected] = useState(() => new Set(registered));
  const [saving, setSaving] = useState(false);
  const dirty = selected.size !== registered.length || registered.some((id) => !selected.has(id));

  const toggle = (id: string): void =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async (): Promise<void> => {
    setSaving(true);
    const result = await run(() => api(`/api/admin/tournaments/${tournament.id}/teams`, { method: 'PUT', body: { teamIds: [...selected] } }), 'Teams updated');
    if (result !== undefined) router.refresh();
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      {options.length === 0 ? (
        <p className="text-mute">No teams exist yet. Create teams first, then register them here.</p>
      ) : (
        <fieldset>
          <legend className="sr-only">Registered teams</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {options.map((team) => (
              <label key={team.id} className={cn('flex cursor-pointer items-center gap-3 border px-3 py-2.5 transition-colors', selected.has(team.id) ? 'border-cyan/60 bg-cyan/8' : 'border-edge hover:border-edge-hi')}>
                <input type="checkbox" className="size-5 accent-[#2ee6ff]" checked={selected.has(team.id)} onChange={() => toggle(team.id)} />
                <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={34} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{team.name}</span>
                  <span className="block truncate text-sm text-mute">
                    {team.tag}, {team.region}
                    {team.status === 'ARCHIVED' ? ' (archived)' : ''}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex justify-end">
        <button type="button" className="btn btn-primary" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving...' : `Save teams (${selected.size})`}
        </button>
      </div>
    </div>
  );
}

// Editable standings row with save and eliminate/reinstate; remounted when server values change so drafts never go stale.
function StandingEditRow({ tournamentId, row }: { tournamentId: string; row: StandingRowDTO }) {
  const router = useRouter();
  const run = useAction();
  const toast = useToast();
  const [draft, setDraft] = useState({
    matchesPlayed: String(row.matchesPlayed),
    wins: String(row.wins),
    losses: String(row.losses),
    points: String(row.points),
    mapDifference: String(row.mapDifference),
  });
  const url = `/api/admin/tournaments/${tournamentId}/standings/${row.team.id}`;
  const dirty = Object.entries(draft).some(([key, value]) => value !== String(row[key as keyof typeof draft]));

  const save = async (): Promise<void> => {
    const numbers = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim() === '' ? Number.NaN : Number(value)]));
    if (Object.values(numbers).some((value) => !Number.isInteger(value))) {
      toast.error('Standings values must be whole numbers.');
      return;
    }
    const result = await run(() => api(url, { method: 'PATCH', body: numbers }), `${row.team.name} updated`);
    if (result !== undefined) router.refresh();
  };

  const toggleElimination = async (): Promise<void> => {
    const eliminate = !row.isEliminated;
    const result = await run(() => api(url, { method: 'PATCH', body: { isEliminated: eliminate } }), eliminate ? `${row.team.name} marked as eliminated` : `${row.team.name} is back in contention`);
    if (result !== undefined) router.refresh();
  };

  const number = (key: keyof typeof draft, label: string, min?: number) => (
    <td className="px-2 py-2">
      <input
        type="number"
        inputMode="numeric"
        min={min}
        className="input min-h-10 w-20 px-2 py-1 text-right tabular-nums"
        aria-label={`${label} for ${row.team.name}`}
        value={draft[key]}
        onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
      />
    </td>
  );

  return (
    <tr className="border-b border-edge/70 last:border-b-0">
      <td className="px-3 py-2 font-display text-lg font-bold tabular-nums">{row.rank}</td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-3">
          <TeamLogo name={row.team.name} tag={row.team.tag} logoUrl={row.team.logoUrl} size={32} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold">
              {row.team.name}
              {row.status === 'CHAMPION' && <Crown aria-hidden="true" className="size-4 text-gold" />}
            </p>
            <StandingBadge status={row.status} className="mt-1" />
          </div>
        </div>
      </td>
      {number('matchesPlayed', 'Matches played', 0)}
      {number('wins', 'Wins', 0)}
      {number('losses', 'Losses', 0)}
      {number('points', 'Points')}
      {number('mapDifference', 'Map difference')}
      <td className="px-3 py-2">
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-primary btn-sm" disabled={!dirty} onClick={() => void save()}>
            Save
          </button>
          <button type="button" className={cn('btn btn-sm', row.isEliminated ? 'btn-ghost' : 'btn-danger')} disabled={row.status === 'CHAMPION'} title={row.status === 'CHAMPION' ? 'Remove the champion title first' : undefined} onClick={() => void toggleElimination()}>
            <Skull aria-hidden="true" className="size-4" />
            {row.isEliminated ? 'Reinstate' : 'Eliminate'}
          </button>
        </div>
      </td>
    </tr>
  );
}

// Tournament management screen: details, team registration, standings editing, recalculation and deletion.
export function TournamentEditor({ tournament, standings, allTeams, lockPoints, championTeamId, participants = [], rules = [], scoringLocked = false }: Props) {
  const battle = tournament.mode !== 'VERSUS';
  const router = useRouter();
  const run = useAction();
  const toast = useToast();
  const [confirm, setConfirm] = useState<'delete' | 'recalculate' | null>(null);
  const [working, setWorking] = useState(false);

  const recalculate = async (): Promise<void> => {
    setWorking(true);
    const result = await run(() => api(`/api/admin/tournaments/${tournament.id}/standings/recalculate`, { method: 'POST' }), 'Standings rebuilt from match results');
    setWorking(false);
    setConfirm(null);
    if (result !== undefined) router.refresh();
  };

  const remove = async (): Promise<void> => {
    setWorking(true);
    const result = await run(() => api(`/api/admin/tournaments/${tournament.id}`, { method: 'DELETE' }), 'Tournament deleted');
    setWorking(false);
    setConfirm(null);
    if (result !== undefined) router.push('/admin/tournaments');
  };

  return (
    <div className="space-y-12">
      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-2xl font-bold">
          Details
        </h2>
        <div className="hud">
          <div className="p-5 sm:p-7">
            <TournamentForm
              initial={tournament}
              championTeamId={championTeamId}
              lockPoints={lockPoints}
              onDone={() => {
                toast.success('Tournament saved');
                router.refresh();
              }}
            />
          </div>
        </div>
      </section>

      {battle && (
        <>
          <section aria-labelledby="roster-heading">
            <h2 id="roster-heading" className="mb-1 text-2xl">Roster</h2>
            <p className="mb-4 text-mute">Add squads, duos or players. New participants join upcoming matches automatically when a match starts.</p>
            <RosterManager tournamentId={tournament.id} mode={tournament.mode as 'SQUAD' | 'DUO' | 'SOLO'} participants={participants} />
          </section>
          <section aria-labelledby="scoring-heading">
            <h2 id="scoring-heading" className="mb-1 text-2xl">Scoring</h2>
            <p className="mb-4 text-mute">Placement, elimination and bonus points. Editable until the first match starts.</p>
            <ScoringEditor tournamentId={tournament.id} rules={rules} locked={scoringLocked} mode={tournament.mode as 'SQUAD' | 'DUO' | 'SOLO'} />
          </section>
        </>
      )}

      {!battle && (<>
      <section aria-labelledby="teams-heading">
        <h2 id="teams-heading" className="mb-1 text-2xl font-bold">
          Registered teams
        </h2>
        <p className="mb-4 text-mute">Only registered teams can be scheduled into matches and appear in the standings.</p>
        <div className="hud">
          <div className="p-5 sm:p-7">
            <TeamsPicker key={tournament.teams.map((team) => team.id).join(',')} tournament={tournament} allTeams={allTeams} />
          </div>
        </div>
      </section>

      <section aria-labelledby="standings-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="standings-heading" className="text-2xl font-bold">
              Standings
            </h2>
            <p className="text-mute">Standings update automatically when a match finishes. Edit a row to correct it by hand, or eliminate a team.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm('recalculate')} disabled={standings.length === 0}>
            Recalculate from results
          </button>
        </div>
        {standings.length === 0 ? (
          <p className="border border-dashed border-edge-hi px-4 py-8 text-center text-mute">Register teams to start the standings.</p>
        ) : (
          <div className="hud">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-left">
                <caption className="sr-only">Editable standings</caption>
                <thead>
                  <tr className="border-b border-edge text-sm text-mute">
                    <th scope="col" className="px-3 py-3 font-semibold">Rank</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Team</th>
                    <th scope="col" className="px-2 py-3 font-semibold">Played</th>
                    <th scope="col" className="px-2 py-3 font-semibold">Wins</th>
                    <th scope="col" className="px-2 py-3 font-semibold">Losses</th>
                    <th scope="col" className="px-2 py-3 font-semibold">Points</th>
                    <th scope="col" className="px-2 py-3 font-semibold">Map diff</th>
                    <th scope="col" className="px-3 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((row) => (
                    <StandingEditRow key={`${row.team.id}-${row.matchesPlayed}-${row.wins}-${row.losses}-${row.points}-${row.mapDifference}-${row.status}`} tournamentId={tournament.id} row={row} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      </>)}

      <section aria-labelledby="danger-heading">
        <h2 id="danger-heading" className="mb-4 text-2xl font-bold">
          Danger zone
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 border border-live/50 bg-live/5 px-5 py-4">
          <p className="max-w-xl text-mute">Deleting a tournament permanently removes its matches, results, score history and standings.</p>
          <button type="button" className="btn btn-danger" onClick={() => setConfirm('delete')}>
            Delete tournament
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirm === 'recalculate'}
        title="Recalculate standings?"
        message="Every row is rebuilt from finished matches. Manual edits to wins, losses, points and map difference are replaced. Elimination and champion flags are kept."
        confirmLabel="Recalculate"
        pending={working}
        onConfirm={() => void recalculate()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={`Delete ${tournament.name}?`}
        message="This cannot be undone. All matches, score history and standings of this tournament will be deleted."
        confirmLabel="Delete tournament"
        danger
        pending={working}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
