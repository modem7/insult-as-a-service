import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { rateLimit } from '../src/ratelimit.js';

function appWith(now: () => number) {
  const app = new Hono();
  app.use('*', rateLimit({ limit: 2, windowMs: 60_000, now }));
  app.get('/', (c) => c.text('ok'));
  return app;
}
const from = (ip: string) => ({ headers: { 'x-forwarded-for': ip } });

describe('rateLimit', () => {
  it('allows up to the limit, then returns 429 with Retry-After', async () => {
    const app = appWith(() => 0);
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
    const third = await app.request('/', from('1.1.1.1'));
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).toBe('60');
  });

  it('counts each client separately', async () => {
    const app = appWith(() => 0);
    await app.request('/', from('1.1.1.1'));
    await app.request('/', from('1.1.1.1'));
    expect((await app.request('/', from('2.2.2.2'))).status).toBe(200);
  });

  it('resets after the window', async () => {
    let t = 0;
    const app = appWith(() => t);
    await app.request('/', from('1.1.1.1'));
    await app.request('/', from('1.1.1.1'));
    t = 60_001;
    expect((await app.request('/', from('1.1.1.1'))).status).toBe(200);
  });
});
