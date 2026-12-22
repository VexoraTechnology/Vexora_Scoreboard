// sitemap.xml: static pages, the three mode pages and every tournament.
import type { MetadataRoute } from 'next';
import { listTournaments } from '@/lib/services/tournaments';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  const pages = ['', '/live', '/schedule', '/tournaments', '/mania', '/top-scores', '/rules', '/about', '/privacy', '/contact', '/modes/squad', '/modes/duo', '/modes/solo'];
  const tournaments = await listTournaments();
  return [...pages.map((path) => ({ url: `${base}${path}`, changeFrequency: 'daily' as const })), ...tournaments.map((tournament) => ({ url: `${base}/tournaments/${tournament.slug}`, changeFrequency: 'hourly' as const }))];
}
