// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { type FailureType, type Insult, TYPES } from './types.js';

export interface CountResult {
  total: number;
  types: Record<FailureType, { mild: number; spicy: number }>;
}

export function countPool(pool: readonly Insult[]): CountResult {
  const types = Object.fromEntries(
    TYPES.map((t) => [t, { mild: 0, spicy: 0 }]),
  ) as CountResult['types'];
  for (const insult of pool) {
    for (const t of new Set(insult.types)) {
      types[t][insult.spicy ? 'spicy' : 'mild']++;
    }
  }
  return { total: pool.length, types };
}
