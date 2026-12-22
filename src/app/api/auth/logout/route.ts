// Ends the organiser session by expiring the cookie.
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { assertSameOrigin, publicRoute } from '@/lib/http/handler';

export const dynamic = 'force-dynamic';

// Expires the session cookie.
export const POST = publicRoute(async ({ req }) => {
  assertSameOrigin(req);
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
  return response;
});
