// Points every integration test worker at the guarded test database and starts each file from a clean slate.
import { afterAll, beforeEach } from 'vitest';
import { disconnectDb } from '@/lib/db';
import { resetEnvCacheForTests } from '@/lib/env';
import { assertTestDatabase, resetDatabase, TEST_DATABASE_URL } from '../helpers/test-db';

assertTestDatabase(TEST_DATABASE_URL);
process.env.DATABASE_URL = TEST_DATABASE_URL;
resetEnvCacheForTests();

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectDb();
});
