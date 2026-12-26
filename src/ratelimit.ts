// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import type { Context, MiddlewareHandler } from 'hono';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  /** Hard cap on tracked clients. The oldest entry is evicted when full. Default 10000. */
  maxKeys?: number;
  now?: () => number;
  key?: (c: Context) => string;
}

const defaultKey = (): string => 'global';

/**
 * Fixed-window, in-memory limiter. Per process only; Cloudflare handles the Worker.
 * Memory is bounded: expired entries are swept at most once per window, and the map
 * never holds more than `maxKeys` clients.
 */
export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
  const now = opts.now ?? Date.now;
  const keyOf = opts.key ?? defaultKey;
  const maxKeys = opts.maxKeys ?? 10_000;
  const hits = new Map<string, { count: number; resetAt: number }>();
  let nextSweepAt = 0;

  return async (c, next) => {
    const t = now();

    if (t >= nextSweepAt) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      nextSweepAt = t + opts.windowMs;
    }

    const key = keyOf(c);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      if (!entry && hits.size >= maxKeys) {
        const oldest = hits.keys().next();
        if (!oldest.done) hits.delete(oldest.value);
      }
      hits.delete(key);
      entry = { count: 0, resetAt: t + opts.windowMs };
      hits.set(key, entry);
    }
    entry.count++;

    if (entry.count > opts.limit) {
      c.header('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return c.json({ error: 'rate limit exceeded' }, 429);
    }
    await next();
  };
}
