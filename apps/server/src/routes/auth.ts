import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db';
import { audit, tx } from '../db';
import { HttpError, wrap } from '../http';
import { authenticate, createSession, requireAuth } from '../auth/session';
import {
  exchangeAppleCode,
  revokeAppleToken,
  sha256Hex,
  verifyIdToken,
  type Provider,
  type VerifyOptions,
} from '../auth/providers';

const providerToken = z.object({
  provider: z.enum(['apple', 'google']),
  idToken: z.string().min(20),
  nonce: z.string().min(8).optional(),
  authorizationCode: z.string().optional(),
});

const REAUTH_WINDOW_S = 10 * 60;

export function authRoutes(db: Db, verify: VerifyOptions) {
  const r = Router();

  async function me(accountId: string) {
    const { rows } = await db.query(
      `SELECT a.id AS account_id, a.email, a.email_is_relay, p.id AS profile_id, p.handle, p.display_name, p.public_ranking,
              COALESCE(json_agg(json_build_object('provider', i.provider, 'email', i.email)) FILTER (WHERE i.id IS NOT NULL), '[]') AS identities
         FROM accounts a JOIN profiles p ON p.account_id = a.id LEFT JOIN identities i ON i.account_id = a.id
        WHERE a.id = $1 GROUP BY a.id, p.id`,
      [accountId],
    );
    return rows[0];
  }

  r.post(
    '/auth/signin',
    wrap(async (req, res) => {
      const body = providerToken.extend({ displayName: z.string().max(60).optional() }).parse(req.body);
      const id = await verifyIdToken(body.provider, body.idToken, body.nonce, verify);
      const refresh = body.provider === 'apple' && body.authorizationCode ? await exchangeAppleCode(body.authorizationCode) : null;
      const out = await tx(db, async (c) => {
        const found = await c.query(
          `SELECT i.account_id FROM identities i JOIN accounts a ON a.id = i.account_id
            WHERE i.provider=$1 AND i.subject=$2 AND a.deleted_at IS NULL`,
          [id.provider, id.subject],
        );
        let accountId: string = found.rows[0]?.account_id;
        let isNew = false;
        if (!accountId) {
          isNew = true;
          const a = await c.query(`INSERT INTO accounts (email, email_is_relay) VALUES ($1,$2) RETURNING id`, [id.email, id.emailIsRelay]);
          accountId = a.rows[0].id;
          await c.query(`INSERT INTO identities (account_id, provider, subject, email, apple_refresh_token) VALUES ($1,$2,$3,$4,$5)`, [
            accountId,
            id.provider,
            id.subject,
            id.email,
            refresh,
          ]);
          await c.query(`INSERT INTO profiles (account_id, display_name) VALUES ($1,$2)`, [accountId, body.displayName ?? null]);
        } else if (refresh) {
          await c.query(`UPDATE identities SET apple_refresh_token=$1 WHERE provider='apple' AND subject=$2`, [refresh, id.subject]);
        }
        const token = await createSession(c, accountId);
        return { token, accountId, isNew };
      });
      res.json({ token: out.token, isNew: out.isNew, me: await me(out.accountId) });
    }),
  );

  const authed = authenticate(db);

  r.get('/me', authed, wrap(async (req, res) => res.json(await me(requireAuth(req).accountId))));

  r.patch(
    '/me/profile',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z
        .object({
          handle: z.string().regex(/^[a-z0-9_]{3,20}$/, '3–20 lowercase letters, numbers or _').optional(),
          displayName: z.string().max(60).optional(),
          publicRanking: z.boolean().optional(),
        })
        .parse(req.body);
      if (body.publicRanking && !(body.handle ?? a.handle)) throw new HttpError(400, 'handle_required', 'Choose a public handle first');
      try {
        await db.query(
          `UPDATE profiles SET handle = COALESCE($2, handle), display_name = COALESCE($3, display_name),
                  public_ranking = COALESCE($4, public_ranking) WHERE id = $1`,
          [a.profileId, body.handle ?? null, body.displayName ?? null, body.publicRanking ?? null],
        );
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'handle_taken', 'That handle is taken');
        throw e;
      }
      res.json(await me(a.accountId));
    }),
  );

  /**
   * Link a second provider. Requires: explicit confirm flag, a fresh token from a
   * provider already on this account (re-authentication), and an unused new identity.
   */
  r.post(
    '/auth/link',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      const body = z.object({ reauth: providerToken, add: providerToken, confirm: z.literal(true) }).parse(req.body);
      const re = await verifyIdToken(body.reauth.provider, body.reauth.idToken, body.reauth.nonce, verify);
      const now = Math.floor(Date.now() / 1000);
      if (now - re.issuedAt > REAUTH_WINDOW_S) throw new HttpError(401, 'reauth_stale', 'Please sign in again to confirm');
      const owns = await db.query('SELECT 1 FROM identities WHERE account_id=$1 AND provider=$2 AND subject=$3', [
        a.accountId,
        re.provider,
        re.subject,
      ]);
      if (!owns.rowCount) throw new HttpError(403, 'reauth_mismatch', 'Re-authenticate with a provider already on this account');
      const add = await verifyIdToken(body.add.provider, body.add.idToken, body.add.nonce, verify);
      if (add.provider === re.provider) throw new HttpError(400, 'same_provider', 'That provider is already linked');
      await tx(db, async (c) => {
        const taken = await c.query('SELECT account_id FROM identities WHERE provider=$1 AND subject=$2', [add.provider, add.subject]);
        if (taken.rowCount) throw new HttpError(409, 'identity_in_use', 'That account is already used by another BagRally profile');
        const dup = await c.query('SELECT 1 FROM identities WHERE account_id=$1 AND provider=$2', [a.accountId, add.provider]);
        if (dup.rowCount) throw new HttpError(409, 'provider_linked', `A ${add.provider} account is already linked`);
        await c.query('INSERT INTO identities (account_id, provider, subject, email) VALUES ($1,$2,$3,$4)', [
          a.accountId,
          add.provider,
          add.subject,
          add.email,
        ]);
        await audit(c, a.profileId, 'link_provider', 'account', a.accountId, { provider: add.provider });
      });
      res.json(await me(a.accountId));
    }),
  );

  r.post(
    '/auth/signout',
    authed,
    wrap(async (req, res) => {
      const token = req.header('authorization')!.slice(7);
      await db.query('DELETE FROM sessions WHERE token_hash=$1', [sha256Hex(token)]);
      res.json({ ok: true });
    }),
  );

  /**
   * In-app account deletion. Removes identities and sessions, revokes Apple tokens
   * when configured, and anonymizes the profile. Confirmed match results stay so
   * opponents' histories and ratings remain consistent, but show "Deleted player".
   */
  r.delete(
    '/me',
    authed,
    wrap(async (req, res) => {
      const a = requireAuth(req);
      z.object({ confirm: z.literal('DELETE') }).parse(req.body);
      const ids = await db.query(`SELECT provider, apple_refresh_token FROM identities WHERE account_id=$1`, [a.accountId]);
      let appleRevoked: boolean | null = null;
      for (const i of ids.rows as Array<{ provider: Provider; apple_refresh_token: string | null }>) {
        if (i.provider === 'apple' && i.apple_refresh_token) appleRevoked = await revokeAppleToken(i.apple_refresh_token);
      }
      await tx(db, async (c) => {
        await c.query('DELETE FROM sessions WHERE account_id=$1', [a.accountId]);
        await c.query('DELETE FROM identities WHERE account_id=$1', [a.accountId]);
        await c.query(
          `UPDATE profiles SET handle=NULL, display_name='Deleted player', public_ranking=false, deleted_at=now(), account_id=NULL WHERE id=$1`,
          [a.profileId],
        );
        await c.query(`UPDATE match_participants SET name='Deleted player' WHERE profile_id=$1`, [a.profileId]);
        await c.query(`UPDATE accounts SET email=NULL, deleted_at=now() WHERE id=$1`, [a.accountId]);
        await audit(c, a.profileId, 'delete_account', 'account', a.accountId, { appleRevoked });
      });
      res.json({ ok: true, appleRevoked });
    }),
  );

  return r;
}
