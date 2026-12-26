// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
export const TYPES = ['build', 'test', 'lint', 'deploy', 'timeout', 'general'] as const;

export type FailureType = (typeof TYPES)[number];

export interface Insult {
  text: string;
  types: FailureType[];
  spicy: boolean;
}

export interface PickOptions {
  type: FailureType;
  spicy: boolean;
  seed?: string;
}

export interface PickResult {
  insult: string;
  type: FailureType;
  spicy: boolean;
}
