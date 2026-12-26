// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { containsProfanity } from '../src/core/profanity.js';
import type { Insult } from '../src/core/types.js';
import { shortfalls, validateInsults } from '../src/core/validate.js';

const ok: Insult = { text: 'A fine insult.', types: ['build'], spicy: false };

describe('containsProfanity', () => {
  it('matches whole words only', () => {
    expect(containsProfanity('what a shit build')).toBe(true);
    expect(containsProfanity('Bloody hell')).toBe(true);
    expect(containsProfanity('the class will assume a shell')).toBe(false);
  });
  it('sees through invisible format characters', () => {
    for (const c of ['\u00ad', '\u200b', '\u200c', '\u200d', '\u2060', '\ufeff']) {
      expect(containsProfanity(`what a sh${c}it build`)).toBe(true);
    }
  });
});

describe('validateInsults', () => {
  it('rejects invisible format characters', () => {
    for (const c of ['\u00ad', '\u200b', '\u200c', '\u200d', '\u2060', '\ufeff']) {
      expect(validateInsults([{ ...ok, text: `A fine${c} insult.` }]).length).toBeGreaterThan(0);
    }
  });
  it('flags a mild entry hiding a profane word behind a zero-width space', () => {
    const errors = validateInsults([{ ...ok, text: 'What a sh\u200bit build.' }]);
    expect(errors.some((e) => e.includes('mild entry contains profanity'))).toBe(true);
  });
  it('accepts a valid pool', () => {
    expect(validateInsults([ok])).toEqual([]);
  });
  it('rejects a non-array', () => {
    expect(validateInsults({})).toEqual(['pool must be an array']);
  });
  it('rejects malformed entries', () => {
    expect(validateInsults([{ text: 1, types: [], spicy: 'no' }]).length).toBeGreaterThan(0);
  });
  it('rejects empty and over-long text', () => {
    expect(validateInsults([{ ...ok, text: '' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'x'.repeat(201) }]).length).toBeGreaterThan(0);
  });
  it('rejects control characters and newlines', () => {
    expect(validateInsults([{ ...ok, text: 'two\nlines' }]).length).toBeGreaterThan(0);
  });
  it('rejects unknown or empty types', () => {
    expect(validateInsults([{ ...ok, types: ['nope'] }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, types: [] }]).length).toBeGreaterThan(0);
  });
  it('rejects case-insensitive duplicates', () => {
    const errs = validateInsults([ok, { ...ok, text: 'a FINE insult.' }]);
    expect(errs.some((e) => e.includes('duplicate'))).toBe(true);
  });
  it('rejects profanity in mild entries but allows it in spicy ones', () => {
    expect(validateInsults([{ ...ok, text: 'This is shit.' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'This is shit.', spicy: true }])).toEqual([]);
  });
  it('catches inflected profanity and compounds in mild entries', () => {
    for (const text of ['Fucks sake.', 'Total dumbass move.', 'Stop bullshitting me.']) {
      expect(validateInsults([{ ...ok, text }]).length).toBeGreaterThan(0);
    }
    expect(validateInsults([{ ...ok, text: 'The assertion class passed.' }])).toEqual([]);
  });
  it('rejects whitespace-only text and hidden control characters', () => {
    expect(validateInsults([{ ...ok, text: '   ' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'Bad\u009bescape' }]).length).toBeGreaterThan(0);
    expect(validateInsults([{ ...ok, text: 'Flip\u202eed' }]).length).toBeGreaterThan(0);
  });
});

describe('shortfalls', () => {
  const targets = {
    build: { mild: 2, spicy: 1 },
    test: { mild: 0, spicy: 0 },
    lint: { mild: 0, spicy: 0 },
    deploy: { mild: 0, spicy: 0 },
    timeout: { mild: 0, spicy: 0 },
    general: { mild: 0, spicy: 0 },
  };
  it('reports each type and tone below its minimum', () => {
    expect(shortfalls([ok], targets)).toEqual(['build: mild 1/2', 'build: spicy 0/1']);
  });
  it('reports nothing when minimums are met', () => {
    const pool: Insult[] = [
      ok,
      { ...ok, text: 'Another one.' },
      { ...ok, text: 'Spicy one, damn.', spicy: true },
    ];
    expect(shortfalls(pool, targets)).toEqual([]);
  });
});
