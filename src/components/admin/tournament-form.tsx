'use client';

// Create/edit form for a tournament. When editing a completed tournament it also lets the organiser crown the champion.
import { useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { Field } from '@/components/ui/field';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import { FORMAT_LABEL, TOURNAMENT_STATUS_LABEL } from '@/components/tournament/tournament-card';
import { TOURNAMENT_FORMATS, TOURNAMENT_MODES, TOURNAMENT_STATUSES, type TeamBrief, type TournamentDetail } from '@/lib/types';

const MODE_LABEL = { VERSUS: 'Head-to-head (team vs team)', SQUAD: 'Squad battle royale (12 x 4)', DUO: 'Duo battle royale (24 x 2)', SOLO: 'Solo battle royale (50 players)', CUSTOM: 'Custom battle royale (any team size)' } as const;

interface Props {
  initial?: TournamentDetail;
  championTeamId?: string | null;
  lockPoints?: boolean;
  onDone: (tournament: TournamentDetail) => void;
  onCancel?: () => void;
}

// Create/edit form; in edit mode a completed tournament also offers the champion selector.
export function TournamentForm({ initial, championTeamId = null, lockPoints = false, onDone, onCancel }: Props) {
  const editing = Boolean(initial);
  const { pending, error, run } = useSubmit();
  const [values, setValues] = useState({
    name: initial?.name ?? '',
    game: initial?.game ?? '',
    mode: initial?.mode ?? ('VERSUS' as TournamentDetail['mode']),
    format: initial?.format ?? ('GROUP_STAGE' as TournamentDetail['format']),
    startDate: initial?.startDate ?? '',
    endDate: initial?.endDate ?? '',
    prizePool: initial?.prizePool ?? '',
    status: initial?.status ?? ('UPCOMING' as TournamentDetail['status']),
    rules: initial?.rules ?? '',
    logoUrl: initial?.logoUrl ?? (null as string | null),
    pointsPerWin: String(initial?.pointsPerWin ?? 3),
    championTeamId: championTeamId ?? '',
  });
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));
  const teams: TeamBrief[] = initial?.teams ?? [];
  const battle = values.mode !== 'VERSUS';

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const body = {
        name: values.name,
        game: values.game,
        format: battle ? 'BATTLE_ROYALE' : values.format,
        ...(editing ? {} : { mode: values.mode }),
        startDate: values.startDate,
        endDate: values.endDate,
        prizePool: values.prizePool.trim() || null,
        status: values.status,
        rules: values.rules.trim() || null,
        logoUrl: values.logoUrl,
        pointsPerWin: battle ? 3 : Number(values.pointsPerWin),
        ...(editing && values.status === 'COMPLETED' ? { championTeamId: values.championTeamId || null } : {}),
      };
      const saved = editing
        ? await api<TournamentDetail>(`/api/admin/tournaments/${initial!.id}`, { method: 'PATCH', body })
        : await api<TournamentDetail>('/api/admin/tournaments', { method: 'POST', body });
      onDone(saved);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Tournament name" error={error?.issueFor('name')}>
          <input required className="input" value={values.name} onChange={(event) => set('name', event.target.value)} maxLength={80} />
        </Field>
        <Field label="Game" error={error?.issueFor('game')}>
          <input required className="input" value={values.game} onChange={(event) => set('game', event.target.value)} maxLength={60} placeholder="Valorant, BGMI, Free Fire..." />
        </Field>
        <Field label="Game mode" error={error?.issueFor('mode')} hint={editing ? 'The mode is fixed once a tournament exists.' : 'Squad, duo and solo tournaments show a live ranked leaderboard.'}>
          <select className="input" disabled={editing} value={values.mode} onChange={(event) => set('mode', event.target.value as typeof values.mode)}>
            {TOURNAMENT_MODES.map((mode) => (
              <option key={mode} value={mode}>{MODE_LABEL[mode]}</option>
            ))}
          </select>
        </Field>
        {!battle && <Field label="Format" error={error?.issueFor('format')}>
          <select className="input" value={values.format} onChange={(event) => set('format', event.target.value as typeof values.format)}>
            {TOURNAMENT_FORMATS.filter((format) => format !== 'BATTLE_ROYALE').map((format) => (
              <option key={format} value={format}>
                {FORMAT_LABEL[format]}
              </option>
            ))}
          </select>
        </Field>}
        <Field label="Status" error={error?.issueFor('status')}>
          <select className="input" value={values.status} onChange={(event) => set('status', event.target.value as typeof values.status)}>
            {TOURNAMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TOURNAMENT_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start date" error={error?.issueFor('startDate')}>
          <input type="date" required className="input" value={values.startDate} onChange={(event) => set('startDate', event.target.value)} />
        </Field>
        <Field label="End date" error={error?.issueFor('endDate')}>
          <input type="date" required className="input" value={values.endDate} onChange={(event) => set('endDate', event.target.value)} />
        </Field>
        <Field label="Prize pool" error={error?.issueFor('prizePool')} hint="Shown exactly as typed, for example ₹1,00,000 or $5,000.">
          <input className="input" value={values.prizePool} onChange={(event) => set('prizePool', event.target.value)} maxLength={40} />
        </Field>
        {!battle && <Field
          label="Points per win"
          error={error?.issueFor('pointsPerWin')}
          hint={lockPoints ? 'Locked because matches have already finished.' : 'Points a team earns for each match win in the standings.'}
        >
          <input type="number" min={0} max={100} required disabled={lockPoints} className="input" value={values.pointsPerWin} onChange={(event) => set('pointsPerWin', event.target.value)} />
        </Field>}
      </div>

      {editing && !battle && values.status === 'COMPLETED' && (
        <Field label="Champion" error={error?.issueFor('championTeamId')} hint="The champion gets a crown in the standings.">
          <select className="input" value={values.championTeamId} onChange={(event) => set('championTeamId', event.target.value)}>
            <option value="">No champion selected</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="Rules" error={error?.issueFor('rules')} hint="Plain text. Line breaks are kept.">
        <textarea className="input min-h-32" value={values.rules} onChange={(event) => set('rules', event.target.value)} maxLength={5000} />
      </Field>

      <ImageField label="Tournament logo" name={values.name} tag={values.name.slice(0, 3)} value={values.logoUrl} onChange={(value) => set('logoUrl', value)} error={error?.issueFor('logoUrl')} />

      {error && (
        <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">
          {error.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? 'Saving...' : editing ? 'Save changes' : 'Create tournament'}
        </button>
      </div>
    </form>
  );
}
