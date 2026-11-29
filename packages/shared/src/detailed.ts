import type { BagState, BagMoveEvent, DetailedAction, Side, Throw } from './types';
import { BAG_POINTS, RuleError, THROWS_PER_ROUND, other } from './constants';
import { BLOCKER_ZONE_V1, BlockerZoneConfig, inBlockerZone, isNearHole, isOnBoard } from './board';

/**
 * Detailed scoring is an append-only action log. Throws advance the thrower;
 * bag moves (repositions, knocked in / off) never do. Undo removes the last action.
 * Every derived value — current thrower, final bag states, raw totals, placement
 * samples — is a pure replay of this log, so drafts survive restarts and the
 * server can re-derive and verify everything.
 */

export interface BagView {
  throw: Throw;
  final: BagState;
  /** Moves applied to this bag, in order. */
  moves: BagMoveEvent[];
}

export interface DetailedState {
  throwsLogged: number;
  bags: BagView[];
  nextSeq: number | null;
  nextSide: Side | null;
  complete: boolean;
  rawA: number;
  rawB: number;
  /** actionIds already applied (double-submission guard). */
  seen: Set<string>;
}

export function throwerForSeq(seq: number, opener: Side): Side {
  return seq % 2 === 0 ? opener : other(opener);
}

function validateBag(b: BagState): void {
  if (b.result === 'board') {
    if (!b.point || !isOnBoard(b.point)) throw new RuleError('bad_point', 'Board bags need on-board coordinates');
  } else if (b.point) {
    throw new RuleError('bad_point', `A ${b.result} has no board coordinates`);
  }
}

export function replay(actions: DetailedAction[], opener?: Side): DetailedState {
  const bags: BagView[] = [];
  const seen = new Set<string>();
  for (const a of actions) {
    if (seen.has(a.actionId)) continue; // idempotent: same input submitted twice is ignored
    seen.add(a.actionId);
    if (a.kind === 'throw') {
      const t = a.throw;
      if (bags.length >= THROWS_PER_ROUND) throw new RuleError('too_many_throws', 'A round has eight throws');
      if (t.seq !== bags.length) throw new RuleError('bad_seq', `Expected throw ${bags.length + 1}`);
      if (opener && t.side !== throwerForSeq(t.seq, opener))
        throw new RuleError('wrong_thrower', `Throw ${t.seq + 1} belongs to side ${throwerForSeq(t.seq, opener)}`);
      validateBag(t.initial);
      bags.push({ throw: t, final: t.initial, moves: [] });
    } else {
      const e = a.event;
      const bag = bags.find((b) => b.throw.id === e.bagId);
      if (!bag) throw new RuleError('unknown_bag', 'Cannot move a bag that has not been thrown');
      if (e.causedByThrowId) {
        const cause = bags.find((b) => b.throw.id === e.causedByThrowId);
        if (!cause || cause.throw.seq <= bag.throw.seq)
          throw new RuleError('bad_link', 'A movement can only be linked to a later throw');
      }
      validateBag(e.to);
      bag.final = e.to;
      bag.moves.push(e);
    }
  }
  let rawA = 0;
  let rawB = 0;
  for (const b of bags) {
    const pts = BAG_POINTS[b.final.result];
    if (b.throw.side === 'A') rawA += pts;
    else rawB += pts;
  }
  const n = bags.length;
  const complete = n === THROWS_PER_ROUND;
  return {
    throwsLogged: n,
    bags,
    nextSeq: complete ? null : n,
    nextSide: complete || !opener ? null : throwerForSeq(n, opener),
    complete,
    rawA,
    rawB,
    seen,
  };
}

/** Raw totals come from each bag's final state only. */
export function detailedRoundRaw(actions: DetailedAction[]): { rawA: number; rawB: number } {
  const s = replay(actions);
  if (!s.complete) throw new RuleError('incomplete_round', 'Detailed round needs all eight throws');
  return { rawA: s.rawA, rawB: s.rawB };
}

/** Append an action, refusing duplicates and invalid input. Returns a new log. */
export function appendAction(actions: DetailedAction[], action: DetailedAction, opener: Side): DetailedAction[] {
  if (actions.some((a) => a.actionId === action.actionId)) return actions; // double tap → no-op
  const next = [...actions, action];
  replay(next, opener); // throws on invalid
  return next;
}

/** Undo restores the previous state, including the previous thrower. */
export function undoLast(actions: DetailedAction[]): DetailedAction[] {
  return actions.slice(0, -1);
}

// ---------------------------------------------------------------------------
// Placement (Defense v1, component 3)
// ---------------------------------------------------------------------------

export interface PlacementSample {
  throwId: string;
  defenderSide: Side;
  defenderId: string;
  opportunity: boolean;
  converted: boolean;
  /** How it converted, for transparency. */
  via?: 'new_bag' | 'linked_move';
}

/**
 * For each throw with an opponent throw immediately after it in the same round,
 * look at the board as it stood just before the shot. If no board bag sat in the
 * blocker zone, it is an opportunity. It converts when this throw lands a bag in
 * the zone, or the scorer explicitly linked a movement of one of the defender's
 * own bags into the zone to this throw. Later edits never rewrite a sample.
 */
export function placementSamples(actions: DetailedAction[], zone: BlockerZoneConfig = BLOCKER_ZONE_V1): PlacementSample[] {
  const out: PlacementSample[] = [];
  const prefix: DetailedAction[] = [];
  for (const a of actions) {
    if (a.kind === 'throw') {
      const t = a.throw;
      const before = replay(prefix);
      const laneClear = !before.bags.some(
        (b) => b.final.result === 'board' && b.final.point && inBlockerZone(b.final.point, zone),
      );
      const hasNextOpponentThrow = t.seq < THROWS_PER_ROUND - 1;
      const opportunity = hasNextOpponentThrow && laneClear;
      let converted = false;
      let via: PlacementSample['via'];
      if (opportunity) {
        if (t.initial.result === 'board' && t.initial.point && inBlockerZone(t.initial.point, zone)) {
          converted = true;
          via = 'new_bag';
        } else {
          // Linked moves of the defender's own bag into the zone, caused by this throw.
          const ownIds = new Set(before.bags.filter((b) => b.throw.side === t.side).map((b) => b.throw.id));
          const linked = actions.some(
            (x) =>
              x.kind === 'move' &&
              x.event.causedByThrowId === t.id &&
              ownIds.has(x.event.bagId) &&
              x.event.to.result === 'board' &&
              !!x.event.to.point &&
              inBlockerZone(x.event.to.point, zone),
          );
          if (linked) {
            converted = true;
            via = 'linked_move';
          }
        }
      }
      out.push({ throwId: t.id, defenderSide: t.side, defenderId: t.playerId, opportunity, converted, via });
    }
    prefix.push(a);
  }
  return out;
}

export interface BagAccuracy {
  bags: number;
  holes: number;
  boards: number;
  misses: number;
  fouls: number;
  nearHole: number;
  /** Opponent bags this player's throw verifiably knocked off the board. */
  pushOffs: number;
}

/** Per-player bag accuracy from initial resting results (detail-only). */
export function bagAccuracy(actions: DetailedAction[], playerId: string): BagAccuracy {
  const s = replay(actions);
  const acc: BagAccuracy = { bags: 0, holes: 0, boards: 0, misses: 0, fouls: 0, nearHole: 0, pushOffs: 0 };
  const byId = new Map(s.bags.map((b) => [b.throw.id, b]));
  for (const b of s.bags) {
    if (b.throw.playerId === playerId) {
      acc.bags++;
      const r = b.throw.initial.result;
      if (r === 'hole') acc.holes++;
      else if (r === 'board') {
        acc.boards++;
        if (b.throw.initial.point && isNearHole(b.throw.initial.point)) acc.nearHole++;
      } else if (r === 'miss') acc.misses++;
      else acc.fouls++;
    }
    for (const m of b.moves) {
      const cause = m.causedByThrowId ? byId.get(m.causedByThrowId) : undefined;
      if (cause && cause.throw.playerId === playerId && cause.throw.side !== b.throw.side && m.to.result === 'miss')
        acc.pushOffs++;
    }
  }
  return acc;
}
