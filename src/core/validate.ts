// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { countPool } from './count.js';
import { containsProfanity } from './profanity.js';
import { type FailureType, type Insult, TYPES } from './types.js';

export interface Minimums {
  mild: number;
  spicy: number;
}
export type TargetMap = Record<FailureType, Minimums>;

// biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

// Unicode format characters (zero-width space and joiners, soft hyphen, word joiner, BOM, bidi marks).
// They are invisible, so they can hide a profane word from the \b check.
const FORMAT = /\p{Cf}/u;

export function validateInsults(pool: unknown): string[] {
  if (!Array.isArray(pool)) return ['pool must be an array'];
  const errors: string[] = [];
  const seen = new Set<string>();

  pool.forEach((entry: unknown, index) => {
    const at = `entry ${index}`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${at}: must be an object`);
      return;
    }
    const { text, types, spicy } = entry as Record<string, unknown>;

    if (typeof spicy !== 'boolean') errors.push(`${at}: spicy must be a boolean`);
    if (!Array.isArray(types) || types.length === 0) {
      errors.push(`${at}: types must be a non-empty array`);
    } else if (!types.every((t) => (TYPES as readonly unknown[]).includes(t))) {
      errors.push(`${at}: unknown type in ${JSON.stringify(types)}`);
    }

    if (typeof text !== 'string') {
      errors.push(`${at}: text must be a string`);
      return;
    }
    if (text.trim().length < 1 || text.length > 200) {
      errors.push(`${at}: text must be 1 to 200 characters`);
    }
    if (CONTROL.test(text)) errors.push(`${at}: text has control characters or a newline`);
    if (FORMAT.test(text)) errors.push(`${at}: text has invisible format characters`);
    const key = text.trim().toLowerCase();
    if (seen.has(key)) errors.push(`${at}: duplicate text "${text}"`);
    seen.add(key);
    if (spicy === false && containsProfanity(text)) {
      errors.push(`${at}: mild entry contains profanity: "${text}"`);
    }
  });

  return errors;
}

export function shortfalls(pool: readonly Insult[], targets: TargetMap): string[] {
  const counts = countPool(pool).types;
  const out: string[] = [];
  for (const type of TYPES) {
    for (const tone of ['mild', 'spicy'] as const) {
      const have = counts[type][tone];
      const need = targets[type][tone];
      if (have < need) out.push(`${type}: ${tone} ${have}/${need}`);
    }
  }
  return out;
}
