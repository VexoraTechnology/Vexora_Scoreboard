// Network policy shared by the HTTP server and Socket.IO: which browser origins may connect, and when to redirect to HTTPS.
// Pure functions, so they are unit tested without a server.
const normalise = (value: string): string | null => {
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
};

// CORS_ORIGINS is a comma-separated list; when unset, only the site's own APP_URL origin is allowed.
export function allowedOrigins(corsOrigins: string | undefined, appUrl: string): string[] {
  const listed = (corsOrigins ?? '').split(',').map(normalise).filter((origin): origin is string => origin !== null);
  const own = normalise(appUrl);
  return [...new Set(listed.length > 0 ? listed : own ? [own] : [])];
}

// Browsers always send Origin on cross-site requests and WebSocket handshakes; requests without it (curl, health probes, same-origin GETs) pass.
// In development any origin is accepted so phones and tunnels work.
export function isOriginAllowed(origin: string | undefined, allowed: readonly string[], development: boolean): boolean {
  if (development || origin === undefined || origin === '') return true;
  const normalised = normalise(origin);
  return normalised !== null && allowed.includes(normalised);
}

// Behind a TLS-terminating proxy the original scheme arrives in X-Forwarded-Proto. Health checks are never redirected.
export function httpsRedirect(input: { forceHttps: boolean; forwardedProto: string | undefined; host: string | undefined; url: string | undefined }): string | null {
  const { forceHttps, forwardedProto, host, url } = input;
  if (!forceHttps || !host || !url || forwardedProto?.split(',')[0]?.trim().toLowerCase() !== 'http') return null;
  if (url === '/health' || url.startsWith('/api/health')) return null;
  return `https://${host}${url}`;
}
