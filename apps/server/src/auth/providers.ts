import crypto from 'node:crypto';
import { SignJWT, createRemoteJWKSet, importPKCS8, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { env } from '../env';
import { HttpError } from '../http';

export type Provider = 'apple' | 'google';

export interface VerifiedIdentity {
  provider: Provider;
  subject: string;
  email: string | null;
  emailIsRelay: boolean;
  issuedAt: number;
}

export interface ProviderKeys {
  apple: JWTVerifyGetKey;
  google: JWTVerifyGetKey;
}

let defaultKeys: ProviderKeys | null = null;
export function remoteKeys(): ProviderKeys {
  defaultKeys ??= {
    apple: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
    google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  };
  return defaultKeys;
}

export const sha256Hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export interface VerifyOptions {
  keys: ProviderKeys;
  appleAudience: string | string[];
  googleAudiences: string[];
}

/**
 * Validates signature, issuer, audience, expiry and nonce. Apple puts
 * SHA-256(rawNonce) in the token; the client sends rawNonce to us.
 * Google includes the nonce when the client supplied one.
 */
export async function verifyIdToken(
  provider: Provider,
  idToken: string,
  rawNonce: string | undefined,
  opts: VerifyOptions,
): Promise<VerifiedIdentity> {
  try {
    if (provider === 'apple') {
      const { payload } = await jwtVerify(idToken, opts.keys.apple, {
        issuer: 'https://appleid.apple.com',
        audience: opts.appleAudience,
      });
      if (!rawNonce) throw new HttpError(400, 'nonce_required', 'Apple sign-in requires a nonce');
      if (payload.nonce !== sha256Hex(rawNonce)) throw new HttpError(401, 'bad_nonce', 'Nonce mismatch');
      const email = typeof payload.email === 'string' ? payload.email : null;
      const relay = payload.is_private_email === true || payload.is_private_email === 'true' || !!email?.endsWith('@privaterelay.appleid.com');
      return { provider, subject: String(payload.sub), email, emailIsRelay: relay, issuedAt: payload.iat ?? 0 };
    }
    if (opts.googleAudiences.length === 0) throw new HttpError(500, 'google_not_configured', 'GOOGLE_CLIENT_IDS is not set');
    const { payload } = await jwtVerify(idToken, opts.keys.google, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: opts.googleAudiences,
    });
    if (payload.nonce !== undefined || rawNonce) {
      if (!rawNonce || (payload.nonce !== rawNonce && payload.nonce !== sha256Hex(rawNonce)))
        throw new HttpError(401, 'bad_nonce', 'Nonce mismatch');
    }
    const email = typeof payload.email === 'string' && payload.email_verified !== false ? payload.email : null;
    return { provider, subject: String(payload.sub), email, emailIsRelay: false, issuedAt: payload.iat ?? 0 };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(401, 'invalid_token', `Could not verify ${provider} token`);
  }
}

// ---------------------------------------------------------------------------
// Apple token exchange + revocation (App Store requires revoking on deletion).
// Enabled when APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY are set.
// ---------------------------------------------------------------------------
export const appleRevocationEnabled = () => !!(env.appleTeamId && env.appleKeyId && env.applePrivateKey);

async function appleClientSecret(): Promise<string> {
  const key = await importPKCS8(env.applePrivateKey, 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: env.appleKeyId })
    .setIssuer(env.appleTeamId)
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience('https://appleid.apple.com')
    .setSubject(env.appleBundleId)
    .sign(key);
}

export async function exchangeAppleCode(code: string): Promise<string | null> {
  if (!appleRevocationEnabled()) return null;
  const body = new URLSearchParams({
    client_id: env.appleBundleId,
    client_secret: await appleClientSecret(),
    code,
    grant_type: 'authorization_code',
  });
  const r = await fetch('https://appleid.apple.com/auth/token', { method: 'POST', body });
  if (!r.ok) return null;
  const j = (await r.json()) as { refresh_token?: string };
  return j.refresh_token ?? null;
}

export async function revokeAppleToken(refreshToken: string): Promise<boolean> {
  if (!appleRevocationEnabled()) return false;
  const body = new URLSearchParams({
    client_id: env.appleBundleId,
    client_secret: await appleClientSecret(),
    token: refreshToken,
    token_type_hint: 'refresh_token',
  });
  const r = await fetch('https://appleid.apple.com/auth/revoke', { method: 'POST', body });
  return r.ok;
}
