'use client';

// The organiser's live scoring panel. Large touch targets, one validated action per click, instant feedback from the
// API response, and a complete audit trail. Confirmation dialogs guard the irreversible-feeling steps
// (finishing or cancelling a match, ending a map for the team that is behind), and every step can be undone.
import { ArrowLeft, ExternalLink, Flag, Pause, Play, Undo2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog, ConfirmDialog } from '@/components/ui/dialog';
import { AnimatedScore } from '@/components/ui/animated-score';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { Field } from '@/components/ui/field';
import { LocalTime } from '@/components/ui/local-time';
import { StatusBadge } from '@/components/ui/status-badge';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction, useToast } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { useMatchRealtime } from '@/lib/client/realtime-client';
import { describeEvent } from '@/lib/format';
import type { MatchActionInput } from '@/lib/validation/schemas';
import type { AuditEventDTO, MatchActionResult, PublicMatchState, Side, TeamBrief, TimelineEventDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  initial: PublicMatchState;
  initialAudit: AuditEventDTO[];
  initialStreamUrl: string | null;
}

type DialogState = { type: 'finish' } | { type: 'cancel' } | { type: 'endMap'; winner: Side } | null;

// Adapts an audit row to the timeline shape so both views share one text generator (UNDO rows have no timeline text).
function asTimelineEvent(event: AuditEventDTO): TimelineEventDTO | null {
  if (event.action === 'UNDO') return null;
  return { id: event.id, action: event.action, side: event.side, mapNumber: event.mapNumber, oldScore: event.oldScore, newScore: event.newScore, createdAt: event.createdAt };
}

// One team's scoring card: big map score, -1/+1, exact-score correction and the map-win button.
function TeamControl(props: {
  side: Side;
  team: TeamBrief;
  mapNumber: number | null;
  mapScore: number;
  seriesScore: number;
  canScore: boolean;
  canSet: boolean;
  canEndMap: boolean;
  busy: boolean;
  onScore: (kind: 'SCORE_INCREMENT' | 'SCORE_DECREMENT') => void;
  onSet: (score: number) => Promise<boolean>;
  onWinMap: () => void;
}) {
  const { side, team, mapNumber, mapScore, seriesScore, canScore, canSet, canEndMap, busy, onScore, onSet, onWinMap } = props;
  const toast = useToast();
  const [draft, setDraft] = useState('');

  const submitSet = (event: FormEvent): void => {
    event.preventDefault();
    const value = Number(draft);
    if (draft.trim() === '' || !Number.isInteger(value) || value < 0 || value > 999) {
      toast.error('Enter a whole number from 0 to 999.');
      return;
    }
    void onSet(value).then((ok) => ok && setDraft(''));
  };

  return (
    <section aria-label={`Team ${side} controls`} className="hud">
      <div className="space-y-5 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={56} />
          <div className="min-w-0 flex-1">
            <p className={cn('text-sm font-semibold', side === 'A' ? 'text-[#8fb8ff]' : 'text-[#c0a6ff]')}>Team {side}</p>
            <h2 className="truncate font-display text-xl font-bold sm:text-2xl">{team.name}</h2>
          </div>
          <div className="text-right">
            <p className="text-xs text-mute">Series</p>
            <p className="score-num text-4xl">{seriesScore}</p>
          </div>
        </div>

        <div className="text-center">
          <p className="text-sm text-mute">{mapNumber ? `Map ${mapNumber} score` : 'No map in play'}</p>
          <p className="text-[clamp(4.5rem,12vw,7.5rem)] text-cyan">
            <AnimatedScore value={mapScore} label={`${team.name} map score`} />
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn btn-ghost btn-lg" disabled={!canScore || busy || mapScore <= 0} onClick={() => onScore('SCORE_DECREMENT')}>
            -1 Score
          </button>
          <button type="button" className="btn btn-primary btn-lg" disabled={!canScore || busy} onClick={() => onScore('SCORE_INCREMENT')}>
            +1 Score
          </button>
        </div>

        <form onSubmit={submitSet} className="flex items-end gap-2">
          <Field label="Correct score" className="flex-1">
            <input type="number" inputMode="numeric" min={0} max={999} className="input" placeholder="Exact score" value={draft} disabled={!canSet || busy} onChange={(event) => setDraft(event.target.value)} />
          </Field>
          <button type="submit" className="btn btn-ghost" disabled={!canSet || busy || draft.trim() === ''}>
            Set
          </button>
        </form>

        <button type="button" className="btn btn-ghost w-full" disabled={!canEndMap || busy} onClick={onWinMap}>
          <Flag aria-hidden="true" className="size-4" />
          Team {side} wins map
          <span className="sr-only">, {team.name}</span>
        </button>
      </div>
    </section>
  );
}

// Map name and stream link editors; both save through the match PATCH endpoint and reach viewers by broadcast.
function MatchSettings({ state, initialStreamUrl }: { state: PublicMatchState; initialStreamUrl: string | null }) {
  const run = useAction();
  const editable = state.status === 'UPCOMING' || state.status === 'LIVE' || state.status === 'PAUSED';
  const editingMap = state.maps.find((map) => map.number === state.currentMapNumber) ?? state.maps.find((map) => map.status !== 'FINISHED') ?? state.maps[0];
  const [mapName, setMapName] = useState(editingMap?.name ?? '');
  const [stream, setStream] = useState(initialStreamUrl ?? '');
  const [saving, setSaving] = useState<'map' | 'stream' | null>(null);

  const patch = async (kind: 'map' | 'stream'): Promise<void> => {
    setSaving(kind);
    const body =
      kind === 'map'
        ? { mapNames: state.maps.map((map) => (map.id === editingMap?.id ? mapName.trim() || null : map.name)) }
        : { streamUrl: stream.trim() || null };
    await run(() => api(`/api/admin/matches/${state.id}`, { method: 'PATCH', body }), kind === 'map' ? 'Map name saved' : 'Stream link saved');
    setSaving(null);
  };

  return (
    <section aria-labelledby="settings-heading" className="hud">
      <div className="space-y-5 p-4 sm:p-6">
        <h2 id="settings-heading" className="text-xl font-bold">
          Map name and stream
        </h2>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void patch('map');
            }}
            className="flex items-end gap-2"
          >
            <Field label={editingMap ? `Name of map ${editingMap.number}` : 'Map name'} className="flex-1">
              <input className="input" maxLength={40} value={mapName} disabled={!editable || !editingMap} placeholder="For example Haven" onChange={(event) => setMapName(event.target.value)} />
            </Field>
            <button type="submit" className="btn btn-ghost" disabled={!editable || saving !== null}>
              {saving === 'map' ? 'Saving...' : 'Save'}
            </button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void patch('stream');
            }}
            className="flex items-end gap-2"
          >
            <Field label="Stream link" className="flex-1" hint="Twitch or YouTube. Leave empty to remove the embed.">
              <input type="url" inputMode="url" className="input" placeholder="https://www.twitch.tv/..." value={stream} onChange={(event) => setStream(event.target.value)} />
            </Field>
            <button type="submit" className="btn btn-ghost" disabled={saving !== null}>
              {saving === 'stream' ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

// Score history table. Undone entries stay visible but struck through, so nothing is ever hidden from the organiser.
function AuditTable({ audit, names }: { audit: AuditEventDTO[]; names: { A: string; B: string } }) {
  if (audit.length === 0) return <p className="px-4 py-8 text-center text-mute">Every score change will be recorded here.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <caption className="sr-only">Score change history</caption>
        <thead>
          <tr className="border-b border-edge text-mute">
            <th scope="col" className="px-4 py-2.5 font-semibold">Time</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Action</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Map</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Old</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">New</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">By</th>
          </tr>
        </thead>
        <tbody>
          {audit.map((event) => {
            const timeline = asTimelineEvent(event);
            const text = timeline ? describeEvent(timeline, names).title : `Undo${event.teamName ? ` for ${event.teamName}` : ''}`;
            return (
              <tr key={event.id} className={cn('border-b border-edge/60 last:border-b-0', event.undoneAt && 'text-mute')}>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <LocalTime iso={event.createdAt} />
                </td>
                <td className="px-4 py-2.5">
                  <span className={cn(event.undoneAt && 'line-through decoration-mute/60')}>{text}</span>
                  {event.undoneAt && <span className="chip ml-2 border-edge-hi text-mute">Undone</span>}
                  {event.action === 'UNDO' && <span className="chip ml-2 border-gold/50 text-gold">Undo</span>}
                </td>
                <td className="px-4 py-2.5 tabular-nums">{event.mapNumber ?? '-'}</td>
                <td className="px-4 py-2.5 tabular-nums">{event.oldScore ?? '-'}</td>
                <td className="px-4 py-2.5 tabular-nums">{event.newScore ?? '-'}</td>
                <td className="px-4 py-2.5">{event.createdBy}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// The live scoring screen: one action per click (disabled while busy), the API response updates the screen instantly, and risky steps ask for confirmation.
export function ScoreControlPanel({ initial, initialAudit, initialStreamUrl }: Props) {
  const { state, applyState, removed } = useMatchRealtime(initial);
  const run = useAction();
  const [audit, setAudit] = useState(initialAudit);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [finishWinner, setFinishWinner] = useState<Side | null>(null);
  const auditVersion = useRef(initial.version);

  // Reload the audit trail when the match was changed elsewhere (another organiser, another tab).
  useEffect(() => {
    if (state.version === auditVersion.current) return;
    auditVersion.current = state.version;
    api<{ audit: AuditEventDTO[] }>(`/api/admin/matches/${state.id}/audit`)
      .then((result) => setAudit(result.audit))
      .catch(() => undefined);
  }, [state.version, state.id]);

  const names = { A: state.teamA.name, B: state.teamB.name };
  const live = state.status === 'LIVE';
  const paused = state.status === 'PAUSED';
  const inPlay = live || paused;
  const currentMap = state.maps.find((map) => map.number === state.currentMapNumber) ?? null;
  const decidedWinner: Side | null = state.seriesScoreA >= state.winsNeeded ? 'A' : state.seriesScoreB >= state.winsNeeded ? 'B' : null;
  const leader: Side | null = state.seriesScoreA > state.seriesScoreB ? 'A' : state.seriesScoreB > state.seriesScoreA ? 'B' : null;
  const canScore = live && currentMap !== null;
  const canSet = inPlay && currentMap !== null;
  const lastUndoable = audit.find((event) => event.undoneAt === null && event.action !== 'UNDO') ?? null;
  const lastUndoableTimeline = lastUndoable ? asTimelineEvent(lastUndoable) : null;

  const perform = async (action: MatchActionInput, success?: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    const result = await run(() => api<MatchActionResult>(`/api/admin/matches/${state.id}/actions`, { method: 'POST', body: action }), success);
    setBusy(false);
    if (!result) return false;
    auditVersion.current = result.state.version;
    applyState(result.state);
    setAudit(result.audit);
    return true;
  };

  const requestEndMap = (winner: Side): void => {
    if (!currentMap) return;
    const winnerScore = winner === 'A' ? currentMap.scoreA : currentMap.scoreB;
    const loserScore = winner === 'A' ? currentMap.scoreB : currentMap.scoreA;
    if (winnerScore <= loserScore) setDialog({ type: 'endMap', winner });
    else void perform({ type: 'END_MAP', winner }, `${names[winner]} won map ${currentMap.number}`);
  };

  const openFinish = (): void => {
    setFinishWinner(decidedWinner ?? leader);
    setDialog({ type: 'finish' });
  };

  const hint = removed
    ? 'This match was deleted.'
    : state.status === 'UPCOMING'
      ? 'Start the match to begin live scoring.'
      : paused
        ? 'Match paused. Resume to continue scoring. You can still correct scores or undo.'
        : live && decidedWinner
          ? `${names[decidedWinner]} has won the series. Finish the match to lock in the result and update the standings.`
          : live && !currentMap
            ? 'No map is in play. Select a map below.'
            : state.status === 'FINISHED'
              ? `Match finished: ${state.winner ? names[state.winner] : 'winner'} won. Use Undo to reopen it.`
              : state.status === 'CANCELLED'
                ? 'This match was cancelled. Use Undo to restore it.'
                : null;

  return (
    <div className="space-y-6" aria-busy={busy}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/admin/matches" className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-cyan">
            <ArrowLeft aria-hidden="true" className="size-4" />
            All matches
          </Link>
          <h1 className="mt-2 text-balance text-3xl font-bold sm:text-4xl">
            {names.A} <span className="text-mute">vs</span> {names.B}
          </h1>
          <p className="mt-1 text-mute">
            {state.tournament.name}, {state.stage}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={state.status} />
          <ConnectionBadge />
          <Link href={`/match/${state.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <ExternalLink aria-hidden="true" className="size-4" />
            Public page
            <span className="sr-only"> (opens in a new tab)</span>
          </Link>
        </div>
      </div>

      {hint && (
        <p role="status" className={cn('border px-4 py-3 font-semibold', removed ? 'border-live/60 bg-live/10 text-[#ff9db0]' : 'border-edge-hi bg-panel/70')}>
          {hint}
        </p>
      )}

      <section aria-label="Match controls" className="flex flex-wrap items-center gap-3">
        {state.status === 'UPCOMING' && (
          <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void perform({ type: 'START_MATCH' }, 'Match started, viewers are live')}>
            <Play aria-hidden="true" className="size-5" />
            Start match
          </button>
        )}
        {live && (
          <button type="button" className="btn btn-ghost btn-lg" disabled={busy} onClick={() => void perform({ type: 'PAUSE_MATCH' }, 'Match paused')}>
            <Pause aria-hidden="true" className="size-5" />
            Pause
          </button>
        )}
        {paused && (
          <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void perform({ type: 'RESUME_MATCH' }, 'Match resumed')}>
            <Play aria-hidden="true" className="size-5" />
            Resume
          </button>
        )}
        {inPlay && (
          <button type="button" className={cn('btn btn-lg', decidedWinner ? 'btn-primary' : 'btn-ghost')} disabled={busy} onClick={openFinish}>
            <Flag aria-hidden="true" className="size-5" />
            Finish Match
          </button>
        )}
        {(state.status === 'UPCOMING' || inPlay) && (
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setDialog({ type: 'cancel' })}>
            <XCircle aria-hidden="true" className="size-4" />
            Cancel match
          </button>
        )}
        <div className="ml-auto flex flex-col items-end gap-1">
          <button type="button" className="btn btn-ghost" disabled={busy || lastUndoable === null} onClick={() => void perform({ type: 'UNDO' }, 'Last action undone')}>
            <Undo2 aria-hidden="true" className="size-4" />
            Undo last action
          </button>
          {lastUndoableTimeline && <p className="max-w-64 truncate text-xs text-mute">Undoes: {describeEvent(lastUndoableTimeline, names).title}</p>}
        </div>
      </section>

      <section aria-label="Series score" className="hud hud-glow">
        <div className="space-y-4 px-4 py-6 text-center sm:py-8">
          <p className="flex items-center justify-center gap-4 text-[clamp(3.5rem,10vw,6.5rem)]">
            <AnimatedScore value={state.seriesScoreA} label={`${names.A} series score`} />
            <span aria-hidden="true" className="score-num text-[0.5em] text-edge-hi">
              -
            </span>
            <AnimatedScore value={state.seriesScoreB} label={`${names.B} series score`} />
          </p>
          <p className="text-mute">
            Best of {state.bestOf}, first to {state.winsNeeded} maps
          </p>
          <div role="group" aria-label="Select current map" className="flex flex-wrap justify-center gap-2">
            {state.maps.map((map) => {
              const isCurrent = map.number === state.currentMapNumber && inPlay;
              const selectable = inPlay && !decidedWinner && map.status !== 'FINISHED' && !isCurrent;
              return (
                <button
                  key={map.id}
                  type="button"
                  aria-pressed={isCurrent}
                  disabled={busy || (!isCurrent && !selectable)}
                  onClick={() => {
                    if (!isCurrent) void perform({ type: 'SELECT_MAP', mapNumber: map.number }, `Map ${map.number} is now live`);
                  }}
                  className={cn('btn btn-sm', isCurrent ? 'btn-primary' : 'btn-ghost')}
                >
                  Map {map.number}
                  {map.name ? ` ${map.name}` : ''}
                  {map.status === 'FINISHED' ? ` (${map.scoreA}-${map.scoreB})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TeamControl
          side="A"
          team={state.teamA}
          mapNumber={currentMap?.number ?? null}
          mapScore={currentMap?.scoreA ?? 0}
          seriesScore={state.seriesScoreA}
          canScore={canScore}
          canSet={canSet}
          canEndMap={live && currentMap !== null}
          busy={busy}
          onScore={(kind) => void perform({ type: kind, side: 'A' })}
          onSet={(score) => perform({ type: 'SCORE_SET', side: 'A', score }, `${names.A} score set to ${score}`)}
          onWinMap={() => requestEndMap('A')}
        />
        <TeamControl
          side="B"
          team={state.teamB}
          mapNumber={currentMap?.number ?? null}
          mapScore={currentMap?.scoreB ?? 0}
          seriesScore={state.seriesScoreB}
          canScore={canScore}
          canSet={canSet}
          canEndMap={live && currentMap !== null}
          busy={busy}
          onScore={(kind) => void perform({ type: kind, side: 'B' })}
          onSet={(score) => perform({ type: 'SCORE_SET', side: 'B', score }, `${names.B} score set to ${score}`)}
          onWinMap={() => requestEndMap('B')}
        />
      </div>

      <MatchSettings key={`${state.currentMapNumber}-${state.status}`} state={state} initialStreamUrl={initialStreamUrl} />

      <section aria-labelledby="audit-heading" className="hud">
        <h2 id="audit-heading" className="border-b border-edge px-4 py-3 text-xl font-bold sm:px-6">
          Score history
        </h2>
        <div className="max-h-[28rem] overflow-y-auto" role="region" aria-label="Score history, scrollable" tabIndex={0}>
          <AuditTable audit={audit} names={names} />
        </div>
      </section>

      <Dialog open={dialog?.type === 'finish'} onClose={() => setDialog(null)} title="Finish this match?" className="sm:max-w-xl">
        <div className="space-y-5">
          <p className="text-mute">
            Series score: <span className="font-semibold text-ice">{state.seriesScoreA} - {state.seriesScoreB}</span>. Finishing records the result and updates the standings immediately. You can undo it afterwards.
          </p>
          {currentMap && !decidedWinner && <p className="border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-gold">Map {currentMap.number} is still in play and will not count towards the result.</p>}
          <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold">Winner of the match</legend>
            {(['A', 'B'] as const).map((side) => {
              const team = side === 'A' ? state.teamA : state.teamB;
              return (
                <label key={side} className={cn('flex cursor-pointer items-center gap-3 border px-4 py-3', finishWinner === side ? 'border-cyan bg-cyan/10' : 'border-edge', decidedWinner && decidedWinner !== side && 'cursor-not-allowed opacity-50')}>
                  <input type="radio" name="match-winner" className="size-5 accent-[#2ee6ff]" checked={finishWinner === side} disabled={decidedWinner !== null && decidedWinner !== side} onChange={() => setFinishWinner(side)} />
                  <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={32} />
                  <span className="font-semibold">{team.name}</span>
                </label>
              );
            })}
          </fieldset>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="btn btn-ghost" onClick={() => setDialog(null)}>
              Keep playing
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || finishWinner === null}
              onClick={() => {
                const winner = finishWinner;
                void perform({ type: 'FINISH_MATCH', ...(winner ? { winner } : {}) }, 'Match finished and standings updated').then((ok) => ok && setDialog(null));
              }}
            >
              Finish match
            </button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={dialog?.type === 'cancel'}
        title="Cancel this match?"
        message="The match is marked as cancelled and does not count in the standings. You can undo this right away if it was a mistake."
        confirmLabel="Cancel match"
        danger
        pending={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void perform({ type: 'CANCEL_MATCH' }, 'Match cancelled').then((ok) => ok && setDialog(null))}
      />

      <ConfirmDialog
        open={dialog?.type === 'endMap'}
        title="Record this map result?"
        message={
          dialog?.type === 'endMap' && currentMap
            ? `The current map score is ${currentMap.scoreA} - ${currentMap.scoreB}, which does not favour ${names[dialog.winner]}. Record ${names[dialog.winner]} as the winner anyway?`
            : ''
        }
        confirmLabel="Record winner"
        pending={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.type !== 'endMap' || !currentMap) return;
          const winner = dialog.winner;
          void perform({ type: 'END_MAP', winner }, `${names[winner]} won map ${currentMap.number}`).then((ok) => ok && setDialog(null));
        }}
      />
    </div>
  );
}
