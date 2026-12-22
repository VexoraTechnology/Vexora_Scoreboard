// Mode page (Squad, Duo, Solo): themed hero, format facts, this mode's tournaments, then the roster and live leaderboard of the featured one.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BattleStandings } from '@/components/battle/battle-standings';
import { MODE_META } from '@/components/battle/mode-theme';
import { RosterGrid } from '@/components/battle/roster-grid';
import { ScoringTable } from '@/components/battle/scoring-table';
import { PageHero } from '@/components/site/page-hero';
import { TournamentGrid } from '@/components/tournament/tournament-card';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { getBattleStandings } from '@/lib/services/battle-queries';
import { getScoringRules, listPublicParticipants } from '@/lib/services/participants';
import { registrationUrl } from '@/lib/registration';
import { listTournaments } from '@/lib/services/tournaments';
import { BATTLE_MODES, type BattleMode } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const dynamicParams = false;

const modeOf = (value: string): BattleMode => value.toUpperCase() as BattleMode;
export const generateStaticParams = () => BATTLE_MODES.map((mode) => ({ mode: mode.toLowerCase() }));

export async function generateMetadata({ params }: { params: Promise<{ mode: string }> }): Promise<Metadata> {
  const meta = MODE_META[modeOf((await params).mode)];
  return { title: `${meta.label} mode`, description: meta.blurb };
}

export default async function ModePage({ params }: { params: Promise<{ mode: string }> }) {
  const mode = modeOf((await params).mode);
  if (!BATTLE_MODES.includes(mode)) notFound();
  const meta = MODE_META[mode];
  const registration = registrationUrl();
  const tournaments = (await listTournaments()).filter((tournament) => tournament.mode === mode);
  const featured = tournaments.find((tournament) => tournament.status === 'ONGOING') ?? tournaments.find((tournament) => tournament.status === 'UPCOMING') ?? tournaments[0];
  const [board, participants, rules] = featured ? await Promise.all([getBattleStandings(featured.id), listPublicParticipants(featured.id), getScoringRules(featured.id)]) : [null, [], []];
  return (
    <div data-mode={mode}>
      <PageHero mode={mode} title={`${meta.label} mode`} subtitle={meta.blurb}><div className="flex flex-wrap items-center gap-4"><p className={`font-display text-2xl font-bold uppercase ${meta.text}`}>{meta.shape}</p>{registration && <a href={registration} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Register your {mode === 'SOLO' ? 'entry' : mode === 'DUO' ? 'duo' : 'squad'}<span className="sr-only"> (opens in a new tab)</span></a>}</div></PageHero>
      <div className="space-y-14">
        {featured && board ? (
          <>
            <section aria-labelledby="leaderboard"><SectionHeading id="leaderboard" title={`${featured.name} leaderboard`} /><BattleStandings tournamentId={featured.id} tournamentName={featured.name} initial={board} /></section>
            <section aria-labelledby="roster"><SectionHeading id="roster" title="Roster" /><RosterGrid participants={participants} rows={board.rows} mode={mode} /></section>
            <section aria-labelledby="scoring"><SectionHeading id="scoring" title="Scoring" /><ScoringTable rules={rules} /></section>
          </>
        ) : (
          <EmptyState title={`No ${meta.label.toLowerCase()} tournament yet`}>The next {meta.label.toLowerCase()} tournament will be announced here.</EmptyState>
        )}
        {tournaments.length > 0 && <section aria-labelledby="all"><SectionHeading id="all" title={`All ${meta.label.toLowerCase()} tournaments`} /><TournamentGrid tournaments={tournaments} /></section>}
      </div>
    </div>
  );
}
