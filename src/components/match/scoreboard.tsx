// The big live scoreboard: team A left, team B right, series score in the centre and the current map score beneath it.
// Sizes use clamp() so the same markup works on a phone, a tablet and a venue big screen.
import { Trophy } from 'lucide-react';
import { AnimatedScore } from '@/components/ui/animated-score';
import { LocalTime } from '@/components/ui/local-time';
import { TeamLogo } from '@/components/ui/team-logo';
import { matchFormatLabel } from '@/lib/format';
import type { PublicMatchState, Side, TeamBrief } from '@/lib/types';
import { cn } from '@/lib/utils';

// Logo, name and tag of one side; the winner glows gold and the loser fades.
function TeamBlock({ team, won, lost }: { team: TeamBrief; won: boolean; lost: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-col items-center gap-3 text-center transition-opacity duration-500', lost && 'opacity-55')}>
      <TeamLogo
        name={team.name}
        tag={team.tag}
        logoUrl={team.logoUrl}
        size="clamp(56px, 13vw, 200px)"
        className={won ? 'drop-shadow-[0_0_22px_rgba(255,200,87,0.6)]' : undefined}
      />
      <p className="text-balance font-display text-[clamp(0.95rem,2.2vw,2.25rem)] font-bold leading-tight">{team.name}</p>
      <span className="chip border-edge-hi text-mute">{team.tag}</span>
      {won && (
        <span className="chip border-gold/70 bg-gold/15 text-gold">
          <Trophy aria-hidden="true" className="size-3.5" />
          Winner
        </span>
      )}
    </div>
  );
}

// Series score centred, current map score beneath, team A left and team B right; sizes scale from phones to venue screens.
export function Scoreboard({ state }: { state: PublicMatchState }) {
  const inPlay = state.status === 'LIVE' || state.status === 'PAUSED';
  const finished = state.status === 'FINISHED';
  const showScore = state.status !== 'UPCOMING' && state.status !== 'CANCELLED';
  const current = state.maps.find((map) => map.number === state.currentMapNumber) ?? null;
  const winner: Side | null = finished ? state.winner : null;

  return (
    <section aria-label="Scoreboard" className={cn('hud', inPlay ? 'hud-live hud-glow-live' : 'hud-glow')}>
      <h1 className="sr-only">
        {state.teamA.name} versus {state.teamB.name}
      </h1>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 py-8 sm:gap-6 sm:px-8 sm:py-12 xl:py-16">
        <TeamBlock team={state.teamA} won={winner === 'A'} lost={winner === 'B'} />

        <div className="flex flex-col items-center gap-3 text-center sm:gap-4">
          {showScore ? (
            <p className="flex items-center gap-[0.12em] text-[clamp(4.25rem,12vw,10rem)] text-ice">
              <AnimatedScore value={state.seriesScoreA} label={`${state.teamA.name} series score`} />
              <span aria-hidden="true" className="score-num text-[0.5em] text-edge-hi">
                -
              </span>
              <AnimatedScore value={state.seriesScoreB} label={`${state.teamB.name} series score`} />
            </p>
          ) : (
            <p className="score-num text-[clamp(3rem,10vw,8rem)] text-mute">VS</p>
          )}
          <p className="chip border-edge-hi text-mute">{matchFormatLabel(state.format, state.bestOf)}</p>

          {current && inPlay ? (
            <div className="flex flex-col items-center gap-1">
              <p className="font-display text-[clamp(0.8rem,1.4vw,1.25rem)] font-semibold text-mute">
                Map {current.number} of {state.bestOf}
                {current.name ? <span className="ml-2 text-ice">{current.name}</span> : null}
              </p>
              <p className="flex items-center gap-[0.12em] text-[clamp(2.5rem,6.5vw,5.5rem)] text-cyan">
                <AnimatedScore value={current.scoreA} label={`${state.teamA.name} map score`} />
                <span aria-hidden="true" className="score-num text-[0.5em] text-edge-hi">
                  -
                </span>
                <AnimatedScore value={current.scoreB} label={`${state.teamB.name} map score`} />
              </p>
            </div>
          ) : finished ? (
            <p className="font-display text-[clamp(1rem,2vw,1.75rem)] font-bold text-gold">Final</p>
          ) : state.status === 'UPCOMING' ? (
            <p className="text-[clamp(0.9rem,1.6vw,1.4rem)] text-mute">
              Starts <LocalTime iso={state.scheduledAt} className="font-semibold text-ice" />
            </p>
          ) : state.status === 'CANCELLED' ? (
            <p className="font-display text-[clamp(1rem,2vw,1.75rem)] font-bold text-mute">Cancelled</p>
          ) : null}
        </div>

        <TeamBlock team={state.teamB} won={winner === 'B'} lost={winner === 'A'} />
      </div>
    </section>
  );
}
