import type { BagResult, Side } from './types';

export const BAGS_PER_SIDE = 4;
export const THROWS_PER_ROUND = BAGS_PER_SIDE * 2;
export const DEFAULT_TARGET = 21;

export const BAG_POINTS: Record<BagResult, number> = {
  hole: 3,
  board: 1,
  miss: 0,
  foul: 0,
};

export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export class RuleError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'RuleError';
  }
}
