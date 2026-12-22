// Validated environment configuration.
// Parsing is lazy so `next build` and tooling never require runtime secrets; the first real use fails fast with a clear message.
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters (generate one with: openssl rand -base64 48)'),
  APP_URL: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:3000')
    .transform((value) => value.replace(/\/+$/, '')),
  REDIS_URL: z.string().min(1).optional(),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Browser origins allowed to open a WebSocket (comma-separated). Defaults to APP_URL only.
  CORS_ORIGINS: z.string().optional(),
  // Redirect http:// to https:// when a proxy reports it (X-Forwarded-Proto). On by default in production.
  FORCE_HTTPS: z.enum(['true', 'false']).optional(),
  // Where uploaded logos and photos live: the server's disk (development) or Cloudinary (production).
  STORAGE_DRIVER: z.enum(['local', 'cloudinary']).default('local'),
  CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  CLOUDINARY_FOLDER: z.string().min(1).default('vexora'),
  // Error tracking is optional: nothing is sent unless SENTRY_DSN is set.
  SENTRY_DSN: z.url().optional(),
  SENTRY_RELEASE: z.string().min(1).optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
}).superRefine((value, context) => {
  if (value.STORAGE_DRIVER !== 'cloudinary') return;
  for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const) {
    if (!value[key]) context.addIssue({ code: 'custom', path: [key], message: `${key} is required when STORAGE_DRIVER=cloudinary` });
  }
});

// True when http:// requests should be redirected to https://.
export const forceHttps = (env: Pick<Env, 'FORCE_HTTPS' | 'NODE_ENV'>): boolean => (env.FORCE_HTTPS ? env.FORCE_HTTPS === 'true' : env.NODE_ENV === 'production');

type Env = z.infer<typeof schema>;

let cached: Env | undefined;

// Empty strings in .env files ("REDIS_URL=") are treated as "not set".
export function getEnv(): Env {
  if (cached) return cached;
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== undefined && value !== ''));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration. ${problems}`);
  }
  cached = parsed.data;
  return cached;
}

// Lets tests change environment variables and re-validate.
export function resetEnvCacheForTests(): void {
  cached = undefined;
}
