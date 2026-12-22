// Sliding-window rate limiter kept in memory. It protects the login endpoint from password guessing;
// each app instance counts independently, which is sufficient because attempts are also keyed by account email.
interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
  reset(key: string): void;
}

// Sliding-window limiter: at most `max` attempts per key within `windowMs`, with a retry-after hint.
export function createRateLimiter({ max, windowMs }: { max: number; windowMs: number }): RateLimiter {
  const attempts = new Map<string, number[]>();

  const prune = (now: number): void => {
    for (const [key, times] of attempts) {
      if (times.every((time) => time <= now - windowMs)) attempts.delete(key);
    }
  };

  return {
    check(key, now = Date.now()) {
      const recent = (attempts.get(key) ?? []).filter((time) => time > now - windowMs);
      if (recent.length >= max) {
        attempts.set(key, recent);
        const oldest = recent[0] ?? now;
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
      }
      recent.push(now);
      attempts.set(key, recent);
      if (attempts.size > 5000) prune(now);
      return { allowed: true, retryAfterSeconds: 0 };
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}

const globalForLimiter = globalThis as typeof globalThis & { __vexoraLoginLimiter?: RateLimiter; __vexoraFormLimiter?: RateLimiter };

// 8 login attempts per 15 minutes for each (client address, email) pair.
export function loginLimiter(): RateLimiter {
  globalForLimiter.__vexoraLoginLimiter ??= createRateLimiter({ max: 8, windowMs: 15 * 60 * 1000 });
  return globalForLimiter.__vexoraLoginLimiter;
}

// 5 contact or newsletter submissions per 10 minutes for each client address.
export function publicFormLimiter(): RateLimiter {
  globalForLimiter.__vexoraFormLimiter ??= createRateLimiter({ max: 5, windowMs: 10 * 60 * 1000 });
  return globalForLimiter.__vexoraFormLimiter;
}
