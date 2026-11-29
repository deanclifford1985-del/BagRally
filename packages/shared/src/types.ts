/**
 * Canonical BagRally domain types. Shared verbatim by the Expo client and the API
 * so a round scored offline is validated by exactly the same rules on the server.
 */

export type Side = 'A' | 'B';
export type Format = 'singles' | 'doubles';
export type Environment = 'indoor' | 'outdoor' | 'unknown';
export type MatchKind = 'ranked' | 'casual';
export type RoundMode = 'quick' | 'detailed';
export type RulesId = 'standard-21';

/** Where a bag ended up. `foul` scores 0 like a miss but is recorded separately. */
export type BagResult = 'hole' | 'board' | 'miss' | 'foul';

/**
 * Normalized board coordinates. x: 0 = left edge, 1 = right edge (as seen from the
 * pitcher's box). y: 0 = back (hole) edge, 1 = front edge (nearest the pitcher).
 * These never change when the scorer uses Flip View.
 */
export interface BoardPoint {
  x: number;
  y: number;
}

export interface BagState {
  result: BagResult;
  /** Present only when result === 'board'. */
  point?: BoardPoint;
}

export interface Participant {
  /** Stable id: account profile id for registered players, local uuid for guests. */
  id: string;
  name: string;
  side: Side;
  /** Doubles: slot 0 pitches odd rounds (1,3,5…), slot 1 pitches even rounds. Singles: always 0. */
  slot: 0 | 1;
  registered: boolean;
  /** Visual marker shape so the active player never relies on color alone. */
  marker: MarkerShape;
  /** Invite fields (server resolves these to a profile slot). */
  profileId?: string;
  handle?: string;
}

export type MarkerShape = 'circle' | 'square' | 'triangle' | 'diamond';

export interface MatchConfig {
  id: string;
  format: Format;
  environment: Environment;
  kind: MatchKind;
  rules: RulesId;
  /** Target score; standard is 21, reached or exceeded after a complete round. */
  target: number;
  firstThrower: Side;
  defaultMode: RoundMode;
  participants: Participant[];
  sideNames: Record<Side, string>;
  venue?: string;
  createdAt: string;
}

/** One logged pitch in a detailed round. */
export interface Throw {
  id: string;
  /** 0..7 within the round. Even = opener. */
  seq: number;
  side: Side;
  playerId: string;
  initial: BagState;
  loggedAt: string;
}

/** A correction or a knocked bag. Never advances the thrower. */
export interface BagMoveEvent {
  id: string;
  bagId: string;
  to: BagState;
  /** Optional link to the later throw that caused the movement, when the scorer saw it. */
  causedByThrowId?: string;
  at: string;
}

export type DetailedAction =
  | { kind: 'throw'; actionId: string; throw: Throw }
  | { kind: 'move'; actionId: string; event: BagMoveEvent };

export interface QuickRoundData {
  rawA: number;
  rawB: number;
}

export interface RoundRecord {
  id: string;
  number: number;
  mode: RoundMode;
  opener: Side;
  /** Participant id actually pitching for each side this round. */
  pitchers: Record<Side, string>;
  quick?: QuickRoundData;
  /** Ordered action log for detailed rounds (throws + moves). */
  actions?: DetailedAction[];
  completedAt: string;
}

export interface RoundOutcome {
  rawA: number;
  rawB: number;
  pointsA: number;
  pointsB: number;
  winner: Side | null;
  nextOpener: Side;
}

export interface MatchSnapshot {
  scoreA: number;
  scoreB: number;
  roundsPlayed: number;
  nextRoundNumber: number;
  nextOpener: Side;
  nextPitchers: Record<Side, string>;
  winner: Side | null;
  finished: boolean;
  outcomes: RoundOutcome[];
}
