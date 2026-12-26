// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { readFileSync, writeFileSync } from 'node:fs';
import { serializePool } from '../src/core/serialize.js';
import type { Insult } from '../src/core/types.js';
import { validateInsults } from '../src/core/validate.js';

const DATA = new URL('../data/insults.json', import.meta.url);

const batchPath = process.argv[2];
if (!batchPath) {
  console.error('usage: tsx scripts/add.ts <batch.json>');
  process.exit(2);
}

const existing = JSON.parse(readFileSync(DATA, 'utf8')) as Insult[];
const batch = JSON.parse(readFileSync(batchPath, 'utf8')) as Insult[];
const merged = [...existing, ...batch];

const errors = validateInsults(merged);
if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\nNothing written. ${errors.length} problem(s).`);
  process.exit(1);
}

writeFileSync(DATA, serializePool(merged));
console.log(`Added ${batch.length}. Pool is now ${merged.length}.`);
