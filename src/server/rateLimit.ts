export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxKeys?: number;
}

/**
 * Lightweight sliding-window in-memory rate limiter with bounded memory usage.
 */
export function createRateLimiter(options: RateLimiterOptions): {
  check(key: string, nowMs?: number): RateLimitResult;
  reset(key?: string): void;
} {
  const { windowMs, maxRequests, maxKeys = 2000 } = options;
  const buckets = new Map<string, number[]>();

  const prune = (nowMs: number): void => {
    for (const [k, hits] of buckets) {
      const fresh = hits.filter((ts) => nowMs - ts < windowMs);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        buckets.set(k, fresh);
      }
    }
  };

  return {
    check(key: string, nowMs = Date.now()): RateLimitResult {
      const safeKey = key.trim().slice(0, 128) || 'unknown';
      const existing = (buckets.get(safeKey) ?? []).filter((ts) => nowMs - ts < windowMs);

      if (existing.length >= maxRequests) {
        const oldest = existing[0] ?? nowMs;
        const retryAfterMs = Math.max(1000, windowMs - (nowMs - oldest));
        buckets.set(safeKey, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      existing.push(nowMs);
      buckets.set(safeKey, existing);

      if (buckets.size > maxKeys) {
        prune(nowMs);
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },

    reset(key?: string): void {
      if (key) {
        buckets.delete(key);
      } else {
        buckets.clear();
      }
    },
  };
}
