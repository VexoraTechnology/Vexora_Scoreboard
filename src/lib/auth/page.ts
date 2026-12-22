// Guards for server-rendered admin pages. Each page calls requireOrganiserPage() next to its data access
// (instead of relying only on a shared layout), because layouts are not re-rendered on client-side navigation.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { findSessionUser, SESSION_COOKIE, type SessionUser } from '@/lib/auth/session';

// Server-page guard: returns the signed-in organiser or redirects to the login page.
export async function requireOrganiserPage(): Promise<SessionUser> {
  const store = await cookies();
  const user = await findSessionUser(store.get(SESSION_COOKIE)?.value);
  if (!user) redirect('/admin/login');
  return user;
}
