// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { type RateLimitBinding, type WorkerEnv, workerRateLimit } from '../src/cfratelimit.js';

function fakeBinding(limit: number) {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  const binding: RateLimitBinding = {
    async limit({ key }) {
      keys.push(key);
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return { success: n <= limit };
    },
  };
  return { binding, keys };
}

const app = new Hono<{ Bindings: WorkerEnv }>();
app.use('*', workerRateLimit(60));
app.get('/', (c) => c.text('ok'));

const req = (ip?: string) =>
  new Request('http://x/', { headers: ip ? { 'cf-connecting-ip': ip } : {} });

describe('workerRateLimit', () => {
  it('allows up to the limit then returns 429 with Retry-After', async () => {
    const { binding } = fakeBinding(2);
    const env = { RATE_LIMITER: binding };
    expect((await app.fetch(req('1.1.1.1'), env)).status).toBe(200);
    expect((await app.fetch(req('1.1.1.1'), env)).status).toBe(200);
    const res = await app.fetch(req('1.1.1.1'), env);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(await res.json()).toEqual({ error: 'rate limit exceeded' });
  });
  it('keys on CF-Connecting-IP and counts clients separately', async () => {
    const { binding, keys } = fakeBinding(1);
    const env = { RATE_LIMITER: binding };
    expect((await app.fetch(req('1.1.1.1'), env)).status).toBe(200);
    expect((await app.fetch(req('2.2.2.2'), env)).status).toBe(200);
    expect(keys).toEqual(['1.1.1.1', '2.2.2.2']);
  });
  it('fails open when the binding is missing', async () => {
    expect((await app.fetch(req('1.1.1.1'), {})).status).toBe(200);
    expect((await app.fetch(req('1.1.1.1'))).status).toBe(200);
  });
  it('fails open when there is no CF-Connecting-IP header', async () => {
    const { binding, keys } = fakeBinding(0);
    expect((await app.fetch(req(), { RATE_LIMITER: binding })).status).toBe(200);
    expect(keys).toEqual([]);
  });
  it('fails open when the binding throws', async () => {
    const binding: RateLimitBinding = {
      async limit() {
        throw new Error('boom');
      },
    };
    expect((await app.fetch(req('1.1.1.1'), { RATE_LIMITER: binding })).status).toBe(200);
  });
});
