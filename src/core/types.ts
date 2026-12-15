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
