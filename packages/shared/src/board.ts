import type { BoardPoint } from './types';

/**
 * Regulation board: 24" × 48", 6" hole centered 9" from the back edge.
 * All geometry is expressed in normalized coordinates (see BoardPoint).
 */
export const BOARD = {
  widthIn: 24,
  lengthIn: 48,
  hole: { x: 0.5, y: 9 / 48, rx: 3 / 24, ry: 3 / 48 },
} as const;

/** Front edge of the hole, toward the pitcher. */
export const HOLE_FRONT_Y = BOARD.hole.y + BOARD.hole.ry; // 0.25

/** Versioned blocker-zone constants (Defense v1). Test with players before treating as settled. */
export interface BlockerZoneConfig {
  version: string;
  halfWidth: number; // fraction of board width
  depth: number; // fraction of board length, from hole front edge toward pitcher
}

export const BLOCKER_ZONE_V1: BlockerZoneConfig = { version: 'blocker-v1', halfWidth: 0.17, depth: 0.22 };

/**
 * Half-open rectangle: [x0, x1) × [y0, y1). A bag whose center sits exactly on the
 * left/back boundary counts; one exactly on the right/front boundary does not.
 */
export function inBlockerZone(p: BoardPoint, zone: BlockerZoneConfig = BLOCKER_ZONE_V1): boolean {
  const x0 = BOARD.hole.x - zone.halfWidth;
  const x1 = BOARD.hole.x + zone.halfWidth;
  const y0 = HOLE_FRONT_Y;
  const y1 = HOLE_FRONT_Y + zone.depth;
  return p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1;
}

/** Distance in inches from a bag center to the hole center. */
export function inchesFromHole(p: BoardPoint): number {
  const dx = (p.x - BOARD.hole.x) * BOARD.widthIn;
  const dy = (p.y - BOARD.hole.y) * BOARD.lengthIn;
  return Math.hypot(dx, dy);
}

/** "Near hole" = bag center within 6" of the hole's edge (9" of its center). */
export const NEAR_HOLE_INCHES = 9;
export const isNearHole = (p: BoardPoint) => inchesFromHole(p) <= NEAR_HOLE_INCHES;

export function isOnBoard(p: BoardPoint): boolean {
  return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
}

/** A tap inside the hole ellipse is treated as "Hole" by the UI. */
export function isInHole(p: BoardPoint): boolean {
  const dx = (p.x - BOARD.hole.x) / BOARD.hole.rx;
  const dy = (p.y - BOARD.hole.y) / BOARD.hole.ry;
  return dx * dx + dy * dy <= 1;
}

/** Flip View: rotate 180° for display only. Canonical coordinates are untouched. */
export function toDisplay(p: BoardPoint, flipped: boolean): BoardPoint {
  return flipped ? { x: 1 - p.x, y: 1 - p.y } : p;
}
export const fromDisplay = toDisplay; // rotation by 180° is its own inverse
