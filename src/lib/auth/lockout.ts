// Account lockout after repeated wrong passwords. The counters live on the user row, so a lock survives restarts and
// is shared by every app instance (the in-memory rate limiter alone resets on each deploy).
export const LOCKOUT = { maxFailures: 5, lockMinutes: 15 } as const;

// Seconds left on a lock (0 when not locked).
export function lockRemainingSeconds(lockedUntil: Date | null, now: Date = new Date()): number {
  return lockedUntil && lockedUntil.getTime() > now.getTime() ? Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000) : 0;
}

export const shouldLock = (failedLogins: number): boolean => failedLogins >= LOCKOUT.maxFailures;
export const lockUntil = (now: Date = new Date()): Date => new Date(now.getTime() + LOCKOUT.lockMinutes * 60_000);
