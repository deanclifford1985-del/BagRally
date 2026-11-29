import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Db, Tx } from '../db';
import { env } from '../env';
import { HttpError } from '../http';
import { sha256Hex } from './providers';

export interface AuthContext {
  accountId: string;
  profileId: string;
  handle: string | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

/** Opaque bearer token; only its hash is stored. The app keeps it in iOS Keychain (expo-secure-store). */
export async function createSession(c: Tx | Db, accountId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  await c.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1,$2, now() + make_interval(days => $3))`,
    [sha256Hex(token), accountId, env.sessionDays],
  );
  return token;
}

export function authenticate(db: Db, required = true) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const h = req.header('authorization');
      const token = h?.startsWith('Bearer ') ? h.slice(7) : null;
      if (!token) {
        if (required) throw new HttpError(401, 'unauthenticated', 'Sign in required');
        return next();
      }
      const { rows } = await db.query(
        `UPDATE sessions s SET last_seen_at = now()
           FROM accounts a JOIN profiles p ON p.account_id = a.id
          WHERE s.token_hash = $1 AND s.expires_at > now() AND a.id = s.account_id AND a.deleted_at IS NULL
        RETURNING a.id AS account_id, p.id AS profile_id, p.handle`,
        [sha256Hex(token)],
      );
      if (!rows[0]) throw new HttpError(401, 'session_expired', 'Please sign in again');
      req.auth = { accountId: rows[0].account_id, profileId: rows[0].profile_id, handle: rows[0].handle };
      next();
    } catch (e) {
      next(e);
    }
  };
}

export const requireAuth = (req: Request): AuthContext => {
  if (!req.auth) throw new HttpError(401, 'unauthenticated', 'Sign in required');
  return req.auth;
};
