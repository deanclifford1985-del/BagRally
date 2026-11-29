import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { computeMatch, validateConfig, type MatchConfig, type RoundRecord, type Side } from '@bagrally/shared';
import type { Db, Tx } from '../db';
import { audit, tx } from '../db';
import { env } from '../env';
import { HttpError, wrap } from '../http';
import { authenticate, requireAuth } from '../auth/session';
import { rebuildFrom } from '../ratings/rebuild';

// --- request schemas (structure only; the shared rules engine validates scoring) ---
const point = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const bag = z.object({ result: z.enum(['hole', 'board', 'miss', 'foul']), point: point.optional() });
const side = z.enum(['A', 'B']);
const action = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('throw'),
    actionId: z.string(),
    throw: z.object({ id: z.string(), seq: z.number().int().min(0).max(7), side, playerId: z.string(), initial: bag, loggedAt: z.string() }),
  }),
  z.object({
    kind: z.literal('move'),
    actionId: z.string(),
    event: z.object({ id: z.string(), bagId: z.string(), to: bag, causedByThrowId: z.string().optional(), at: z.string() }),
  }),
]);
const round = z.object({
  id: z.string(),
  number: z.number().int().min(1),
  mode: z.enum(['quick', 'detailed']),
  opener: side,
  pitchers: z.object({ A: z.string(), B: z.string() }),
  quick: z.object({ rawA: z.number().int(), rawB: z.number().int() }).optional(),
  actions: z.array(action).max(64).optional(),
  completedAt: z.string(),
});
const participant = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  side,
  slot: z.union([z.literal(0), z.literal(1)]),
  registered: z.boolean(),
  marker: z.enum(['circle', 'square', 'triangle', 'diamond']),
  /** Invite a registered player directly by profile id or handle. */
  profileId: z.string().uuid().optional(),
  handle: z.string().optional(),
});
const config = z.object({
  id: z.string().uuid(),
  format: z.enum(['singles', 'doubles']),
  environment: z.enum(['indoor', 'outdoor', 'unknown']),
  kind: z.enum(['ranked', 'casual']),
  rules: z.literal('standard-21'),
  target: z.number().int().min(1).max(50),
  firstThrower: side,
  defaultMode: z.enum(['quick', 'detailed']),
  participants: z.array(participant).min(2).max(4),
  sideNames: z.object({ A: z.string(), B: z.string() }),
  venue: z.string().max(80).optional(),
  createdAt: z.string(),
});
const submitBody = z.object({
  config,
  rounds: z.array(round).max(200),
  /** The submitter's own participant slot. */
  myParticipantId: z.string(),
  playedAt: z.string().datetime().optional(),
});

const newCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
};

async function loadMatch(c: Tx | Db, id: string, lock = false) {
  const m = await c.query(`SELECT * FROM matches WHERE id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!m.rows[0]) throw new HttpError(404, 'not_found', 'Match not found');
  return m.rows[0];
}

export async function matchView(c: Tx | Db, id: string) {
  const m = await loadMatch(c, id);
  const parts = await c.query(
    `SELECT mp.participant_id AS id, mp.name, mp.side, mp.slot, mp.profile_id, mp.accepted_at, p.handle
       FROM match_participants mp LEFT JOIN profiles p ON p.id = mp.profile_id WHERE match_id=$1 ORDER BY side, slot`,
    [id],
  );
  const rev = await c.query('SELECT rounds, submitted_by, created_at, note FROM match_revisions WHERE match_id=$1 AND revision=$2', [id, m.revision]);
  const conf = await c.query('SELECT side, profile_id, created_at FROM confirmations WHERE match_id=$1 AND revision=$2', [id, m.revision]);
  return {
    id: m.id,
    code: m.code,
    status: m.status,
    revision: m.revision,
    config: m.config,
    format: m.format,
    environment: m.environment,
    kind: m.kind,
    rules: m.rules,
    venue: m.venue,
    winner: m.winner,
    scoreA: m.score_a,
    scoreB: m.score_b,
    playedAt: m.played_at,
    confirmedAt: m.confirmed_at,
    flagged: m.flagged,
    participants: parts.rows,
    rounds: rev.rows[0]?.rounds ?? [],
    revisionNote: rev.rows[0]?.note ?? null,
    confirmations: conf.rows,
    voidRequests: m.void_requests,
  };
}

/** Publish when ranked + every slot registered and accepted + both sides confirmed this revision. */
async function maybePublish(c: Tx, matchId: string, actor: string) {
  const m = await loadMatch(c, matchId, true);
  if (m.status !== 'pending') return false;
  const parts = await c.query('SELECT profile_id, accepted_at FROM match_participants WHERE match_id=$1', [matchId]);
  const allAccepted = parts.rows.every((p) => p.profile_id && p.accepted_at);
  const conf = await c.query('SELECT side FROM confirmations WHERE match_id=$1 AND revision=$2', [matchId, m.revision]);
  const sides = new Set(conf.rows.map((r) => r.side));
  if (!allAccepted || !sides.has('A') || !sides.has('B')) return false;
  const order = m.kind === 'ranked' ? (m.rank_order ?? (await c.query("SELECT nextval('rank_order_seq') AS v")).rows[0].v) : null;
  await c.query(`UPDATE matches SET status='confirmed', confirmed_at=now(), rank_order=$2 WHERE id=$1`, [matchId, order]);
  await audit(c, actor, 'confirm_publish', 'match', matchId, { revision: m.revision, rankOrder: order });
  if (order !== null) {
    await flagRepeatVolume(c, matchId);
    await rebuildFrom(c, order);
  }
  return true;
}

async function flagRepeatVolume(c: Tx, matchId: string) {
  const r = await c.query(
    `WITH me AS (SELECT array_agg(profile_id ORDER BY profile_id) AS ps FROM match_participants WHERE match_id=$1)
     SELECT count(*)::int AS n FROM matches m, me
      WHERE m.status='confirmed' AND m.kind='ranked' AND m.confirmed_at > now() - interval '24 hours'
        AND (SELECT array_agg(profile_id ORDER BY profile_id) FROM match_participants WHERE match_id=m.id) = me.ps`,
    [matchId],
  );
  if (r.rows[0].n > env.repeatMatchFlagThreshold) {
    await c.query('UPDATE matches SET flagged=true WHERE id=$1', [matchId]);
    await c.query('INSERT INTO review_flags (match_id, reason) VALUES ($1,$2)', [matchId, `repeat_volume:${r.rows[0].n}/24h`]);
  }
}

async function myParticipant(c: Tx | Db, matchId: string, profileId: string) {
  const r = await c.query('SELECT participant_id, side, accepted_at FROM match_participants WHERE match_id=$1 AND profile_id=$2', [matchId, profileId]);
  return r.rows[0] as { participant_id: string; side: Side; accepted_at: Date | null } | undefined;
}

function validateSubmission(cfg: MatchConfig, rounds: RoundRecord[]) {
  validateConfig(cfg);
  const snap = computeMatch(cfg, rounds); // throws RuleError (422) on any impossible scoring
  if (cfg.kind === 'ranked' && !snap.finished) throw new HttpError(422, 'unfinished', 'Ranked matches must be complete');
  return snap;
}

/** Idempotency: replay the stored response for a repeated key from the same account. */
async function withIdempotency(db: Db, key: string | undefined, accountId: string, fn: (c: Tx) => Promise<{ status: number; body: unknown }>) {
  if (!key) throw new HttpError(400, 'idempotency_key_required', 'Send an Idempotency-Key header');
  return tx(db, async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
    const prev = await c.query('SELECT response, status, account_id FROM idempotency_keys WHERE key=$1', [key]);
    if (prev.rows[0]) {
      if (prev.rows[0].account_id !== accountId) throw new HttpError(409, 'idempotency_conflict', 'Key used by another account');
      return { status: prev.rows[0].status, body: prev.rows[0].response, replayed: true };
    }
    const out = await fn(c);
    await c.query('INSERT INTO idempotency_keys (key, account_id, response, status) VALUES ($1,$2,$3,$4)', [key, accountId, JSON.stringify(out.body), out.status]);
    return { ...out, replayed: false };
  });
}

export function matchRoutes(db: Db) {
  const r = Router();
  const authed = authenticate(db);

  /** Submit a finished (or casual in-progress) match. Submitter's slot auto-accepts and their side auto-confirms. */
  r.post(
    '/matches',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = submitBody.parse(req.body);
      const cfg = body.config as MatchConfig;
      const rounds = body.rounds as RoundRecord[];
      const snap = validateSubmission(cfg, rounds);
      const mine = cfg.participants.find((p) => p.id === body.myParticipantId);
      if (!mine) throw new HttpError(400, 'not_participant', 'You must be a participant in matches you submit');
      const out = await withIdempotency(db, req.header('idempotency-key'), a.accountId, async (c) => {
        const exists = await c.query('SELECT created_by FROM matches WHERE id=$1', [cfg.id]);
        if (exists.rows[0]) {
          if (exists.rows[0].created_by !== a.profileId) throw new HttpError(409, 'match_exists', 'Match id already used');
          return { status: 200, body: await matchView(c, cfg.id) };
        }
        const playedAt = body.playedAt ?? rounds.at(-1)?.completedAt ?? new Date().toISOString();
        await c.query(
          `INSERT INTO matches (id, code, created_by, format, environment, kind, rules, venue, config, winner, score_a, score_b, played_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [cfg.id, newCode(), a.profileId, cfg.format, cfg.environment, cfg.kind, cfg.rules, cfg.venue ?? null, JSON.stringify(cfg), snap.winner, snap.scoreA, snap.scoreB, playedAt],
        );
        for (const p of body.config.participants) {
          let profileId: string | null = p.id === mine.id ? a.profileId : (p.profileId ?? null);
          if (!profileId && p.handle) {
            const h = await c.query('SELECT id FROM profiles WHERE handle=$1 AND deleted_at IS NULL', [p.handle.toLowerCase()]);
            profileId = h.rows[0]?.id ?? null;
          }
          await c.query(
            `INSERT INTO match_participants (match_id, participant_id, profile_id, name, side, slot, accepted_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [cfg.id, p.id, profileId, p.name, p.side, p.slot, p.id === mine.id ? new Date() : null],
          );
        }
        await c.query('INSERT INTO match_revisions (match_id, revision, rounds, submitted_by) VALUES ($1,1,$2,$3)', [cfg.id, JSON.stringify(rounds), a.profileId]);
        await c.query('INSERT INTO confirmations (match_id, revision, side, profile_id) VALUES ($1,1,$2,$3)', [cfg.id, mine.side, a.profileId]);
        await audit(c, a.profileId, 'submit', 'match', cfg.id, { rounds: rounds.length });
        await maybePublish(c, cfg.id, a.profileId);
        return { status: 201, body: await matchView(c, cfg.id) };
      });
      res.status(out.status).json(out.body);
    }),
  );

  /** Approval screen: look up by code. Shows complete rounds and conditions. */
  r.get(
    '/matches/code/:code',
    authed,
    wrap(async (req, res) => {
      const m = await db.query('SELECT id FROM matches WHERE code=$1', [String(req.params.code).toUpperCase()]);
      if (!m.rows[0]) throw new HttpError(404, 'not_found', 'No match with that code');
      res.json(await matchView(db, m.rows[0].id));
    }),
  );

  r.get(
    '/matches/:id',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const v = await matchView(db, req.params.id!);
      const isParticipant = v.participants.some((p: { profile_id: string }) => p.profile_id === a.profileId);
      if (!isParticipant && v.status !== 'confirmed') throw new HttpError(404, 'not_found', 'Match not found');
      res.json(v);
    }),
  );

  /** Invited player claims their slot (and optionally confirms in the same step). */
  r.post(
    '/matches/:id/accept',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z.object({ participantId: z.string(), revision: z.number().int(), confirm: z.boolean().default(true) }).parse(req.body);
      await tx(db, async (c) => {
        const m = await loadMatch(c, req.params.id!, true);
        if (m.status === 'voided') throw new HttpError(409, 'voided', 'This match was voided');
        if (m.revision !== body.revision) throw new HttpError(409, 'revision_mismatch', 'The match changed; review the latest revision');
        const slot = await c.query('SELECT profile_id, side FROM match_participants WHERE match_id=$1 AND participant_id=$2 FOR UPDATE', [m.id, body.participantId]);
        if (!slot.rows[0]) throw new HttpError(404, 'no_slot', 'No such player slot');
        if (slot.rows[0].profile_id && slot.rows[0].profile_id !== a.profileId) throw new HttpError(403, 'slot_taken', 'That slot belongs to another player');
        const already = await myParticipant(c, m.id, a.profileId);
        if (already && already.participant_id !== body.participantId) throw new HttpError(409, 'already_in_match', 'You already hold a slot in this match');
        await c.query('UPDATE match_participants SET profile_id=$3, accepted_at=COALESCE(accepted_at, now()) WHERE match_id=$1 AND participant_id=$2', [m.id, body.participantId, a.profileId]);
        if (body.confirm) {
          await c.query('INSERT INTO confirmations (match_id, revision, side, profile_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [m.id, m.revision, slot.rows[0].side, a.profileId]);
        }
        await audit(c, a.profileId, 'accept', 'match', m.id, { participantId: body.participantId, confirm: body.confirm });
        await maybePublish(c, m.id, a.profileId);
      });
      res.json(await matchView(db, req.params.id!));
    }),
  );

  /** Confirm the current revision for the caller's side. Revision must match (atomic check). */
  r.post(
    '/matches/:id/confirm',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z.object({ revision: z.number().int() }).parse(req.body);
      await tx(db, async (c) => {
        const m = await loadMatch(c, req.params.id!, true);
        if (m.status === 'voided') throw new HttpError(409, 'voided', 'This match was voided');
        if (m.revision !== body.revision) throw new HttpError(409, 'revision_mismatch', 'The match changed; review the latest revision');
        const me = await myParticipant(c, m.id, a.profileId);
        if (!me?.accepted_at) throw new HttpError(403, 'not_participant', 'Accept your slot first');
        await c.query('INSERT INTO confirmations (match_id, revision, side, profile_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [m.id, m.revision, me.side, a.profileId]);
        await audit(c, a.profileId, 'confirm', 'match', m.id, { revision: m.revision });
        await maybePublish(c, m.id, a.profileId);
      });
      res.json(await matchView(db, req.params.id!));
    }),
  );

  /** Correction → new revision. Clears confirmations; both sides must reconfirm. */
  r.post(
    '/matches/:id/revisions',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z.object({ baseRevision: z.number().int(), rounds: z.array(round).max(200), note: z.string().max(200).optional() }).parse(req.body);
      await tx(db, async (c) => {
        const m = await loadMatch(c, req.params.id!, true);
        if (m.status === 'voided') throw new HttpError(409, 'voided', 'This match was voided');
        if (m.revision !== body.baseRevision) throw new HttpError(409, 'revision_mismatch', 'Someone else revised this match first');
        const me = await myParticipant(c, m.id, a.profileId);
        if (!me?.accepted_at) throw new HttpError(403, 'not_participant', 'Only players in this match can revise it');
        const snap = validateSubmission(m.config, body.rounds as RoundRecord[]);
        const next = m.revision + 1;
        const wasConfirmed = m.status === 'confirmed';
        await c.query('INSERT INTO match_revisions (match_id, revision, rounds, submitted_by, note) VALUES ($1,$2,$3,$4,$5)', [m.id, next, JSON.stringify(body.rounds), a.profileId, body.note ?? null]);
        await c.query(`UPDATE matches SET revision=$2, status='pending', winner=$3, score_a=$4, score_b=$5, void_requests='{}' WHERE id=$1`, [m.id, next, snap.winner, snap.scoreA, snap.scoreB]);
        await c.query('INSERT INTO confirmations (match_id, revision, side, profile_id) VALUES ($1,$2,$3,$4)', [m.id, next, me.side, a.profileId]);
        await audit(c, a.profileId, 'revise', 'match', m.id, { from: m.revision, to: next, wasConfirmed });
        // A confirmed result leaves the rankings until reconfirmed; rebuild from its slot.
        if (wasConfirmed && m.rank_order) await rebuildFrom(c, m.rank_order);
      });
      res.json(await matchView(db, req.params.id!));
    }),
  );

  /** Void. Pending: the submitter may void. Confirmed: needs a representative from each side. */
  r.post(
    '/matches/:id/void',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      await tx(db, async (c) => {
        const m = await loadMatch(c, req.params.id!, true);
        if (m.status === 'voided') return;
        const me = await myParticipant(c, m.id, a.profileId);
        if (!me?.accepted_at) throw new HttpError(403, 'not_participant', 'Only players in this match can void it');
        const reqs: string[] = Array.from(new Set([...(m.void_requests as string[]), me.side]));
        const voidNow = (m.status === 'pending' && m.created_by === a.profileId) || (reqs.includes('A') && reqs.includes('B'));
        await c.query(`UPDATE matches SET void_requests=$2, status = CASE WHEN $3 THEN 'voided' ELSE status END WHERE id=$1`, [m.id, reqs, voidNow]);
        await audit(c, a.profileId, voidNow ? 'void' : 'void_request', 'match', m.id, { side: me.side });
        if (voidNow && m.rank_order) await rebuildFrom(c, m.rank_order);
      });
      res.json(await matchView(db, req.params.id!));
    }),
  );

  /** Private history: everything the caller played in, any status. */
  r.get(
    '/me/matches',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const { rows } = await db.query(
        `SELECT m.id, m.code, m.status, m.kind, m.format, m.environment, m.score_a, m.score_b, m.winner, m.played_at, mp.side AS my_side,
                (SELECT json_agg(json_build_object('name', x.name, 'side', x.side)) FROM match_participants x WHERE x.match_id = m.id) AS players
           FROM matches m JOIN match_participants mp ON mp.match_id = m.id
          WHERE mp.profile_id = $1 ORDER BY m.played_at DESC LIMIT 200`,
        [a.profileId],
      );
      res.json(rows);
    }),
  );

  /** Pending approvals waiting on the caller. */
  r.get(
    '/me/approvals',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const { rows } = await db.query(
        `SELECT m.id FROM matches m JOIN match_participants mp ON mp.match_id = m.id
          WHERE mp.profile_id=$1 AND m.status='pending'
            AND NOT EXISTS (SELECT 1 FROM confirmations c WHERE c.match_id=m.id AND c.revision=m.revision AND c.side=mp.side)`,
        [a.profileId],
      );
      res.json(await Promise.all(rows.map((r) => matchView(db, r.id))));
    }),
  );

  r.post(
    '/reports',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z.object({ targetType: z.enum(['profile', 'match']), targetId: z.string().max(64), reason: z.string().min(3).max(500) }).parse(req.body);
      await db.query('INSERT INTO reports (reporter_profile, target_type, target_id, reason) VALUES ($1,$2,$3,$4)', [a.profileId, body.targetType, body.targetId, body.reason]);
      res.status(201).json({ ok: true });
    }),
  );

  return r;
}
