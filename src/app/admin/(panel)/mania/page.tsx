// Admin: Monthly / Weekly Mania tournament pages and their qualified teams.
import { ManiaManager } from '@/components/admin/mania-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listManias } from '@/lib/services/mania';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Monthly and Weekly Mania' };

export default async function AdminManiaPage() {
  await requireOrganiserPage();
  return <ManiaManager tournaments={await listManias()} />;
}
