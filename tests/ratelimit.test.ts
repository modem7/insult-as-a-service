// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { rateLimit } from '../src/ratelimit.js';

function appWith(now: () => number, maxKeys?: number) {
  const app = new Hono();
  app.use(
    '*',
    rateLimit({
      limit: 2,
      windowMs: 60_000,
      maxKeys,
      now,
      key: (c) => c.req.header('x-client') ?? 'none',
    }),
  );
  app.get('/', (c) => c.text('ok'));
  return app;
}
const from = (id: string) => ({ headers: { 'x-client': id } });

describe('rateLimit', () => {
  it('allows up to the limit, then returns 429 with Retry-After', async () => {
    const app = appWith(() => 0);
    expect((await app.request('/', from('a'))).status).toBe(200);
    expect((await app.request('/', from('a'))).status).toBe(200);
    const third = await app.request('/', from('a'));
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).toBe('60');
  });

  it('counts each client separately', async () => {
    const app = appWith(() => 0);
    await app.request('/', from('a'));
    await app.request('/', from('a'));
    expect((await app.request('/', from('b'))).status).toBe(200);
  });

  it('resets after the window', async () => {
    let t = 0;
    const app = appWith(() => t);
    await app.request('/', from('a'));
    await app.request('/', from('a'));
    t = 60_001;
    expect((await app.request('/', from('a'))).status).toBe(200);
  });

  it('keeps tracking bounded by evicting the oldest client when full', async () => {
    const app = appWith(() => 0, 2);
    await app.request('/', from('a'));
    await app.request('/', from('a'));
    expect((await app.request('/', from('a'))).status).toBe(429);
    await app.request('/', from('b'));
    await app.request('/', from('c'));
    // 'a' was evicted to make room, so it starts a fresh window instead of growing the map.
    expect((await app.request('/', from('a'))).status).toBe(200);
  });

  it('still limits the newest clients while full', async () => {
    const app = appWith(() => 0, 2);
    await app.request('/', from('b'));
    await app.request('/', from('c'));
    await app.request('/', from('c'));
    expect((await app.request('/', from('c'))).status).toBe(429);
  });
});
