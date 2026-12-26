// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import type { FailureType, Insult, PickOptions, PickResult } from './types.js';

/** 32-bit FNV-1a hash, returned as an unsigned integer. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function candidates(pool: readonly Insult[], type: FailureType, spicy: boolean): Insult[] {
  return pool.filter((i) => i.types.includes(type) && (spicy || !i.spicy));
}

export function pick(
  pool: readonly Insult[],
  opts: PickOptions,
  random: () => number = Math.random,
): PickResult | null {
  let type = opts.type;
  let list = candidates(pool, type, opts.spicy);
  if (list.length === 0 && type !== 'general') {
    type = 'general';
    list = candidates(pool, type, opts.spicy);
  }
  if (list.length === 0) return null;

  const index =
    opts.seed !== undefined
      ? fnv1a(`${opts.seed}|${type}|${opts.spicy ? 1 : 0}`) % list.length
      : Math.floor(random() * list.length);
  const chosen = list[index] as Insult;
  return { insult: chosen.text, type, spicy: chosen.spicy };
}
