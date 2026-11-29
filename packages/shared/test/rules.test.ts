import { describe, expect, it } from 'vitest';
import {
  ACHIEVABLE_RAW_TOTALS,
  computeMatch,
  confirmQuick,
  correctQuickRound,
  currentDetailed,
  finishDetailed,
  isAchievableRaw,
  logThrow,
  moveBag,
  newDraft,
  previewQuick,
  roundFacts,
  scoreRound,
  setMode,
  snapshot,
  undo,
  throwerForSeq,
  type MatchDraft,
} from '../src';
import { BLOCK, HOLE, MISS, SIDE, board, doubles, id, singles } from './fixtures';

function quick(d: MatchDraft, pairs: Array<[number, number]>) {
  return pairs.reduce((acc, [a, b]) => confirmQuick(acc, a, b, id), d);
}

describe('round scoring', () => {
  it('7–4 cancels to +3 for the first side', () => {
    const o = scoreRound(7, 4, 'A');
    expect(o).toMatchObject({ pointsA: 3, pointsB: 0, winner: 'A', nextOpener: 'A' });
    expect(previewQuick(7, 4, 'B')?.nextOpener).toBe('A');
  });

  it('a tied round scores nothing and preserves the opener', () => {
    expect(scoreRound(5, 5, 'B')).toMatchObject({ pointsA: 0, pointsB: 0, winner: null, nextOpener: 'B' });
    let d = newDraft(singles({ firstThrower: 'B' }));
    d = quick(d, [[6, 6]]);
    expect(snapshot(d).nextOpener).toBe('B');
  });

  it('round winner opens the next round', () => {
    let d = newDraft(singles({ firstThrower: 'A' }));
    d = quick(d, [[2, 6]]);
    expect(snapshot(d).nextOpener).toBe('B');
  });

  it('rejects impossible totals such as 11', () => {
    expect(isAchievableRaw(11)).toBe(false);
    expect(ACHIEVABLE_RAW_TOTALS).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
    expect(() => scoreRound(11, 0, 'A')).toThrow(/not possible/);
    expect(() => confirmQuick(newDraft(singles()), 11, 3, id)).toThrow();
    expect(previewQuick(11, 3, 'A')).toBeNull();
  });

  it('18–16 match ends at 22–16 after a +4 round', () => {
    let d = newDraft(singles());
    d = quick(d, [
      [9, 0], // 9–0
      [0, 9], // 9–9
      [7, 0], // 16–9
      [0, 7], // 16–16
      [2, 0], // 18–16
    ]);
    expect(snapshot(d)).toMatchObject({ scoreA: 18, scoreB: 16, finished: false });
    d = confirmQuick(d, 4, 0, id);
    expect(snapshot(d)).toMatchObject({ scoreA: 22, scoreB: 16, finished: true, winner: 'A' });
    expect(() => confirmQuick(d, 1, 0, id)).toThrow(/over/);
  });

  it('only finishes after a complete round (no mid-round finish)', () => {
    let d = newDraft(singles({ defaultMode: 'detailed' }));
    d = quick(setMode(d, 'quick'), [[12, 0], [9, 0]]); // 21
    expect(snapshot(d).finished).toBe(true);
  });
});

describe('throw sequencing', () => {
  for (const opener of ['A', 'B'] as const) {
    it(`8 legal throws alternate correctly when ${opener} opens`, () => {
      let d = setMode(newDraft(singles({ firstThrower: opener })), 'detailed');
      const sides: string[] = [];
      for (let i = 0; i < 8; i++) {
        sides.push(currentDetailed(d).state.nextSide!);
        d = logThrow(d, SIDE, id(), id());
      }
      const expected = Array.from({ length: 8 }, (_, i) => throwerForSeq(i, opener));
      expect(sides).toEqual(expected);
      expect(sides[0]).toBe(opener);
      expect(currentDetailed(d).state.complete).toBe(true);
      expect(() => logThrow(d, SIDE, id(), id())).toThrow(/eight/);
    });
  }

  it('undo after a miss restores the previous state and thrower', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    d = logThrow(d, SIDE, id(), id()); // A
    const before = currentDetailed(d);
    expect(before.nextPlayerId).toBe('bob');
    d = logThrow(d, MISS, id(), id()); // B misses
    expect(currentDetailed(d).nextPlayerId).toBe('alice');
    d = undo(d);
    const after = currentDetailed(d);
    expect(after.nextPlayerId).toBe('bob');
    expect(after.state.throwsLogged).toBe(1);
  });

  it('blocks double submission of the same input', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    const actionId = id();
    d = logThrow(d, SIDE, actionId, id());
    const again = logThrow(d, SIDE, actionId, id());
    expect(again).toBe(d);
    expect(currentDetailed(again).state.throwsLogged).toBe(1);
  });

  it('a knocked-in bag keeps its original thrower and placement; edits never consume a throw', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    const first = id();
    d = logThrow(d, board(0.5, 0.3), id(), first); // alice, near hole
    const bobThrow = id();
    d = logThrow(d, SIDE, id(), bobThrow); // bob
    const nextBefore = currentDetailed(d).nextPlayerId;
    d = moveBag(d, first, HOLE, id(), id(), bobThrow); // bob knocks alice's bag in
    const cur = currentDetailed(d);
    expect(cur.nextPlayerId).toBe(nextBefore); // edit mode did not advance
    expect(cur.state.throwsLogged).toBe(2);
    const bag = cur.state.bags.find((b) => b.throw.id === first)!;
    expect(bag.throw.playerId).toBe('alice');
    expect(bag.throw.initial).toEqual(board(0.5, 0.3));
    expect(bag.final).toEqual(HOLE);
    expect(cur.state.rawA).toBe(3); // raw from final state only
  });

  it('a movement can only be linked to a later throw', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    const a = id();
    d = logThrow(d, SIDE, id(), a);
    const b = id();
    d = logThrow(d, SIDE, id(), b);
    expect(() => moveBag(d, b, MISS, id(), id(), a)).toThrow(/later throw/);
  });

  it('cannot switch modes mid-round; switching between rounds preserves round data', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    d = logThrow(d, SIDE, id(), id());
    expect(() => setMode(d, 'quick')).toThrow();
    d = undo(d);
    d = setMode(d, 'quick');
    d = confirmQuick(d, 3, 1, id);
    d = setMode(d, 'detailed');
    for (let i = 0; i < 8; i++) d = logThrow(d, i % 2 ? HOLE : SIDE, id(), id());
    d = finishDetailed(d, id);
    expect(d.rounds.map((r) => r.mode)).toEqual(['quick', 'detailed']);
    expect(d.rounds[0]!.actions).toBeUndefined();
    expect(snapshot(d).outcomes[1]).toMatchObject({ rawA: 4, rawB: 12 });
  });

  it('draft is plain JSON and resumes after restart', () => {
    let d = setMode(newDraft(singles()), 'detailed');
    d = logThrow(d, SIDE, id(), id());
    d = logThrow(d, HOLE, id(), id());
    const restored: MatchDraft = JSON.parse(JSON.stringify(d));
    expect(currentDetailed(restored).nextPlayerId).toBe('alice');
    expect(currentDetailed(restored).state.rawB).toBe(3);
    const cont = logThrow(restored, MISS, id(), id());
    expect(currentDetailed(cont).state.throwsLogged).toBe(3);
  });

  it('corrections reflow later openers while editable', () => {
    let d = quick(newDraft(singles()), [[6, 3], [1, 1], [0, 3]]);
    // round 1 corrected to a B win: round 2 opener becomes B, tie keeps B, etc.
    d = correctQuickRound(d, 1, 0, 3);
    expect(d.rounds.map((r) => r.opener)).toEqual(['A', 'B', 'B']);
    expect(snapshot(d)).toMatchObject({ scoreA: 0, scoreB: 6 });
  });
});

describe('doubles', () => {
  it('active pitchers alternate ends each round and raw PPR goes to who pitched', () => {
    let d = quick(newDraft(doubles()), [[7, 4], [3, 3], [12, 0], [0, 5]]);
    const pitchers = d.rounds.map((r) => r.pitchers);
    expect(pitchers).toEqual([
      { A: 'a1', B: 'b1' },
      { A: 'a2', B: 'b2' },
      { A: 'a1', B: 'b1' },
      { A: 'a2', B: 'b2' },
    ]);
    const facts = roundFacts(d.config, d.rounds, { A: 1500, B: 1500 }, '2026-01-01');
    const a1 = facts.filter((f) => f.playerId === 'a1');
    expect(a1.map((f) => f.rawFor)).toEqual([7, 12]);
    const b2 = facts.filter((f) => f.playerId === 'b2');
    expect(b2.map((f) => f.rawFor)).toEqual([3, 5]);
  });

  it('server-side replay rejects a round with the wrong pitchers', () => {
    const d = quick(newDraft(doubles()), [[1, 0]]);
    const bad = [{ ...d.rounds[0]!, pitchers: { A: 'a2', B: 'b1' } }];
    expect(() => computeMatch(d.config, bad)).toThrow(/rotation/);
  });
});

describe('quick rounds in analytics', () => {
  it('quick rounds count for PPR, zero rounds included, with empty bag data', () => {
    const d = quick(newDraft(singles()), [[0, 4], [5, 0]]);
    const facts = roundFacts(d.config, d.rounds, { A: 1500, B: 1500 }, '2026-01-01').filter((f) => f.playerId === 'alice');
    expect(facts.map((f) => f.rawFor)).toEqual([0, 5]);
    expect(facts.every((f) => f.mode === 'quick')).toBe(true);
    expect(d.rounds.every((r) => r.actions === undefined)).toBe(true);
  });
});

// Keep BLOCK referenced for fixtures linting
void BLOCK;
