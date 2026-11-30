import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type KeyLike } from 'jose';
import { confirmQuick, newDraft, type MatchConfig, type MatchDraft } from '@bagrally/shared';
import { createPool, type Db } from '../src/db';
import { migrate } from '../src/migrate';
import { createApp } from '../src/app';

const DB_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:5433/bagrally_test';
const BUNDLE = 'com.bagrally.test';
const GOOGLE_AUD = 'google-ios-client.apps.googleusercontent.com';

let db: Db;
let app: ReturnType<typeof createApp>;
let appleKey: KeyLike;
let googleKey: KeyLike;

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

async function appleToken(sub: string, nonce: string, extra: Record<string, unknown> = {}) {
  return new SignJWT({ nonce: sha(nonce), email: `${sub}@privaterelay.appleid.com`, is_private_email: 'true', ...extra })
    .setProtectedHeader({ alg: 'RS256', kid: 'apple1' })
    .setIssuer('https://appleid.apple.com')
    .setAudience(BUNDLE)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(appleKey);
}
async function googleToken(sub: string, nonce?: string) {
  return new SignJWT({ email: `${sub}@gmail.com`, email_verified: true, ...(nonce ? { nonce } : {}) })
    .setProtectedHeader({ alg: 'RS256', kid: 'google1' })
    .setIssuer('https://accounts.google.com')
    .setAudience(GOOGLE_AUD)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(googleKey);
}

async function signIn(sub: string, handle?: string) {
  const nonce = crypto.randomUUID();
  const res = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: await appleToken(sub, nonce), nonce });
  expect(res.status).toBe(200);
  const token = res.body.token as string;
  if (handle) {
    const p = await request(app).patch('/me/profile').set('Authorization', `Bearer ${token}`).send({ handle, publicRanking: true });
    expect(p.status).toBe(200);
  }
  return { token, profileId: res.body.me.profile_id as string, me: res.body.me };
}

function singlesConfig(aPid: string, bPid: string, over: Partial<MatchConfig> = {}): MatchConfig {
  return {
    id: crypto.randomUUID(),
    format: 'singles',
    environment: 'outdoor',
    kind: 'ranked',
    rules: 'standard-21',
    target: 21,
    firstThrower: 'A',
    defaultMode: 'quick',
    participants: [
      { id: aPid, name: 'A', side: 'A', slot: 0, registered: true, marker: 'circle' },
      { id: bPid, name: 'B', side: 'B', slot: 0, registered: true, marker: 'square' },
    ],
    sideNames: { A: 'A', B: 'B' },
    createdAt: new Date().toISOString(),
    ...over,
  };
}

let n = 0;
const rid = () => `r${++n}`;
function play(cfg: MatchConfig, rounds: Array<[number, number]>): MatchDraft {
  return rounds.reduce((d, [a, b]) => confirmQuick(d, a, b, rid), newDraft(cfg));
}
const AWIN: Array<[number, number]> = [[12, 0], [10, 0]]; // 22–0
const BWIN: Array<[number, number]> = [[0, 12], [0, 10]];

async function submit(token: string, draft: MatchDraft, myParticipantId: string, key = crypto.randomUUID(), extra: Record<string, unknown> = {}) {
  return request(app)
    .post('/matches')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key)
    .send({ config: draft.config, rounds: draft.rounds, myParticipantId, ...extra });
}

async function ratings(profileId: string, pool = 'singles') {
  const r = await db.query('SELECT post_rating FROM rating_ledger WHERE profile_id=$1 AND pool=$2 ORDER BY rank_order', [profileId, pool]);
  return r.rows.map((x) => Math.round(x.post_rating * 100) / 100);
}

beforeAll(async () => {
  db = createPool(DB_URL);
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db);
  const a = await generateKeyPair('RS256');
  const g = await generateKeyPair('RS256');
  appleKey = a.privateKey;
  googleKey = g.privateKey;
  const apple = createLocalJWKSet({ keys: [{ ...(await exportJWK(a.publicKey)), kid: 'apple1', alg: 'RS256' }] });
  const google = createLocalJWKSet({ keys: [{ ...(await exportJWK(g.publicKey)), kid: 'google1', alg: 'RS256' }] });
  app = createApp(db, { keys: { apple, google }, appleAudience: [BUNDLE, 'app.replit.bagrallymobile'], googleAudiences: [GOOGLE_AUD] });
});
afterAll(async () => db.end());

describe('health', () => {
  it('reports db up', async () => {
    const r = await request(app).get('/health');
    expect(r.body).toMatchObject({ ok: true, db: 'up' });
  });
});

describe('auth', () => {
  it('Apple sign-in validates nonce and records relay email', async () => {
    const nonce = 'raw-nonce-123456';
    const good = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: await appleToken('apple-sub-1', nonce), nonce });
    expect(good.status).toBe(200);
    expect(good.body.isNew).toBe(true);
    expect(good.body.me.email_is_relay).toBe(true);
    const bad = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: await appleToken('apple-sub-1', nonce), nonce: 'other-nonce-xyz' });
    expect(bad.status).toBe(401);
    const again = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: await appleToken('apple-sub-1', nonce), nonce });
    expect(again.body.isNew).toBe(false);
    expect(again.body.me.profile_id).toBe(good.body.me.profile_id); // same provider+subject → same account
  });

  it('accepts the Replit-built iPhone app bundle ID as an audience', async () => {
    const t = await new SignJWT({ nonce: sha('mobile-nonce-1') })
      .setProtectedHeader({ alg: 'RS256', kid: 'apple1' })
      .setIssuer('https://appleid.apple.com').setAudience('app.replit.bagrallymobile').setSubject('mobile-sub').setIssuedAt().setExpirationTime('5m')
      .sign(appleKey);
    const r = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: t, nonce: 'mobile-nonce-1' });
    expect(r.status).toBe(200);
  });

  it('rejects tokens for the wrong audience', async () => {
    const t = await new SignJWT({ nonce: sha('n12345678') })
      .setProtectedHeader({ alg: 'RS256', kid: 'apple1' })
      .setIssuer('https://appleid.apple.com').setAudience('com.evil.app').setSubject('x').setIssuedAt().setExpirationTime('5m')
      .sign(appleKey);
    const r = await request(app).post('/auth/signin').send({ provider: 'apple', idToken: t, nonce: 'n12345678' });
    expect(r.status).toBe(401);
  });

  it('Google sign-in works and links only with confirmation and re-auth', async () => {
    const g = await request(app).post('/auth/signin').send({ provider: 'google', idToken: await googleToken('g-sub-1', 'gnonce-1234'), nonce: 'gnonce-1234' });
    expect(g.status).toBe(200);
    const user = await signIn('apple-link-1');
    const auth = { Authorization: `Bearer ${user.token}` };
    const reauthNonce = 'reauth-nonce-1';
    const reauth = { provider: 'apple', idToken: await appleToken('apple-link-1', reauthNonce), nonce: reauthNonce };
    const add = { provider: 'google', idToken: await googleToken('g-sub-2') };

    const noConfirm = await request(app).post('/auth/link').set(auth).send({ reauth, add });
    expect(noConfirm.status).toBe(400);
    const wrongReauth = await request(app).post('/auth/link').set(auth).send({ reauth: { ...reauth, idToken: await appleToken('someone-else', reauthNonce) }, add, confirm: true });
    expect(wrongReauth.status).toBe(403);
    const inUse = await request(app).post('/auth/link').set(auth).send({ reauth, add: { provider: 'google', idToken: await googleToken('g-sub-1') }, confirm: true });
    expect(inUse.status).toBe(409);
    const ok = await request(app).post('/auth/link').set(auth).send({ reauth, add, confirm: true });
    expect(ok.status).toBe(200);
    expect(ok.body.identities.map((i: { provider: string }) => i.provider).sort()).toEqual(['apple', 'google']);
    // Either provider now reaches the same account.
    const viaGoogle = await request(app).post('/auth/signin').send({ provider: 'google', idToken: await googleToken('g-sub-2') });
    expect(viaGoogle.body.me.profile_id).toBe(user.profileId);
  });

  it('deletes accounts in-app', async () => {
    const u = await signIn('apple-delete-1', 'to_delete');
    const auth = { Authorization: `Bearer ${u.token}` };
    expect((await request(app).delete('/me').set(auth).send({})).status).toBe(400);
    const r = await request(app).delete('/me').set(auth).send({ confirm: 'DELETE' });
    expect(r.status).toBe(200);
    expect((await request(app).get('/me').set(auth)).status).toBe(401);
    const p = await db.query('SELECT handle, display_name, deleted_at FROM profiles WHERE id=$1', [u.profileId]);
    expect(p.rows[0]).toMatchObject({ handle: null, display_name: 'Deleted player' });
    const ids = await db.query("SELECT count(*)::int AS n FROM identities WHERE subject='apple-delete-1'");
    expect(ids.rows[0].n).toBe(0);
  });
});

describe('matches, approvals and Elo', () => {
  let alice: Awaited<ReturnType<typeof signIn>>;
  let bob: Awaited<ReturnType<typeof signIn>>;
  beforeAll(async () => {
    alice = await signIn('alice-sub', 'alice');
    bob = await signIn('bob-sub', 'bob');
  });

  it('rejects impossible scoring server-side', async () => {
    const d = play(singlesConfig('pa', 'pb'), AWIN);
    const bad = structuredClone(d.rounds);
    bad[0]!.quick = { rawA: 11, rawB: 0 };
    const r = await request(app).post('/matches').set('Authorization', `Bearer ${alice.token}`).set('Idempotency-Key', crypto.randomUUID())
      .send({ config: d.config, rounds: bad, myParticipantId: 'pa' });
    expect(r.status).toBe(422);
    const wrongOpener = structuredClone(d.rounds);
    wrongOpener[1]!.opener = 'B';
    const r2 = await request(app).post('/matches').set('Authorization', `Bearer ${alice.token}`).set('Idempotency-Key', crypto.randomUUID())
      .send({ config: d.config, rounds: wrongOpener, myParticipantId: 'pa' });
    expect(r2.status).toBe(422);
  });

  it('publishes only after both sides confirm and every slot accepted; offline replay does not duplicate Elo', async () => {
    const d = play(singlesConfig('pa', 'pb'), AWIN);
    const key = crypto.randomUUID();
    const s1 = await submit(alice.token, d, 'pa', key);
    expect(s1.status).toBe(201);
    expect(s1.body.status).toBe('pending');
    // Offline client retries the same submission twice.
    const s2 = await submit(alice.token, d, 'pa', key);
    const s3 = await submit(alice.token, d, 'pa', crypto.randomUUID()); // new key, same match id
    expect(s2.body.id).toBe(s1.body.id);
    expect(s3.status).toBe(200);
    expect(await ratings(alice.profileId)).toEqual([]);

    // Approval screen by code shows complete rounds and conditions.
    const view = await request(app).get(`/matches/code/${s1.body.code}`).set('Authorization', `Bearer ${bob.token}`);
    expect(view.body.rounds).toHaveLength(2);
    expect(view.body.environment).toBe('outdoor');

    // Bob accepts + confirms; concurrent duplicate approvals.
    const accept = () => request(app).post(`/matches/${s1.body.id}/accept`).set('Authorization', `Bearer ${bob.token}`).send({ participantId: 'pb', revision: 1 });
    const results = await Promise.all([accept(), accept(), accept()]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const after = await request(app).get(`/matches/${s1.body.id}`).set('Authorization', `Bearer ${bob.token}`);
    expect(after.body.status).toBe('confirmed');
    expect(await ratings(alice.profileId)).toEqual([1516]);
    expect(await ratings(bob.profileId)).toEqual([1484]);
    // Sync retry after approval still does not double-apply.
    await submit(alice.token, d, 'pa', key);
    expect(await ratings(alice.profileId)).toEqual([1516]);
  });

  it('rejects mismatched confirmations', async () => {
    const d = play(singlesConfig('pa', 'pb'), AWIN);
    const s = await submit(alice.token, d, 'pa');
    const r = await request(app).post(`/matches/${s.body.id}/accept`).set('Authorization', `Bearer ${bob.token}`).send({ participantId: 'pb', revision: 7 });
    expect(r.status).toBe(409);
    const stranger = await signIn('stranger-sub');
    const r2 = await request(app).post(`/matches/${s.body.id}/confirm`).set('Authorization', `Bearer ${stranger.token}`).send({ revision: 1 });
    expect(r2.status).toBe(403);
    await request(app).post(`/matches/${s.body.id}/void`).set('Authorization', `Bearer ${alice.token}`).send({});
  });

  it('guests and unconfirmed results stay in private history and never rank', async () => {
    const d = play(singlesConfig('pa', 'guest1', { participants: [
      { id: 'pa', name: 'A', side: 'A', slot: 0, registered: true, marker: 'circle' },
      { id: 'guest1', name: 'Uncle Ray', side: 'B', slot: 0, registered: false, marker: 'square' },
    ] }), AWIN);
    const s = await submit(alice.token, d, 'pa');
    expect(s.body.status).toBe('pending');
    const hist = await request(app).get('/me/matches').set('Authorization', `Bearer ${alice.token}`);
    expect(hist.body.some((m: { id: string }) => m.id === s.body.id)).toBe(true);
    expect(await ratings(alice.profileId)).toEqual([1516]);
  });

  it('correction of a confirmed match needs both sides and deterministically rebuilds later ratings', async () => {
    // Second confirmed match: Alice beats Bob again.
    const d2 = play(singlesConfig('pa', 'pb'), AWIN);
    const s2 = await submit(alice.token, d2, 'pa');
    await request(app).post(`/matches/${s2.body.id}/accept`).set('Authorization', `Bearer ${bob.token}`).send({ participantId: 'pb', revision: 1 });
    const chainBefore = await ratings(alice.profileId);
    expect(chainBefore).toHaveLength(2);

    // Bob disputes the FIRST match: actually Bob won.
    const first = (await db.query('SELECT id FROM matches WHERE status=$1 ORDER BY rank_order LIMIT 1', ['confirmed'])).rows[0].id;
    const fixed = play(singlesConfig('pa', 'pb'), BWIN);
    const rev = await request(app).post(`/matches/${first}/revisions`).set('Authorization', `Bearer ${bob.token}`)
      .send({ baseRevision: 1, rounds: fixed.rounds, note: 'Scores were entered on the wrong side' });
    expect(rev.status).toBe(200);
    expect(rev.body).toMatchObject({ status: 'pending', revision: 2, winner: 'B' });
    // Until Alice reconfirms, the first match is out of the ratings; match 2 is rebuilt from 1500.
    expect(await ratings(alice.profileId)).toEqual([1516]);
    // Stale revision rejected.
    const stale = await request(app).post(`/matches/${first}/confirm`).set('Authorization', `Bearer ${alice.token}`).send({ revision: 1 });
    expect(stale.status).toBe(409);
    const ok = await request(app).post(`/matches/${first}/confirm`).set('Authorization', `Bearer ${alice.token}`).send({ revision: 2 });
    expect(ok.body.status).toBe('confirmed');
    // Rebuilt in original processing order: Alice loses (1484), then wins at 1484 vs 1516.
    const exp = 1 / (1 + 10 ** ((1516 - 1484) / 400));
    expect(await ratings(alice.profileId)).toEqual([1484, Math.round((1484 + 32 * (1 - exp)) * 100) / 100]);

    // Full recalculation produces the identical ledger.
    const before = (await db.query('SELECT profile_id, post_rating FROM rating_ledger ORDER BY id')).rows.map((r) => r.post_rating);
    const { rebuildFrom } = await import('../src/ratings/rebuild');
    const { tx } = await import('../src/db');
    await tx(db, (c) => rebuildFrom(c, 0));
    const after = (await db.query('SELECT profile_id, post_rating FROM rating_ledger ORDER BY rank_order, profile_id')).rows.map((r) => r.post_rating);
    expect(after.sort()).toEqual(before.sort());
  });

  it('doubles is rated in its own pool with team means', async () => {
    const c1 = await signIn('carol-sub', 'carol');
    const d1 = await signIn('dave-sub', 'dave');
    const cfg = singlesConfig('x', 'y', {
      format: 'doubles',
      participants: [
        { id: 'al', name: 'Alice', side: 'A', slot: 0, registered: true, marker: 'circle', profileId: alice.profileId },
        { id: 'ca', name: 'Carol', side: 'A', slot: 1, registered: true, marker: 'circle', handle: 'carol' },
        { id: 'bo', name: 'Bob', side: 'B', slot: 0, registered: true, marker: 'square', handle: 'bob' },
        { id: 'da', name: 'Dave', side: 'B', slot: 1, registered: true, marker: 'square', handle: 'dave' },
      ] as MatchConfig['participants'],
    });
    const d = play(cfg, [[7, 4], [12, 0], [12, 0]]); // 3 + 12 + 12 = 27
    const s = await submit(alice.token, d, 'al');
    expect(s.status).toBe(201);
    for (const [u, pid] of [[c1, 'ca'], [bob, 'bo'], [d1, 'da']] as const) {
      const r = await request(app).post(`/matches/${s.body.id}/accept`).set('Authorization', `Bearer ${u.token}`).send({ participantId: pid, revision: 1 });
      expect(r.status).toBe(200);
    }
    expect((await request(app).get(`/matches/${s.body.id}`).set('Authorization', `Bearer ${alice.token}`)).body.status).toBe('confirmed');
    expect(await ratings(alice.profileId, 'doubles')).toEqual([1516]);
    expect(await ratings(c1.profileId, 'doubles')).toEqual([1516]);
    expect(await ratings(d1.profileId, 'doubles')).toEqual([1484]);
    // Raw PPR attributed to who pitched: Alice pitched rounds 1 and 3, Carol round 2.
    const facts = await db.query('SELECT profile_id, round_number, raw_for FROM round_facts WHERE match_id=$1 AND profile_id IN ($2,$3) ORDER BY round_number', [s.body.id, alice.profileId, c1.profileId]);
    expect(facts.rows.map((r) => [r.profile_id === alice.profileId ? 'alice' : 'carol', r.round_number, r.raw_for])).toEqual([
      ['alice', 1, 7], ['carol', 2, 12], ['alice', 3, 12],
    ]);
    // No individual defense inputs from doubles.
    const def = await db.query('SELECT count(*)::int AS n FROM defense_inputs WHERE match_id=$1', [s.body.id]);
    expect(def.rows[0].n).toBe(0);
  });

  it('leaderboards: filters, labels, pinned rank, sample size', async () => {
    const auth = { Authorization: `Bearer ${alice.token}` };
    const overall = await request(app).get('/leaderboards/overall?format=singles').set(auth);
    expect(overall.status).toBe(200);
    expect(overall.body.rows.map((r: { handle: string }) => r.handle)).toContain('alice');
    expect(overall.body.me.handle).toBe('alice');
    expect(overall.body.rows[0]).toHaveProperty('sample');
    expect(overall.body.rows[0].provisional).toBe(true);
    const envSplit = await request(app).get('/leaderboards/overall?environment=indoor').set(auth);
    expect(envSplit.body.unsupported).toMatch(/not split/);
    const ppr = await request(app).get('/leaderboards/ppr?environment=outdoor&season=2026').set(auth);
    expect(ppr.status).toBe(200);
    const indoor = await request(app).get('/leaderboards/ppr?environment=indoor').set(auth);
    expect(indoor.body.rows).toHaveLength(0);
    const defDoubles = await request(app).get('/leaderboards/defense?format=doubles').set(auth);
    expect(defDoubles.body.unsupported).toMatch(/singles-only/);
    const stats = await request(app).get(`/profiles/${alice.profileId}/stats`).set(auth);
    expect(stats.status).toBe(200);
    expect(stats.body.defense.status).toBe('provisional');
    expect(stats.body.defense.missing.length).toBeGreaterThan(0);
    expect(stats.body.ppr.all.byEnvironment.unknown.rounds).toBe(0);
  });

  it('opt-out profiles are hidden from global boards and other viewers', async () => {
    const eve = await signIn('eve-sub');
    const r = await request(app).get(`/profiles/${eve.profileId}/stats`).set('Authorization', `Bearer ${alice.token}`);
    expect(r.status).toBe(404);
    const self = await request(app).get(`/profiles/${eve.profileId}/stats`).set('Authorization', `Bearer ${eve.token}`);
    expect(self.status).toBe(200);
  });
});
