'use client';

// The whole home page in one real-time boundary: hero with the featured live match, live now, game modes, tournaments, podium,
// headline numbers, partners, fixtures and results. Matches update live through the shared feed socket.
import Link from 'next/link';
import { Hero } from '@/components/home/hero';
import { ModeCards, Podium, SponsorMarquee, StatsStrip, TournamentCarousel } from '@/components/home/sections';
import { MatchCard, MatchCardGrid, MatchRows } from '@/components/match/match-card';
import { Reveal } from '@/components/motion/reveal';
import { ConnectionBadge } from '@/components/ui/connection-badge';
import { EmptyState, SectionHeading } from '@/components/ui/empty-state';
import { LocalTime } from '@/components/ui/local-time';
import { useFeed } from '@/lib/client/realtime-client';
import { selectLive, selectRecent, selectUpcoming } from '@/lib/match-lists';
import type { HomeData } from '@/lib/services/home';

export function HomeFeed({ data }: { data: HomeData }) {
  const { matches } = useFeed({ scope: { type: 'live' }, initialMatches: data.feed });
  const live = selectLive(matches);
  const upcoming = selectUpcoming(matches, 6);
  const recent = selectRecent(matches, 6);
  const next = upcoming[0] ?? null;
  const featured = live[0] ?? null;
  return (
    <div className="space-y-24">
      <Hero liveCount={live.length} next={next} featured={featured ? <MatchCard match={featured} large /> : null} />
      <section aria-labelledby="live-now">
        <SectionHeading id="live-now" title="Live now">
          <div className="flex items-center gap-2"><ConnectionBadge /><Link href="/live" className="btn btn-ghost btn-sm">Open live board</Link></div>
        </SectionHeading>
        {live.length > 0 ? <MatchCardGrid matches={live} large /> : (
          <EmptyState title="No matches are live right now">
            {next ? <>Next up: {next.kind === 'VERSUS' ? `${next.teamA.name} vs ${next.teamB.name}` : next.standalone ? (next.title ?? next.tournament.name) : `${next.tournament.name}, match ${next.matchNumber}`}, <LocalTime iso={next.scheduledAt} />.</> : 'New matches show up here the moment they start.'}
          </EmptyState>
        )}
      </section>
      <section aria-labelledby="modes"><SectionHeading id="modes" title="Choose your arena" /><ModeCards /></section>
      {data.tournaments.length > 0 && (
        <section aria-labelledby="tournaments">
          <SectionHeading id="tournaments" title="Active and upcoming tournaments"><Link href="/tournaments" className="btn btn-ghost btn-sm">All tournaments</Link></SectionHeading>
          <TournamentCarousel tournaments={data.tournaments} />
        </section>
      )}
      {data.podium && (
        <section aria-labelledby="podium" className="space-y-8">
          <SectionHeading id="podium" title="Leaderboard podium"><Link href={`/tournaments/${data.podium.tournament.slug}/standings`} className="btn btn-ghost btn-sm">{data.podium.tournament.name}, full standings</Link></SectionHeading>
          <Podium podium={data.podium} />
        </section>
      )}
      <Reveal><StatsStrip stats={data.stats} /></Reveal>
      <SponsorMarquee sponsors={data.sponsors} />
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-2">
        <section aria-labelledby="upcoming"><SectionHeading id="upcoming" title="Upcoming matches"><Link href="/schedule" className="btn btn-ghost btn-sm">Full schedule</Link></SectionHeading><MatchRows matches={upcoming} empty="No upcoming matches are scheduled yet." /></section>
        <section aria-labelledby="results"><SectionHeading id="results" title="Recent results" /><MatchRows matches={recent} empty="Results appear here after the first match finishes." /></section>
      </div>
    </div>
  );
}
