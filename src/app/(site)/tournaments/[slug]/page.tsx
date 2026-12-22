// Tournament page: details, rules, participating teams, then the real-time matches/standings/bracket body.
import { Calendar, Gamepad2, Trophy, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BattleTournament } from '@/components/battle/battle-tournament';
import { MODE_META } from '@/components/battle/mode-theme';
import { FORMAT_LABEL, initials, ModeChip, TournamentStatusChip } from '@/components/tournament/tournament-card';
import { TournamentLive } from '@/components/tournament/tournament-live';
import { SectionHeading } from '@/components/ui/empty-state';
import { TeamLogo } from '@/components/ui/team-logo';
import { formatDateRange, formatPrizePool } from '@/lib/format';
import { getBattleStandings } from '@/lib/services/battle-queries';
import { registrationUrl } from '@/lib/registration';
import { getTournamentFeed } from '@/lib/services/match-queries';
import { getScoringRules, listPublicParticipants } from '@/lib/services/participants';
import { getStandings } from '@/lib/services/standings';
import { getTournamentBySlug } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';

const loadTournament = cache(getTournamentBySlug);

// Title and description for the tournament (cached read shared with the page).
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tournament = await loadTournament((await params).slug);
  if (!tournament) return { title: 'Tournament not found' };
  return {
    title: tournament.name,
    description: `${tournament.name}: ${tournament.game}. Live scores, standings and schedule.`,
    openGraph: { title: tournament.name, description: `${tournament.game}. Live scores, standings and schedule.` },
  };
}

// Tournament page: details, rules and teams are server-rendered; matches, standings and bracket go live through TournamentLive.
export default async function TournamentPage({ params }: { params: Promise<{ slug: string }> }) {
  const tournament = await loadTournament((await params).slug);
  if (!tournament) notFound();
  const battle = tournament.mode === 'VERSUS' ? null : await getBattleStandings(tournament.id);
  const [matches, standings, participants, rules] = await Promise.all([getTournamentFeed(tournament.id), battle ? Promise.resolve([]) : getStandings(tournament.id), battle ? listPublicParticipants(tournament.id) : Promise.resolve([]), battle ? getScoringRules(tournament.id) : Promise.resolve([])]);

  const facts = [
    { icon: Gamepad2, label: 'Game', value: tournament.game, color: 'text-volt' },
    { icon: Calendar, label: 'Dates', value: formatDateRange(tournament.startDate, tournament.endDate), color: 'text-violet' },
    { icon: Trophy, label: 'Prize pool', value: formatPrizePool(tournament.prizePool), color: 'text-gold' },
    { icon: Users, label: 'Format', value: battle ? `${MODE_META[battle.mode].label}, ${MODE_META[battle.mode].shape}` : `${FORMAT_LABEL[tournament.format]}, ${tournament.teams.length} teams`, color: 'text-cyan' },
  ];

  return (
    <div className="space-y-14">
      <header className="hud hud-glow">
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-5">
            <TeamLogo name={tournament.name} tag={initials(tournament.name)} logoUrl={tournament.logoUrl} size={88} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2"><TournamentStatusChip status={tournament.status} /><ModeChip mode={tournament.mode} /></div>
              <h1 className="mt-2 text-balance text-5xl sm:text-7xl">{tournament.name}</h1>
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {facts.map(({ icon: Icon, label, value, color }) => (
              <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border border-edge bg-panel/60 px-4 py-3">
                <Icon aria-hidden="true" className={`row-span-2 mt-0.5 size-5 shrink-0 ${color}`} />
                <dt className="text-sm text-mute">{label}</dt>
                <dd className="font-display font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {tournament.rules && (
            <details className="group border border-edge bg-panel/60 px-4 py-3">
              <summary className="cursor-pointer font-display font-semibold">Tournament rules</summary>
              <p className="mt-3 max-w-3xl whitespace-pre-line text-mute">{tournament.rules}</p>
            </details>
          )}
        </div>
      </header>

      {battle && tournament.status === 'UPCOMING' && registrationUrl() && (
        <p><a href={registrationUrl() ?? '#'} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Register your roster<span className="sr-only"> (opens in a new tab)</span></a></p>
      )}
      {battle ? (
        <BattleTournament tournament={{ id: tournament.id, slug: tournament.slug, name: tournament.name }} initialMatches={matches} initial={battle} participants={participants} rules={rules} />
      ) : (
        <>
      <section aria-labelledby="teams">
        <SectionHeading id="teams" title="Participating teams" />
        {tournament.teams.length === 0 ? (
          <p className="text-mute">Teams will be announced soon.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            {tournament.teams.map((team) => (
              <li key={team.id} className="flex items-center gap-3 border border-edge bg-panel/70 px-4 py-3">
                <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={44} />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{team.name}</p>
                  <p className="truncate text-sm text-mute">{team.region}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <TournamentLive
        tournament={{ id: tournament.id, slug: tournament.slug, name: tournament.name }}
        initialMatches={matches}
        initialStandings={standings}
      />
        </>
      )}
    </div>
  );
}
