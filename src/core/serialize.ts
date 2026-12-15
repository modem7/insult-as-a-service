import type { Insult } from './types.js';

export function serializePool(pool: readonly Insult[]): string {
  if (pool.length === 0) return '[]\n';
  return `[\n${pool.map((i) => `  ${JSON.stringify(i)}`).join(',\n')}\n]\n`;
}
