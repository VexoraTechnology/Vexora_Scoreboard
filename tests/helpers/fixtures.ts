// Data builders for component and hook tests.
import type { MatchSummary, PublicMatchState, StandingRowDTO } from '@/lib/types';

const team = (id: string, name: string, tag: string) => ({ id, name, tag, logoUrl: null });

export const NOVA = team('t1', 'Nova Strike', 'NVS');
export const IRON = team('t2', 'Iron Wolves', 'IRW');

export function matchState(overrides: Partial<PublicMatchState> = {}): PublicMatchState {
  return {
    kind: 'VERSUS',
    id: 'm1',
    version: 1,
    status: 'LIVE',
    format: 'BO3',
    bestOf: 3,
    winsNeeded: 2,
    stage: 'Final',
    scheduledAt: '2026-12-02T15:00:00.000Z',
    startedAt: '2026-12-02T15:01:00.000Z',
    finishedAt: null,
    tournament: { id: 'tr1', slug: 'vexora-cup', name: 'Vexora Cup', game: 'Valorant', logoUrl: null },
    teamA: NOVA,
    teamB: IRON,
    seriesScoreA: 1,
    seriesScoreB: 0,
    winner: null,
    currentMapNumber: 2,
    maps: [
      { id: 'a', number: 1, name: 'Ascent', status: 'FINISHED', scoreA: 13, scoreB: 9, winner: 'A' },
      { id: 'b', number: 2, name: 'Haven', status: 'LIVE', scoreA: 7, scoreB: 3, winner: null },
      { id: 'c', number: 3, name: null, status: 'PENDING', scoreA: 0, scoreB: 0, winner: null },
    ],
    stream: null,
    timeline: [],
    updatedAt: '2026-12-02T15:10:00.000Z',
    ...overrides,
  };
}

export function summary(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    kind: 'VERSUS',
    id: 'm1',
    version: 1,
    status: 'LIVE',
    format: 'BO3',
    bestOf: 3,
    stage: 'Final',
    scheduledAt: '2026-12-02T15:00:00.000Z',
    startedAt: '2026-12-02T15:01:00.000Z',
    finishedAt: null,
    tournament: { id: 'tr1', slug: 'vexora-cup', name: 'Vexora Cup' },
    teamA: NOVA,
    teamB: IRON,
    seriesScoreA: 1,
    seriesScoreB: 0,
    winner: null,
    currentMap: { number: 2, name: 'Haven', scoreA: 7, scoreB: 3 },
    ...overrides,
  };
}

export function standingRow(overrides: Partial<StandingRowDTO> & { name?: string } = {}): StandingRowDTO {
  const { name = 'Nova Strike', ...rest } = overrides;
  return {
    rank: 1,
    team: team(`id-${name}`, name, name.slice(0, 3).toUpperCase()),
    matchesPlayed: 2,
    wins: 2,
    losses: 0,
    points: 6,
    mapDifference: 3,
    status: 'ACTIVE',
    isEliminated: false,
    ...rest,
  };
}
