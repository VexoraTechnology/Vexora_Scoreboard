// Read side of the match domain: turns database rows into the JSON shapes used by pages and the real-time channel.
import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { mapWins, winsNeeded } from '@/lib/domain/match-rules';
import type { FeedSnapshot } from '@/lib/realtime/events';
import { getBattleLiveFeed, getBattleScheduleFeed, getBattleStandings, getBattleTournamentFeed, getPublicBattleState } from '@/lib/services/battle-queries';
import { getStandings } from '@/lib/services/standings';
import { sideOfTeam } from '@/lib/services/rule-state';
import { parseStreamUrl } from '@/lib/stream';
import type { FeedScope } from '@/lib/validation/schemas';
import type {
  AdminMatchDTO,
  AnyMatchSummary,
  LiveMatchState,
  MapDTO,
  MatchSummary,
  PublicMatchState,
  TimelineAction,
  TimelineEventDTO,
} from '@/lib/types';

const TIMELINE_LIMIT = 40;

export const teamBriefSelect = { id: true, name: true, tag: true, logoUrl: true } satisfies Prisma.TeamSelect;

export const matchInclude = {
  tournament: { select: { id: true, slug: true, name: true, game: true, logoUrl: true } },
  teamA: { select: teamBriefSelect },
  teamB: { select: teamBriefSelect },
  maps: { orderBy: { mapNumber: 'asc' } },
} satisfies Prisma.MatchInclude;

type MatchRow = Prisma.MatchGetPayload<{ include: typeof matchInclude }>;

const isTimelineAction = (action: string): action is TimelineAction => action !== 'UNDO';

// Row to JSON for one map, mapping team ids to the A/B sides.
function toMapDTO(map: MatchRow['maps'][number], row: MatchRow): MapDTO {
  return {
    id: map.id,
    number: map.mapNumber,
    name: map.mapName,
    status: map.status,
    scoreA: map.teamAScore,
    scoreB: map.teamBScore,
    winner: sideOfTeam(map.winnerTeamId, row),
  };
}

const isInPlay = (status: MatchRow['status']): boolean => status === 'LIVE' || status === 'PAUSED';

// Compact match shape for cards and feeds; includes the current map score only while in play.
function toSummary(row: MatchRow): MatchSummary {
  const maps = row.maps.map((map) => toMapDTO(map, row));
  const wins = mapWins(maps);
  const live = isInPlay(row.status) ? maps.find((map) => map.status === 'LIVE') : undefined;
  return {
    kind: 'VERSUS',
    id: row.id,
    version: row.version,
    status: row.status,
    format: row.format,
    bestOf: row.bestOf,
    stage: row.stage,
    scheduledAt: row.scheduledAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    tournament: { id: row.tournament.id, slug: row.tournament.slug, name: row.tournament.name },
    teamA: row.teamA,
    teamB: row.teamB,
    seriesScoreA: wins.a,
    seriesScoreB: wins.b,
    winner: sideOfTeam(row.winnerTeamId, row),
    currentMap: live ? { number: live.number, name: live.name, scoreA: live.scoreA, scoreB: live.scoreB } : null,
  };
}

// Summary plus the raw editable fields.
export const toAdminMatch = (row: MatchRow): AdminMatchDTO => ({
  ...toSummary(row),
  streamUrl: row.streamUrl,
  mapNames: row.maps.map((map) => map.mapName),
});

// Compact summary derived from a full state, so broadcasts need no extra database round trip.
export function toSummaryFromState(state: PublicMatchState): MatchSummary {
  const live = state.status === 'LIVE' || state.status === 'PAUSED' ? state.maps.find((map) => map.status === 'LIVE') : undefined;
  return {
    kind: 'VERSUS',
    id: state.id,
    version: state.version,
    status: state.status,
    format: state.format,
    bestOf: state.bestOf,
    stage: state.stage,
    scheduledAt: state.scheduledAt,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    tournament: { id: state.tournament.id, slug: state.tournament.slug, name: state.tournament.name },
    teamA: state.teamA,
    teamB: state.teamB,
    seriesScoreA: state.seriesScoreA,
    seriesScoreB: state.seriesScoreB,
    winner: state.winner,
    currentMap: live ? { number: live.number, name: live.name, scoreA: live.scoreA, scoreB: live.scoreB } : null,
  };
}

// Full public state of one match, including the timeline of effective (not undone) score events.
export async function getMatchState(matchId: string): Promise<PublicMatchState | null> {
  const [row, events] = await Promise.all([
    db().match.findUnique({ where: { id: matchId }, include: matchInclude }),
    db().scoreEvent.findMany({
      where: { matchId, undoneAt: null, action: { not: 'UNDO' } },
      orderBy: { id: 'desc' },
      take: TIMELINE_LIMIT,
      select: { id: true, action: true, teamId: true, oldScore: true, newScore: true, createdAt: true, map: { select: { mapNumber: true } } },
    }),
  ]);
  if (!row) return null;

  const maps = row.maps.map((map) => toMapDTO(map, row));
  const wins = mapWins(maps);
  const timeline: TimelineEventDTO[] = [];
  for (const event of events) {
    if (!isTimelineAction(event.action)) continue;
    timeline.push({
      id: event.id,
      action: event.action,
      side: sideOfTeam(event.teamId, row),
      mapNumber: event.map?.mapNumber ?? null,
      oldScore: event.oldScore,
      newScore: event.newScore,
      createdAt: event.createdAt.toISOString(),
    });
  }

  return {
    kind: 'VERSUS',
    id: row.id,
    version: row.version,
    status: row.status,
    format: row.format,
    bestOf: row.bestOf,
    winsNeeded: winsNeeded(row.bestOf),
    stage: row.stage,
    scheduledAt: row.scheduledAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    tournament: row.tournament,
    teamA: row.teamA,
    teamB: row.teamB,
    seriesScoreA: wins.a,
    seriesScoreB: wins.b,
    winner: sideOfTeam(row.winnerTeamId, row),
    currentMapNumber: isInPlay(row.status) ? (maps.find((map) => map.status === 'LIVE')?.number ?? null) : null,
    maps,
    stream: row.streamUrl ? parseStreamUrl(row.streamUrl) : null,
    timeline,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Matches shown on the home page and the live page: everything in play, the next fixtures and the latest results.
export async function getLiveFeed(): Promise<AnyMatchSummary[]> {
  const [live, upcoming, recent] = await Promise.all([
    db().match.findMany({ where: { status: { in: ['LIVE', 'PAUSED'] } }, orderBy: { scheduledAt: 'asc' }, take: 24, include: matchInclude }),
    db().match.findMany({ where: { status: 'UPCOMING' }, orderBy: { scheduledAt: 'asc' }, take: 12, include: matchInclude }),
    db().match.findMany({ where: { status: 'FINISHED' }, orderBy: { finishedAt: 'desc' }, take: 8, include: matchInclude }),
  ]);
  return [...[...live, ...upcoming, ...recent].map(toSummary), ...(await getBattleLiveFeed())];
}

// All matches of one tournament (capped) for its page and sockets.
export async function getTournamentFeed(tournamentId: string): Promise<AnyMatchSummary[]> {
  const [rows, battles] = await Promise.all([db().match.findMany({ where: { tournamentId }, orderBy: { scheduledAt: 'asc' }, take: 300, include: matchInclude }), getBattleTournamentFeed(tournamentId)]);
  return [...rows.map(toSummary), ...battles];
}

// Live and upcoming matches for the schedule page.
export async function getScheduleFeed(): Promise<AnyMatchSummary[]> {
  const battles = await getBattleScheduleFeed();
  const rows = await db().match.findMany({
    where: { status: { in: ['LIVE', 'PAUSED', 'UPCOMING'] } },
    orderBy: { scheduledAt: 'asc' },
    take: 200,
    include: matchInclude,
  });
  return [...rows.map(toSummary), ...battles].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

// Snapshot returned to a client when it joins (or re-joins after a dropped connection) a feed room.
export async function getFeedSnapshot(scope: FeedScope): Promise<FeedSnapshot> {
  if (scope.type === 'live') return { matches: await getLiveFeed(), standings: null, battleStandings: null };
  const [matches, rows, battleStandings] = await Promise.all([getTournamentFeed(scope.tournamentId), getStandings(scope.tournamentId), getBattleStandings(scope.tournamentId)]);
  return { matches, standings: battleStandings ? null : { tournamentId: scope.tournamentId, rows }, battleStandings };
}

// Public state of any match id (head-to-head or battle royale).
export async function getLiveMatchState(matchId: string): Promise<LiveMatchState | null> {
  return (await getMatchState(matchId)) ?? (await getPublicBattleState(matchId));
}
