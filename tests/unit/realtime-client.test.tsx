// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../helpers/fake-socket';
import { matchState, standingRow, summary } from '../helpers/fixtures';

const holder = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('socket.io-client', () => ({ io: () => holder.current }));

let socket: FakeSocket;

async function load() {
  vi.resetModules();
  return import('@/lib/client/realtime-client');
}

beforeEach(() => {
  socket = new FakeSocket();
  holder.current = socket;
});
afterEach(cleanup);

describe('useMatchRealtime', () => {
  it('joins the match room and applies the snapshot returned by the server', async () => {
    const { useMatchRealtime } = await load();
    socket.connected = true;
    const { result } = renderHook(() => useMatchRealtime(matchState({ version: 3 })));

    expect(socket.emitted.some((call) => call.event === 'match:join' && call.args[0] === 'm1')).toBe(true);
    act(() => socket.ack('match:join', { ok: true, data: matchState({ version: 5, seriesScoreA: 2 }) }));
    expect(result.current.state).toMatchObject({ version: 5, seriesScoreA: 2 });
  });

  it('applies newer pushed updates and ignores stale or foreign ones', async () => {
    const { useMatchRealtime } = await load();
    const { result } = renderHook(() => useMatchRealtime(matchState({ version: 3 })));

    act(() => socket.trigger('match:state', matchState({ version: 4, seriesScoreB: 1 })));
    expect(result.current.state.version).toBe(4);
    act(() => socket.trigger('match:state', matchState({ version: 2, seriesScoreB: 0 })));
    expect(result.current.state.version).toBe(4);
    act(() => socket.trigger('match:state', matchState({ id: 'other', version: 99 })));
    expect(result.current.state.version).toBe(4);
  });

  it('re-joins and resyncs every time the connection comes back', async () => {
    const { useMatchRealtime } = await load();
    const { result } = renderHook(() => useMatchRealtime(matchState({ version: 1 })));

    act(() => {
      socket.connected = true;
      socket.trigger('connect');
    });
    act(() => socket.ack('match:join', { ok: true, data: matchState({ version: 6 }) }));
    expect(result.current.state.version).toBe(6);

    act(() => {
      socket.connected = false;
      socket.trigger('disconnect');
      socket.connected = true;
      socket.trigger('connect');
    });
    expect(socket.emitted.filter((call) => call.event === 'match:join')).toHaveLength(2);
    act(() => socket.ack('match:join', { ok: true, data: matchState({ version: 9, seriesScoreA: 2 }) }));
    expect(result.current.state).toMatchObject({ version: 9, seriesScoreA: 2 });
  });

  it('flags a removed match, accepts local state and leaves the room on unmount', async () => {
    const { useMatchRealtime } = await load();
    const { result, unmount } = renderHook(() => useMatchRealtime(matchState({ version: 1 })));
    act(() => socket.trigger('match:removed', { matchId: 'm1' }));
    expect(result.current.removed).toBe(true);
    act(() => result.current.applyState(matchState({ version: 2 })));
    expect(result.current.state.version).toBe(2);
    unmount();
    expect(socket.emitted.some((call) => call.event === 'match:leave' && call.args[0] === 'm1')).toBe(true);
    expect(socket.listenerCount('match:state')).toBe(0);
  });
});

describe('useFeed', () => {
  it('merges live summaries by version and drops removed matches', async () => {
    const { useFeed } = await load();
    const { result } = renderHook(() => useFeed({ scope: { type: 'live' }, initialMatches: [summary({ id: 'a', version: 2 })] }));

    act(() => socket.trigger('feed:match', summary({ id: 'a', version: 3, seriesScoreA: 2 })));
    act(() => socket.trigger('feed:match', summary({ id: 'a', version: 1, seriesScoreA: 0 })));
    act(() => socket.trigger('feed:match', summary({ id: 'b', version: 1 })));
    expect(result.current.matches.find((match) => match.id === 'a')).toMatchObject({ version: 3, seriesScoreA: 2 });
    expect(result.current.matches).toHaveLength(2);

    act(() => socket.trigger('match:removed', { matchId: 'b' }));
    expect(result.current.matches.map((match) => match.id)).toEqual(['a']);
  });

  it('replaces the list from the join snapshot but never regresses a newer local version', async () => {
    const { useFeed } = await load();
    socket.connected = true;
    const { result } = renderHook(() =>
      useFeed({ scope: { type: 'live' }, initialMatches: [summary({ id: 'a', version: 5 }), summary({ id: 'stale', version: 1 })] }),
    );
    act(() =>
      socket.ack('feed:join', { ok: true, data: { matches: [summary({ id: 'a', version: 4 }), summary({ id: 'c', version: 1 })], standings: null } }),
    );
    expect(result.current.matches.map((match) => [match.id, match.version]).sort()).toEqual([
      ['a', 5],
      ['c', 1],
    ]);
  });

  it('keeps existing matches when the snapshot is merged (schedule mode)', async () => {
    const { useFeed } = await load();
    socket.connected = true;
    const { result } = renderHook(() => useFeed({ scope: { type: 'live' }, initialMatches: [summary({ id: 'a' })], replace: false }));
    act(() => socket.ack('feed:join', { ok: true, data: { matches: [summary({ id: 'b' })], standings: null } }));
    expect(result.current.matches.map((match) => match.id).sort()).toEqual(['a', 'b']);
  });

  it('follows standings only for its own tournament', async () => {
    const { useFeed } = await load();
    const initial = [standingRow({ name: 'Nova Strike' })];
    const { result } = renderHook(() => useFeed({ scope: { type: 'tournament', tournamentId: 'tr1' }, initialMatches: [], initialStandings: initial }));

    act(() => socket.trigger('standings:state', { tournamentId: 'other', rows: [] }));
    expect(result.current.standings).toHaveLength(1);
    act(() => socket.trigger('standings:state', { tournamentId: 'tr1', rows: [standingRow({ name: 'A' }), standingRow({ name: 'B', status: 'ELIMINATED', isEliminated: true })] }));
    expect(result.current.standings?.map((row) => row.status)).toEqual(['ACTIVE', 'ELIMINATED']);
    expect(socket.emitted.some((call) => call.event === 'feed:join')).toBe(false);
  });
});

describe('ConnectionBadge', () => {
  it('reflects connecting, connected and reconnecting states', async () => {
    const { getSocket } = await load();
    const { ConnectionBadge } = await import('@/components/ui/connection-badge');
    getSocket();
    render(<ConnectionBadge />);
    expect(screen.getByRole('status').textContent).toContain('Connecting');

    act(() => socket.trigger('connect'));
    expect(screen.getByRole('status').textContent).toContain('Live updates on');

    act(() => socket.trigger('disconnect'));
    expect(screen.getByRole('status').textContent).toContain('Reconnecting');

    act(() => socket.trigger('connect'));
    expect(screen.getByRole('status').textContent).toContain('Live updates on');
  });
});
