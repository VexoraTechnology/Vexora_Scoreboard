// Shared, framework-free types. These are the JSON shapes that travel between the server, the pages and the
// real-time channel, so they contain only primitives (dates are ISO strings) and never import server code.

export type Side = 'A' | 'B';

export const MATCH_STATUSES = ['DRAFT', 'UPCOMING', 'LIVE', 'PAUSED', 'FINISHED', 'CANCELLED'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export type MapStatus = 'PENDING' | 'LIVE' | 'FINISHED';

export const MATCH_FORMATS = ['BO1', 'BO3', 'BO5', 'CUSTOM'] as const;
export type MatchFormat = (typeof MATCH_FORMATS)[number];

export const TOURNAMENT_STATUSES = ['UPCOMING', 'ONGOING', 'COMPLETED'] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

export const TOURNAMENT_FORMATS = ['SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'ROUND_ROBIN', 'GROUP_STAGE', 'SWISS', 'BATTLE_ROYALE'] as const;
export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export const TOURNAMENT_MODES = ['VERSUS', 'SQUAD', 'DUO', 'SOLO', 'CUSTOM'] as const;
export type TournamentMode = (typeof TOURNAMENT_MODES)[number];
export type BattleMode = Exclude<TournamentMode, 'VERSUS'>;
export const BATTLE_MODES = ['SQUAD', 'DUO', 'SOLO', 'CUSTOM'] as const;
export type BoardStatus = 'ALIVE' | 'ELIMINATED' | 'WINNER' | 'DISQUALIFIED';
export type ParticipantStatus = 'ACTIVE' | 'ELIMINATED' | 'DISQUALIFIED';
export const BATTLE_ACTIONS = ['START', 'PAUSE', 'RESUME', 'ADD_KILL', 'REMOVE_KILL', 'SET_KILLS', 'ELIMINATE', 'REVIVE', 'SET_PLACEMENT', 'ADD_BONUS', 'DISQUALIFY', 'REINSTATE', 'FINISH', 'CANCEL', 'UNDO', 'PUBLISH', 'SET_PENALTY'] as const;
export type BattleActionName = (typeof BATTLE_ACTIONS)[number];

export const TEAM_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];

export const STANDING_STATUSES = ['ACTIVE', 'ELIMINATED', 'CHAMPION'] as const;
export type StandingStatus = (typeof STANDING_STATUSES)[number];

export const SCORE_ACTIONS = [
  'START_MATCH',
  'PAUSE_MATCH',
  'RESUME_MATCH',
  'SCORE_INCREMENT',
  'SCORE_DECREMENT',
  'SCORE_SET',
  'SELECT_MAP',
  'END_MAP',
  'FINISH_MATCH',
  'CANCEL_MATCH',
  'UNDO',
] as const;
export type ScoreAction = (typeof SCORE_ACTIONS)[number];
export type TimelineAction = Exclude<ScoreAction, 'UNDO'>;

export const SOCIAL_PLATFORMS = ['website', 'twitter', 'instagram', 'youtube', 'twitch', 'discord', 'facebook'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialLinks = Partial<Record<SocialPlatform, string>>;

export interface TeamBrief {
  id: string;
  name: string;
  tag: string;
  logoUrl: string | null;
}

export interface TeamDTO extends TeamBrief {
  region: string;
  socialLinks: SocialLinks;
  status: TeamStatus;
}

export interface TournamentBrief {
  id: string;
  mode: TournamentMode;
  slug: string;
  name: string;
  game: string;
  logoUrl: string | null;
  format: TournamentFormat;
  status: TournamentStatus;
  startDate: string;
  endDate: string;
  prizePool: string | null;
  teamCount: number;
}

export interface TournamentDetail extends TournamentBrief {
  rules: string | null;
  pointsPerWin: number;
  teams: TeamDTO[];
}

export interface MapDTO {
  id: string;
  number: number;
  name: string | null;
  status: MapStatus;
  scoreA: number;
  scoreB: number;
  winner: Side | null;
}

export interface TimelineEventDTO {
  id: number;
  action: TimelineAction;
  side: Side | null;
  mapNumber: number | null;
  oldScore: number | null;
  newScore: number | null;
  createdAt: string;
}

export interface StreamInfo {
  provider: 'twitch' | 'youtube';
  kind: 'channel' | 'video';
  id: string;
}

export interface MatchTournamentRef {
  id: string;
  slug: string;
  name: string;
  game: string;
  logoUrl: string | null;
}

export interface PublicMatchState {
  kind: 'VERSUS';
  id: string;
  version: number;
  status: MatchStatus;
  format: MatchFormat;
  bestOf: number;
  winsNeeded: number;
  stage: string;
  scheduledAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  tournament: MatchTournamentRef;
  teamA: TeamBrief;
  teamB: TeamBrief;
  seriesScoreA: number;
  seriesScoreB: number;
  winner: Side | null;
  currentMapNumber: number | null;
  maps: MapDTO[];
  stream: StreamInfo | null;
  timeline: TimelineEventDTO[];
  updatedAt: string;
}

export interface MatchSummary {
  kind: 'VERSUS';
  id: string;
  version: number;
  status: MatchStatus;
  format: MatchFormat;
  bestOf: number;
  stage: string;
  scheduledAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  tournament: { id: string; slug: string; name: string };
  teamA: TeamBrief;
  teamB: TeamBrief;
  seriesScoreA: number;
  seriesScoreB: number;
  winner: Side | null;
  currentMap: { number: number; name: string | null; scoreA: number; scoreB: number } | null;
}

export interface AdminMatchDTO extends MatchSummary {
  streamUrl: string | null;
  mapNames: (string | null)[];
}

export interface StandingRowDTO {
  rank: number;
  team: TeamBrief;
  matchesPlayed: number;
  wins: number;
  losses: number;
  points: number;
  mapDifference: number;
  status: StandingStatus;
  isEliminated: boolean;
}

export interface StandingsPayload {
  tournamentId: string;
  rows: StandingRowDTO[];
}

export interface AuditEventDTO {
  id: number;
  action: ScoreAction;
  side: Side | null;
  mapNumber: number | null;
  teamName: string | null;
  oldScore: number | null;
  newScore: number | null;
  createdAt: string;
  undoneAt: string | null;
  createdBy: string;
}

export interface MatchActionResult {
  state: PublicMatchState;
  audit: AuditEventDTO[];
}

// ---- Battle royale ----
export interface MemberDTO { id: string; playerName: string; playerAvatarUrl: string | null; role: string | null; status: ParticipantStatus }

export interface ParticipantDTO {
  id: string;
  type: BattleMode;
  name: string;
  tag: string | null;
  logoUrl: string | null;
  avatarUrl: string | null;
  region: string | null;
  socialLinks: SocialLinks;
  status: ParticipantStatus;
  members: MemberDTO[];
}

// What the public site may know about a participant: identity and team size only. Player names never leave the organiser API.
export interface PublicParticipantDTO {
  id: string;
  type: BattleMode;
  name: string;
  tag: string | null;
  logoUrl: string | null;
  avatarUrl: string | null;
  region: string | null;
  socialLinks: SocialLinks;
  status: ParticipantStatus;
  memberCount: number;
}

export interface ScoringRuleDTO { placement: number; placementPoints: number; eliminationPoints: number; bonusPoints: number }

interface BoardIdentity {
  participantId: string;
  participantType: BattleMode;
  name: string;
  tag: string | null;
  logoUrl: string | null;
  avatarUrl: string | null;
  region: string | null;
}

export interface BattleRow extends BoardIdentity {
  entryId: string;
  rank: number;
  previousRank: number;
  movement: number;
  placement: number | null;
  kills: number;
  placementPoints: number;
  killPoints: number;
  bonusPoints: number;
  penaltyPoints: number;
  totalPoints: number;
  status: BoardStatus;
  memberCount: number;
}

export interface BattleTimelineEvent {
  id: number;
  action: BattleActionName;
  participantId: string | null;
  name: string | null;
  oldValue: number | null;
  newValue: number | null;
  pointsChange: number | null;
  rankFrom: number | null;
  rankTo: number | null;
  createdAt: string;
}

// Delta of the latest change, shaped like the live-update message in the product brief.
export interface BattleChange {
  tournamentId: string;
  matchId: string;
  participantId: string;
  participantType: BattleMode;
  placement: number | null;
  kills: number;
  totalPoints: number;
  status: BoardStatus;
  rank: number;
}

export interface PublicBattleState {
  kind: 'BATTLE';
  id: string;
  version: number;
  status: MatchStatus;
  mode: BattleMode;
  matchNumber: number;
  mapName: string | null;
  title: string | null;
  modeLabel: string | null;
  standalone: boolean;
  scheduledAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  tournament: MatchTournamentRef;
  participantCount: number;
  aliveCount: number;
  rows: BattleRow[];
  timeline: BattleTimelineEvent[];
  change: BattleChange | null;
  stream: StreamInfo | null;
  updatedAt: string;
}

export interface BattleLeader { participantId: string; name: string; tag: string | null; logoUrl: string | null; avatarUrl: string | null; totalPoints: number; kills: number; status: BoardStatus }

export interface BattleSummary {
  kind: 'BATTLE';
  id: string;
  version: number;
  status: MatchStatus;
  mode: BattleMode;
  matchNumber: number;
  mapName: string | null;
  title: string | null;
  modeLabel: string | null;
  standalone: boolean;
  game: string;
  scheduledAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  tournament: { id: string; slug: string; name: string };
  participantCount: number;
  aliveCount: number;
  leaders: BattleLeader[];
}

export type AnyMatchSummary = MatchSummary | BattleSummary;
export type LiveMatchState = PublicMatchState | PublicBattleState;

export interface BoardBreakdown { matchNumber: number; placement: number | null; kills: number; points: number }

export interface TournamentBoardRow extends BoardIdentity {
  rank: number;
  previousRank: number;
  movement: number;
  matchesPlayed: number;
  kills: number;
  totalPoints: number;
  wins: number;
  currentPlacement: number | null;
  status: BoardStatus;
  breakdown: BoardBreakdown[];
}

export interface BattleStandingsPayload { tournamentId: string; mode: BattleMode; liveMatchId: string | null; rows: TournamentBoardRow[] }

export interface BattleAuditEvent {
  id: number;
  action: BattleActionName;
  participantName: string | null;
  oldValue: number | null;
  newValue: number | null;
  pointsChange: number | null;
  reason: string | null;
  createdAt: string;
  undoneAt: string | null;
  createdBy: string;
}

export interface BattleActionResult { state: PublicBattleState; audit: BattleAuditEvent[] }

export interface AdminBattleMatchDTO {
  id: string;
  tournamentId: string;
  tournamentName: string;
  mode: BattleMode;
  matchNumber: number;
  mapName: string | null;
  title: string | null;
  modeLabel: string | null;
  game: string;
  standalone: boolean;
  status: MatchStatus;
  scheduledAt: string;
  streamUrl: string | null;
  participantCount: number;
  aliveCount: number;
}

export interface MemberStatDTO {
  participantId: string;
  memberId: string;
  playerName: string;
  role: string | null;
  kills: number;
  damage: number;
  survivalSeconds: number;
  status: ParticipantStatus;
}

// ---- Mania pages and Top Scores ----
export interface QualifiedTeamDTO { id: string; teamName: string; logoUrl: string | null; sortOrder: number }
export interface ManiaDTO { id: string; name: string; type: string; description: string | null; startDate: string | null; endDate: string | null; teams: QualifiedTeamDTO[] }
export interface TopPerformerDTO { id: string; playerName: string; teamName: string; photoUrl: string | null; kills: number; points: number; isMvp: boolean; notes: string | null; displayOrder: number; isVisible: boolean }
