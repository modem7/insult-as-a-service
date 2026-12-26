// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import insults from '../data/insults.json' with { type: 'json' };
import targets from '../data/targets.json' with { type: 'json' };
import { type Insult, TYPES } from '../src/core/types.js';
import { shortfalls, type TargetMap, validateInsults } from '../src/core/validate.js';

describe('data/insults.json', () => {
  it('passes structural validation', () => {
    expect(validateInsults(insults)).toEqual([]);
  });

  it.each(TYPES)('meets the minimum count for %s', (type) => {
    const missing = shortfalls(insults as Insult[], targets as TargetMap).filter((m) =>
      m.startsWith(`${type}:`),
    );
    expect(missing).toEqual([]);
  });
});
