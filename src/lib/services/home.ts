// Read model of the home page: live feed, tournaments, podium, headline numbers and sponsors (cached for 2 seconds).
import { db } from '@/lib/db';
import { sumPrizes, type PrizeTotal } from '@/lib/prize';
import { getBattleStandings } from '@/lib/services/battle-queries';
import { listSponsors } from '@/lib/services/content';
import { getLiveFeed } from '@/lib/services/match-queries';
import { getStandings } from '@/lib/services/standings';
import { listTournaments } from '@/lib/services/tournaments';
import { ttlCache } from '@/lib/ttl-cache';
import type { AnyMatchSummary, TournamentBrief, TournamentMode } from '@/lib/types';

export interface PodiumEntry { rank: number; name: string; tag: string | null; logoUrl: string | null; avatarUrl: string | null; points: number; detail: string }
export interface Podium { tournament: { slug: string; name: string; mode: TournamentMode }; entries: PodiumEntry[] }
export interface HomeData {
  feed: AnyMatchSummary[];
  tournaments: TournamentBrief[];
  podium: Podium | null;
  stats: { tournaments: number; competitors: number; matches: number; prize: PrizeTotal | null };
  sponsors: Array<{ id: string; name: string; logoUrl: string | null; websiteUrl: string | null }>;
}

// Top three of the most relevant tournament that already has results.
async function featuredPodium(all: TournamentBrief[]): Promise<Podium | null> {
  for (const tournament of all) {
    const ref = { slug: tournament.slug, name: tournament.name, mode: tournament.mode };
    if (tournament.mode === 'VERSUS') {
      const rows = (await getStandings(tournament.id)).filter((row) => row.matchesPlayed > 0).slice(0, 3);
      if (rows.length > 0) return { tournament: ref, entries: rows.map((row) => ({ rank: row.rank, name: row.team.name, tag: row.team.tag, logoUrl: row.team.logoUrl, avatarUrl: null, points: row.points, detail: `${row.wins} ${row.wins === 1 ? 'win' : 'wins'}` })) };
    } else {
      const rows = ((await getBattleStandings(tournament.id))?.rows ?? []).filter((row) => row.matchesPlayed > 0).slice(0, 3);
      if (rows.length > 0) return { tournament: ref, entries: rows.map((row) => ({ rank: row.rank, name: row.name, tag: row.tag, logoUrl: row.logoUrl, avatarUrl: row.avatarUrl, points: row.totalPoints, detail: `${row.kills} kills` })) };
    }
  }
  return null;
}

export const getHomeData = ttlCache(async (): Promise<HomeData> => {
  const [feed, all, sponsors, teams, participants, versus, battles] = await Promise.all([getLiveFeed(), listTournaments(), listSponsors(), db().team.count(), db().participant.count(), db().match.count({ where: { status: 'FINISHED' } }), db().battleMatch.count({ where: { status: 'FINISHED' } })]);
  return {
    feed,
    tournaments: all.filter((tournament) => tournament.status !== 'COMPLETED'),
    podium: await featuredPodium(all),
    stats: { tournaments: all.length, competitors: teams + participants, matches: versus + battles, prize: sumPrizes(all.map((tournament) => tournament.prizePool)) },
    sponsors: sponsors.map((sponsor) => ({ id: sponsor.id, name: sponsor.name, logoUrl: sponsor.logoUrl, websiteUrl: sponsor.websiteUrl })),
  };
}, 2000);
