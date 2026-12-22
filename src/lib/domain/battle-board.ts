// Pure aggregation of a battle-royale tournament leaderboard from per-match states. Totals are derived on every read,
// so they cannot drift from the match data or the scoring rules.
import { rankBattle, type BattleState, type RuleIndex } from '@/lib/domain/battle-rules';
import type { BattleMode, BoardBreakdown, BoardStatus, MatchStatus, ParticipantStatus, TournamentBoardRow, TournamentStatus } from '@/lib/types';

interface BoardParticipant { id: string; type: BattleMode; name: string; tag: string | null; logoUrl: string | null; avatarUrl: string | null; region: string | null; status: ParticipantStatus }
interface BoardMatch { matchNumber: number; status: MatchStatus; state: BattleState }

interface Totals { points: number; kills: number; wins: number; played: number; breakdown: BoardBreakdown[]; live: { status: BoardStatus; placement: number | null } | null }
const isLive = (status: MatchStatus): boolean => status === 'LIVE' || status === 'PAUSED';
const empty = (): Totals => ({ points: 0, kills: 0, wins: 0, played: 0, breakdown: [], live: null });

function accumulate(matches: readonly BoardMatch[], rules: RuleIndex): Map<string, Totals> {
  const totals = new Map<string, Totals>();
  for (const match of matches) {
    for (const row of rankBattle(match.state, rules)) {
      const current = totals.get(row.entry.participantId) ?? empty();
      current.points += row.points.total;
      current.kills += row.entry.kills;
      current.played += 1;
      if (match.status === 'FINISHED' && row.placement === 1 && row.status !== 'DISQUALIFIED') current.wins += 1;
      current.breakdown.push({ matchNumber: match.matchNumber, placement: row.placement, kills: row.entry.kills, points: row.points.total });
      if (isLive(match.status)) current.live = { status: row.status, placement: row.placement };
      totals.set(row.entry.participantId, current);
    }
  }
  return totals;
}

// Finished matches plus the live match as it stands; movement compares with the standings before the live (or latest) match.
export function buildTournamentBoard(input: { participants: readonly BoardParticipant[]; matches: readonly BoardMatch[]; rules: RuleIndex; tournamentStatus: TournamentStatus }): { rows: TournamentBoardRow[]; liveMatchNumber: number | null } {
  const counted = [...input.matches].sort((a, b) => a.matchNumber - b.matchNumber).filter((match) => match.status === 'FINISHED' || isLive(match.status));
  const live = [...counted].reverse().find((match) => isLive(match.status));
  const lastFinished = [...counted].reverse().find((match) => match.status === 'FINISHED');
  const now = accumulate(counted, input.rules);
  const before = accumulate(counted.filter((match) => match !== (live ?? lastFinished)), input.rules);

  const statusOf = (participant: BoardParticipant): BoardStatus => {
    if (participant.status === 'DISQUALIFIED') return 'DISQUALIFIED';
    if (participant.status === 'ELIMINATED') return 'ELIMINATED';
    return now.get(participant.id)?.live?.status ?? 'ALIVE';
  };
  const rows = input.participants.map((participant) => ({ participant, status: statusOf(participant), total: now.get(participant.id) ?? empty() }));
  const group = (status: BoardStatus): number => (status === 'DISQUALIFIED' ? 2 : status === 'ELIMINATED' ? 1 : 0);
  rows.sort((a, b) => group(a.status) - group(b.status) || b.total.points - a.total.points || b.total.kills - a.total.kills || b.total.wins - a.total.wins || a.participant.name.localeCompare(b.participant.name, 'en'));

  const previousRank = new Map(
    [...input.participants]
      .sort((a, b) => (before.get(b.id)?.points ?? 0) - (before.get(a.id)?.points ?? 0) || (before.get(b.id)?.kills ?? 0) - (before.get(a.id)?.kills ?? 0) || a.name.localeCompare(b.name, 'en'))
      .map((participant, index) => [participant.id, index + 1]),
  );
  const hasHistory = [...before.values()].some((total) => total.points > 0 || total.kills > 0);
  const champion = input.tournamentStatus === 'COMPLETED' ? rows[0]?.participant.id : undefined;
  return {
    liveMatchNumber: live?.matchNumber ?? null,
    rows: rows.map((row, index) => {
      const prev = hasHistory ? (previousRank.get(row.participant.id) ?? index + 1) : index + 1;
      return {
        participantId: row.participant.id, participantType: row.participant.type, name: row.participant.name, tag: row.participant.tag, logoUrl: row.participant.logoUrl, avatarUrl: row.participant.avatarUrl, region: row.participant.region,
        rank: index + 1, previousRank: prev, movement: prev - (index + 1), matchesPlayed: row.total.played, kills: row.total.kills, totalPoints: row.total.points, wins: row.total.wins,
        currentPlacement: row.total.live?.placement ?? null, status: row.participant.id === champion && row.status !== 'DISQUALIFIED' ? 'WINNER' : row.status, breakdown: row.total.breakdown,
      };
    }),
  };
}
