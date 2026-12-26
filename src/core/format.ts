// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import type { FailureType, PickResult } from './types.js';

export function toJson(r: PickResult): { insult: string; type: FailureType; spicy: boolean } {
  return { insult: r.insult, type: r.type, spicy: r.spicy };
}

export function toText(r: PickResult): string {
  return `${r.insult}\n`;
}

export function toMarkdown(r: PickResult): string {
  return `> ${r.insult}\n`;
}
