import type { Environment } from './types';

/**
 * Defensive rating v1 — observational metrics. Match data shows how opponents
 * performed against a player; it does not prove the player caused it. Every
 * constant here is a versioned starting value.
 */
export interface DefenseConfig {
  version: string;
  weights: { suppression: number; prevention: number; placement: number };
  baselinePseudoRounds: number;
  minPoolRounds: number;
  initialPriorPpr: number;
  perOpponentRoundCap: number;
  diffStabilizer: number;
  diffScale: number;
  placementPriorOpportunities: number;
  placementPriorRate: number;
  placementScale: number;
  publish: { rounds: number; distinctOpponents: number; placementOpportunities: number };
}

export const DEFENSE_V1: DefenseConfig = {
  version: 'defense-v1',
  weights: { suppression: 0.65, prevention: 0.2, placement: 0.15 },
  baselinePseudoRounds: 30,
  minPoolRounds: 100,
  initialPriorPpr: 6.0,
  perOpponentRoundCap: 40,
  diffStabilizer: 30,
  diffScale: 15,
  placementPriorOpportunities: 20,
  placementPriorRate: 0.25,
  placementScale: 100,
  publish: { rounds: 60, distinctOpponents: 5, placementOpportunities: 30 },
};

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;

export interface PoolStats {
  rounds: number;
  points: number;
}

export interface PoolChoice {
  ppr: number;
  source: 'environment' | 'singles' | 'initial_prior';
  calibrating: boolean;
}

/** Same-environment singles pool → all singles pool → configured prior. */
export function choosePool(envPool: PoolStats, singlesPool: PoolStats, cfg: DefenseConfig = DEFENSE_V1): PoolChoice {
  if (envPool.rounds >= cfg.minPoolRounds) return { ppr: envPool.points / envPool.rounds, source: 'environment', calibrating: false };
  if (singlesPool.rounds >= cfg.minPoolRounds)
    return { ppr: singlesPool.points / singlesPool.rounds, source: 'singles', calibrating: false };
  return { ppr: cfg.initialPriorPpr, source: 'initial_prior', calibrating: true };
}

/** Opponent's expected raw PPR, shrunk toward the pool with 30 pseudo-rounds. Captured before the match. */
export function expectedOpponentPpr(prior: PoolStats, poolPpr: number, cfg: DefenseConfig = DEFENSE_V1): number {
  const k = cfg.baselinePseudoRounds;
  return (prior.points + k * poolPpr) / (prior.rounds + k);
}

/** Frozen per-round defensive inputs (one per eligible ranked singles round). */
export interface DefenseRoundInput {
  opponentId: string;
  playedAt: string;
  environment: Environment;
  detailed: boolean;
  expectedOpponentPpr: number;
  poolPprAtStart: number;
  actualOpponentRaw: number;
  placementOpportunities: number;
  placementConversions: number;
  calibrating: boolean;
}

export interface DefenseComponents {
  rounds: number;
  distinctOpponents: number;
  detailedRounds: number;
  detailedCoverage: number;
  avgSuppression: number | null;
  avgPrevention: number | null;
  rawAllowedPpr: number | null;
  suppressionScore: number | null;
  preventionScore: number | null;
  placementOpportunities: number;
  placementConversions: number;
  placementRate: number | null;
  placementScore: number | null;
  calibrating: boolean;
}

export interface DefenseResult extends DefenseComponents {
  version: string;
  status: 'full' | 'provisional' | 'none';
  /** Full three-component score; only when status === 'full'. */
  full: number | null;
  /** Two-component estimate (65:20 normalized). Never on the full leaderboard. */
  provisional: number | null;
  thresholds: DefenseConfig['publish'];
  missing: string[];
}

/** Keep each opponent's most recent N rounds within the displayed range/filter. */
export function capPerOpponent(rows: DefenseRoundInput[], cap: number): DefenseRoundInput[] {
  const by = new Map<string, DefenseRoundInput[]>();
  for (const r of rows) {
    const arr = by.get(r.opponentId) ?? [];
    arr.push(r);
    by.set(r.opponentId, arr);
  }
  const out: DefenseRoundInput[] = [];
  for (const arr of by.values()) {
    arr.sort((a, b) => (a.playedAt < b.playedAt ? 1 : a.playedAt > b.playedAt ? -1 : 0));
    out.push(...arr.slice(0, cap));
  }
  return out.sort((a, b) => (a.playedAt < b.playedAt ? -1 : 1));
}

export function diffScore(avgDiff: number, n: number, cfg: DefenseConfig = DEFENSE_V1): number {
  const stabilized = avgDiff * (n / (n + cfg.diffStabilizer));
  return clamp(50 + cfg.diffScale * stabilized, 0, 100);
}

export function placementScore(conv: number, opps: number, cfg: DefenseConfig = DEFENSE_V1): number {
  const rate = (conv + cfg.placementPriorOpportunities * cfg.placementPriorRate) / (opps + cfg.placementPriorOpportunities);
  return clamp(50 + cfg.placementScale * (rate - cfg.placementPriorRate), 0, 100);
}

export function computeDefense(rowsIn: DefenseRoundInput[], cfg: DefenseConfig = DEFENSE_V1): DefenseResult {
  const rows = capPerOpponent(rowsIn, cfg.perOpponentRoundCap);
  const n = rows.length;
  const opponents = new Set(rows.map((r) => r.opponentId)).size;
  const detailedRounds = rows.filter((r) => r.detailed).length;
  const opps = rows.reduce((s, r) => s + r.placementOpportunities, 0);
  const conv = rows.reduce((s, r) => s + r.placementConversions, 0);
  const calibrating = rows.some((r) => r.calibrating);

  const avg = (fn: (r: DefenseRoundInput) => number) => (n ? rows.reduce((s, r) => s + fn(r), 0) / n : null);
  const avgSuppression = avg((r) => r.expectedOpponentPpr - r.actualOpponentRaw);
  const avgPrevention = avg((r) => r.poolPprAtStart - r.actualOpponentRaw);
  const rawAllowedPpr = avg((r) => r.actualOpponentRaw);

  const suppressionScore = avgSuppression === null ? null : diffScore(avgSuppression, n, cfg);
  const preventionScore = avgPrevention === null ? null : diffScore(avgPrevention, n, cfg);
  const pScore = opps > 0 ? placementScore(conv, opps, cfg) : null;

  const p = cfg.publish;
  const missing: string[] = [];
  if (n < p.rounds) missing.push(`${p.rounds - n} more eligible singles rounds`);
  if (opponents < p.distinctOpponents) missing.push(`${p.distinctOpponents - opponents} more distinct opponents`);
  if (opps < p.placementOpportunities) missing.push(`${p.placementOpportunities - opps} more tracked placement opportunities`);

  const w = cfg.weights;
  let full: number | null = null;
  let provisional: number | null = null;
  if (n > 0 && suppressionScore !== null && preventionScore !== null) {
    const wsum = w.suppression + w.prevention;
    provisional = round1((w.suppression / wsum) * suppressionScore + (w.prevention / wsum) * preventionScore);
    if (missing.length === 0 && pScore !== null)
      full = round1(w.suppression * suppressionScore + w.prevention * preventionScore + w.placement * pScore);
  }
  return {
    version: cfg.version,
    rounds: n,
    distinctOpponents: opponents,
    detailedRounds,
    detailedCoverage: n ? detailedRounds / n : 0,
    avgSuppression,
    avgPrevention,
    rawAllowedPpr,
    suppressionScore,
    preventionScore,
    placementOpportunities: opps,
    placementConversions: conv,
    placementRate: opps ? conv / opps : null,
    placementScore: pScore,
    calibrating,
    status: full !== null ? 'full' : n > 0 ? 'provisional' : 'none',
    full,
    provisional,
    thresholds: p,
    missing,
  };
}
