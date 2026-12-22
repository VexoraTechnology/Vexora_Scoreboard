// Structured logging: one JSON line per event (stdout for info and debug, stderr for warnings and errors), so any log shipper
// (Docker, Render, Loki, Datadog ...) can parse it. Errors are also forwarded to Sentry when SENTRY_DSN is set.
// Never pass request headers, cookies, bodies or passwords here; only identifiers and error details.
import { captureError } from '@/lib/monitoring';

type Level = 'debug' | 'info' | 'warn' | 'error';
interface LogFields {
  [key: string]: string | number | boolean | null | undefined;
}

const RANK: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = (): number => RANK[(process.env.LOG_LEVEL as Level | undefined) ?? 'info'] ?? RANK.info;

function write(level: Level, message: string, fields: LogFields): void {
  if (RANK[level] < threshold()) return;
  const line = JSON.stringify({ level, time: new Date().toISOString(), message, ...fields });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logInfo = (message: string, fields: LogFields = {}): void => write('info', message, fields);
export const logWarn = (message: string, fields: LogFields = {}): void => write('warn', message, fields);

export function logError(message: string, error: unknown, fields: LogFields = {}): void {
  const details = error instanceof Error ? { errorName: error.name, errorMessage: error.message, stack: error.stack?.split('\n').slice(0, 8).join('\n') } : { errorMessage: String(error) };
  write('error', message, { ...fields, ...details });
  captureError(error, { message, ...fields });
}
