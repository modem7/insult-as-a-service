// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import { rateLimitKey } from './core/clientip.js';
import type { Insult } from './core/types.js';
import { rateLimit } from './ratelimit.js';

const port = Number(process.env.PORT ?? 3000);
const limit = Number(process.env.RATE_LIMIT_PER_MINUTE ?? 0);

// The socket address is the default key because X-Forwarded-For can be spoofed by any client.
// Behind a reverse proxy, set TRUST_PROXY=true to key on the rightmost X-Forwarded-For entry,
// which is the one your proxy appended. IPv6 clients are keyed on their /64 prefix, so rotating
// addresses inside one subnet does not dodge the limit.
const trustProxy = process.env.TRUST_PROXY === 'true';

const clientKey = (c: Context): string => {
  if (trustProxy) {
    const parts = c.req.header('x-forwarded-for')?.split(',') ?? [];
    const last = parts[parts.length - 1]?.trim();
    if (last) return rateLimitKey(last);
  }
  return rateLimitKey(getConnInfo(c).remote.address);
};

const limiter = limit > 0 ? rateLimit({ limit, windowMs: 60_000, key: clientKey }) : undefined;

const app = createApp(insults as Insult[], { limiter });

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`insult-as-a-service listening on :${info.port}`);
});
