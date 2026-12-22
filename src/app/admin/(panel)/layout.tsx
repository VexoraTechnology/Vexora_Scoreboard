// Protected admin layout: requires a valid organiser session, then renders the shell.
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { requireOrganiserPage } from '@/lib/auth/page';
import { unreadMessageCount } from '@/lib/services/content';

export const dynamic = 'force-dynamic';

// Gate for every organiser page: no valid session means a redirect to login; otherwise renders the admin shell.
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireOrganiserPage();
  return <AdminShell userName={user.name} unread={await unreadMessageCount()}>{children}</AdminShell>;
}
