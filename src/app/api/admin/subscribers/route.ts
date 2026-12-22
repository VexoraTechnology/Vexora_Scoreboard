// Admin API: newsletter subscribers as a spreadsheet-safe CSV download.
import { adminRoute } from '@/lib/http/handler';
import { subscribersCsv } from '@/lib/services/content';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => new Response(await subscribersCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="subscribers.csv"', 'Cache-Control': 'no-store' } }));
