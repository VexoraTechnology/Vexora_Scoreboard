// Database seed: creates or updates the organiser account from ADMIN_EMAIL / ADMIN_PASSWORD.
// Re-running it is also the supported way to reset the organiser password and clear any sign-in lock.
import 'dotenv/config';
import { hashPassword } from '@/lib/auth/password';
import { db, disconnectDb } from '@/lib/db';

async function seedOrganiser(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Organiser';
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before seeding.');
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');

  const passwordHash = await hashPassword(password);
  const user = await db().user.upsert({
    where: { email },
    create: { email, name, passwordHash },
    update: { name, passwordHash, failedLogins: 0, lockedUntil: null },
  });
  console.log(`Organiser ready: ${user.email}`);
}

seedOrganiser()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
