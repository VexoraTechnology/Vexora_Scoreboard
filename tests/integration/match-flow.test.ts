import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import type { MatchActionInput } from '@/lib/validation/schemas';
import { createMatch, deleteMatch, listAuditEvents, performMatchAction, updateMatch } from '@/lib/services/matches';
import { getMatchState } from '@/lib/services/match-queries';
import { getStandings } from '@/lib/services/standings';
import { createOrganiser, createTestMatch, createTournamentWithTeams } from '../helpers/test-db';

async function arrange() {
  const organiser = await createOrganiser();
  const { tournament, teams } = await createTournamentWithTeams(4);
  const [a, b] = [teams[0]!, teams[1]!];
  const match = await createTestMatch(tournament.id, a.id, b.id);
  const act = (action: MatchActionInput) => performMatchAction(match.id, action, organiser.id);
  return { organiser, tournament, teams, a, b, match, act };
}

describe('match creation', () => {
  it('creates one map per best-of slot with optional names', async () => {
    const { tournament, a, b } = await arrange();
    const match = await createTestMatch(tournament.id, a.id, b.id, { format: 'BO5', mapNames: ['Bind', null, 'Haven'] });
    expect(match.bestOf).toBe(5);
    expect(match.mapNames).toEqual(['Bind', null, 'Haven', null, null]);
    const state = await getMatchState(match.id);
    expect(state?.maps).toHaveLength(5);
    expect(state?.status).toBe('UPCOMING');
    expect(state?.winsNeeded).toBe(3);
  });

  it('rejects teams that are not registered in the tournament and unknown tournaments', async () => {
    const { tournament, a, teams } = await arrange();
    const outsider = await db().team.create({ data: { name: 'Outsider', tag: 'OUT', region: 'EU' } });
    await expect(createTestMatch(tournament.id, a.id, outsider.id)).rejects.toMatchObject({ status: 422 });
    await expect(createTestMatch('missing-tournament', a.id, teams[1]!.id)).rejects.toMatchObject({ status: 404 });
  });

  it('refuses a custom format with an even map count and too many map names', async () => {
    const { tournament, a, b } = await arrange();
    await expect(createTestMatch(tournament.id, a.id, b.id, { format: 'CUSTOM', bestOf: 4 })).rejects.toMatchObject({ status: 422 });
    await expect(createTestMatch(tournament.id, a.id, b.id, { format: 'BO1', mapNames: ['x', 'y'] })).rejects.toMatchObject({ status: 422 });
  });

  it('enforces distinct teams at the database level as a safety net', async () => {
    const { tournament, a } = await arrange();
    await expect(
      db().match.create({ data: { tournamentId: tournament.id, teamAId: a.id, teamBId: a.id, scheduledAt: new Date() } }),
    ).rejects.toThrow();
  });
});

describe('live scoring', () => {
  it('runs a full best-of-3, logs every change and updates the standings once', async () => {
    const { organiser, tournament, a, b, match, act } = await arrange();

    let result = await act({ type: 'START_MATCH' });
    expect(result.state.status).toBe('LIVE');
    expect(result.state.currentMapNumber).toBe(1);
    expect((await db().tournament.findUniqueOrThrow({ where: { id: tournament.id } })).status).toBe('ONGOING');

    for (let i = 0; i < 3; i += 1) await act({ type: 'SCORE_INCREMENT', side: 'A' });
    await act({ type: 'SCORE_INCREMENT', side: 'B' });
    await act({ type: 'SCORE_DECREMENT', side: 'A' });
    result = await act({ type: 'SCORE_SET', side: 'B', score: 5 });
    expect(result.state.maps[0]).toMatchObject({ scoreA: 2, scoreB: 5, status: 'LIVE' });

    result = await act({ type: 'END_MAP', winner: 'A' });
    expect(result.state).toMatchObject({ seriesScoreA: 1, seriesScoreB: 0, currentMapNumber: 2 });
    result = await act({ type: 'END_MAP', winner: 'A' });
    expect(result.state).toMatchObject({ seriesScoreA: 2, currentMapNumber: null });

    result = await act({ type: 'FINISH_MATCH' });
    expect(result.state).toMatchObject({ status: 'FINISHED', winner: 'A' });

    const standings = await getStandings(tournament.id);
    const rowA = standings.find((row) => row.team.id === a.id)!;
    const rowB = standings.find((row) => row.team.id === b.id)!;
    expect(rowA).toMatchObject({ rank: 1, matchesPlayed: 1, wins: 1, losses: 0, points: 3, mapDifference: 2 });
    expect(rowB).toMatchObject({ matchesPlayed: 1, wins: 0, losses: 1, points: 0, mapDifference: -2 });

    const audit = (await listAuditEvents(match.id)).sort((x, y) => x.id - y.id);
    expect(audit.map((event) => event.action)).toEqual([
      'START_MATCH',
      'SCORE_INCREMENT',
      'SCORE_INCREMENT',
      'SCORE_INCREMENT',
      'SCORE_INCREMENT',
      'SCORE_DECREMENT',
      'SCORE_SET',
      'END_MAP',
      'END_MAP',
      'FINISH_MATCH',
    ]);
    expect(audit.every((event) => event.createdBy === organiser.name)).toBe(true);
    expect(audit[6]).toMatchObject({ side: 'B', mapNumber: 1, oldScore: 1, newScore: 5 });
    expect(audit[7]).toMatchObject({ side: 'A', oldScore: 0, newScore: 1 });
  });

  it('rejects invalid transitions with a clear conflict', async () => {
    const { act } = await arrange();
    await expect(act({ type: 'SCORE_INCREMENT', side: 'A' })).rejects.toMatchObject({ status: 409 });
    await act({ type: 'START_MATCH' });
    await expect(act({ type: 'START_MATCH' })).rejects.toMatchObject({ status: 409 });
    await expect(act({ type: 'SCORE_DECREMENT', side: 'A' })).rejects.toMatchObject({ status: 409 });
    await act({ type: 'PAUSE_MATCH' });
    await expect(act({ type: 'SCORE_INCREMENT', side: 'A' })).rejects.toMatchObject({ status: 409 });
    await expect(act({ type: 'FINISH_MATCH' })).rejects.toMatchObject({ status: 422 });
  });

  it('returns 404 for an unknown match', async () => {
    const organiser = await createOrganiser();
    await expect(performMatchAction('nope', { type: 'START_MATCH' }, organiser.id)).rejects.toMatchObject({ status: 404 });
  });

  it('serialises concurrent updates so no click is lost and every old/new pair is exact', async () => {
    const { match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await Promise.all(Array.from({ length: 25 }, () => act({ type: 'SCORE_INCREMENT', side: 'A' })));
    await Promise.all(Array.from({ length: 10 }, () => act({ type: 'SCORE_INCREMENT', side: 'B' })));

    const state = await getMatchState(match.id);
    expect(state?.maps[0]).toMatchObject({ scoreA: 25, scoreB: 10 });
    const events = (await listAuditEvents(match.id, 200)).filter((event) => event.action === 'SCORE_INCREMENT' && event.side === 'A');
    const ordered = events.sort((x, y) => x.id - y.id);
    expect(ordered.map((event) => event.oldScore)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(ordered.map((event) => event.newScore)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(state?.version).toBe(1 + 25 + 10);
  });

  it('voids an unfinished map when the match is finished early', async () => {
    const { tournament, a, b, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await act({ type: 'END_MAP', winner: 'B' });
    await act({ type: 'SCORE_SET', side: 'A', score: 9 });
    const result = await act({ type: 'FINISH_MATCH' });
    expect(result.state).toMatchObject({ status: 'FINISHED', winner: 'B', currentMapNumber: null });
    expect(result.state.maps[1]).toMatchObject({ status: 'PENDING', scoreA: 9 });
    const rows = await getStandings(tournament.id);
    expect(rows.find((row) => row.team.id === b.id)).toMatchObject({ wins: 1, mapDifference: 1 });
    expect(rows.find((row) => row.team.id === a.id)).toMatchObject({ losses: 1, mapDifference: -1 });
  });

  it('selects maps and keeps partial scores', async () => {
    const { act } = await arrange();
    await act({ type: 'START_MATCH' });
    await act({ type: 'SCORE_INCREMENT', side: 'A' });
    const result = await act({ type: 'SELECT_MAP', mapNumber: 3 });
    expect(result.state.currentMapNumber).toBe(3);
    expect(result.state.maps[0]).toMatchObject({ status: 'PENDING', scoreA: 1 });
  });
});

describe('undo', () => {
  it('reverses actions one at a time, including a finish and its standings impact', async () => {
    const { tournament, a, match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await act({ type: 'SCORE_INCREMENT', side: 'A' });
    await act({ type: 'END_MAP', winner: 'A' });
    await act({ type: 'END_MAP', winner: 'A' });
    await act({ type: 'FINISH_MATCH' });
    expect((await getStandings(tournament.id)).find((row) => row.team.id === a.id)?.points).toBe(3);

    let result = await act({ type: 'UNDO' });
    expect(result.state).toMatchObject({ status: 'LIVE', winner: null });
    const afterUndo = await getStandings(tournament.id);
    expect(afterUndo.every((row) => row.matchesPlayed === 0 && row.points === 0 && row.mapDifference === 0)).toBe(true);

    result = await act({ type: 'UNDO' });
    expect(result.state).toMatchObject({ seriesScoreA: 1, currentMapNumber: 2 });
    expect(result.state.maps[1]).toMatchObject({ status: 'LIVE', winner: null });

    result = await act({ type: 'UNDO' });
    expect(result.state).toMatchObject({ seriesScoreA: 0, currentMapNumber: 1 });
    result = await act({ type: 'UNDO' });
    expect(result.state.maps[0]).toMatchObject({ scoreA: 0 });
    result = await act({ type: 'UNDO' });
    expect(result.state.status).toBe('UPCOMING');
    await expect(act({ type: 'UNDO' })).rejects.toMatchObject({ status: 409 });

    const audit = await listAuditEvents(match.id);
    expect(audit.filter((event) => event.action === 'UNDO')).toHaveLength(5);
    expect(audit.filter((event) => event.action !== 'UNDO').every((event) => event.undoneAt !== null)).toBe(true);
  });

  it('hides undone events and undo markers from the public timeline', async () => {
    const { match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await act({ type: 'SCORE_INCREMENT', side: 'A' });
    await act({ type: 'SCORE_INCREMENT', side: 'B' });
    await act({ type: 'UNDO' });
    const state = await getMatchState(match.id);
    expect(state?.timeline.map((event) => event.action)).toEqual(['SCORE_INCREMENT', 'START_MATCH']);
    expect(state?.timeline[0]?.side).toBe('A');
    expect(state?.maps[0]).toMatchObject({ scoreA: 1, scoreB: 0 });
  });

  it('records the reversal values on the undo event and lets new actions follow an undo', async () => {
    const { match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await act({ type: 'SCORE_INCREMENT', side: 'A' });
    await act({ type: 'UNDO' });
    await act({ type: 'SCORE_INCREMENT', side: 'B' });
    const audit = (await listAuditEvents(match.id)).sort((x, y) => x.id - y.id);
    expect(audit[2]).toMatchObject({ action: 'UNDO', oldScore: 1, newScore: 0 });
    expect((await getMatchState(match.id))?.maps[0]).toMatchObject({ scoreA: 0, scoreB: 1 });
  });

  it('can undo a cancellation', async () => {
    const { act } = await arrange();
    const cancelled = await act({ type: 'CANCEL_MATCH' });
    expect(cancelled.state.status).toBe('CANCELLED');
    expect((await act({ type: 'UNDO' })).state.status).toBe('UPCOMING');
  });
});

describe('editing and deleting matches', () => {
  it('edits schedule, stream and map names while live but locks teams and format', async () => {
    const { teams, match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    const updated = await updateMatch(match.id, {
      stage: 'Semifinal',
      streamUrl: 'https://www.twitch.tv/vexora',
      mapNames: ['Ascent', 'Lotus'],
      scheduledAt: '2026-12-03T10:00:00.000Z',
    });
    expect(updated).toMatchObject({ stage: 'Semifinal', streamUrl: 'https://www.twitch.tv/vexora' });
    expect(updated.mapNames).toEqual(['Ascent', 'Lotus', null]);
    expect(updated.version).toBeGreaterThan(match.version);
    await expect(updateMatch(match.id, { teamBId: teams[2]!.id })).rejects.toMatchObject({ status: 409 });
    await expect(updateMatch(match.id, { format: 'BO5' })).rejects.toMatchObject({ status: 409 });
  });

  it('rebuilds maps when the format changes before kick-off and can clear the stream', async () => {
    const { match } = await arrange();
    const withStream = await updateMatch(match.id, { streamUrl: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(withStream.streamUrl).toBeTruthy();
    const bo5 = await updateMatch(match.id, { format: 'BO5', mapNames: ['One'] });
    expect(bo5.bestOf).toBe(5);
    expect(bo5.mapNames).toEqual(['One', null, null, null, null]);
    expect((await db().matchMap.count({ where: { matchId: match.id } }))).toBe(5);
    await expect(updateMatch(match.id, { bestOf: 7 })).rejects.toMatchObject({ status: 422 });
    const custom = await updateMatch(match.id, { format: 'CUSTOM', bestOf: 7 });
    expect(custom.bestOf).toBe(7);
  });

  it('only deletes upcoming or cancelled matches', async () => {
    const { tournament, a, b, match, act } = await arrange();
    await act({ type: 'START_MATCH' });
    await expect(deleteMatch(match.id)).rejects.toMatchObject({ status: 409 });
    await act({ type: 'CANCEL_MATCH' });
    await deleteMatch(match.id);
    expect(await getMatchState(match.id)).toBeNull();
    const another = await createMatch({ tournamentId: tournament.id, teamAId: a.id, teamBId: b.id, stage: 'x', format: 'BO1', scheduledAt: '2026-12-05T10:00:00.000Z' });
    await deleteMatch(another.id);
    await expect(deleteMatch(another.id)).rejects.toMatchObject({ status: 404 });
  });
});
