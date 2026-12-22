// Admin API: list and add sponsors (home marquee and About page).
import { adminRoute, json, readJson } from '@/lib/http/handler';
import { createSponsor, listSponsors } from '@/lib/services/content';
import { sponsorSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => ({ sponsors: await listSponsors() }));

export const POST = adminRoute(async ({ req }) => json(await createSponsor(await readJson(req, sponsorSchema)), 201));
