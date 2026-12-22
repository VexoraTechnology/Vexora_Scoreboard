// Imported first by the server entry point: fixes NODE_ENV and loads .env files (same precedence as Next.js)
// before any other module reads configuration.
import { loadEnvConfig } from '@next/env';

const dev = process.argv.includes('--dev');
(process.env as Record<string, string | undefined>).NODE_ENV = dev ? 'development' : 'production';
loadEnvConfig(process.cwd(), dev);
