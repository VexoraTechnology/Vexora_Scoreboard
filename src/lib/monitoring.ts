// Optional error tracking (Sentry). Nothing is sent, and the SDK is never even loaded, unless SENTRY_DSN is set.
// Request bodies, cookies and headers are never attached; only the error and the identifiers passed by the caller.
let started = false;

type Fields = Record<string, string | number | boolean | null | undefined>;

async function sentry(): Promise<typeof import('@sentry/node') | null> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const Sentry = await import('@sentry/node');
    if (!started) {
      started = true;
      Sentry.init({ dsn, environment: process.env.NODE_ENV, release: process.env.SENTRY_RELEASE, tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0) || 0 });
    }
    return Sentry;
  } catch {
    return null;
  }
}

export async function initMonitoring(): Promise<void> {
  await sentry();
}

export function captureError(error: unknown, context: Fields = {}): void {
  if (!process.env.SENTRY_DSN) return;
  void sentry().then((Sentry) => Sentry?.captureException(error, { extra: context }));
}

// Gives queued events a moment to leave before the process exits.
export async function flushMonitoring(): Promise<void> {
  const Sentry = await sentry();
  await Sentry?.close(2000);
}
