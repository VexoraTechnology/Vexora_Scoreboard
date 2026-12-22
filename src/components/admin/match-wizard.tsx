'use client';

// New-match wizard. Step 1: game, mode and match name. Step 2: teams with logos and all their players (add, edit, remove).
// Step 3: save as a draft, publish as upcoming, or go live. Everything is saved as you go, and a draft is never visible to the public.
import { ArrowLeft, ArrowRight, Radio } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { RosterManager } from '@/components/admin/roster-manager';
import { MODE_META } from '@/components/battle/mode-theme';
import { Field } from '@/components/ui/field';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import { MODE_LIMITS } from '@/lib/domain/battle-rules';
import { BATTLE_MODES, type AdminBattleMatchDTO, type BattleActionResult, type BattleMode, type ParticipantDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

type Stage = 'details' | 'teams' | 'review';
const STAGES: Array<{ key: Stage; label: string }> = [{ key: 'details', label: 'Match details' }, { key: 'teams', label: 'Teams and players' }, { key: 'review', label: 'Go live' }];
const MODE_HINT: Record<BattleMode, string> = { SOLO: 'One player per entry, up to 50', DUO: 'Teams of 2, up to 24 teams', SQUAD: 'Teams of 4, up to 12 teams', CUSTOM: 'Your own format, up to 10 players per team' };

function StageList({ stage, canVisit, onVisit }: { stage: Stage; canVisit: (key: Stage) => boolean; onVisit: (key: Stage) => void }) {
  return (
    <ol aria-label="New match progress" className="flex flex-wrap gap-x-6 gap-y-2">
      {STAGES.map((item, index) => {
        const current = item.key === stage;
        return (
          <li key={item.key} aria-current={current ? 'step' : undefined}>
            <button type="button" disabled={!canVisit(item.key)} onClick={() => onVisit(item.key)} className={cn('flex items-center gap-2 py-1 font-display text-xl font-bold uppercase tracking-wide transition-colors disabled:cursor-not-allowed', current ? 'text-cyan' : 'text-mute enabled:hover:text-ice')}>
              <span className={cn('grid size-7 place-items-center border text-base', current ? 'border-cyan bg-cyan/15' : 'border-edge-hi')}>{index + 1}</span>
              {item.label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function MatchWizard({ match, participants = [] }: { match?: AdminBattleMatchDTO; participants?: ParticipantDTO[] }) {
  const router = useRouter();
  const act = useAction();
  const { pending, error, run } = useSubmit();
  const [stage, setStage] = useState<Stage>(match ? 'teams' : 'details');
  const [values, setValues] = useState({ gameName: match?.game ?? '', mode: (match?.mode ?? 'SQUAD') as BattleMode, modeLabel: match?.modeLabel ?? '', title: match?.title ?? '' });
  const [working, setWorking] = useState(false);
  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => setValues((current) => ({ ...current, [key]: value }));
  const hasTeams = participants.length >= 2;
  const players = participants.reduce((sum, participant) => sum + participant.members.length, 0);
  const modeLocked = match !== undefined && participants.length > 0;

  const saveDetails = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const label = values.modeLabel.trim() || null;
      if (match) {
        await api(`/api/admin/battle/${match.id}`, { method: 'PATCH', body: { title: values.title, gameName: values.gameName, modeLabel: label, ...(values.mode !== match.mode ? { mode: values.mode } : {}) } });
        router.refresh();
      } else {
        const created = await api<AdminBattleMatchDTO>('/api/admin/battle/standalone', { method: 'POST', body: { gameName: values.gameName, mode: values.mode, modeLabel: label, title: values.title } });
        router.replace(`/admin/battle/new?match=${created.id}`);
      }
      setStage('teams');
    });
  };

  const finish = async (action: 'DRAFT' | 'PUBLISH' | 'START'): Promise<void> => {
    if (!match) return;
    if (action === 'DRAFT') {
      router.push(`/admin/battle/${match.id}`);
      return;
    }
    setWorking(true);
    const result = await act(() => api<BattleActionResult>(`/api/admin/battle/${match.id}/actions`, { method: 'POST', body: { type: action } }), action === 'START' ? 'The match is live' : 'The match is published as upcoming');
    setWorking(false);
    if (result) router.push(`/admin/battle/${match.id}`);
  };

  return (
    <div className="space-y-6">
      <div><h1 className="text-5xl">New match</h1><p className="mt-1 text-mute">Set up the match and its teams. It stays hidden from the public until you publish or go live.</p></div>
      <StageList stage={stage} canVisit={(key) => key === 'details' || (match !== undefined && (key === 'teams' || hasTeams))} onVisit={setStage} />

      {stage === 'details' && (
        <form onSubmit={saveDetails} className="hud max-w-3xl space-y-6 p-5 sm:p-8">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Game name" error={error?.issueFor('gameName')}><input required className="input" value={values.gameName} maxLength={60} onChange={(event) => set('gameName', event.target.value)} placeholder="BGMI, Free Fire, Valorant..." /></Field>
            <Field label="Match name" error={error?.issueFor('title')}><input required className="input" value={values.title} maxLength={80} onChange={(event) => set('title', event.target.value)} placeholder="Friday Night Customs, Grand Final..." /></Field>
          </div>
          <fieldset className="space-y-3" disabled={modeLocked}>
            <legend className="mb-1 text-sm font-semibold">Game mode</legend>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {BATTLE_MODES.map((mode) => (
                <label key={mode} data-mode={mode} className={cn('hud-mode block cursor-pointer border px-4 py-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cyan', values.mode === mode ? 'border-[var(--mode)] bg-white/5' : 'border-edge-hi hover:border-[var(--mode)]', modeLocked && 'cursor-not-allowed opacity-60')}>
                  <input type="radio" name="mode" value={mode} checked={values.mode === mode} onChange={() => set('mode', mode)} className="sr-only" />
                  <span className="block font-display text-2xl font-bold uppercase" style={values.mode === mode ? { color: 'var(--mode)' } : undefined}>{MODE_META[mode].label}</span>
                  <span className="block text-sm text-mute">{MODE_HINT[mode]}</span>
                </label>
              ))}
            </div>
            {modeLocked && <p className="text-sm text-mute">The mode is fixed once teams are added. Remove all teams to change it.</p>}
            {error?.issueFor('mode') && <p role="alert" className="text-sm text-[#ff9db0]">{error.issueFor('mode')}</p>}
          </fieldset>
          {values.mode === 'CUSTOM' && <Field label="Custom mode name" error={error?.issueFor('modeLabel')} hint={`Shown on the public scoreboard, for example Trio or Clash Squad. Up to ${MODE_LIMITS.CUSTOM.members} players per team.`}><input required className="input" value={values.modeLabel} maxLength={40} onChange={(event) => set('modeLabel', event.target.value)} /></Field>}
          {error && !error.issueFor('gameName') && !error.issueFor('title') && !error.issueFor('mode') && !error.issueFor('modeLabel') && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
          <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : 'Next: teams and players'} <ArrowRight aria-hidden="true" className="size-4" /></button></div>
        </form>
      )}

      {stage === 'teams' && match && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1"><h2 className="text-3xl">{match.title ?? match.tournamentName}</h2><p className="text-mute">{match.game}, {match.modeLabel ?? MODE_META[match.mode].label}</p></div>
          <RosterManager tournamentId={match.tournamentId} mode={match.mode} participants={participants} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="btn btn-ghost" onClick={() => setStage('details')}><ArrowLeft aria-hidden="true" className="size-4" /> Back to details</button>
            <div className="flex flex-wrap items-center gap-3">
              {!hasTeams && <p className="text-sm text-mute">Add at least two teams to continue.</p>}
              <button type="button" className="btn btn-ghost" onClick={() => void finish('DRAFT')}>Save as draft</button>
              <button type="button" className="btn btn-primary" disabled={!hasTeams} onClick={() => setStage('review')}>Next: go live <ArrowRight aria-hidden="true" className="size-4" /></button>
            </div>
          </div>
        </div>
      )}

      {stage === 'review' && match && (
        <div className="hud max-w-3xl space-y-6 p-5 sm:p-8">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {([['Game', match.game], ['Mode', match.modeLabel ?? MODE_META[match.mode].label], ['Teams', participants.length], ['Players', players]] as const).map(([label, value]) => (
              <div key={label}><dt className="text-sm uppercase tracking-widest text-mute">{label}</dt><dd className="font-display text-3xl font-bold uppercase">{value}</dd></div>
            ))}
          </dl>
          <p className="text-mute">Go live opens the public scoreboard straight away. Publish as upcoming lists the match on the schedule so people can find it first. Players are never shown to the public, only team names and logos.</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="btn btn-ghost" onClick={() => setStage('teams')}><ArrowLeft aria-hidden="true" className="size-4" /> Back to teams</button>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-ghost" disabled={working} onClick={() => void finish('DRAFT')}>Save as draft</button>
              {match.status === 'DRAFT' && <button type="button" className="btn btn-ghost" disabled={working} onClick={() => void finish('PUBLISH')}>Publish as upcoming</button>}
              <button type="button" className="btn btn-primary" disabled={working} onClick={() => void finish('START')}><Radio aria-hidden="true" className="size-4" /> Go live</button>
            </div>
          </div>
        </div>
      )}
      <p className="text-sm text-mute"><Link href="/admin/battle" className="underline hover:text-cyan">Back to all matches</Link></p>
    </div>
  );
}
