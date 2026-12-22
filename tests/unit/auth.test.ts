import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/auth/rate-limit';
import { resetEnvCacheForTests } from '@/lib/env';
import { createSessionToken, readCookie, SESSION_COOKIE, sessionCookieOptions, verifySessionToken } from '@/lib/auth/session';
import { hashPassword, verifyPassword } from '@/lib/auth/password';

const secret = new TextEncoder().encode(process.env.AUTH_SECRET);

describe('session tokens', () => {
  it('round-trips the user id', async () => {
    const token = await createSessionToken('user-1');
    expect(await verifySessionToken(token)).toBe('user-1');
  });

  it('rejects missing, garbage and tampered tokens', async () => {
    expect(await verifySessionToken(undefined)).toBeNull();
    expect(await verifySessionToken('garbage')).toBeNull();
    const token = await createSessionToken('user-1');
    expect(await verifySessionToken(`${token.slice(0, -3)}abc`)).toBeNull();
  });

  it('rejects tokens signed with another secret, expired tokens and wrong audiences', async () => {
    const other = await new SignJWT({ role: 'ORGANISER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u')
      .setIssuer('vexora-esport')
      .setAudience('organiser')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('another-secret-another-secret-another-secret'));
    expect(await verifySessionToken(other)).toBeNull();

    const expired = await new SignJWT({ role: 'ORGANISER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u')
      .setIssuer('vexora-esport')
      .setAudience('organiser')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(secret);
    expect(await verifySessionToken(expired)).toBeNull();

    const wrongAudience = await new SignJWT({ role: 'ORGANISER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u')
      .setIssuer('vexora-esport')
      .setAudience('spectator')
      .setExpirationTime('1h')
      .sign(secret);
    expect(await verifySessionToken(wrongAudience)).toBeNull();
  });

  it('rejects tokens that are not organiser tokens', async () => {
    const viewer = await new SignJWT({ role: 'VIEWER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u')
      .setIssuer('vexora-esport')
      .setAudience('organiser')
      .setExpirationTime('1h')
      .sign(secret);
    expect(await verifySessionToken(viewer)).toBeNull();
  });
});

describe('cookies', () => {
  it('reads a named cookie from a header', () => {
    expect(readCookie(`a=1; ${SESSION_COOKIE}=tok%20en; b=2`, SESSION_COOKIE)).toBe('tok en');
    expect(readCookie('a=1', SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(null, SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(`${SESSION_COOKIE}=%E0%A4%A`, SESSION_COOKIE)).toBeUndefined();
  });

  it('issues httpOnly, SameSite=Lax cookies', () => {
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', secure: false });
  });

  it('marks the cookie Secure only for https sites, so plain-http venue deployments can still sign in', () => {
    const previous = process.env.APP_URL;
    try {
      process.env.APP_URL = 'https://scores.example.com';
      resetEnvCacheForTests();
      expect(sessionCookieOptions().secure).toBe(true);
      process.env.APP_URL = 'http://192.168.1.20:3000';
      resetEnvCacheForTests();
      expect(sessionCookieOptions().secure).toBe(false);
    } finally {
      process.env.APP_URL = previous;
      resetEnvCacheForTests();
    }
  });
});

describe('passwords', () => {
  it('verifies the right password only, and never accepts a missing account', async () => {
    const hash = await hashPassword('Correct-Horse-Battery-9');
    expect(await verifyPassword('Correct-Horse-Battery-9', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
    expect(await verifyPassword('anything', null)).toBe(false);
  });
});

describe('rate limiter', () => {
  it('blocks after the maximum attempts and recovers after the window', () => {
    const limiter = createRateLimiter({ max: 2, windowMs: 1000 });
    expect(limiter.check('k', 0).allowed).toBe(true);
    expect(limiter.check('k', 100).allowed).toBe(true);
    const blocked = limiter.check('k', 200);
    expect(blocked).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.check('other', 200).allowed).toBe(true);
    expect(limiter.check('k', 1101).allowed).toBe(true);
  });

  it('reset clears the counter', () => {
    const limiter = createRateLimiter({ max: 1, windowMs: 1000 });
    limiter.check('k', 0);
    expect(limiter.check('k', 1).allowed).toBe(false);
    limiter.reset('k');
    expect(limiter.check('k', 2).allowed).toBe(true);
  });
});
