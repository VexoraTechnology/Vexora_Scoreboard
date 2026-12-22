import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { parseRosterCsv } from '@/lib/roster-csv';
import { importParticipants } from '@/lib/services/participants';
import { createTournament } from '@/lib/services/tournaments';
import { createBattleTournament } from '../helpers/test-db';

const csv = (names: string[]): string => `team_name,tag,region,player_1,role_1,player_2,role_2,player_3,role_3,player_4,role_4\n${names.map((name, index) => `"${name}",T${index},Odisha,A${index},IGL,B${index},Rusher,C${index},,D${index},Sniper`).join('\n')}\n`;

describe('roster import', () => {
  it('creates squads with their players, skips names already on the roster and keeps sort order', async () => {
    const { tournament } = await createBattleTournament('SQUAD', 2);
    const result = await importParticipants(tournament.id, parseRosterCsv(csv(['SQUAD 01', 'Fresh One', 'fresh one', 'Fresh Two'])).rows);
    expect(result).toEqual({ added: 2, skipped: ['SQUAD 01', 'fresh one'] });
    const rows = await db().participant.findMany({ where: { tournamentId: tournament.id }, include: { members: { orderBy: { sortOrder: 'asc' } } }, orderBy: { sortOrder: 'asc' } });
    expect(rows.map((row) => row.name)).toEqual(['SQUAD 01', 'SQUAD 02', 'Fresh One', 'Fresh Two']);
    expect(rows[2]?.members.map((member) => [member.playerName, member.role])).toEqual([['A1', 'IGL'], ['B1', 'Rusher'], ['C1', null], ['D1', 'Sniper']]);
  });

  it('drops players for solo and duo limits, and refuses an import that would overflow the roster', async () => {
    const solo = await createBattleTournament('SOLO', 49);
    expect(await importParticipants(solo.tournament.id, parseRosterCsv(csv(['Solo Fifty'])).rows)).toMatchObject({ added: 1 });
    expect((await db().participantMember.count({ where: { participant: { tournamentId: solo.tournament.id } } }))).toBe(0);
    await expect(importParticipants(solo.tournament.id, parseRosterCsv(csv(['One More'])).rows)).rejects.toMatchObject({ status: 409 });
    const duo = await createBattleTournament('DUO', 1);
    await importParticipants(duo.tournament.id, parseRosterCsv(csv(['Imported Duo'])).rows);
    expect(await db().participantMember.count({ where: { participant: { tournamentId: duo.tournament.id, name: 'Imported Duo' } } })).toBe(2);
  });

  it('rejects head-to-head tournaments', async () => {
    const versus = await createTournament({ name: 'Versus Import', game: 'Valorant', format: 'GROUP_STAGE', startDate: '2026-12-01', endDate: '2026-12-02', status: 'UPCOMING', pointsPerWin: 3 });
    await expect(importParticipants(versus.id, parseRosterCsv(csv(['A Team'])).rows)).rejects.toMatchObject({ status: 422 });
  });
});
