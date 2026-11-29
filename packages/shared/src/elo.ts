import type { Side } from './types';

export interface EloConfig {
  version: string;
  start: number;
  k: number;
}
export const ELO_V1: EloConfig = { version: 'elo-v1', start: 1500, k: 32 };

export function expectedScore(playerRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export interface EloResult {
  teamRatingA: number;
  teamRatingB: number;
  deltaA: number;
  deltaB: number;
  /** New rating per player id. */
  after: Record<string, number>;
}

/**
 * Singles and doubles are rated independently (callers pass the matching pool).
 * Doubles: team rating = mean of members' pre-match ratings; each member receives
 * the team's delta.
 */
export function applyElo(
  pre: Record<string, number>,
  sideA: string[],
  sideB: string[],
  winner: Side,
  cfg: EloConfig = ELO_V1,
): EloResult {
  const rA = mean(sideA.map((id) => pre[id] ?? cfg.start));
  const rB = mean(sideB.map((id) => pre[id] ?? cfg.start));
  const eA = expectedScore(rA, rB);
  const sA = winner === 'A' ? 1 : 0;
  const deltaA = cfg.k * (sA - eA);
  const deltaB = -deltaA;
  const after: Record<string, number> = {};
  for (const id of sideA) after[id] = (pre[id] ?? cfg.start) + deltaA;
  for (const id of sideB) after[id] = (pre[id] ?? cfg.start) + deltaB;
  return { teamRatingA: rA, teamRatingB: rB, deltaA, deltaB, after };
}

export type RatingBand = '<1400' | '1400-1599' | '1600-1799' | '1800+';
export const RATING_BANDS: RatingBand[] = ['<1400', '1400-1599', '1600-1799', '1800+'];
export function ratingBand(r: number): RatingBand {
  if (r < 1400) return '<1400';
  if (r < 1600) return '1400-1599';
  if (r < 1800) return '1600-1799';
  return '1800+';
}
