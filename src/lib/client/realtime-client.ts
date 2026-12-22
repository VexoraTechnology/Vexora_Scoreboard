// Browser real-time client: one shared Socket.IO connection for the whole page, a tiny connection-status store,
// and React hooks that join rooms, apply updates by version and automatically resync after every reconnect.
'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@/lib/realtime/events';
import { applyBattlePatch, type BattlePatch } from '@/lib/realtime/patch';
import type { AnyMatchSummary, BattleStandingsPayload, LiveMatchState, PublicBattleState, StandingRowDTO } from '@/lib/types';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

let socket: AppSocket | null = null;
let status: ConnectionStatus = 'connecting';
const listeners = new Set<() => void>();

// Updates the shared connection status and notifies subscribers.
function setStatus(next: ConnectionStatus): void {
  if (status === next) return;
  status = next;
  listeners.forEach((listener) => listener());
}

// Lazily creates the single shared socket and wires the status events.
export function getSocket(): AppSocket {
  if (!socket) {
    socket = io({ path: '/socket.io', reconnectionDelayMax: 5000 });
    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('reconnecting'));
    socket.on('connect_error', () => setStatus('reconnecting'));
    socket.io.on('reconnect_attempt', () => setStatus('reconnecting'));
  }
  return socket;
}

const subscribeStatus = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Subscribes a component to the connection status.
export const useConnectionStatus = (): ConnectionStatus =>
  useSyncExternalStore(subscribeStatus, () => status, () => 'connecting');

const subscribeNothing = (): (() => void) => () => undefined;

// The shared socket on the client and null on the server, so pages stay fully server-rendered until hydration.
const useSocketReady = (): AppSocket | null => useSyncExternalStore(subscribeNothing, getSocket, () => null);

// Follows one match. `applyState` lets the admin panel feed in the response of its own action instantly.
// Battle scoreboards arrive as small patches after the first full state; a missed version triggers a quiet re-join for the full state.
export function useMatchRealtime<T extends LiveMatchState>(initial: T) {
  const [state, setState] = useState<T>(initial);
  const [removed, setRemoved] = useState(false);
  const latest = useRef<T>(initial);
  const socket = useSocketReady();
  const matchId = initial.id;

  // Every update goes through here, so an older message can never replace a newer state.
  const commit = useCallback((next: LiveMatchState): void => {
    if (next.kind !== latest.current.kind || next.version < latest.current.version) return;
    latest.current = next as T;
    setState(next as T);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const join = () =>
      socket.emit('match:join', matchId, (response) => {
        if (response.ok) commit(response.data);
      });
    const onState = (next: LiveMatchState) => {
      if (next.id === matchId) commit(next);
    };
    const onPatch = (patch: BattlePatch) => {
      if (patch.matchId !== matchId || latest.current.kind !== 'BATTLE') return;
      const result = applyBattlePatch(latest.current as PublicBattleState, patch);
      if (result === 'stale') return;
      if (result === 'gap') join();
      else commit(result);
    };
    const onRemoved = (payload: { matchId: string }) => {
      if (payload.matchId === matchId) setRemoved(true);
    };

    socket.on('connect', join);
    socket.on('match:state', onState);
    socket.on('match:patch', onPatch);
    socket.on('match:removed', onRemoved);
    if (socket.connected) join();
    return () => {
      socket.off('connect', join);
      socket.off('match:state', onState);
      socket.off('match:patch', onPatch);
      socket.off('match:removed', onRemoved);
      socket.emit('match:leave', matchId);
    };
  }, [socket, matchId, commit]);

  return { state, removed, applyState: commit, connection: useConnectionStatus() };
}

type Scope = { type: 'live' } | { type: 'tournament'; tournamentId: string };

// Merges match summaries without ever replacing a newer version with an older one.
function mergeByVersion(current: Map<string, AnyMatchSummary>, incoming: AnyMatchSummary[], replaceAll: boolean): Map<string, AnyMatchSummary> {
  const next = replaceAll ? new Map<string, AnyMatchSummary>() : new Map(current);
  for (const summary of incoming) {
    const existing = current.get(summary.id);
    next.set(summary.id, existing && existing.version > summary.version ? existing : summary);
  }
  return next;
}

// Follows a list of matches (home page, live page, schedule or one tournament) plus the tournament standings when scoped
// to one. With `replace` the join snapshot replaces the whole list (it is the complete set for that feed); without it the
// snapshot is merged, which suits long lists such as the schedule.
export function useFeed({
  scope,
  initialMatches,
  initialStandings = null,
  initialBattleStandings = null,
  replace = true,
}: {
  scope: Scope;
  initialMatches: AnyMatchSummary[];
  initialStandings?: StandingRowDTO[] | null;
  initialBattleStandings?: BattleStandingsPayload | null;
  replace?: boolean;
}) {
  const [matches, setMatches] = useState(() => new Map(initialMatches.map((match) => [match.id, match])));
  const [standings, setStandings] = useState(initialStandings);
  const [battleStandings, setBattleStandings] = useState(initialBattleStandings);
  const socket = useSocketReady();
  const tournamentId = scope.type === 'tournament' ? scope.tournamentId : null;

  useEffect(() => {
    if (!socket) return;
    const feedScope: Scope = tournamentId ? { type: 'tournament', tournamentId } : { type: 'live' };
    const join = () =>
      socket.emit('feed:join', feedScope, (response) => {
        if (!response.ok) return;
        setMatches((current) => mergeByVersion(current, response.data.matches, replace));
        if (response.data.standings) setStandings(response.data.standings.rows);
        if (response.data.battleStandings) setBattleStandings(response.data.battleStandings);
      });
    const onMatch = (summary: AnyMatchSummary) =>
      setMatches((current) => {
        const existing = current.get(summary.id);
        return existing && existing.version > summary.version ? current : new Map(current).set(summary.id, summary);
      });
    const onRemoved = ({ matchId }: { matchId: string }) =>
      setMatches((current) => {
        if (!current.has(matchId)) return current;
        const next = new Map(current);
        next.delete(matchId);
        return next;
      });
    const onStandings = (payload: { tournamentId: string; rows: StandingRowDTO[] }) => {
      if (payload.tournamentId === tournamentId) setStandings(payload.rows);
    };

    socket.on('connect', join);
    socket.on('feed:match', onMatch);
    socket.on('match:removed', onRemoved);
    const onBattleStandings = (payload: BattleStandingsPayload) => {
      if (payload.tournamentId === tournamentId) setBattleStandings(payload);
    };
    socket.on('standings:state', onStandings);
    socket.on('battle:standings', onBattleStandings);
    if (socket.connected) join();
    return () => {
      socket.off('connect', join);
      socket.off('feed:match', onMatch);
      socket.off('match:removed', onRemoved);
      socket.off('standings:state', onStandings);
      socket.off('battle:standings', onBattleStandings);
      socket.emit('feed:leave', feedScope);
    };
  }, [socket, tournamentId, replace]);

  return { matches: [...matches.values()], standings, battleStandings, connection: useConnectionStatus() };
}
