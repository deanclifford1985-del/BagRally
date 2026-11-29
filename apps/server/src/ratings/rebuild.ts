import {
  DEFENSE_V1,
  ELO_V1,
  applyElo,
  bagAccuracy,
  choosePool,
  computeMatch,
  expectedOpponentPpr,
  roundPlacement,
  roundRaw,
  type MatchConfig,
  type RoundRecord,
  type Side,
} from '@bagrally/shared';
import type { Tx } from '../db';

/** Single global lock id so only one rebuild runs at a time. */
const REBUILD_LOCK = 5_220_021;

interface MatchRow {
  id: string;
  config: MatchConfig;
  rounds: RoundRecord[];
  rank_order: string;
  played_at: Date;
  environment: string;
  format: 'singles' | 'doubles';
  participants: Array<{ participant_id: string; profile_id: string; side: Side }>;
}

/**
 * Deterministically rebuilds ratings, round facts and defense inputs for every
 * confirmed ranked match with rank_order >= fromOrder, in rank-processing order.
 * Called after a confirmation, a revision of a confirmed match, or a void.
 * Safe to retry: it deletes and re-derives everything from `fromOrder` onward.
 */
export async function rebuildFrom(c: Tx, fromOrder: number | string): Promise<{ matches: number }> {
  await c.query('SELECT pg_advisory_xact_lock($1)', [REBUILD_LOCK]);
  await c.query('DELETE FROM rating_ledger WHERE rank_order >= $1', [fromOrder]);
  await c.query('DELETE FROM round_facts WHERE rank_order >= $1', [fromOrder]);
  await c.query('DELETE FROM defense_inputs WHERE rank_order >= $1', [fromOrder]);

  const { rows } = await c.query<MatchRow>(
    `SELECT m.id, m.config, r.rounds, m.rank_order, m.played_at, m.environment, m.format,
            json_agg(json_build_object('participant_id', p.participant_id, 'profile_id', p.profile_id, 'side', p.side)) AS participants
       FROM matches m
       JOIN match_revisions r ON r.match_id = m.id AND r.revision = m.revision
       JOIN match_participants p ON p.match_id = m.id
      WHERE m.status = 'confirmed' AND m.kind = 'ranked' AND m.rules = 'standard-21' AND m.rank_order >= $1
      GROUP BY m.id, r.rounds
      ORDER BY m.rank_order`,
    [fromOrder],
  );

  const ratingCache = new Map<string, number>();
  const ratingOf = async (profileId: string, pool: string, before: string) => {
    const key = `${pool}:${profileId}`;
    const cached = ratingCache.get(key);
    if (cached !== undefined) return cached;
    const r = await c.query(
      `SELECT post_rating FROM rating_ledger WHERE profile_id=$1 AND pool=$2 AND rank_order < $3 ORDER BY rank_order DESC LIMIT 1`,
      [profileId, pool, before],
    );
    const v = r.rows[0]?.post_rating ?? ELO_V1.start;
    ratingCache.set(key, v);
    return v;
  };

  for (const m of rows) {
    const snap = computeMatch(m.config, m.rounds);
    if (!snap.winner) continue; // defensive: unfinished ranked matches never rate
    const profileOf = new Map(m.participants.map((p) => [p.participant_id, p.profile_id]));
    const sideIds = (s: Side) => m.participants.filter((p) => p.side === s).map((p) => p.profile_id);
    const A = sideIds('A');
    const B = sideIds('B');
    const pool = m.format;
    const pre: Record<string, number> = {};
    for (const id of [...A, ...B]) pre[id] = await ratingOf(id, pool, m.rank_order);
    const elo = applyElo(pre, A, B, snap.winner);
    for (const id of [...A, ...B]) {
      const side: Side = A.includes(id) ? 'A' : 'B';
      await c.query(
        `INSERT INTO rating_ledger (profile_id, pool, match_id, rank_order, pre_rating, post_rating, delta, won, algo_version, played_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [id, pool, m.id, m.rank_order, pre[id], elo.after[id], side === 'A' ? elo.deltaA : elo.deltaB, side === snap.winner, ELO_V1.version, m.played_at],
      );
      ratingCache.set(`${pool}:${id}`, elo.after[id]!);
    }
    const teamPre: Record<Side, number> = { A: elo.teamRatingA, B: elo.teamRatingB };

    // Defense baselines are captured once, before this match's rounds are added.
    const defenseBase: Partial<Record<Side, { expected: number; pool: number; source: string; calibrating: boolean }>> = {};
    if (m.format === 'singles') {
      const env = await c.query(
        `SELECT count(*)::int AS rounds, COALESCE(sum(raw_for),0)::int AS points FROM round_facts
          WHERE format='singles' AND environment=$1 AND rank_order < $2`,
        [m.environment, m.rank_order],
      );
      const all = await c.query(
        `SELECT count(*)::int AS rounds, COALESCE(sum(raw_for),0)::int AS points FROM round_facts WHERE format='singles' AND rank_order < $1`,
        [m.rank_order],
      );
      const poolChoice = choosePool(env.rows[0], all.rows[0], DEFENSE_V1);
      for (const defender of ['A', 'B'] as Side[]) {
        const opp = (defender === 'A' ? B : A)[0]!;
        const prior = await c.query(
          `SELECT count(*)::int AS rounds, COALESCE(sum(raw_for),0)::int AS points FROM round_facts
            WHERE profile_id=$1 AND format='singles' AND environment=$2 AND rank_order < $3`,
          [opp, m.environment, m.rank_order],
        );
        defenseBase[defender] = {
          expected: expectedOpponentPpr(prior.rows[0], poolChoice.ppr, DEFENSE_V1),
          pool: poolChoice.ppr,
          source: poolChoice.source,
          calibrating: poolChoice.calibrating,
        };
      }
    }

    for (const r of m.rounds) {
      const { rawA, rawB } = roundRaw(r);
      for (const side of ['A', 'B'] as Side[]) {
        const opp: Side = side === 'A' ? 'B' : 'A';
        const pid = profileOf.get(r.pitchers[side])!;
        const oppPid = profileOf.get(r.pitchers[opp]) ?? null;
        const acc = r.mode === 'detailed' && r.actions ? bagAccuracy(r.actions, r.pitchers[side]) : null;
        await c.query(
          `INSERT INTO round_facts (match_id, round_number, profile_id, opponent_profile_id, rank_order, played_at, format, environment, mode,
                                    raw_for, raw_against, opponent_pre_rating, holes, boards, misses, fouls, near_hole, push_offs)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            m.id, r.number, pid, oppPid, m.rank_order, m.played_at, m.format, m.environment, r.mode,
            side === 'A' ? rawA : rawB, side === 'A' ? rawB : rawA, teamPre[opp],
            acc?.holes ?? null, acc?.boards ?? null, acc?.misses ?? null, acc?.fouls ?? null, acc?.nearHole ?? null, acc?.pushOffs ?? null,
          ],
        );
        const base = defenseBase[side];
        if (base && oppPid) {
          const pl = roundPlacement(r, side);
          await c.query(
            `INSERT INTO defense_inputs (match_id, round_number, defender_id, opponent_id, rank_order, played_at, environment, detailed,
                                         expected_opponent_ppr, pool_ppr_at_start, pool_source, calibrating, actual_opponent_raw,
                                         placement_opportunities, placement_conversions, algo_version)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
            [
              m.id, r.number, pid, oppPid, m.rank_order, m.played_at, m.environment, r.mode === 'detailed',
              base.expected, base.pool, base.source, base.calibrating, side === 'A' ? rawB : rawA,
              pl.opportunities, pl.conversions, DEFENSE_V1.version,
            ],
          );
        }
      }
    }
  }
  return { matches: rows.length };
}
