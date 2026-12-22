// Seven-day activity series for dashboard sparklines: matches scheduled per day (head-to-head plus battle royale), oldest first.
import { db } from '@/lib/db';

export async function matchActivitySeries(days = 7): Promise<number[]> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const [versus, battles] = await Promise.all([db().match.findMany({ where: { scheduledAt: { gte: start } }, select: { scheduledAt: true } }), db().battleMatch.findMany({ where: { scheduledAt: { gte: start } }, select: { scheduledAt: true } })]);
  const buckets = Array.from({ length: days }, () => 0);
  for (const { scheduledAt } of [...versus, ...battles]) {
    const index = Math.floor((new Date(scheduledAt).setHours(0, 0, 0, 0) - start.getTime()) / 86_400_000);
    if (index >= 0 && index < days) buckets[index] = (buckets[index] ?? 0) + 1;
  }
  return buckets;
}
