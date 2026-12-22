// Next.js configuration: hardened response headers (CSP, framing, sniffing, referrer, permissions) and cache rules.
import type { NextConfig } from 'next';

const isProduction = process.env.NODE_ENV === 'production';

// Scripts/styles allow 'unsafe-inline' because Next.js injects inline bootstrap scripts; everything else is locked down.
// Twitch and YouTube are the only framable origins (stream embeds); sockets stay on this origin.
// When APP_URL is known at build time, sockets may only connect to that host; otherwise any ws/wss (the previous behaviour) so nothing breaks.
const socketSource = (() => {
  try {
    const url = new URL(process.env.APP_URL ?? '');
    return `${url.protocol === 'https:' ? 'wss' : 'ws'}://${url.host}`;
  } catch {
    return 'ws: wss:';
  }
})();

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProduction ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${isProduction ? socketSource : 'ws: wss:'}`,
  'frame-src https://player.twitch.tv https://www.youtube-nocookie.com https://www.youtube.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(isProduction ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  // The optional error-tracking SDK is loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ['@sentry/node'],
  // Load-balancer health check: /health answers with the same JSON as /api/health.
  async rewrites() {
    return [{ source: '/health', destination: '/api/health' }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/admin/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};

export default nextConfig;
