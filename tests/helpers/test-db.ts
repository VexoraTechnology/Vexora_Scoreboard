// Helpers for integration tests: a guarded test-database URL, schema bootstrap, cleanup and data factories.
// Everything goes through the real service layer so tests exercise the same code paths as production.
import { hashPassword } from '@/lib/auth/password';
import { db } from '@/lib/db';
import { createBattleMatch } from '@/lib/services/battle';
import { createParticipant } from '@/lib/services/participants';
import { createTeam } from '@/lib/services/teams';
import { createTournament, setTournamentTeams } from '@/lib/services/tournaments';
import { createMatch } from '@/lib/services/matches';
import type { MatchCreateInput } from '@/lib/validation/schemas';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://vexora:vexora@localhost:5432/vexora_test?schema=public';

// Integration tests wipe every table, so refuse to run against anything that is not clearly a test database.
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.replace('/', '');
  if (!/test/i.test(name)) {
    throw new Error(`Refusing to run integration tests against "${name}". The database name must contain "test".`);
  }
}

export async function resetDatabase(): Promise<void> {
  await db().$executeRawUnsafe(
    'TRUNCATE TABLE battle_member_stats, battle_events, battle_entries, battle_matches, participant_members, participants, scoring_rules, sponsors, contact_messages, newsletter_subscribers, score_events, match_maps, matches, standings, tournament_teams, teams, tournaments, users RESTART IDENTITY CASCADE',
  );
}

export async function createOrganiser(email = 'organiser@vexora.test') {
  return db().user.create({ data: { name: 'Test Organiser', email, passwordHash: await hashPassword('Correct-Horse-Battery-9') } });
}

export async function createTeams(count: number) {
  const teams = [];
  for (let index = 1; index <= count; index += 1) {
    teams.push(await createTeam({ name: `Team ${index}`, tag: `T${index}`, region: 'South Asia', status: 'ACTIVE' }));
  }
  return teams;
}

export async function createTournamentWithTeams(teamCount = 4, overrides: { pointsPerWin?: number } = {}) {
  const teams = await createTeams(teamCount);
  const tournament = await createTournament({
    name: 'Vexora Test Cup',
    game: 'Valorant',
    format: 'GROUP_STAGE',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    status: 'UPCOMING',
    pointsPerWin: overrides.pointsPerWin ?? 3,
  });
  await setTournamentTeams(tournament.id, teams.map((team) => team.id));
  return { tournament, teams };
}

export async function createTestMatch(
  tournamentId: string,
  teamAId: string,
  teamBId: string,
  overrides: Partial<Omit<MatchCreateInput, 'tournamentId' | 'teamAId' | 'teamBId'>> = {},
) {
  return createMatch({
    tournamentId,
    teamAId,
    teamBId,
    stage: 'Group Stage',
    format: 'BO3',
    scheduledAt: '2026-12-02T15:00:00.000Z',
    ...overrides,
  });
}

// A battle-royale tournament with `count` participants (default: the mode's full size); squads and duos get a full roster.
export async function createBattleTournament(mode: 'SQUAD' | 'DUO' | 'SOLO', count?: number) {
  const size = count ?? (mode === 'SQUAD' ? 12 : mode === 'DUO' ? 24 : 50);
  const tournament = await createTournament({ name: `Vexora ${mode} Cup`, game: 'Free Fire', format: 'BATTLE_ROYALE', startDate: '2026-12-01', endDate: '2026-12-10', status: 'UPCOMING', pointsPerWin: 3, mode });
  const members = mode === 'SQUAD' ? 4 : mode === 'DUO' ? 2 : 0;
  const participants = [];
  for (let index = 1; index <= size; index += 1) participants.push(await createParticipant(tournament.id, { name: `${mode} ${String(index).padStart(2, '0')}`, tag: `T${index}`, members: Array.from({ length: members }, (_, slot) => ({ playerName: `P${index}-${slot + 1}` })) }));
  return { tournament, participants };
}

export const createTestBattleMatch = (tournamentId: string, overrides: { mapName?: string | null } = {}) => createBattleMatch({ tournamentId, scheduledAt: '2026-12-02T15:00:00.000Z', mapName: overrides.mapName ?? 'Bermuda' });
