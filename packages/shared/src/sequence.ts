import type {
  BagState,
  DetailedAction,
  MatchConfig,
  MatchSnapshot,
  RoundMode,
  RoundRecord,
  Side,
} from './types';
import { RuleError, other } from './constants';
import { computeMatch, isAchievableRaw, roundRaw } from './rules';
import { appendAction, placementSamples, replay, undoLast } from './detailed';
import type { PlayerRoundFact } from './stats';

/**
 * MatchDraft is the whole client-side scoring state. It is plain JSON, so it can
 * be persisted after every tap and restored on restart, then synced to the API.
 */
export interface MatchDraft {
  config: MatchConfig;
  rounds: RoundRecord[];
  current: {
    mode: RoundMode;
    actions: DetailedAction[];
  };
  /** Rounds stay correctable until the match is locked (submitted / confirmed). */
  locked: boolean;
  revision: number;
  updatedAt: string;
}

export type IdFn = () => string;
const nowIso = () => new Date().toISOString();

export function newDraft(config: MatchConfig): MatchDraft {
  return { config, rounds: [], current: { mode: config.defaultMode, actions: [] }, locked: false, revision: 0, updatedAt: nowIso() };
}

export function snapshot(d: MatchDraft): MatchSnapshot {
  return computeMatch(d.config, d.rounds);
}

function bump(d: MatchDraft, patch: Partial<MatchDraft>): MatchDraft {
  return { ...d, ...patch, revision: d.revision + 1, updatedAt: nowIso() };
}

function assertOpen(d: MatchDraft) {
  if (d.locked) throw new RuleError('locked', 'This match is locked; corrections need a new revision');
  if (snapshot(d).finished) throw new RuleError('finished', 'The match is over');
}

/** Mode can change only between rounds; each round keeps its original data. */
export function setMode(d: MatchDraft, mode: RoundMode): MatchDraft {
  if (d.current.actions.length > 0) throw new RuleError('mid_round', 'Finish or undo this round before switching modes');
  return bump(d, { current: { mode, actions: [] } });
}

export function confirmQuick(d: MatchDraft, rawA: number, rawB: number, id: IdFn): MatchDraft {
  assertOpen(d);
  if (!isAchievableRaw(rawA) || !isAchievableRaw(rawB)) throw new RuleError('invalid_raw', 'Impossible raw total');
  const s = snapshot(d);
  const round: RoundRecord = {
    id: id(),
    number: s.nextRoundNumber,
    mode: 'quick',
    opener: s.nextOpener,
    pitchers: s.nextPitchers,
    quick: { rawA, rawB },
    completedAt: nowIso(),
  };
  return bump(d, { rounds: [...d.rounds, round] });
}

export function currentDetailed(d: MatchDraft) {
  const s = snapshot(d);
  const st = replay(d.current.actions, s.nextOpener);
  const nextPlayerId = st.nextSide ? s.nextPitchers[st.nextSide] : null;
  return { match: s, state: st, nextPlayerId };
}

export function logThrow(d: MatchDraft, bag: BagState, actionId: string, throwId: string): MatchDraft {
  assertOpen(d);
  if (d.current.actions.some((a) => a.actionId === actionId)) return d; // double submit
  const { state, match } = currentDetailed(d);
  if (state.complete) throw new RuleError('round_full', 'All eight bags are logged; review and finish the round');
  const side = state.nextSide!;
  const action: DetailedAction = {
    kind: 'throw',
    actionId,
    throw: { id: throwId, seq: state.nextSeq!, side, playerId: match.nextPitchers[side], initial: bag, loggedAt: nowIso() },
  };
  return bump(d, { current: { ...d.current, actions: appendAction(d.current.actions, action, match.nextOpener) } });
}

export function moveBag(
  d: MatchDraft,
  bagId: string,
  to: BagState,
  actionId: string,
  eventId: string,
  causedByThrowId?: string,
): MatchDraft {
  assertOpen(d);
  if (d.current.actions.some((a) => a.actionId === actionId)) return d;
  const { match } = currentDetailed(d);
  const action: DetailedAction = { kind: 'move', actionId, event: { id: eventId, bagId, to, causedByThrowId, at: nowIso() } };
  return bump(d, { current: { ...d.current, actions: appendAction(d.current.actions, action, match.nextOpener) } });
}

export function undo(d: MatchDraft): MatchDraft {
  if (d.current.actions.length > 0) return bump(d, { current: { ...d.current, actions: undoLast(d.current.actions) } });
  // Nothing in progress: undo re-opens the last completed round while editable.
  if (d.locked || d.rounds.length === 0) return d;
  const last = d.rounds[d.rounds.length - 1]!;
  return bump(d, {
    rounds: d.rounds.slice(0, -1),
    current: { mode: last.mode, actions: last.mode === 'detailed' ? last.actions!.slice(0, -1) : [] },
  });
}

/** After the last-look review: commit the detailed round. */
export function finishDetailed(d: MatchDraft, id: IdFn): MatchDraft {
  assertOpen(d);
  const { state, match } = currentDetailed(d);
  if (!state.complete) throw new RuleError('incomplete_round', 'Log all eight bags first');
  const round: RoundRecord = {
    id: id(),
    number: match.nextRoundNumber,
    mode: 'detailed',
    opener: match.nextOpener,
    pitchers: match.nextPitchers,
    actions: d.current.actions,
    completedAt: nowIso(),
  };
  return bump(d, { rounds: [...d.rounds, round], current: { mode: 'detailed', actions: [] } });
}

/**
 * Correct a completed round while the match is editable. Later rounds are
 * re-validated (openers may shift); if they no longer fit, the edit is refused.
 */
export function correctQuickRound(d: MatchDraft, roundNumber: number, rawA: number, rawB: number): MatchDraft {
  if (d.locked) throw new RuleError('locked', 'Confirmed matches need a new revision');
  const rounds = d.rounds.map((r) => (r.number === roundNumber ? { ...r, mode: 'quick' as const, quick: { rawA, rawB }, actions: undefined } : r));
  const fixed = reflowOpeners(d.config, rounds);
  computeMatch(d.config, fixed); // validates
  return bump(d, { rounds: fixed });
}

/** Recompute each round's opener after an edit so the sequence stays legal. */
export function reflowOpeners(config: MatchConfig, rounds: RoundRecord[]): RoundRecord[] {
  let opener: Side = config.firstThrower;
  const out: RoundRecord[] = [];
  for (const r of [...rounds].sort((a, b) => a.number - b.number)) {
    if (r.mode === 'detailed' && r.opener !== opener)
      throw new RuleError('reflow_detailed', `Round ${r.number} was thrown in a different order; correct it in Detailed review`);
    const next = { ...r, opener };
    out.push(next);
    const { rawA, rawB } = roundRaw(next);
    opener = rawA > rawB ? 'A' : rawB > rawA ? 'B' : opener;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fact extraction for analytics (server uses these when a match is confirmed)
// ---------------------------------------------------------------------------

export function roundFacts(
  config: MatchConfig,
  rounds: RoundRecord[],
  teamPreRating: Record<Side, number>,
  playedAt: string,
): PlayerRoundFact[] {
  const out: PlayerRoundFact[] = [];
  for (const r of rounds) {
    const { rawA, rawB } = roundRaw(r);
    for (const side of ['A', 'B'] as Side[]) {
      out.push({
        playerId: r.pitchers[side],
        matchId: config.id,
        roundNumber: r.number,
        playedAt,
        format: config.format,
        environment: config.environment,
        mode: r.mode,
        rawFor: side === 'A' ? rawA : rawB,
        rawAgainst: side === 'A' ? rawB : rawA,
        opponentPreRating: teamPreRating[other(side)],
        opponentIds: [r.pitchers[other(side)]],
      });
    }
  }
  return out;
}

export function roundPlacement(r: RoundRecord, side: Side): { opportunities: number; conversions: number } {
  if (r.mode !== 'detailed' || !r.actions) return { opportunities: 0, conversions: 0 };
  const samples = placementSamples(r.actions).filter((s) => s.defenderSide === side);
  return {
    opportunities: samples.filter((s) => s.opportunity).length,
    conversions: samples.filter((s) => s.converted).length,
  };
}
