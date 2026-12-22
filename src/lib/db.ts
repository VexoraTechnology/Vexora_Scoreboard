// Prisma client singleton. The instance is cached on globalThis so Next.js hot reloads and the custom server
// share a single connection pool instead of opening a new one per module evaluation.
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@/generated/prisma/client';
import { getEnv } from '@/lib/env';

export type Tx = Prisma.TransactionClient;

const globalForDb = globalThis as typeof globalThis & { __vexoraPrisma?: PrismaClient };

// Returns the shared Prisma client, creating it on first use.
export function db(): PrismaClient {
  if (!globalForDb.__vexoraPrisma) {
    const adapter = new PrismaPg({ connectionString: getEnv().DATABASE_URL });
    globalForDb.__vexoraPrisma = new PrismaClient({ adapter });
  }
  return globalForDb.__vexoraPrisma;
}

// Closes the pool (used on shutdown and in tests).
export async function disconnectDb(): Promise<void> {
  const client = globalForDb.__vexoraPrisma;
  globalForDb.__vexoraPrisma = undefined;
  if (client) await client.$disconnect();
}
