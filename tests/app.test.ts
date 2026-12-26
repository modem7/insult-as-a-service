// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Insult } from '../src/core/types.js';

const pool: Insult[] = [
  { text: 'Mild build', types: ['build'], spicy: false },
  { text: 'Spicy build', types: ['build'], spicy: true },
  { text: 'Mild general', types: ['general'], spicy: false },
  { text: 'Mild test', types: ['test'], spicy: false },
];
const app = createApp(pool);

describe('insult endpoints', () => {
  it('GET /insult returns JSON with insult, type and spicy', async () => {
    const res = await app.request('/insult?type=test');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ insult: 'Mild test', type: 'test', spicy: false });
  });

  it('GET / is the same as /insult', async () => {
    const res = await app.request('/?type=test');
    expect(await res.json()).toEqual({ insult: 'Mild test', type: 'test', spicy: false });
  });

  it('falls back to general for an unknown type', async () => {
    const res = await app.request('/insult?type=banana');
    expect(await res.json()).toEqual({ insult: 'Mild general', type: 'general', spicy: false });
  });

  it('never returns spicy entries unless opted in', async () => {
    for (let i = 0; i < 40; i++) {
      const body = (await (await app.request('/insult?type=build')).json()) as { spicy: boolean };
      expect(body.spicy).toBe(false);
    }
  });

  it('returns spicy entries when opted in', async () => {
    const seen = new Set<boolean>();
    for (let i = 0; i < 100; i++) {
      const body = (await (await app.request('/insult?type=build&spicy=1')).json()) as {
        spicy: boolean;
      };
      seen.add(body.spicy);
    }
    expect(seen.has(true)).toBe(true);
  });

  it('GET /insult/text is plain text ending in a newline', async () => {
    const res = await app.request('/insult/text?type=test');
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toBe('Mild test\n');
  });

  it('GET /insult/markdown is a blockquote', async () => {
    const res = await app.request('/insult/markdown?type=test');
    expect(res.headers.get('content-type')).toContain('text/markdown');
    expect(await res.text()).toBe('> Mild test\n');
  });

  it('is deterministic and cacheable with a seed', async () => {
    const a = await app.request('/insult?type=build&spicy=1&seed=abc');
    const b = await app.request('/insult?type=build&spicy=1&seed=abc');
    expect(await a.text()).toBe(await b.text());
    expect(a.headers.get('cache-control')).toBe('public, max-age=86400');
  });

  it('is not cacheable without a seed', async () => {
    const res = await app.request('/insult');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 503 JSON when the pool is empty', async () => {
    const res = await createApp([]).request('/insult');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'no insults available' });
  });
});

describe('other endpoints', () => {
  it('GET /count returns per-type counts', async () => {
    const body = (await (await app.request('/count')).json()) as {
      total: number;
      types: Record<string, { mild: number; spicy: number }>;
    };
    expect(body.total).toBe(4);
    expect(body.types.build).toEqual({ mild: 1, spicy: 1 });
  });

  it('GET /healthz returns ok', async () => {
    const res = await app.request('/healthz');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });

  it('returns 404 JSON for unknown paths', async () => {
    const res = await app.request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not found' });
  });

  it('returns 405 with Allow for non-GET methods', async () => {
    const res = await app.request('/insult', { method: 'POST' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
  });

  it('sends CORS and nosniff headers', async () => {
    const res = await app.request('/insult');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('runs an injected limiter before the routes', async () => {
    const limited = createApp(pool, {
      limiter: async (c) => c.json({ error: 'rate limit exceeded' }, 429),
    });
    expect((await limited.request('/insult')).status).toBe(429);
  });
});
