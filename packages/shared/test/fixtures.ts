import type { BagState, MatchConfig, Participant } from '../src';

let n = 0;
export const id = () => `id-${++n}`;

export const P = (id: string, side: 'A' | 'B', slot: 0 | 1 = 0): Participant => ({
  id,
  name: id,
  side,
  slot,
  registered: true,
  marker: side === 'A' ? 'circle' : 'square',
});

export function singles(over: Partial<MatchConfig> = {}): MatchConfig {
  return {
    id: 'm1',
    format: 'singles',
    environment: 'outdoor',
    kind: 'ranked',
    rules: 'standard-21',
    target: 21,
    firstThrower: 'A',
    defaultMode: 'quick',
    participants: [P('alice', 'A'), P('bob', 'B')],
    sideNames: { A: 'Alice', B: 'Bob' },
    createdAt: '2026-01-01T00:00:00Z',
    ...over,
  };
}

export function doubles(over: Partial<MatchConfig> = {}): MatchConfig {
  return singles({
    format: 'doubles',
    participants: [P('a1', 'A', 0), P('a2', 'A', 1), P('b1', 'B', 0), P('b2', 'B', 1)],
    ...over,
  });
}

export const HOLE: BagState = { result: 'hole' };
export const MISS: BagState = { result: 'miss' };
export const FOUL: BagState = { result: 'foul' };
export const board = (x: number, y: number): BagState => ({ result: 'board', point: { x, y } });
/** Inside the v1 blocker zone. */
export const BLOCK = board(0.5, 0.35);
/** On the board, outside the zone. */
export const SIDE = board(0.1, 0.8);
