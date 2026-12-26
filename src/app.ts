// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { countPool } from './core/count.js';
import { toJson, toMarkdown, toText } from './core/format.js';
import { parseParams } from './core/params.js';
import { pick } from './core/pick.js';
import type { Insult } from './core/types.js';

export interface AppOptions {
  /** Optional middleware run before every route (used for the Node image's rate limit). */
  limiter?: MiddlewareHandler;
}

type Format = 'json' | 'text' | 'markdown';

export function createApp(pool: readonly Insult[], options: AppOptions = {}): Hono {
  const app = new Hono();

  app.use('*', cors({ origin: '*', allowMethods: ['GET', 'HEAD', 'OPTIONS'] }));
  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      c.header('Allow', 'GET, HEAD, OPTIONS');
      return c.json({ error: 'method not allowed' }, 405);
    }
    await next();
  });
  if (options.limiter) app.use('*', options.limiter);

  const insult = (format: Format) => (c: Context) => {
    const params = parseParams(new URL(c.req.url).searchParams);
    const result = pick(pool, params);
    if (!result) {
      c.header('Cache-Control', 'no-store');
      return c.json({ error: 'no insults available' }, 503);
    }
    c.header('Cache-Control', params.seed !== undefined ? 'public, max-age=86400' : 'no-store');
    if (format === 'json') return c.json(toJson(result));
    if (format === 'text') return c.text(toText(result));
    return c.body(toMarkdown(result), 200, { 'Content-Type': 'text/markdown; charset=utf-8' });
  };

  app.get('/', insult('json'));
  app.get('/insult', insult('json'));
  app.get('/insult/text', insult('text'));
  app.get('/insult/markdown', insult('markdown'));

  app.get('/count', (c) => {
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(countPool(pool));
  });

  app.get('/healthz', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.text('ok');
  });

  app.notFound((c) => c.json({ error: 'not found' }, 404));

  return app;
}
