// Admin: choose, order, show or hide the players featured on the public Top Scores page.
import { TopScoresManager } from '@/components/admin/top-scores-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listTopPerformers } from '@/lib/services/top-performers';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Top Scores' };

export default async function AdminTopScoresPage() {
  await requireOrganiserPage();
  return <TopScoresManager performers={await listTopPerformers({ visibleOnly: false })} />;
}
