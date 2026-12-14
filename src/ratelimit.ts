import type { Context, MiddlewareHandler } from 'hono';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
  key?: (c: Context) => string;
}

const defaultKey = (c: Context): string =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

/** Fixed-window, in-memory limiter. Per process only; Cloudflare handles the Worker. */
export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
  const now = opts.now ?? Date.now;
  const keyOf = opts.key ?? defaultKey;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return async (c, next) => {
    const t = now();
    const key = keyOf(c);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + opts.windowMs };
      hits.set(key, entry);
    }
    entry.count++;

    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    }

    if (entry.count > opts.limit) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return c.json({ error: 'rate limit exceeded' }, 429);
    }
    await next();
  };
}
