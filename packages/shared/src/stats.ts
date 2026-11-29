import type { Environment, Format, RoundMode } from './types';
import { RatingBand, ratingBand } from './elo';

/**
 * One row per (player, round) actually pitched. Raw = points before cancellation.
 * Zero rounds count. Pre-match values are frozen at match start so historical
 * splits never shift when ratings change later.
 */
export interface PlayerRoundFact {
  playerId: string;
  matchId: string;
  roundNumber: number;
  playedAt: string;
  format: Format;
  environment: Environment;
  mode: RoundMode;
  rawFor: number;
  rawAgainst: number;
  /** Opponent side's pre-match competitive rating (team mean in doubles). */
  opponentPreRating: number;
  opponentIds: string[];
}

export interface PprSummary {
  rounds: number;
  scoredPpr: number | null;
  allowedPpr: number | null;
  netPerRound: number | null;
  firstAt: string | null;
  lastAt: string | null;
}

export function summarize(facts: PlayerRoundFact[]): PprSummary {
  if (facts.length === 0) return { rounds: 0, scoredPpr: null, allowedPpr: null, netPerRound: null, firstAt: null, lastAt: null };
  let f = 0;
  let a = 0;
  let first = facts[0]!.playedAt;
  let last = first;
  for (const x of facts) {
    f += x.rawFor;
    a += x.rawAgainst;
    if (x.playedAt < first) first = x.playedAt;
    if (x.playedAt > last) last = x.playedAt;
  }
  const n = facts.length;
  return { rounds: n, scoredPpr: f / n, allowedPpr: a / n, netPerRound: (f - a) / n, firstAt: first, lastAt: last };
}

export interface PprSplits {
  overall: PprSummary;
  byEnvironment: Record<Environment, PprSummary>;
  byFormat: Record<Format, PprSummary>;
  byOpponentBand: Record<RatingBand, PprSummary>;
}

/** Unknown conditions stay visible as their own bucket. */
export function pprSplits(facts: PlayerRoundFact[]): PprSplits {
  const by = <K extends string>(keys: K[], fn: (f: PlayerRoundFact) => K) =>
    Object.fromEntries(keys.map((k) => [k, summarize(facts.filter((f) => fn(f) === k))])) as Record<K, PprSummary>;
  return {
    overall: summarize(facts),
    byEnvironment: by(['indoor', 'outdoor', 'unknown'], (f) => f.environment),
    byFormat: by(['singles', 'doubles'], (f) => f.format),
    byOpponentBand: by(['<1400', '1400-1599', '1600-1799', '1800+'], (f) => ratingBand(f.opponentPreRating)),
  };
}

export interface FilterSpec {
  environment?: Environment | 'all';
  format?: Format | 'all';
  /** ISO range, inclusive start / exclusive end. */
  from?: string;
  to?: string;
}

export function filterFacts(facts: PlayerRoundFact[], spec: FilterSpec): PlayerRoundFact[] {
  return facts.filter(
    (f) =>
      (!spec.environment || spec.environment === 'all' || f.environment === spec.environment) &&
      (!spec.format || spec.format === 'all' || f.format === spec.format) &&
      (!spec.from || f.playedAt >= spec.from) &&
      (!spec.to || f.playedAt < spec.to),
  );
}

// ---------------------------------------------------------------------------
// Leaderboard ranking: standard competition ranking (1, 2, 2, 4). Equal values
// share a rank; display order among ties is larger sample first, then handle.
// ---------------------------------------------------------------------------
export interface RankInput {
  profileId: string;
  handle: string;
  value: number;
  sample: number;
}
export interface Ranked extends RankInput {
  rank: number;
}

export function rankRows(rows: RankInput[], higherIsBetter = true, decimals = 1): Ranked[] {
  const key = (v: number) => Math.round(v * 10 ** decimals);
  const sorted = [...rows].sort((a, b) => {
    const d = higherIsBetter ? key(b.value) - key(a.value) : key(a.value) - key(b.value);
    if (d !== 0) return d;
    if (b.sample !== a.sample) return b.sample - a.sample;
    return a.handle.localeCompare(b.handle);
  });
  const out: Ranked[] = [];
  sorted.forEach((r, i) => {
    const prev = out[i - 1];
    const rank = prev && key(prev.value) === key(r.value) ? prev.rank : i + 1;
    out.push({ ...r, rank });
  });
  return out;
}

export const PROVISIONAL_MATCHES = 10;
