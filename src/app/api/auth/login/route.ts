// Organiser login: validates credentials with rate limiting, then sets the signed httpOnly session cookie.
import { NextResponse } from 'next/server';
import { lockRemainingSeconds, lockUntil, shouldLock } from '@/lib/auth/lockout';
import { verifyPassword } from '@/lib/auth/password';
import { loginLimiter } from '@/lib/auth/rate-limit';
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { AppError, tooManyRequests } from '@/lib/errors';
import { clientAddress } from '@/lib/http/client-ip';
import { logWarn } from '@/lib/logger';
import { assertSameOrigin, publicRoute, readJson } from '@/lib/http/handler';
import { loginSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';


// Checks credentials behind the rate limiter and the account lockout (5 wrong passwords lock sign-in for 15 minutes), then issues the
// session cookie. The password is always checked, so timing and messages never reveal whether the email exists.
export const POST = publicRoute(async ({ req }) => {
  assertSameOrigin(req);
  const { email, password } = await readJson(req, loginSchema);

  const key = `${clientAddress(req)}|${email}`;
  const limit = loginLimiter().check(key);
  if (!limit.allowed) throw tooManyRequests(limit.retryAfterSeconds);

  const user = await db().user.findUnique({ where: { email } });
  const valid = await verifyPassword(password, user?.passwordHash);
  const now = new Date();
  const locked = lockRemainingSeconds(user?.lockedUntil ?? null, now);
  if (user && locked > 0) {
    logWarn('login refused: account locked', { userId: user.id, retryAfterSeconds: locked });
    throw tooManyRequests(locked);
  }
  if (!user || !valid) {
    if (user) {
      const { failedLogins } = await db().user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
      if (shouldLock(failedLogins)) {
        await db().user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: lockUntil(now) } });
        logWarn('account locked after repeated failed sign-ins', { userId: user.id });
      }
    }
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  if (user.failedLogins > 0 || user.lockedUntil) await db().user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  loginLimiter().reset(key);
  const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email } }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(SESSION_COOKIE, await createSessionToken(user.id), sessionCookieOptions());
  return response;
});
