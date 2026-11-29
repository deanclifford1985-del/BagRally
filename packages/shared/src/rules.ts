import type {
  MatchConfig,
  MatchSnapshot,
  Participant,
  RoundOutcome,
  RoundRecord,
  Side,
} from './types';
import { detailedRoundRaw } from './detailed';

import { BAGS_PER_SIDE, RuleError } from './constants';

/** Every raw total reachable with four bags: 3h + b where h + b ≤ 4. */
export const ACHIEVABLE_RAW_TOTALS: readonly number[] = (() => {
  const set = new Set<number>();
  for (let h = 0; h <= BAGS_PER_SIDE; h++) {
    for (let b = 0; h + b <= BAGS_PER_SIDE; b++) set.add(h * 3 + b);
  }
  return [...set].sort((a, b) => a - b);
})(); // [0,1,2,3,4,5,6,7,8,9,10,12]

export function isAchievableRaw(n: number): boolean {
  return Number.isInteger(n) && ACHIEVABLE_RAW_TOTALS.includes(n);
}

/** All (holes, boards) combinations that produce a raw total; useful for UI hints. */
export function bagCombosFor(total: number): Array<{ holes: number; boards: number }> {
  const out: Array<{ holes: number; boards: number }> = [];
  for (let h = 0; h <= BAGS_PER_SIDE; h++) {
    const b = total - h * 3;
    if (b >= 0 && h + b <= BAGS_PER_SIDE) out.push({ holes: h, boards: b });
  }
  return out;
}

/** Cancellation scoring: the higher raw total scores the difference; a tie scores nothing. */
export function scoreRound(rawA: number, rawB: number, opener: Side): RoundOutcome {
  if (!isAchievableRaw(rawA)) throw new RuleError('invalid_raw', `Raw total ${rawA} is not possible with four bags`);
  if (!isAchievableRaw(rawB)) throw new RuleError('invalid_raw', `Raw total ${rawB} is not possible with four bags`);
  const diff = rawA - rawB;
  const winner: Side | null = diff > 0 ? 'A' : diff < 0 ? 'B' : null;
  return {
    rawA,
    rawB,
    pointsA: diff > 0 ? diff : 0,
    pointsB: diff < 0 ? -diff : 0,
    winner,
    // Round winner opens next; on a tie the opener carries over.
    nextOpener: winner ?? opener,
  };
}

export function roundRaw(round: RoundRecord): { rawA: number; rawB: number } {
  if (round.mode === 'quick') {
    if (!round.quick) throw new RuleError('missing_quick', `Round ${round.number} has no quick totals`);
    return { rawA: round.quick.rawA, rawB: round.quick.rawB };
  }
  if (!round.actions) throw new RuleError('missing_actions', `Round ${round.number} has no throws`);
  return detailedRoundRaw(round.actions);
}

/** Who pitches for a side in a given round. Doubles partners alternate ends each round. */
export function pitcherFor(config: MatchConfig, side: Side, roundNumber: number): Participant {
  const players = config.participants.filter((p) => p.side === side);
  if (players.length === 0) throw new RuleError('no_players', `Side ${side} has no players`);
  if (config.format === 'singles') return players[0]!;
  const slot = ((roundNumber - 1) % 2) as 0 | 1;
  const p = players.find((x) => x.slot === slot);
  if (!p) throw new RuleError('missing_slot', `Side ${side} has no player in doubles slot ${slot}`);
  return p;
}

export function pitchersFor(config: MatchConfig, roundNumber: number): Record<Side, string> {
  return { A: pitcherFor(config, 'A', roundNumber).id, B: pitcherFor(config, 'B', roundNumber).id };
}

export function validateConfig(config: MatchConfig): void {
  const count = config.format === 'singles' ? 1 : 2;
  for (const side of ['A', 'B'] as Side[]) {
    const ps = config.participants.filter((p) => p.side === side);
    if (ps.length !== count) throw new RuleError('bad_roster', `${config.format} needs ${count} player(s) on side ${side}`);
    if (config.format === 'doubles' && new Set(ps.map((p) => p.slot)).size !== 2)
      throw new RuleError('bad_roster', `Doubles side ${side} needs one player in each slot`);
  }
  const ids = config.participants.map((p) => p.id);
  if (new Set(ids).size !== ids.length) throw new RuleError('bad_roster', 'Duplicate participant');
  if (!(config.target > 0)) throw new RuleError('bad_target', 'Target must be positive');
}

/**
 * Replays every complete round in order. Rounds after the match is decided are
 * rejected, as are rounds whose opener or pitchers disagree with the sequence.
 */
export function computeMatch(config: MatchConfig, rounds: RoundRecord[]): MatchSnapshot {
  let scoreA = 0;
  let scoreB = 0;
  let opener: Side = config.firstThrower;
  let winner: Side | null = null;
  const outcomes: RoundOutcome[] = [];
  const sorted = [...rounds].sort((a, b) => a.number - b.number);
  sorted.forEach((r, i) => {
    if (r.number !== i + 1) throw new RuleError('round_gap', `Expected round ${i + 1}, got ${r.number}`);
    if (winner) throw new RuleError('after_finish', `Round ${r.number} was played after the match ended`);
    if (r.opener !== opener) throw new RuleError('wrong_opener', `Round ${r.number} should be opened by ${opener}`);
    const expected = pitchersFor(config, r.number);
    if (r.pitchers.A !== expected.A || r.pitchers.B !== expected.B)
      throw new RuleError('wrong_pitchers', `Round ${r.number} pitchers do not match the doubles rotation`);
    const { rawA, rawB } = roundRaw(r);
    const o = scoreRound(rawA, rawB, opener);
    outcomes.push(o);
    scoreA += o.pointsA;
    scoreB += o.pointsB;
    opener = o.nextOpener;
    if (scoreA >= config.target) winner = 'A';
    else if (scoreB >= config.target) winner = 'B';
  });
  const nextRoundNumber = sorted.length + 1;
  return {
    scoreA,
    scoreB,
    roundsPlayed: sorted.length,
    nextRoundNumber,
    nextOpener: opener,
    nextPitchers: pitchersFor(config, nextRoundNumber),
    winner,
    finished: winner !== null,
    outcomes,
  };
}

/** Live preview for the Quick Score screen. Returns null when either total is impossible. */
export function previewQuick(rawA: number, rawB: number, opener: Side): RoundOutcome | null {
  if (!isAchievableRaw(rawA) || !isAchievableRaw(rawB)) return null;
  return scoreRound(rawA, rawB, opener);
}
