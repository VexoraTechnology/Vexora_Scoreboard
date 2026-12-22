// Shared test environment. Secrets here are test-only values; the database is never touched by unit tests.
import os from 'node:os';
import path from 'node:path';

process.env.AUTH_SECRET = 'test-secret-test-secret-test-secret-0123456789';
process.env.APP_URL = 'http://localhost:3000';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'vexora-test-uploads');
process.env.DATABASE_URL ??= 'postgresql://vexora:vexora@localhost:5432/vexora_test?schema=public';
