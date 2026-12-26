// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { countPool } from '../src/core/count.js';
import type { Insult } from '../src/core/types.js';

describe('countPool', () => {
  it('counts per type and tone, with multi-type entries counted in each type', () => {
    const pool: Insult[] = [
      { text: 'a', types: ['build', 'lint'], spicy: false },
      { text: 'b', types: ['build'], spicy: true },
      { text: 'c', types: ['general'], spicy: false },
    ];
    const c = countPool(pool);
    expect(c.total).toBe(3);
    expect(c.types.build).toEqual({ mild: 1, spicy: 1 });
    expect(c.types.lint).toEqual({ mild: 1, spicy: 0 });
    expect(c.types.general).toEqual({ mild: 1, spicy: 0 });
    expect(c.types.deploy).toEqual({ mild: 0, spicy: 0 });
  });
});
