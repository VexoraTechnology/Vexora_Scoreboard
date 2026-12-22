// Next.js instrumentation: runs once at startup and receives every uncaught server error (render, route handler, server action).
import type { Instrumentation } from 'next';

export function register(): void {
  // Nothing to initialise; kept so the file is picked up and monitoring SDKs can be added here later.
}

// Logs failed requests with their route and digest (the id shown on the error page) but never headers, cookies or bodies.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { logError } = await import('@/lib/logger');
  logError('request failed', error, { digest: (error as { digest?: string }).digest, method: request.method, path: request.path.split('?')[0], routePath: context.routePath, routeType: context.routeType, renderSource: context.renderSource });
};
