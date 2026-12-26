// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { toJson, toMarkdown, toText } from '../src/core/format.js';

const r = { insult: 'Nice try.', type: 'build', spicy: false } as const;

describe('formatters', () => {
  it('toJson exposes insult, type and spicy only', () => {
    expect(toJson(r)).toEqual({ insult: 'Nice try.', type: 'build', spicy: false });
  });
  it('toText ends with a newline', () => {
    expect(toText(r)).toBe('Nice try.\n');
  });
  it('toMarkdown is a blockquote', () => {
    expect(toMarkdown(r)).toBe('> Nice try.\n');
  });
});
