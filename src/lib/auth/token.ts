// Session token primitives (no database access, so they are safe to use in the proxy): a signed, expiring JWT that
// identifies the organiser and travels in an httpOnly cookie.
import { jwtVerify, SignJWT } from 'jose';
import { getEnv } from '@/lib/env';

export const SESSION_COOKIE = 'vx_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12;
const ISSUER = 'vexora-esport';
const AUDIENCE = 'organiser';

const secretKey = (): Uint8Array => new TextEncoder().encode(getEnv().AUTH_SECRET);

// Signs a 12-hour organiser token (HS256) bound to this app's issuer and audience.
export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ role: 'ORGANISER' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

// Returns the user id when the token is authentic, unexpired and issued for organisers; otherwise null.
export async function verifySessionToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    return typeof payload.sub === 'string' && payload.role === 'ORGANISER' ? payload.sub : null;
  } catch {
    return null;
  }
}

// Minimal Cookie-header parser, so API routes need no framework request context.
export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) {
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

// httpOnly, SameSite=Lax cookie settings. Secure follows the scheme of APP_URL: https sites get Secure cookies, while a plain-http
// venue/LAN deployment still works (browsers silently drop Secure cookies received over http, which would break login).
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: getEnv().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}

