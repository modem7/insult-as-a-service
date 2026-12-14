import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import type { Insult } from './core/types.js';
import { rateLimit } from './ratelimit.js';

const port = Number(process.env.PORT ?? 3000);
const limit = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 0);

const limiter =
  limit > 0
    ? rateLimit({
        limit,
        windowMs: 60_000,
        key: (c) =>
          c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
          getConnInfo(c).remote.address ||
          'unknown',
      })
    : undefined;

const app = createApp(insults as Insult[], { limiter });

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`insult-as-a-service listening on :${info.port}`);
});
