// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import type { MiddlewareHandler } from 'hono';

/** The shape of a Cloudflare Workers rate limiting binding (`[[ratelimits]]` in wrangler.toml). */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  RATE_LIMITER?: RateLimitBinding;
}

/**
 * Rate limit through the Workers binding, keyed on CF-Connecting-IP.
 * Cloudflare sets that header itself and overwrites a client-supplied value.
 * Fails open: with no binding (tests, `wrangler dev`), no header, or a binding error,
 * the request goes through.
 */
export function workerRateLimit(
  retryAfterSeconds: number,
): MiddlewareHandler<{ Bindings: WorkerEnv }> {
  return async (c, next) => {
    const binding = c.env?.RATE_LIMITER;
    const key = c.req.header('cf-connecting-ip')?.trim();
    if (binding && key) {
      let allowed = true;
      try {
        allowed = (await binding.limit({ key })).success;
      } catch {
        allowed = true;
      }
      if (!allowed) {
        c.header('Retry-After', String(retryAfterSeconds));
        return c.json({ error: 'rate limit exceeded' }, 429);
      }
    }
    await next();
  };
}
