import { describe, expect, it } from 'vitest';
import {
  DEFENSE_V1,
  applyElo,
  choosePool,
  computeDefense,
  expectedOpponentPpr,
  expectedScore,
  filterFacts,
  inBlockerZone,
  placementSamples,
  pprSplits,
  rankRows,
  HOLE_FRONT_Y,
  type DefenseRoundInput,
  type DetailedAction,
  type PlayerRoundFact,
  type BagState,
} from '../src';
import { BLOCK, HOLE, MISS, SIDE, board } from './fixtures';

describe('Elo', () => {
  it('matches the spec formula', () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5);
    const r = applyElo({}, ['a'], ['b'], 'A');
    expect(r.after).toEqual({ a: 1516, b: 1484 });
  });
  it('doubles uses team mean and applies the team delta to each member', () => {
    const r = applyElo({ a1: 1600, a2: 1400, b1: 1500, b2: 1500 }, ['a1', 'a2'], ['b1', 'b2'], 'B');
    expect(r.teamRatingA).toBe(1500);
    expect(r.deltaA).toBeCloseTo(-16);
    expect(r.after.a1).toBeCloseTo(1584);
    expect(r.after.a2).toBeCloseTo(1384);
    expect(r.after.b2).toBeCloseTo(1516);
  });
});

const fact = (over: Partial<PlayerRoundFact>): PlayerRoundFact => ({
  playerId: 'p',
  matchId: 'm',
  roundNumber: 1,
  playedAt: '2026-03-01T00:00:00Z',
  format: 'singles',
  environment: 'outdoor',
  mode: 'quick',
  rawFor: 5,
  rawAgainst: 3,
  opponentPreRating: 1500,
  opponentIds: ['o'],
  ...over,
});

describe('PPR splits on known fixtures', () => {
  const facts = [
    fact({ environment: 'indoor', rawFor: 9, rawAgainst: 1, opponentPreRating: 1350 }),
    fact({ environment: 'indoor', rawFor: 3, rawAgainst: 3, opponentPreRating: 1850 }),
    fact({ environment: 'outdoor', rawFor: 0, rawAgainst: 6, opponentPreRating: 1650 }),
    fact({ environment: 'unknown', rawFor: 6, rawAgainst: 2, opponentPreRating: 1450 }),
  ];
  it('indoor / outdoor / unknown buckets', () => {
    const s = pprSplits(facts);
    expect(s.overall.rounds).toBe(4);
    expect(s.overall.scoredPpr).toBe(4.5);
    expect(s.byEnvironment.indoor).toMatchObject({ rounds: 2, scoredPpr: 6, allowedPpr: 2, netPerRound: 4 });
    expect(s.byEnvironment.outdoor.scoredPpr).toBe(0); // zero round counted
    expect(s.byEnvironment.unknown.rounds).toBe(1);
  });
  it('opponent rating bands', () => {
    const s = pprSplits(facts);
    expect(s.byOpponentBand['<1400'].scoredPpr).toBe(9);
    expect(s.byOpponentBand['1400-1599'].scoredPpr).toBe(6);
    expect(s.byOpponentBand['1600-1799'].scoredPpr).toBe(0);
    expect(s.byOpponentBand['1800+'].scoredPpr).toBe(3);
  });
  it('filters', () => {
    expect(filterFacts(facts, { environment: 'indoor' })).toHaveLength(2);
    expect(filterFacts(facts, { environment: 'all', format: 'doubles' })).toHaveLength(0);
  });
});

describe('leaderboard ranking', () => {
  it('uses competition ranking with sample-size display order', () => {
    const r = rankRows([
      { profileId: '1', handle: 'c', value: 6.04, sample: 10 },
      { profileId: '2', handle: 'a', value: 6.0, sample: 50 },
      { profileId: '3', handle: 'b', value: 7, sample: 5 },
      { profileId: '4', handle: 'd', value: 5, sample: 5 },
    ]);
    expect(r.map((x) => [x.handle, x.rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['d', 4],
    ]);
  });
});

describe('defense baselines', () => {
  it('shrinks toward the pool with 30 pseudo-rounds', () => {
    expect(expectedOpponentPpr({ rounds: 30, points: 300 }, 6)).toBe(8);
    expect(expectedOpponentPpr({ rounds: 0, points: 0 }, 6)).toBe(6);
  });
  it('falls back env → singles → initial prior (calibrating)', () => {
    expect(choosePool({ rounds: 100, points: 700 }, { rounds: 500, points: 2500 })).toMatchObject({ ppr: 7, source: 'environment' });
    expect(choosePool({ rounds: 99, points: 700 }, { rounds: 500, points: 2500 })).toMatchObject({ ppr: 5, source: 'singles' });
    expect(choosePool({ rounds: 10, points: 70 }, { rounds: 50, points: 250 })).toMatchObject({
      ppr: 6,
      source: 'initial_prior',
      calibrating: true,
    });
  });
});

const dRound = (over: Partial<DefenseRoundInput>): DefenseRoundInput => ({
  opponentId: 'o1',
  playedAt: '2026-03-01T00:00:00Z',
  environment: 'outdoor',
  detailed: false,
  expectedOpponentPpr: 6,
  poolPprAtStart: 6,
  actualOpponentRaw: 6,
  placementOpportunities: 0,
  placementConversions: 0,
  calibrating: false,
  ...over,
});

describe('defense rating', () => {
  it('spec example: expected 8.0, actual 6.0 → +2.0 suppressed before stabilization', () => {
    const d = computeDefense([dRound({ expectedOpponentPpr: 8, actualOpponentRaw: 6 })]);
    expect(d.avgSuppression).toBe(2);
    // stabilized 2 * 1/31; 50 + 15 * 0.0645
    expect(d.suppressionScore).toBeCloseTo(50 + (15 * 2) / 31, 6);
  });

  it('a strong opponent held below baseline earns suppression despite allowing more than the field', () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      dRound({ playedAt: `2026-03-${String(i + 1).padStart(2, '0')}`, expectedOpponentPpr: 9, poolPprAtStart: 6, actualOpponentRaw: 7 }),
    );
    const d = computeDefense(rows);
    expect(d.avgSuppression).toBe(2);
    expect(d.avgPrevention).toBe(-1);
    expect(d.suppressionScore!).toBeGreaterThan(50);
    expect(d.preventionScore!).toBeLessThan(50);
    expect(d.rawAllowedPpr).toBe(7);
  });

  it('a weaker opponent with lower raw PPR is not automatically good defense', () => {
    const rows = Array.from({ length: 30 }, () => dRound({ expectedOpponentPpr: 3, poolPprAtStart: 6, actualOpponentRaw: 4 }));
    const d = computeDefense(rows);
    expect(d.preventionScore!).toBeGreaterThan(50); // allowed less than the field
    expect(d.suppressionScore!).toBeLessThan(50); // but more than this opponent's norm
  });

  it('caps each opponent at their last 40 rounds', () => {
    const rows = Array.from({ length: 50 }, (_, i) =>
      dRound({ playedAt: `2026-01-01T00:${String(i).padStart(2, '0')}:00Z`, actualOpponentRaw: i < 10 ? 0 : 6 }),
    );
    const d = computeDefense(rows);
    expect(d.rounds).toBe(40);
    expect(d.avgSuppression).toBe(0); // the 10 oldest zero rounds were dropped
  });

  it('full vs provisional qualification', () => {
    const many = (opps: number, placementOpps: number) =>
      Array.from({ length: 60 }, (_, i) =>
        dRound({
          opponentId: `o${i % opps}`,
          playedAt: `2026-02-01T00:${String(i).padStart(2, '0')}:00Z`,
          detailed: placementOpps > 0,
          placementOpportunities: placementOpps,
          placementConversions: placementOpps ? 1 : 0,
          expectedOpponentPpr: 7,
          actualOpponentRaw: 5,
        }),
      );
    const full = computeDefense(many(5, 1));
    expect(full.status).toBe('full');
    expect(full.full).not.toBeNull();
    const expected =
      0.65 * full.suppressionScore! + 0.2 * full.preventionScore! + 0.15 * full.placementScore!;
    expect(full.full).toBe(Math.round(expected * 10) / 10);

    const quickOnly = computeDefense(many(5, 0));
    expect(quickOnly.status).toBe('provisional');
    expect(quickOnly.full).toBeNull();
    expect(quickOnly.provisional).toBe(
      Math.round(((0.65 / 0.85) * quickOnly.suppressionScore! + (0.2 / 0.85) * quickOnly.preventionScore!) * 10) / 10,
    );
    expect(quickOnly.missing[0]).toMatch(/placement/);

    const fewOpponents = computeDefense(many(4, 1));
    expect(fewOpponents.status).toBe('provisional');
    expect(fewOpponents.missing.join()).toMatch(/opponents/);
  });

  it('placement stabilizes with a 20-opportunity prior at 25%', () => {
    const d = computeDefense([dRound({ placementOpportunities: 10, placementConversions: 10, detailed: true })]);
    const rate = (10 + 5) / 30;
    expect(d.placementScore).toBeCloseTo(50 + 100 * (rate - 0.25));
    expect(DEFENSE_V1.version).toBe('defense-v1');
  });
});

describe('blocker placement samples', () => {
  let n = 0;
  const t = (seq: number, initial: BagState, side: 'A' | 'B' = seq % 2 ? 'B' : 'A'): DetailedAction => ({
    kind: 'throw',
    actionId: `a${++n}`,
    throw: { id: `t${seq}`, seq, side, playerId: side === 'A' ? 'alice' : 'bob', initial, loggedAt: '' },
  });

  it('zone is half-open around the hole front edge', () => {
    expect(inBlockerZone({ x: 0.5 - 0.17, y: HOLE_FRONT_Y })).toBe(true);
    expect(inBlockerZone({ x: 0.5 + 0.17, y: 0.3 })).toBe(false);
    expect(inBlockerZone({ x: 0.5, y: HOLE_FRONT_Y + 0.22 })).toBe(false);
    expect(inBlockerZone({ x: 0.5, y: HOLE_FRONT_Y - 0.001 })).toBe(false);
  });

  it('counts opportunities only with a clear lane and an opponent throw next', () => {
    const actions = [t(0, BLOCK), t(1, SIDE), t(2, MISS), t(3, HOLE), t(4, SIDE), t(5, SIDE), t(6, SIDE), t(7, BLOCK)];
    const s = placementSamples(actions);
    expect(s[0]).toMatchObject({ opportunity: true, converted: true, via: 'new_bag' });
    expect(s.slice(1, 7).every((x) => !x.opportunity)).toBe(true); // lane blocked by throw 0
    expect(s[7]!.opportunity).toBe(false); // last throw: no opponent throw next
  });

  it('a miss, hole or non-blocking bag scores zero on the opportunity', () => {
    const s = placementSamples([t(0, MISS), t(1, HOLE), t(2, SIDE), t(3, SIDE)]);
    expect(s.map((x) => [x.opportunity, x.converted])).toEqual([
      [true, false],
      [true, false],
      [true, false],
      [true, false],
    ]);
  });

  it('linked own-bag movement into the zone converts; samples survive later edits', () => {
    const own = t(0, board(0.5, 0.7)); // alice short
    const opp = t(1, SIDE);
    const push = t(2, MISS); // alice's throw pushes her own bag forward into the zone
    const linked: DetailedAction = {
      kind: 'move',
      actionId: 'mv1',
      event: { id: 'e1', bagId: 't0', to: board(0.5, 0.4), causedByThrowId: 't2', at: '' },
    };
    const later: DetailedAction = { kind: 'move', actionId: 'mv2', event: { id: 'e2', bagId: 't0', to: MISS, at: '' } };
    const s = placementSamples([own, opp, push, linked, t(3, SIDE), later]);
    expect(s[2]).toMatchObject({ opportunity: true, converted: true, via: 'linked_move' });
    // Throw 3's snapshot sees the blocker that was there at the time.
    expect(s[3]!.opportunity).toBe(false);
  });
});
