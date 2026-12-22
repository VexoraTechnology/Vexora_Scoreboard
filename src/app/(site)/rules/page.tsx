// Rules page: numbered sections and the scoring table of the featured battle-royale tournament.
import { Ban, Gamepad2, Gavel, ShieldCheck, Swords, Trophy, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ScoringTable } from '@/components/battle/scoring-table';
import { Reveal } from '@/components/motion/reveal';
import { PageHero } from '@/components/site/page-hero';
import { findSessionUser, SESSION_COOKIE } from '@/lib/auth/session';
import { defaultRulesFor, getScoringRules } from '@/lib/services/participants';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tournament rules', description: 'Fair play, scoring and conduct rules for Vexora Esport tournaments.' };

const SECTIONS = [
  { icon: ShieldCheck, title: 'Fair play', body: ['Compete honestly. Cheats, exploits, hacks, macros that automate gameplay and any unfair advantage are banned.', 'Teams and players are responsible for the conduct of everyone on their roster, including substitutes.', 'Use only your own account. Account sharing or playing under another identity is not allowed.'] },
  { icon: Users, title: 'Eligibility and rosters', body: ['Squad tournaments field up to 4 players per squad, duo tournaments 2 players per duo, and solo tournaments one player.', 'Rosters are confirmed by the organiser before a tournament starts. Changes after that need organiser approval.', 'Participants must follow the age and region requirements published on each tournament page.'] },
  { icon: Gamepad2, title: 'Match conduct', body: ['Be ready 15 minutes before the scheduled start. Late teams may forfeit the match at the organiser\'s discretion.', 'Technical pauses are limited and must be approved by the organiser. Unauthorised pauses can lead to penalties.', 'Respectful communication is required in every channel. Harassment, hate speech and threats are never tolerated.'] },
  { icon: Trophy, title: 'Battle-royale scoring', body: ['Squad, duo and solo matches are scored by placement and eliminations. The organiser updates results live, and the leaderboard re-ranks instantly.', 'A participant\'s placement follows the order of elimination: the first one out finishes last, the last one standing wins. Total points = placement points + elimination points + bonus points.', 'The scoring table is fixed before the tournament starts and cannot change once a match is underway. The table below belongs to the featured tournament.'], scoring: true },
  { icon: Swords, title: 'Head-to-head matches', body: ['Series are played as best of 1, 3, 5 or a custom odd number of maps. The first side to win a majority of maps wins the series.', 'Group-stage wins earn the points published for the tournament. Ties in the standings are broken by map difference, then wins.'] },
  { icon: Ban, title: 'Penalties and disqualification', body: ['Rule breaks can lead to a warning, score deductions, a forfeited match or disqualification, depending on severity.', 'A disqualified participant scores zero points in the affected match and is listed below everyone else, clearly marked.', 'Organiser decisions are recorded in the match audit history.'] },
  { icon: Gavel, title: 'Disputes', body: ['Report concerns to the organiser during or straight after the match through the Contact page, with screenshots or recordings where possible.', 'The organiser reviews each case and may correct scores or placements. Corrections appear on the live leaderboard immediately.', 'The organiser\'s final decision closes a dispute.'] },
] as const;

export default async function RulesPage() {
  const [tournaments, store] = await Promise.all([listTournaments(), cookies()]);
  const featured = tournaments.find((tournament) => tournament.mode !== 'VERSUS');
  const rules = featured ? await getScoringRules(featured.id) : defaultRulesFor('SQUAD');
  const organiser = await findSessionUser(store.get(SESSION_COOKIE)?.value);
  return (
    <div>
      <PageHero title="Tournament rules" subtitle="Clear rules, transparent scoring and fair play for every squad, duo and solo player." />
      <div className="mx-auto max-w-4xl space-y-10">
        {SECTIONS.map((section, index) => (
          <Reveal key={section.title}>
            <section aria-labelledby={`rule-${index}`} className="hud">
              <div className="space-y-4 p-6 sm:p-8">
                <h2 id={`rule-${index}`} className="flex items-center gap-4 text-4xl"><span className="score-num text-cyan">{String(index + 1).padStart(2, '0')}</span><section.icon aria-hidden="true" className="size-8 text-violet" />{section.title}</h2>
                <ul className="list-disc space-y-2 pl-6 text-lg text-mute marker:text-cyan">{section.body.map((line) => <li key={line}>{line}</li>)}</ul>
                {'scoring' in section && (
                  <div className="space-y-3 pt-2">
                    <p className="font-display text-xl font-bold uppercase text-ice">{featured ? featured.name : 'Default battle-royale table'}</p>
                    <ScoringTable rules={rules} />
                    {organiser && featured && <Link href={`/admin/tournaments/${featured.id}`} className="btn btn-ghost btn-sm">Edit scoring (organiser)</Link>}
                  </div>
                )}
              </div>
            </section>
          </Reveal>
        ))}
        <p className="text-center text-mute">Each tournament may publish extra rules on its own page. Those apply on top of these.</p>
      </div>
    </div>
  );
}
