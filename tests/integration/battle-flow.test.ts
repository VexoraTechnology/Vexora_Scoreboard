import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import type { BattleActionInput } from '@/lib/validation/schemas';
import { createBattleMatch, deleteBattleMatch, listBattleAudit, listMemberStats, performBattleAction, updateMemberStats } from '@/lib/services/battle';
import { getBattleStandings, getBattleState } from '@/lib/services/battle-queries';
import { getLiveMatchState } from '@/lib/services/match-queries';
import { bulkCreateParticipants, createParticipant, deleteParticipant, getScoringRules, replaceScoringRules, updateParticipant } from '@/lib/services/participants';
import { createTournament } from '@/lib/services/tournaments';
import { createBattleTournament, createOrganiser, createTestBattleMatch } from '../helpers/test-db';

async function arrange(mode: 'SQUAD' | 'DUO' | 'SOLO' = 'SQUAD', count = 12) {
  const organiser = await createOrganiser();
  const { tournament, participants } = await createBattleTournament(mode, count);
  const match = await createTestBattleMatch(tournament.id);
  const act = (action: BattleActionInput) => performBattleAction(match.id, action, organiser.id);
  const entryOf = async (index: number) => (await db().battleEntry.findFirstOrThrow({ where: { matchId: match.id, participantId: participants[index]!.id } })).id;
  return { organiser, tournament, participants, match, act, entryOf };
}

describe('battle tournaments and rosters', () => {
  it('creates a squad tournament with the default table and enforces the 12 x 4 shape', async () => {
    const { tournament, participants } = await arrange('SQUAD', 12);
    expect(participants.every((participant) => participant.members.length === 4 && participant.type === 'SQUAD')).toBe(true);
    expect((await getScoringRules(tournament.id)).slice(0, 6).map((rule) => rule.placementPoints)).toEqual([10, 6, 5, 4, 3, 2]);
    await expect(createParticipant(tournament.id, { name: 'One too many' })).rejects.toMatchObject({ status: 409 });
    await expect(updateParticipant(tournament.id, participants[0]!.id, { members: Array.from({ length: 5 }, (_, i) => ({ playerName: `X${i}` })) })).rejects.toMatchObject({ status: 422 });
  });
  it('supports 24 duos of 2 and 50 solo players (bulk entry)', async () => {
    const duo = await arrange('DUO', 24);
    expect(duo.participants).toHaveLength(24);
    await expect(createParticipant(duo.tournament.id, { name: 'X', members: [{ playerName: 'a' }, { playerName: 'b' }, { playerName: 'c' }] })).rejects.toMatchObject({ status: 422 });
    const solo = await createTournament({ name: 'Solo Cup', game: 'Free Fire', format: 'BATTLE_ROYALE', startDate: '2026-12-01', endDate: '2026-12-02', status: 'UPCOMING', pointsPerWin: 3, mode: 'SOLO' });
    expect(await bulkCreateParticipants(solo.id, Array.from({ length: 50 }, (_, i) => `Player ${i + 1}`))).toBe(50);
    expect(await getScoringRules(solo.id)).toHaveLength(50);
    await expect(bulkCreateParticipants(solo.id, ['Overflow'])).rejects.toMatchObject({ status: 409 });
    await expect(createParticipant(solo.id, { name: 'With team', members: [{ playerName: 'x' }] })).rejects.toMatchObject({ status: 422 });
  });
  it('rejects participants in head-to-head tournaments, duplicate names and invalid mode/format pairs', async () => {
    const versus = await createTournament({ name: 'Versus Cup', game: 'Valorant', format: 'GROUP_STAGE', startDate: '2026-12-01', endDate: '2026-12-02', status: 'UPCOMING', pointsPerWin: 3 });
    expect(versus.mode).toBe('VERSUS');
    await expect(createParticipant(versus.id, { name: 'Nope' })).rejects.toMatchObject({ status: 422 });
    await expect(createTournament({ name: 'Bad', game: 'X', format: 'GROUP_STAGE', startDate: '2026-12-01', endDate: '2026-12-02', status: 'UPCOMING', pointsPerWin: 3, mode: 'SQUAD' })).rejects.toMatchObject({ status: 422 });
    const { tournament } = await arrange('SQUAD', 3);
    await expect(createParticipant(tournament.id, { name: 'SQUAD 01' })).rejects.toMatchObject({ status: 409 });
  });
  it('allows scoring edits only before the first match starts', async () => {
    const { tournament, act } = await arrange('SQUAD', 4);
    const rules = (await getScoringRules(tournament.id)).map((rule) => (rule.placement === 1 ? { ...rule, placementPoints: 15 } : rule));
    expect((await replaceScoringRules(tournament.id, { rules }))[0]?.placementPoints).toBe(15);
    await expect(replaceScoringRules(tournament.id, { rules: [{ placement: 1, placementPoints: 1, eliminationPoints: 1, bonusPoints: 0 }, { placement: 3, placementPoints: 1, eliminationPoints: 1, bonusPoints: 0 }] })).rejects.toMatchObject({ status: 422 });
    await act({ type: 'START' });
    await expect(replaceScoringRules(tournament.id, { rules })).rejects.toMatchObject({ status: 409 });
  });
});

describe('live battle scoring', () => {
  it('runs a match: kills, eliminations, automatic placements, points and re-ranking', async () => {
    const { act, entryOf, match } = await arrange('SQUAD', 4);
    const [a, b, c, d] = [await entryOf(0), await entryOf(1), await entryOf(2), await entryOf(3)];
    let result = await act({ type: 'START' });
    expect(result.state).toMatchObject({ status: 'LIVE', participantCount: 4, aliveCount: 4, kind: 'BATTLE' });
    await act({ type: 'ADD_KILL', entryId: a, amount: 3 });
    await act({ type: 'ADD_KILL', entryId: b });
    result = await act({ type: 'ELIMINATE', entryId: d });
    expect(result.state.rows.map((row) => row.name)).toEqual(['SQUAD 01', 'SQUAD 02', 'SQUAD 03', 'SQUAD 04']);
    expect(result.state.rows.at(-1)).toMatchObject({ status: 'ELIMINATED', placement: 4, totalPoints: 4 });
    expect(result.state.change).toMatchObject({ participantType: 'SQUAD', status: 'ELIMINATED', placement: 4, rank: 4 });
    result = await act({ type: 'ELIMINATE', entryId: a });
    expect(result.state.rows.map((row) => row.status)).toEqual(['ALIVE', 'ALIVE', 'ELIMINATED', 'ELIMINATED']);
    expect(result.state.rows.find((row) => row.entryId === a)).toMatchObject({ placement: 3, placementPoints: 5, killPoints: 3, totalPoints: 8, rank: 3 });
    result = await act({ type: 'ELIMINATE', entryId: c });
    expect(result.state.rows[0]).toMatchObject({ entryId: b, status: 'WINNER', placement: 1, totalPoints: 11 });
    result = await act({ type: 'FINISH' });
    expect(result.state.rows.map((row) => [row.name, row.totalPoints])).toEqual([['SQUAD 02', 11], ['SQUAD 01', 8], ['SQUAD 03', 6], ['SQUAD 04', 4]]);
    expect((await db().battleEntry.findMany({ where: { matchId: match.id } })).every((entry) => entry.finalPlacement !== null)).toBe(true);
    await expect(act({ type: 'ADD_KILL', entryId: a })).rejects.toMatchObject({ status: 409 });
  });
  it('tracks rank movement and logs old/new values with points change', async () => {
    const { act, entryOf, match } = await arrange('DUO', 3);
    const [a, b] = [await entryOf(0), await entryOf(1)];
    await act({ type: 'START' });
    await act({ type: 'ADD_KILL', entryId: a });
    const moved = await act({ type: 'ADD_KILL', entryId: b, amount: 2 });
    expect(moved.state.rows.find((row) => row.entryId === b)).toMatchObject({ rank: 1, previousRank: 2, movement: 1 });
    expect(moved.state.rows.find((row) => row.entryId === a)).toMatchObject({ rank: 2, previousRank: 1, movement: -1 });
    expect((await listBattleAudit(match.id))[0]).toMatchObject({ action: 'ADD_KILL', oldValue: 0, newValue: 2, pointsChange: 2 });
    expect(moved.state.timeline[0]).toMatchObject({ action: 'ADD_KILL', rankFrom: 2, rankTo: 1 });
  });
  it('serialises concurrent updates so no kill is lost', async () => {
    const { act, entryOf, match } = await arrange('SOLO', 6);
    const target = await entryOf(0);
    await act({ type: 'START' });
    await Promise.all(Array.from({ length: 20 }, () => act({ type: 'ADD_KILL', entryId: target })));
    expect((await getBattleState(match.id))!.rows[0]).toMatchObject({ kills: 20, totalPoints: 20 });
    const events = (await listBattleAudit(match.id, 100)).filter((event) => event.action === 'ADD_KILL').sort((x, y) => x.id - y.id);
    expect(events.map((event) => event.newValue)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
  it('undoes eliminations, disqualification, finishing and starting step by step', async () => {
    const { act, entryOf, match } = await arrange('SQUAD', 3);
    const [a, b] = [await entryOf(0), await entryOf(1)];
    await act({ type: 'START' });
    await act({ type: 'ELIMINATE', entryId: a });
    await act({ type: 'DISQUALIFY', entryId: b });
    let result = await act({ type: 'UNDO' });
    expect(result.state.rows.find((row) => row.entryId === b)?.status).not.toBe('DISQUALIFIED');
    result = await act({ type: 'UNDO' });
    expect(result.state.rows.find((row) => row.entryId === a)).toMatchObject({ status: 'ALIVE', placement: null });
    await act({ type: 'ELIMINATE', entryId: a });
    await act({ type: 'FINISH' });
    expect((await act({ type: 'UNDO' })).state.status).toBe('LIVE');
    expect((await listBattleAudit(match.id)).filter((event) => event.undoneAt !== null).length).toBeGreaterThanOrEqual(3);
    await act({ type: 'UNDO' });
    expect((await act({ type: 'UNDO' })).state.status).toBe('UPCOMING');
    await expect(act({ type: 'UNDO' })).rejects.toMatchObject({ status: 409 });
  });
  it('disqualified participants score nothing and sit last; invalid actions fail with clear errors', async () => {
    const { act, entryOf } = await arrange('SQUAD', 3);
    const [a, b] = [await entryOf(0), await entryOf(1)];
    await expect(act({ type: 'ADD_KILL', entryId: a })).rejects.toMatchObject({ status: 409 });
    await act({ type: 'START' });
    await act({ type: 'ADD_KILL', entryId: a, amount: 5 });
    expect((await act({ type: 'DISQUALIFY', entryId: a })).state.rows.at(-1)).toMatchObject({ entryId: a, status: 'DISQUALIFIED', totalPoints: 0, placement: null });
    await expect(act({ type: 'ADD_KILL', entryId: a })).rejects.toMatchObject({ status: 409 });
    await act({ type: 'ELIMINATE', entryId: b });
    await expect(act({ type: 'ELIMINATE', entryId: await entryOf(2) })).rejects.toMatchObject({ status: 409 });
    await expect(performBattleAction('missing', { type: 'START' }, (await db().user.findFirstOrThrow()).id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('tournament leaderboard and housekeeping', () => {
  it('aggregates matches, supports tournament-level disqualification and exposes the generic lookup', async () => {
    const { tournament, participants, act, entryOf, organiser } = await arrange('SQUAD', 3);
    await act({ type: 'START' });
    await act({ type: 'ADD_KILL', entryId: await entryOf(0), amount: 4 });
    await act({ type: 'ELIMINATE', entryId: await entryOf(1) });
    await act({ type: 'ELIMINATE', entryId: await entryOf(2) });
    await act({ type: 'FINISH' });
    const second = await createBattleMatch({ tournamentId: tournament.id, scheduledAt: '2026-12-03T15:00:00.000Z' });
    expect(second.matchNumber).toBe(2);
    await performBattleAction(second.id, { type: 'START' }, organiser.id);
    const board = (await getBattleStandings(tournament.id))!;
    expect(board.liveMatchId).toBe(second.id);
    expect(board.rows[0]).toMatchObject({ name: 'SQUAD 01', totalPoints: 14, matchesPlayed: 2, kills: 4, wins: 1 });
    await updateParticipant(tournament.id, participants[2]!.id, { status: 'DISQUALIFIED' });
    expect((await getBattleStandings(tournament.id))!.rows.at(-1)).toMatchObject({ name: 'SQUAD 03', status: 'DISQUALIFIED' });
    expect((await getLiveMatchState(second.id))?.kind).toBe('BATTLE');
  });
  it('protects played participants, deletes only idle matches and records member stats', async () => {
    const { tournament, participants, match, act } = await arrange('SQUAD', 3);
    const member = participants[0]!.members[0]!;
    await act({ type: 'START' });
    await expect(deleteParticipant(tournament.id, participants[0]!.id)).rejects.toMatchObject({ status: 409 });
    await expect(deleteBattleMatch(match.id)).rejects.toMatchObject({ status: 409 });
    await updateMemberStats(match.id, member.id, { kills: 3, damage: 1200, survivalSeconds: 800 });
    expect(await db().battleMemberStat.findFirstOrThrow({ where: { memberId: member.id } })).toMatchObject({ kills: 3, damage: 1200, survivalSeconds: 800 });
    const stats = await listMemberStats(match.id);
    expect(stats).toHaveLength(12);
    expect(stats.find((stat) => stat.memberId === member.id)).toMatchObject({ kills: 3, damage: 1200, survivalSeconds: 800, status: 'ACTIVE' });
    expect(stats.find((stat) => stat.memberId !== member.id)).toMatchObject({ kills: 0, damage: 0 });
    await act({ type: 'CANCEL' });
    await deleteBattleMatch(match.id);
    await deleteParticipant(tournament.id, participants[0]!.id);
    expect(await getBattleState(match.id)).toBeNull();
  });
  it('enters late roster additions when the match starts', async () => {
    const { tournament, act } = await arrange('SOLO', 3);
    await createParticipant(tournament.id, { name: 'Late Joiner' });
    const result = await act({ type: 'START' });
    expect(result.state.participantCount).toBe(4);
    expect(result.state.rows.some((row) => row.name === 'Late Joiner')).toBe(true);
  });
});
