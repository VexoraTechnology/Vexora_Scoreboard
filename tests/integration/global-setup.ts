// Rebuilds the test database schema once per run by replaying every committed migration in order.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { assertTestDatabase, TEST_DATABASE_URL } from '../helpers/test-db';

export default async function setup(): Promise<void> {
  assertTestDatabase(TEST_DATABASE_URL);
  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    const root = path.resolve('prisma/migrations');
    const folders = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const folder of folders) {
      await client.query(readFileSync(path.join(root, folder, 'migration.sql'), 'utf8'));
    }
  } finally {
    await client.end();
  }
}
