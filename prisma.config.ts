// Prisma CLI configuration (Prisma 7): schema location, migrations folder, seed command and datasource URL.
// dotenv is imported explicitly because Prisma 7 no longer loads .env files on its own.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL },
});
