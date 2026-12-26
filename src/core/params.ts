// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { type FailureType, TYPES } from './types.js';

export const MAX_SEED = 128;

export interface Params {
  type: FailureType;
  spicy: boolean;
  seed?: string;
}

export function parseParams(query: URLSearchParams): Params {
  const rawType = (query.get('type') ?? '').toLowerCase();
  const type = (TYPES as readonly string[]).includes(rawType)
    ? (rawType as FailureType)
    : 'general';

  const rawSpicy = (query.get('spicy') ?? '').toLowerCase();
  const spicy = rawSpicy === '1' || rawSpicy === 'true';

  const rawSeed = query.get('seed');
  const seed =
    rawSeed !== null && rawSeed.length > 0 && rawSeed.length <= MAX_SEED ? rawSeed : undefined;

  return { type, spicy, seed };
}
