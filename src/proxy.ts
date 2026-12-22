// Next.js proxy (formerly "middleware"): keeps unauthenticated visitors out of /admin before any page renders and
// sends signed-in organisers straight to the dashboard instead of the login form. Pages and APIs re-check the session.
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth/token';

// Redirects anonymous visitors from /admin to the login page, and signed-in organisers away from it.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const userId = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === '/admin/login') {
    return userId ? NextResponse.redirect(new URL('/admin', request.url)) : NextResponse.next();
  }
  if (!userId) {
    const login = new URL('/admin/login', request.url);
    login.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*'] };
