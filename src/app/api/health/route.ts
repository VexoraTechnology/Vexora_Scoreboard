// Liveness/readiness probe for load balancers and uptime monitors: confirms the app can reach PostgreSQL.
import { db } from '@/lib/db';
import { json } from '@/lib/http/handler';

export const dynamic = 'force-dynamic';

// Health probe: 200 when PostgreSQL answers, 503 otherwise.
export async function GET(): Promise<Response> {
  try {
    await db().$queryRaw`SELECT 1`;
    return json({ ok: true, database: 'up' });
  } catch {
    return json({ ok: false, database: 'down' }, 503);
  }
}
