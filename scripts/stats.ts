// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { readFileSync } from 'node:fs';
import { countPool } from '../src/core/count.js';
import { type Insult, TYPES } from '../src/core/types.js';
import type { TargetMap } from '../src/core/validate.js';

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const pool = read('insults.json') as Insult[];
const targets = read('targets.json') as TargetMap;
const counts = countPool(pool);

console.log(`total: ${counts.total}`);
for (const t of TYPES) {
  const c = counts.types[t];
  const m = targets[t];
  const flag = c.mild >= m.mild && c.spicy >= m.spicy ? 'ok ' : 'LOW';
  console.log(`${flag} ${t.padEnd(8)} mild ${c.mild}/${m.mild}  spicy ${c.spicy}/${m.spicy}`);
}
