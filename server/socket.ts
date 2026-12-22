// Socket.IO server for live updates. Viewers can only join read-only rooms; every state change is published by the
// authenticated admin API through the broadcaster, never accepted from a socket. When REDIS_URL is set the Redis
// adapter fans messages out to every app instance so horizontal scaling keeps working.
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { getEnv } from '@/lib/env';
import { allowedOrigins, isOriginAllowed } from '@/lib/http/network-policy';
import { registerIo, type RealtimeServer } from '@/lib/realtime/broadcast';
import { rooms } from '@/lib/realtime/events';
import { getFeedSnapshot, getLiveMatchState } from '@/lib/services/match-queries';
import { feedScopeSchema, idSchema } from '@/lib/validation/schemas';

const MAX_ROOMS_PER_SOCKET = 24;

export interface Realtime {
  io: RealtimeServer;
  close: () => Promise<void>;
}

// Creates the Socket.IO server with read-only room handlers and, when REDIS_URL is set, the Redis adapter for multi-instance fan-out.
// Returns a close() that also releases the Redis connections.
export async function attachRealtime(httpServer: HttpServer): Promise<Realtime> {
  const env = getEnv();
  const development = env.NODE_ENV !== 'production';
  const origins = allowedOrigins(env.CORS_ORIGINS, env.APP_URL);
  const io: RealtimeServer = new Server(httpServer, {
    path: '/socket.io',
    // CORS: a browser on any other site cannot open a socket to this server (the handshake is refused, not just left without headers).
    cors: { origin: development ? true : origins, methods: ['GET', 'POST'] },
    allowRequest: (req, callback) => callback(null, isOriginAllowed(req.headers.origin, origins, development)),
    serveClient: false,
    pingInterval: 20_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 10_000,
    destroyUpgrade: false,
  });

  const cleanups: Array<() => Promise<unknown>> = [];
  const { REDIS_URL } = getEnv();
  if (REDIS_URL) {
    const [{ createAdapter }, { createClient }] = await Promise.all([import('@socket.io/redis-adapter'), import('redis')]);
    const publisher = createClient({ url: REDIS_URL });
    const subscriber = publisher.duplicate();
    publisher.on('error', (error) => console.error('[redis] publisher error', error));
    subscriber.on('error', (error) => console.error('[redis] subscriber error', error));
    await Promise.all([publisher.connect(), subscriber.connect()]);
    io.adapter(createAdapter(publisher, subscriber));
    cleanups.push(() => publisher.quit(), () => subscriber.quit());
  }

  io.on('connection', (socket) => {
    // Join the room first, then read the snapshot: an update landing in between is still delivered,
    // and clients ignore any update whose version is not newer than the snapshot.
    socket.on('match:join', async (matchId, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = idSchema.safeParse(matchId);
      if (!parsed.success) return ack({ ok: false, error: 'INVALID' });
      if (socket.rooms.size >= MAX_ROOMS_PER_SOCKET) return ack({ ok: false, error: 'LIMIT' });
      const room = rooms.match(parsed.data);
      try {
        await socket.join(room);
        const state = await getLiveMatchState(parsed.data);
        if (!state) {
          await socket.leave(room);
          return ack({ ok: false, error: 'NOT_FOUND' });
        }
        return ack({ ok: true, data: state });
      } catch (error) {
        console.error('[realtime] match:join failed', error);
        return ack({ ok: false, error: 'SERVER_ERROR' });
      }
    });

    socket.on('match:leave', (matchId) => {
      const parsed = idSchema.safeParse(matchId);
      if (parsed.success) void socket.leave(rooms.match(parsed.data));
    });

    socket.on('feed:join', async (scope, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = feedScopeSchema.safeParse(scope);
      if (!parsed.success) return ack({ ok: false, error: 'INVALID' });
      if (socket.rooms.size >= MAX_ROOMS_PER_SOCKET) return ack({ ok: false, error: 'LIMIT' });
      try {
        await socket.join(rooms.feed(parsed.data));
        return ack({ ok: true, data: await getFeedSnapshot(parsed.data) });
      } catch (error) {
        console.error('[realtime] feed:join failed', error);
        return ack({ ok: false, error: 'SERVER_ERROR' });
      }
    });

    socket.on('feed:leave', (scope) => {
      const parsed = feedScopeSchema.safeParse(scope);
      if (parsed.success) void socket.leave(rooms.feed(parsed.data));
    });
  });

  registerIo(io);

  return {
    io,
    close: async () => {
      registerIo(undefined);
      await new Promise<void>((resolve) => void io.close(() => resolve()));
      await Promise.allSettled(cleanups.map((cleanup) => cleanup()));
    },
  };
}
