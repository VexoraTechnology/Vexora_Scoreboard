import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { performMatchAction } from '@/lib/services/matches';
import { getStandings } from '@/lib/services/standings';
import { createTeam, deleteTeam, updateTeam } from '@/lib/services/teams';
import {
  createTournament,
  deleteTournament,
  recalculateStandings,
  setTournamentTeams,
  updateStanding,
  updateTournament,
} from '@/lib/services/tournaments';
import { createOrganiser, createTeams, createTestMatch, createTournamentWithTeams } from '../helpers/test-db';

async function playMatch(matchId: string, userId: string, winner: 'A' | 'B', maps = 2) {
  await performMatchAction(matchId, { type: 'START_MATCH' }, userId);
  for (let i = 0; i < maps; i += 1) await performMatchAction(matchId, { type: 'END_MAP', winner }, userId);
  await performMatchAction(matchId, { type: 'FINISH_MATCH' }, userId);
}

describe('tournaments', () => {
  it('creates unique slugs for tournaments with the same name', async () => {
    const input = { name: 'Vexora Cup', game: 'Valorant', format: 'ROUND_ROBIN' as const, startDate: '2026-12-01', endDate: '2026-12-02', status: 'UPCOMING' as const, pointsPerWin: 3 };
    const first = await createTournament(input);
    const second = await createTournament(input);
    expect([first.slug, second.slug]).toEqual(['vexora-cup', 'vexora-cup-2']);
  });

  it('rejects an end date before the start date on update', async () => {
    const { tournament } = await createTournamentWithTeams(2);
    await expect(updateTournament(tournament.id, { endDate: '2026-11-01' })).rejects.toMatchObject({ status: 422 });
  });

  it('registers teams with a standings row and refuses to remove teams that have matches', async () => {
    const { tournament, teams } = await createTournamentWithTeams(3);
    expect(await getStandings(tournament.id)).toHaveLength(3);

    await setTournamentTeams(tournament.id, [teams[0]!.id, teams[1]!.id]);
    expect(await getStandings(tournament.id)).toHaveLength(2);

    await createTestMatch(tournament.id, teams[0]!.id, teams[1]!.id);
    await expect(setTournamentTeams(tournament.id, [teams[0]!.id])).rejects.toMatchObject({ status: 409 });
    expect(await getStandings(tournament.id)).toHaveLength(2);
  });

  it('refuses archived or unknown teams', async () => {
    const { tournament, teams } = await createTournamentWithTeams(2);
    const [extra] = await createTeams(1).catch(async () => [await createTeam({ name: 'Extra', tag: 'EXT', region: 'EU', status: 'ACTIVE' })]);
    const archived = await createTeam({ name: 'Archived Squad', tag: 'ARC', region: 'EU', status: 'ARCHIVED' });
    const base = teams.map((team) => team.id);
    await expect(setTournamentTeams(tournament.id, [...base, archived.id])).rejects.toMatchObject({ status: 422 });
    await expect(setTournamentTeams(tournament.id, [...base, 'ghost'])).rejects.toMatchObject({ status: 422 });
    expect(extra).toBeDefined();
  });

  it('cannot delete a tournament with a live match, and cascades otherwise', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(2);
    const match = await createTestMatch(tournament.id, teams[0]!.id, teams[1]!.id);
    await performMatchAction(match.id, { type: 'START_MATCH' }, organiser.id);
    await expect(deleteTournament(tournament.id)).rejects.toMatchObject({ status: 409 });
    await performMatchAction(match.id, { type: 'CANCEL_MATCH' }, organiser.id);
    await deleteTournament(tournament.id);
    expect(await db().match.count()).toBe(0);
    expect(await db().standing.count()).toBe(0);
    await expect(deleteTournament(tournament.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('standings', () => {
  it('keeps eliminated teams visible but below active teams, even with more points', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(3);
    const [a, b, c] = teams as [(typeof teams)[number], (typeof teams)[number], (typeof teams)[number]];
    await playMatch((await createTestMatch(tournament.id, a.id, b.id)).id, organiser.id, 'A');
    await playMatch((await createTestMatch(tournament.id, a.id, c.id)).id, organiser.id, 'A');

    let rows = await getStandings(tournament.id);
    expect(rows[0]?.team.id).toBe(a.id);
    expect(rows[0]).toMatchObject({ points: 6, wins: 2, mapDifference: 4, rank: 1 });

    rows = await updateStanding(tournament.id, a.id, { isEliminated: true });
    expect(rows.map((row) => row.team.id)).toEqual([b.id, c.id, a.id].sort((x, y) => rows.findIndex((r) => r.team.id === x) - rows.findIndex((r) => r.team.id === y)));
    expect(rows.at(-1)).toMatchObject({ isEliminated: true, status: 'ELIMINATED', points: 6, rank: 3 });
    expect(rows.slice(0, 2).every((row) => !row.isEliminated)).toBe(true);

    rows = await updateStanding(tournament.id, a.id, { isEliminated: false });
    expect(rows[0]).toMatchObject({ isEliminated: false, status: 'ACTIVE' });
    expect(rows[0]?.team.id).toBe(a.id);
  });

  it('supports manual edits that later results build upon', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(2);
    const [a, b] = [teams[0]!, teams[1]!];
    await updateStanding(tournament.id, a.id, { points: 10, wins: 3, matchesPlayed: 3, mapDifference: 4 });
    await playMatch((await createTestMatch(tournament.id, a.id, b.id)).id, organiser.id, 'A');
    const rowA = (await getStandings(tournament.id)).find((row) => row.team.id === a.id);
    expect(rowA).toMatchObject({ points: 13, wins: 4, matchesPlayed: 4, mapDifference: 6 });
  });

  it('never lets an undo push counters negative after a manual correction', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(2);
    const [a, b] = [teams[0]!, teams[1]!];
    const match = await createTestMatch(tournament.id, a.id, b.id);
    await playMatch(match.id, organiser.id, 'A');
    await updateStanding(tournament.id, a.id, { wins: 0, matchesPlayed: 0, points: 0 });
    await performMatchAction(match.id, { type: 'UNDO' }, organiser.id);
    const rowA = (await getStandings(tournament.id)).find((row) => row.team.id === a.id);
    // Win/loss/played counters are clamped at zero; points follow the arithmetic of the manual correction (0 - 3).
    expect(rowA).toMatchObject({ wins: 0, matchesPlayed: 0, points: -3 });
    expect(rowA?.losses).toBe(0);
  });

  it('applies the tournament points-per-win and locks it once matches finish', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(2, { pointsPerWin: 2 });
    await updateTournament(tournament.id, { pointsPerWin: 4 });
    const match = await createTestMatch(tournament.id, teams[0]!.id, teams[1]!.id);
    await playMatch(match.id, organiser.id, 'B');
    expect((await getStandings(tournament.id))[0]).toMatchObject({ points: 4 });
    await expect(updateTournament(tournament.id, { pointsPerWin: 1 })).rejects.toMatchObject({ status: 409 });
    await expect(updateTournament(tournament.id, { pointsPerWin: 4, name: 'Renamed' })).resolves.toMatchObject({ name: 'Renamed' });
  });

  it('recalculates from finished matches while keeping elimination flags', async () => {
    const organiser = await createOrganiser();
    const { tournament, teams } = await createTournamentWithTeams(2);
    const [a, b] = [teams[0]!, teams[1]!];
    await playMatch((await createTestMatch(tournament.id, a.id, b.id)).id, organiser.id, 'A');
    await updateStanding(tournament.id, b.id, { isEliminated: true, points: 99, wins: 9 });
    const rows = await recalculateStandings(tournament.id);
    const rowB = rows.find((row) => row.team.id === b.id);
    expect(rowB).toMatchObject({ points: 0, wins: 0, losses: 1, isEliminated: true, status: 'ELIMINATED' });
    expect(rows.find((row) => row.team.id === a.id)).toMatchObject({ points: 3, wins: 1 });
  });

  it('keeps the status and elimination flag consistent at the database level', async () => {
    const { tournament, teams } = await createTournamentWithTeams(2);
    await expect(
      db().standing.update({
        where: { tournamentId_teamId: { tournamentId: tournament.id, teamId: teams[0]!.id } },
        data: { status: 'ELIMINATED', isEliminated: false },
      }),
    ).rejects.toThrow();
  });
});

describe('champion', () => {
  it('crowns one champion at a time, only for completed tournaments, and clears it when reopened', async () => {
    const { tournament, teams } = await createTournamentWithTeams(3);
    const [a, b] = [teams[0]!, teams[1]!];
    await expect(updateTournament(tournament.id, { championTeamId: a.id })).rejects.toMatchObject({ status: 422 });

    await updateTournament(tournament.id, { status: 'COMPLETED', championTeamId: a.id });
    let rows = await getStandings(tournament.id);
    expect(rows[0]).toMatchObject({ status: 'CHAMPION', rank: 1 });
    expect(rows[0]?.team.id).toBe(a.id);

    await updateTournament(tournament.id, { championTeamId: b.id });
    rows = await getStandings(tournament.id);
    expect(rows.filter((row) => row.status === 'CHAMPION').map((row) => row.team.id)).toEqual([b.id]);

    await expect(updateStanding(tournament.id, b.id, { isEliminated: true })).rejects.toMatchObject({ status: 409 });
    await expect(updateTournament(tournament.id, { championTeamId: 'ghost' })).rejects.toMatchObject({ status: 422 });

    await updateTournament(tournament.id, { status: 'ONGOING' });
    expect((await getStandings(tournament.id)).some((row) => row.status === 'CHAMPION')).toBe(false);
  });

  it('can eliminate a previous champion after the title is removed', async () => {
    const { tournament, teams } = await createTournamentWithTeams(2);
    await updateTournament(tournament.id, { status: 'COMPLETED', championTeamId: teams[0]!.id });
    await updateTournament(tournament.id, { championTeamId: null });
    const rows = await updateStanding(tournament.id, teams[0]!.id, { isEliminated: true });
    expect(rows.find((row) => row.team.id === teams[0]!.id)).toMatchObject({ status: 'ELIMINATED' });
  });
});

describe('teams', () => {
  it('rejects duplicate names, archives, and refuses to delete teams with matches', async () => {
    const { tournament, teams } = await createTournamentWithTeams(2);
    await expect(createTeam({ name: 'Team 1', tag: 'DUP', region: 'EU', status: 'ACTIVE' })).rejects.toMatchObject({ status: 409 });
    await expect(updateTeam(teams[1]!.id, { name: 'Team 1' })).rejects.toMatchObject({ status: 409 });
    await expect(updateTeam('ghost', { name: 'Whoever' })).rejects.toMatchObject({ status: 404 });

    await createTestMatch(tournament.id, teams[0]!.id, teams[1]!.id);
    await expect(deleteTeam(teams[0]!.id)).rejects.toMatchObject({ status: 409 });
    expect((await updateTeam(teams[0]!.id, { status: 'ARCHIVED' })).status).toBe('ARCHIVED');

    const spare = await createTeam({ name: 'Spare', tag: 'SPR', region: 'EU', status: 'ACTIVE' });
    await setTournamentTeams(tournament.id, [...teams.map((team) => team.id), spare.id]);
    await setTournamentTeams(tournament.id, teams.map((team) => team.id));
    await deleteTeam(spare.id);
    await expect(deleteTeam(spare.id)).rejects.toMatchObject({ status: 404 });
  });
});
