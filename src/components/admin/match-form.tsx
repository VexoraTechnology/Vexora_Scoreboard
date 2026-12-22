'use client';

// Create/edit form for a match. Teams and format are fixed once a match has started; schedule, stage, stream and map names stay editable.
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/ui/field';
import { useSubmit } from '@/components/ui/use-submit';
import { ApiError, api } from '@/lib/client/api';
import type { TournamentOption } from '@/lib/services/dashboard';
import type { AdminMatchDTO, MatchFormat } from '@/lib/types';

const PRESET_MAPS: Record<Exclude<MatchFormat, 'CUSTOM'>, number> = { BO1: 1, BO3: 3, BO5: 5 };
const STAGE_SUGGESTIONS = ['Group Stage', 'Round of 16', 'Quarterfinal', 'Semifinal', 'Lower Bracket Final', 'Grand Final'];

const pad = (value: number): string => String(value).padStart(2, '0');

// Value for <input type="datetime-local">, expressed in the organiser's own time zone.
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Sensible default start time for new matches.
function nextHour(): string {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return toLocalInput(date.toISOString());
}

interface Props {
  tournaments: TournamentOption[];
  match?: AdminMatchDTO;
  defaultTournamentId?: string;
  onDone: (match: AdminMatchDTO) => void;
  onCancel: () => void;
}

// Create/edit form: teams are limited to the tournament's registered teams and the map-name inputs follow the chosen format.
export function MatchForm({ tournaments, match, defaultTournamentId, onDone, onCancel }: Props) {
  const editing = Boolean(match);
  const locked = Boolean(match && match.status !== 'UPCOMING');
  const { pending, error, run, setError } = useSubmit();
  const [values, setValues] = useState({
    tournamentId: match?.tournament.id ?? defaultTournamentId ?? tournaments[0]?.id ?? '',
    teamAId: match?.teamA.id ?? '',
    teamBId: match?.teamB.id ?? '',
    stage: match?.stage ?? 'Group Stage',
    format: match?.format ?? ('BO3' as MatchFormat),
    bestOf: String(match?.bestOf ?? 3),
    scheduledAt: match ? toLocalInput(match.scheduledAt) : nextHour(),
    streamUrl: match?.streamUrl ?? '',
    mapNames: match?.mapNames.map((name) => name ?? '') ?? ([] as string[]),
  });
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));

  const teams = tournaments.find((tournament) => tournament.id === values.tournamentId)?.teams ?? [];
  const mapCount = values.format === 'CUSTOM' ? Math.min(15, Math.max(0, Math.trunc(Number(values.bestOf)) || 0)) : PRESET_MAPS[values.format];

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const scheduled = new Date(values.scheduledAt);
    if (Number.isNaN(scheduled.getTime())) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'Enter a valid date and time.', [{ path: 'scheduledAt', message: 'Enter a valid date and time.' }]));
      return;
    }
    void run(async () => {
      const mapNames = Array.from({ length: mapCount }, (_, index) => values.mapNames[index]?.trim() || null);
      const common = {
        stage: values.stage,
        scheduledAt: scheduled.toISOString(),
        streamUrl: values.streamUrl.trim() || null,
        mapNames,
      };
      const structure = {
        teamAId: values.teamAId,
        teamBId: values.teamBId,
        format: values.format,
        ...(values.format === 'CUSTOM' ? { bestOf: Number(values.bestOf) } : {}),
      };
      const saved = match
        ? await api<AdminMatchDTO>(`/api/admin/matches/${match.id}`, { method: 'PATCH', body: { ...common, ...(locked ? {} : structure) } })
        : await api<AdminMatchDTO>('/api/admin/matches', { method: 'POST', body: { tournamentId: values.tournamentId, ...structure, ...common } });
      onDone(saved);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {locked && <p className="border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-gold">This match has started, so its teams and format are locked. You can still change the schedule, stage, stream and map names.</p>}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Tournament" error={error?.issueFor('tournamentId')} className="sm:col-span-2">
          <select
            required
            className="input"
            value={values.tournamentId}
            disabled={editing}
            onChange={(event) => setValues((current) => ({ ...current, tournamentId: event.target.value, teamAId: '', teamBId: '' }))}
          >
            {tournaments.length === 0 && <option value="">Create a tournament first</option>}
            {tournaments.map((tournament) => (
              <option key={tournament.id} value={tournament.id}>
                {tournament.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Team A (left)" error={error?.issueFor('teamAId')} hint={teams.length === 0 ? 'Register teams in this tournament first.' : undefined}>
          <select required className="input" value={values.teamAId} disabled={locked} onChange={(event) => set('teamAId', event.target.value)}>
            <option value="">Choose a team</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id} disabled={team.id === values.teamBId}>
                {team.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Team B (right)" error={error?.issueFor('teamBId')}>
          <select required className="input" value={values.teamBId} disabled={locked} onChange={(event) => set('teamBId', event.target.value)}>
            <option value="">Choose a team</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id} disabled={team.id === values.teamAId}>
                {team.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Stage" error={error?.issueFor('stage')}>
          <input required list="stage-suggestions" className="input" maxLength={60} value={values.stage} onChange={(event) => set('stage', event.target.value)} />
        </Field>
        <Field label="Scheduled start" error={error?.issueFor('scheduledAt')} hint="In your local time zone.">
          <input type="datetime-local" required className="input" value={values.scheduledAt} onChange={(event) => set('scheduledAt', event.target.value)} />
        </Field>
        <Field label="Match format" error={error?.issueFor('format')}>
          <select className="input" value={values.format} disabled={locked} onChange={(event) => set('format', event.target.value as MatchFormat)}>
            <option value="BO1">Best of 1</option>
            <option value="BO3">Best of 3</option>
            <option value="BO5">Best of 5</option>
            <option value="CUSTOM">Custom</option>
          </select>
        </Field>
        {values.format === 'CUSTOM' && (
          <Field label="Number of maps" error={error?.issueFor('bestOf')} hint="Odd numbers only (1, 3, 5, 7 ...).">
            <input type="number" min={1} max={15} step={2} required disabled={locked} className="input" value={values.bestOf} onChange={(event) => set('bestOf', event.target.value)} />
          </Field>
        )}
        <Field label="Stream link (optional)" error={error?.issueFor('streamUrl')} hint="Twitch channel or video, or a YouTube video, live or channel link." className="sm:col-span-2">
          <input type="url" inputMode="url" className="input" placeholder="https://www.twitch.tv/your-channel" value={values.streamUrl} onChange={(event) => set('streamUrl', event.target.value)} />
        </Field>
      </div>

      {mapCount > 0 && (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">Map or game names (optional)</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {Array.from({ length: mapCount }, (_, index) => (
              <Field key={index} label={`Map ${index + 1}`} error={error?.issueFor(`mapNames.${index}`)}>
                <input
                  className="input"
                  maxLength={40}
                  value={values.mapNames[index] ?? ''}
                  onChange={(event) => {
                    const next = [...values.mapNames];
                    next[index] = event.target.value;
                    set('mapNames', next);
                  }}
                />
              </Field>
            ))}
          </div>
        </fieldset>
      )}
      <datalist id="stage-suggestions">
        {STAGE_SUGGESTIONS.map((stage) => (
          <option key={stage} value={stage} />
        ))}
      </datalist>

      {error && (
        <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">
          {error.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={pending || tournaments.length === 0}>
          {pending ? 'Saving...' : editing ? 'Save match' : 'Create match'}
        </button>
      </div>
    </form>
  );
}
