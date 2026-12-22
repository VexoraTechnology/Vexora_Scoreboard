// Home page: loads the cached home data and renders the cinematic, real-time home.
import { HomeFeed } from '@/components/home/home-feed';
import { getHomeData } from '@/lib/services/home';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  return <HomeFeed data={await getHomeData()} />;
}
