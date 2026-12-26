// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { MAX_SEED, parseParams } from '../src/core/params.js';

const q = (s: string) => new URLSearchParams(s);

describe('parseParams', () => {
  it('defaults to general, mild, no seed', () => {
    expect(parseParams(q(''))).toEqual({ type: 'general', spicy: false });
  });
  it('accepts a known type case-insensitively', () => {
    expect(parseParams(q('type=TEST')).type).toBe('test');
  });
  it('falls back to general for an unknown type', () => {
    expect(parseParams(q('type=banana')).type).toBe('general');
  });
  it('treats 1 and true as spicy, anything else as mild', () => {
    expect(parseParams(q('spicy=1')).spicy).toBe(true);
    expect(parseParams(q('spicy=true')).spicy).toBe(true);
    expect(parseParams(q('spicy=0')).spicy).toBe(false);
    expect(parseParams(q('spicy=yes')).spicy).toBe(false);
  });
  it('keeps a valid seed', () => {
    expect(parseParams(q('seed=abc')).seed).toBe('abc');
    expect(parseParams(q(`seed=${'a'.repeat(MAX_SEED)}`)).seed).toHaveLength(MAX_SEED);
  });
  it('ignores an empty or over-long seed', () => {
    expect(parseParams(q('seed=')).seed).toBeUndefined();
    expect(parseParams(q(`seed=${'a'.repeat(MAX_SEED + 1)}`)).seed).toBeUndefined();
  });
});
