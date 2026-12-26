// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { serializePool } from '../src/core/serialize.js';

describe('serializePool', () => {
  it('writes one entry per line', () => {
    const out = serializePool([
      { text: 'a', types: ['build'], spicy: false },
      { text: 'b', types: ['test', 'lint'], spicy: true },
    ]);
    expect(out).toBe(
      '[\n  {"text":"a","types":["build"],"spicy":false},\n  {"text":"b","types":["test","lint"],"spicy":true}\n]\n',
    );
    expect(JSON.parse(out)).toHaveLength(2);
  });
  it('writes an empty pool as []', () => {
    expect(serializePool([])).toBe('[]\n');
  });
});
