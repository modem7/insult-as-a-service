// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { fnv1a, pick } from '../src/core/pick.js';
import type { Insult } from '../src/core/types.js';

const pool: Insult[] = [
  { text: 'mild build a', types: ['build'], spicy: false },
  { text: 'mild build b', types: ['build'], spicy: false },
  { text: 'spicy build', types: ['build'], spicy: true },
  { text: 'mild general', types: ['general'], spicy: false },
  { text: 'spicy general', types: ['general'], spicy: true },
  { text: 'mild test', types: ['test'], spicy: false },
];

describe('fnv1a', () => {
  it('is stable and unsigned', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    expect(fnv1a('abc')).toBeGreaterThanOrEqual(0);
  });
});

describe('pick', () => {
  it('returns only mild entries of the requested type by default', () => {
    for (let i = 0; i < 50; i++) {
      const r = pick(pool, { type: 'build', spicy: false });
      expect(r?.type).toBe('build');
      expect(r?.spicy).toBe(false);
    }
  });

  it('includes spicy entries when opted in', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = pick(pool, { type: 'build', spicy: true });
      if (r) seen.add(r.insult);
    }
    expect(seen.has('spicy build')).toBe(true);
    expect(seen.has('mild build a')).toBe(true);
  });

  it('falls back to general when the type has no entries', () => {
    const r = pick(pool, { type: 'lint', spicy: false });
    expect(r).toEqual({ insult: 'mild general', type: 'general', spicy: false });
  });

  it('returns null when nothing matches, even after fallback', () => {
    expect(pick([], { type: 'build', spicy: false })).toBeNull();
    const onlySpicy: Insult[] = [{ text: 'x', types: ['general'], spicy: true }];
    expect(pick(onlySpicy, { type: 'general', spicy: false })).toBeNull();
  });

  it('is deterministic for the same seed, type and tone', () => {
    const a = pick(pool, { type: 'build', spicy: true, seed: 'abc123' });
    const b = pick(pool, { type: 'build', spicy: true, seed: 'abc123' });
    expect(a).toEqual(b);
  });

  it('uses the injected random source when there is no seed', () => {
    const first = pick(pool, { type: 'build', spicy: false }, () => 0);
    const last = pick(pool, { type: 'build', spicy: false }, () => 0.999);
    expect(first?.insult).toBe('mild build a');
    expect(last?.insult).toBe('mild build b');
  });
});
