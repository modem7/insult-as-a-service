// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import insults from '../data/insults.json' with { type: 'json' };
import { createApp } from './app.js';
import { workerRateLimit } from './cfratelimit.js';
import type { Insult } from './core/types.js';

// Matches `period` of the RATE_LIMITER binding in wrangler.toml.
const app = createApp(insults as Insult[], { limiter: workerRateLimit(60) });

export default app;
