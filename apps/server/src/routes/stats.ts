import { Router } from 'express';
import { z } from 'zod';
import {
  DEFENSE_V1,
  ELO_V1,
  PROVISIONAL_MATCHES,
  computeDefense,
  pprSplits,
  rankRows,
  round1,
  type DefenseRoundInput,
  type PlayerRoundFact,
} from '@bagrally/shared';
import type { Db } from '../db';
import { env } from '../env';
import { HttpError, wrap } from '../http';
import { authenticate } from '../auth/session';

const filters = z.object({
  season: z.union([z.literal('all'), z.string().regex(/^\d{4}$/)]).default('all'),
  environment: z.enum(['all', 'indoor', 'outdoor', 'unknown']).default('all'),
  format: z.enum(['singles', 'doubles']).default('singles'),
  preview: z.enum(['0', '1']).default('0'),
});
type Filters = z.infer<typeof filters>;

function range(season: string): { from: string | null; to: string | null } {
  if (season === 'all') return { from: null, to: null };
  const y = Number(season);
  return { from: `${y}-01-01T00:00:00Z`, to: `${y + 1}-01-01T00:00:00Z` };
}

/** Global boards: opted-in, not deleted; seeded fictional profiles only in dev preview. */
function eligibleProfilesSql(f: Filters) {
  const seed = f.preview === '1' && env.enableDevPreview ? 'p.is_seed' : 'NOT p.is_seed';
  return `p.public_ranking AND p.deleted_at IS NULL AND p.handle IS NOT NULL AND ${seed}`;
}

async function factsFor(db: Db, profileIds: string[] | null, f: Filters, formatOverride?: string): Promise<PlayerRoundFact[]> {
  const { from, to } = range(f.season);
  const { rows } = await db.query(
    `SELECT profile_id, match_id, round_number, played_at, format, environment, mode, raw_for, raw_against, opponent_pre_rating, opponent_profile_id
       FROM round_facts
      WHERE ($1::uuid[] IS NULL OR profile_id = ANY($1)) AND ($2::timestamptz IS NULL OR played_at >= $2) AND ($3::timestamptz IS NULL OR played_at < $3)
        AND ($4 = 'all' OR environment = $4) AND ($5 = 'all' OR format = $5)`,
    [profileIds, from, to, f.environment, formatOverride ?? f.format],
  );
  return rows.map((r) => ({
    playerId: r.profile_id,
    matchId: r.match_id,
    roundNumber: r.round_number,
    playedAt: new Date(r.played_at).toISOString(),
    format: r.format,
    environment: r.environment,
    mode: r.mode,
    rawFor: r.raw_for,
    rawAgainst: r.raw_against,
    opponentPreRating: r.opponent_pre_rating,
    opponentIds: r.opponent_profile_id ? [r.opponent_profile_id] : [],
  }));
}

async function defenseRowsFor(db: Db, profileIds: string[] | null, f: Filters) {
  const { from, to } = range(f.season);
  const { rows } = await db.query(
    `SELECT * FROM defense_inputs WHERE ($1::uuid[] IS NULL OR defender_id = ANY($1))
        AND ($2::timestamptz IS NULL OR played_at >= $2) AND ($3::timestamptz IS NULL OR played_at < $3) AND ($4 = 'all' OR environment = $4)`,
    [profileIds, from, to, f.environment],
  );
  const by = new Map<string, DefenseRoundInput[]>();
  for (const r of rows) {
    const arr = by.get(r.defender_id) ?? [];
    arr.push({
      opponentId: r.opponent_id,
      playedAt: new Date(r.played_at).toISOString() + `#${String(r.round_number).padStart(3, '0')}`,
      environment: r.environment,
      detailed: r.detailed,
      expectedOpponentPpr: r.expected_opponent_ppr,
      poolPprAtStart: r.pool_ppr_at_start,
      actualOpponentRaw: r.actual_opponent_raw,
      placementOpportunities: r.placement_opportunities,
      placementConversions: r.placement_conversions,
      calibrating: r.calibrating,
    });
    by.set(r.defender_id, arr);
  }
  return by;
}

async function ratedMatchCounts(db: Db, f: Filters) {
  const { from, to } = range(f.season);
  const { rows } = await db.query(
    `SELECT profile_id, count(*)::int AS matches, sum(CASE WHEN won THEN 1 ELSE 0 END)::int AS wins,
            (array_agg(post_rating ORDER BY rank_order DESC))[1] AS rating
       FROM rating_ledger WHERE pool=$1 AND ($2::timestamptz IS NULL OR played_at >= $2) AND ($3::timestamptz IS NULL OR played_at < $3)
      GROUP BY profile_id`,
    [f.format, from, to],
  );
  return new Map(rows.map((r) => [r.profile_id as string, r as { matches: number; wins: number; rating: number }]));
}

export function statsRoutes(db: Db) {
  const r = Router();

  r.get(
    '/leaderboards/:board',
    authenticate(db, false),
    wrap(async (req, res) => {
      const board = z.enum(['overall', 'ppr', 'defense']).parse(req.params.board);
      const f = filters.parse(req.query);
      const me = req.auth?.profileId ?? null;
      const profiles = await db.query(`SELECT p.id, p.handle, p.is_seed FROM profiles p WHERE ${eligibleProfilesSql(f)}`);
      const handleOf = new Map(profiles.rows.map((p) => [p.id as string, p.handle as string]));
      const ids = [...handleOf.keys()];
      const counts = await ratedMatchCounts(db, f);
      const thresholds = {
        provisionalMatches: PROVISIONAL_MATCHES,
        defense: DEFENSE_V1.publish,
      };
      let unsupported: string | null = null;
      let meSummary: { opponentPprVsExpected: number | null; status: string; provisional: number | null; rounds: number } | null = null;
      let rows: Array<{ profileId: string; handle: string; value: number; sample: number; provisional?: boolean; extra?: unknown }> = [];

      if (board === 'overall') {
        if (f.environment !== 'all') {
          unsupported = 'Overall rating is one Elo per format and is not split by indoor/outdoor. Showing all conditions.';
        }
        rows = ids
          .filter((id) => counts.has(id))
          .map((id) => {
            const c = counts.get(id)!;
            return { profileId: id, handle: handleOf.get(id)!, value: c.rating, sample: c.matches, provisional: c.matches < PROVISIONAL_MATCHES, extra: { wins: c.wins, losses: c.matches - c.wins } };
          });
      } else if (board === 'ppr') {
        const facts = await factsFor(db, ids, f);
        const by = new Map<string, PlayerRoundFact[]>();
        for (const x of facts) by.set(x.playerId, [...(by.get(x.playerId) ?? []), x]);
        rows = [...by.entries()].map(([id, fs]) => {
          const s = pprSplits(fs).overall;
          return { profileId: id, handle: handleOf.get(id)!, value: s.scoredPpr!, sample: s.rounds, provisional: (counts.get(id)?.matches ?? 0) < PROVISIONAL_MATCHES, extra: { allowedPpr: s.allowedPpr, net: s.netPerRound } };
        });
      } else {
        if (f.format !== 'singles') unsupported = 'Individual defense rankings are singles-only in v1.';
        else {
          const by = await defenseRowsFor(db, me ? Array.from(new Set([...ids, me])) : ids, f);
          if (me) {
            const mine = computeDefense(by.get(me) ?? []);
            // Positive = opponents scored above their expected PPR against you.
            meSummary = { opponentPprVsExpected: mine.avgSuppression === null ? null : -mine.avgSuppression, status: mine.status, provisional: mine.provisional, rounds: mine.rounds };
            if (!handleOf.has(me)) by.delete(me);
          }
          rows = [...by.entries()]
            .map(([id, rs]) => ({ id, d: computeDefense(rs) }))
            .filter((x) => x.d.status === 'full') // provisional estimates never enter the full board
            .map(({ id, d }) => ({ profileId: id, handle: handleOf.get(id)!, value: d.full!, sample: d.rounds, extra: { placementOpportunities: d.placementOpportunities, detailedCoverage: d.detailedCoverage, calibrating: d.calibrating } }));
        }
      }
      const ranked = rankRows(rows, true, board === 'overall' ? 0 : 1).map((x, i) => ({ ...x, ...rows.find((r) => r.profileId === x.profileId), rank: x.rank, position: i + 1 }));
      const pinned = me ? (ranked.find((x) => x.profileId === me) ?? null) : null;
      res.json({
        board,
        filters: f,
        unsupported,
        thresholds,
        versions: { elo: ELO_V1.version, defense: DEFENSE_V1.version },
        preview: f.preview === '1' && env.enableDevPreview ? 'Fictional preview data' : null,
        rows: ranked.slice(0, 100),
        me: pinned,
        meSummary,
        total: ranked.length,
      });
    }),
  );

  /** Player stats. Public if the player opted in; always available to the player themself. */
  r.get(
    '/profiles/:id/stats',
    authenticate(db, false),
    wrap(async (req, res) => {
      const f = filters.parse(req.query);
      const p = await db.query('SELECT id, handle, display_name, public_ranking, deleted_at FROM profiles WHERE id::text=$1 OR handle=$1', [req.params.id]);
      const prof = p.rows[0];
      const self = req.auth?.profileId === prof?.id;
      if (!prof || prof.deleted_at || (!prof.public_ranking && !self)) throw new HttpError(404, 'not_found', 'Profile not found');
      const id = prof.id as string;

      const record = await db.query(
        `SELECT pool, count(*)::int AS matches, sum(CASE WHEN won THEN 1 ELSE 0 END)::int AS wins,
                (array_agg(post_rating ORDER BY rank_order DESC))[1] AS rating
           FROM rating_ledger WHERE profile_id=$1 GROUP BY pool`,
        [id],
      );
      const seasons = await db.query(
        `SELECT extract(year FROM played_at)::int AS season, pool, count(*)::int AS matches, sum(CASE WHEN won THEN 1 ELSE 0 END)::int AS wins,
                (array_agg(post_rating ORDER BY rank_order DESC))[1] AS end_rating
           FROM rating_ledger WHERE profile_id=$1 GROUP BY 1, 2 ORDER BY 1 DESC`,
        [id],
      );
      const recent = await db.query(
        `SELECT l.match_id, l.won, l.delta, l.pool, l.played_at, m.score_a, m.score_b, m.environment
           FROM rating_ledger l JOIN matches m ON m.id = l.match_id WHERE l.profile_id=$1 ORDER BY l.rank_order DESC LIMIT 10`,
        [id],
      );
      const facts = await factsFor(db, [id], f, 'all');
      const formatFacts = facts.filter((x) => x.format === f.format);
      const bag = await db.query(
        `SELECT count(*)::int AS detailed_rounds, sum(holes)::int AS holes, sum(boards)::int AS boards, sum(misses)::int AS misses,
                sum(fouls)::int AS fouls, sum(near_hole)::int AS near_hole, sum(push_offs)::int AS push_offs
           FROM round_facts WHERE profile_id=$1 AND mode='detailed'`,
        [id],
      );
      const defenseRows = (await defenseRowsFor(db, [id], { ...f, format: 'singles' })).get(id) ?? [];
      const defense = computeDefense(defenseRows);
      const totalRanked = record.rows.reduce((s, r) => s + r.matches, 0);
      res.json({
        profile: { id, handle: prof.handle, displayName: prof.display_name, public: prof.public_ranking },
        filters: f,
        ratings: record.rows.map((r) => ({ ...r, rating: round1(r.rating), provisional: r.matches < PROVISIONAL_MATCHES })),
        rankedMatches: totalRanked,
        seasons: seasons.rows,
        recentForm: recent.rows,
        ppr: { all: pprSplits(facts), selectedFormat: pprSplits(formatFacts) },
        bagAccuracy: bag.rows[0],
        defense: { ...defense, label: 'Observational: how opponents performed against this player', singlesOnly: true },
        thresholds: { provisionalMatches: PROVISIONAL_MATCHES, defense: DEFENSE_V1.publish },
      });
    }),
  );

  /** Placement heatmap: initial resting positions of this player's detailed board bags. */
  r.get(
    '/profiles/:id/heatmap',
    authenticate(db, false),
    wrap(async (req, res) => {
      const prof = await db.query('SELECT id, public_ranking FROM profiles WHERE id::text=$1 AND deleted_at IS NULL', [req.params.id]);
      if (!prof.rows[0] || (!prof.rows[0].public_ranking && req.auth?.profileId !== prof.rows[0].id)) throw new HttpError(404, 'not_found', 'Profile not found');
      const { rows } = await db.query(
        `SELECT t->'initial'->'point' AS point, t->'initial'->>'result' AS result
           FROM matches m
           JOIN match_revisions r ON r.match_id=m.id AND r.revision=m.revision
           JOIN match_participants mp ON mp.match_id=m.id AND mp.profile_id=$1,
           jsonb_array_elements(r.rounds) rd, jsonb_array_elements(COALESCE(rd->'actions','[]'::jsonb)) a,
           LATERAL (SELECT a->'throw' AS t) x
          WHERE m.status='confirmed' AND a->>'kind'='throw' AND t->>'playerId' = mp.participant_id
          LIMIT 2000`,
        [prof.rows[0].id],
      );
      res.json({ points: rows.filter((r) => r.result === 'board').map((r) => r.point), holes: rows.filter((r) => r.result === 'hole').length, total: rows.length });
    }),
  );

  return r;
}
