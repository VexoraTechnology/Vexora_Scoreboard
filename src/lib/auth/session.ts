// Organiser sessions. The token only identifies the user; every protected request re-loads the user from the database,
// so deleting an account revokes access immediately.
import { db } from '@/lib/db';
import { unauthorized } from '@/lib/errors';
import { readCookie, SESSION_COOKIE, verifySessionToken } from '@/lib/auth/token';

export { createSessionToken, readCookie, SESSION_COOKIE, sessionCookieOptions, verifySessionToken } from '@/lib/auth/token';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

// Resolves a token to a live user row (null if the token is bad or the account was deleted).
export async function findSessionUser(token: string | undefined): Promise<SessionUser | null> {
  const userId = await verifySessionToken(token);
  if (!userId) return null;
  return db().user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } });
}

// Guard for API routes: resolves the signed-in organiser or throws 401.
export async function requireOrganiser(req: Request): Promise<SessionUser> {
  const user = await findSessionUser(readCookie(req.headers.get('cookie'), SESSION_COOKIE));
  if (!user) throw unauthorized();
  return user;
}
