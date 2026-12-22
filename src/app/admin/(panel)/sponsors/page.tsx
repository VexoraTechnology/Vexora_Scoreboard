// Admin: sponsors for the home marquee and About page.
import { SponsorManager } from '@/components/admin/sponsor-manager';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listSponsors } from '@/lib/services/content';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sponsors' };

export default async function SponsorsPage() {
  await requireOrganiserPage();
  return <SponsorManager sponsors={await listSponsors()} />;
}
