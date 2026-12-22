// Production/development entry point: one Node process serves Next.js and the Socket.IO endpoint on the same port,
// so organiser actions and viewer sockets share memory-free, Redis-optional broadcasting.
import './load-env';
import { createServer } from 'node:http';
import next from 'next';
import { disconnectDb } from '@/lib/db';
import { forceHttps, getEnv } from '@/lib/env';
import { CLIENT_IP_HEADER, resolveClientIp } from '@/lib/http/client-ip';
import { httpsRedirect } from '@/lib/http/network-policy';
import { logError, logInfo, logWarn } from '@/lib/logger';
import { flushMonitoring, initMonitoring } from '@/lib/monitoring';
import { attachRealtime } from './socket';

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';
// Number of reverse proxies in front of this server that append to X-Forwarded-For (0 = none, trust nothing).
const trustedHops = Math.min(5, Math.max(0, Number.parseInt(process.env.TRUST_PROXY_HOPS ?? '0', 10) || 0));

// Boots Next.js, attaches Socket.IO to the same HTTP server and wires graceful shutdown (closes sockets, then the database pool).
async function main(): Promise<void> {
  const env = getEnv(); // Fail fast with a readable message if the configuration is invalid.
  await initMonitoring();
  if (env.NODE_ENV === 'production' && !env.APP_URL.startsWith('https://')) logWarn('APP_URL is not https: session cookies will not be marked Secure and links will use http', { appUrl: env.APP_URL });
  const redirectToHttps = forceHttps(env);

  const app = next({ dev, hostname: 'localhost', port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const httpServer = createServer((req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    // Overwrites any value a client sent, so rate limits always key on an address the server itself determined.
    req.headers[CLIENT_IP_HEADER] = resolveClientIp({ remoteAddress: req.socket.remoteAddress, forwardedFor: Array.isArray(forwarded) ? forwarded.join(',') : forwarded, trustedHops });
    const redirect = httpsRedirect({ forceHttps: redirectToHttps, forwardedProto: Array.isArray(req.headers['x-forwarded-proto']) ? req.headers['x-forwarded-proto'][0] : req.headers['x-forwarded-proto'], host: req.headers.host, url: req.url });
    if (redirect) {
      res.writeHead(308, { Location: redirect });
      res.end();
      return;
    }
    // One structured line per page or API request (no query string, no addresses); static assets and health checks stay out of the log.
    const path = (req.url ?? '').split('?')[0] ?? '';
    if (!path.startsWith('/_next/') && !path.startsWith('/media/') && path !== '/health' && !path.startsWith('/api/health')) {
      const startedAt = process.hrtime.bigint();
      res.on('finish', () => logInfo('http', { method: req.method, path, status: res.statusCode, ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6) }));
    }
    void handle(req, res);
  });
  // Longer than typical load-balancer idle timeouts so proxies never reuse a connection the server already closed.
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const realtime = await attachRealtime(httpServer);

  if (dev) {
    // Forward Next.js hot-reload websocket upgrades; Socket.IO handles only its own path.
    const upgrade = app.getUpgradeHandler();
    httpServer.on('upgrade', (req, socket, head) => {
      if (req.url?.startsWith('/_next/')) void upgrade(req, socket, head);
    });
  }

  httpServer.listen(port, host, () => {
    console.log(`> Vexora Esport live on http://localhost:${port} (${dev ? 'development' : 'production'})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`> ${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    await realtime.close();
    await flushMonitoring();
    await disconnectDb();
    process.exit(0);
  };
  // A rejected promise nobody awaited is logged and the server keeps serving; a truly uncaught exception is logged, then the process drains and exits so the platform restarts it.
  process.on('unhandledRejection', (reason) => logError('unhandled rejection', reason));
  process.on('uncaughtException', (error) => {
    logError('uncaught exception', error);
    void shutdown('uncaughtException');
  });
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
