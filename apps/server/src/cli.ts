import crypto from 'node:crypto';
import {
  confirmQuick,
  finishDetailed,
  logThrow,
  newDraft,
  setMode,
  snapshot,
  type BagState,
  type MatchConfig,
  type MatchDraft,
} from '@bagrally/shared';
import { createPool, tx, type Db } from './db';
import { migrate } from './migrate';
import { rebuildFrom } from './ratings/rebuild';

const uuid = () => crypto.randomUUID();

/** Deterministic PRNG so seed data is reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const SEED_PLAYERS = [
  ['demo_ace', 'Demo Ace', 0.42],
  ['demo_slider', 'Demo Slider', 0.3],
  ['demo_blocker', 'Demo Blocker', 0.24],
  ['demo_rookie', 'Demo Rookie', 0.12],
  ['demo_steady', 'Demo Steady', 0.28],
  ['demo_wildcard', 'Demo Wildcard', 0.2],
] as const;

function simulate(cfg: MatchConfig, skill: Record<string, number>, rand: () => number, detailedEvery: number): MatchDraft {
  let d = newDraft(cfg);
  let round = 0;
  while (!snapshot(d).finished && round < 60) {
    round++;
    const s = snapshot(d);
    const bagFor = (pid: string): BagState => {
      const p = skill[pid]!;
      const x = rand();
      if (x < p) return { result: 'hole' };
      if (x < p + 0.45) return { result: 'board', point: { x: 0.25 + rand() * 0.5, y: 0.22 + rand() * 0.6 } };
      return { result: 'miss' };
    };
    if (round % detailedEvery === 0) {
      d = setMode(d, 'detailed');
      for (let i = 0; i < 8; i++) {
        const side = (i % 2 === 0 ? s.nextOpener : s.nextOpener === 'A' ? 'B' : 'A') as 'A' | 'B';
        d = logThrow(d, bagFor(s.nextPitchers[side]), uuid(), uuid());
      }
      d = finishDetailed(d, uuid);
      d = setMode(d, 'quick');
    } else {
      const raw = (pid: string) => [0, 1, 2, 3].reduce((t) => {
        const b = bagFor(pid);
        return t + (b.result === 'hole' ? 3 : b.result === 'board' ? 1 : 0);
      }, 0);
      d = confirmQuick(d, raw(s.nextPitchers.A), raw(s.nextPitchers.B), uuid);
    }
  }
  return d;
}

/** Fictional preview data: every seeded profile has is_seed=true and a demo_ handle. */
async function seed(db: Db) {
  const rand = rng(21);
  await tx(db, async (c) => {
    await c.query(`DELETE FROM profiles WHERE is_seed AND NOT EXISTS (SELECT 1 FROM match_participants WHERE profile_id = profiles.id)`);
    const existing = await c.query(`SELECT count(*)::int AS n FROM profiles WHERE is_seed`);
    if (existing.rows[0].n > 0) {
      console.log('Seed data already present; skipping.');
      return;
    }
    const ids: Record<string, string> = {};
    const skill: Record<string, number> = {};
    for (const [handle, name, p] of SEED_PLAYERS) {
      const r = await c.query(`INSERT INTO profiles (handle, display_name, public_ranking, is_seed) VALUES ($1,$2,true,true) RETURNING id`, [handle, name]);
      ids[handle] = r.rows[0].id;
      skill[r.rows[0].id] = p;
    }
    const handles = Object.keys(ids);
    const start = Date.UTC(2026, 3, 1);
    for (let i = 0; i < 90; i++) {
      const a = handles[Math.floor(rand() * handles.length)]!;
      let b = a;
      while (b === a) b = handles[Math.floor(rand() * handles.length)]!;
      const cfg: MatchConfig = {
        id: uuid(),
        format: 'singles',
        environment: rand() < 0.5 ? 'indoor' : 'outdoor',
        kind: 'ranked',
        rules: 'standard-21',
        target: 21,
        firstThrower: rand() < 0.5 ? 'A' : 'B',
        defaultMode: 'quick',
        participants: [
          { id: ids[a]!, name: a, side: 'A', slot: 0, registered: true, marker: 'circle' },
          { id: ids[b]!, name: b, side: 'B', slot: 0, registered: true, marker: 'square' },
        ],
        sideNames: { A: a, B: b },
        createdAt: new Date(start + i * 36e5 * 20).toISOString(),
      };
      const d = simulate(cfg, skill, rand, 2);
      const s = snapshot(d);
      const playedAt = cfg.createdAt;
      await c.query(
        `INSERT INTO matches (id, code, created_by, format, environment, kind, rules, config, status, winner, score_a, score_b, played_at, confirmed_at, rank_order)
         VALUES ($1,$2,$3,'singles',$4,'ranked','standard-21',$5,'confirmed',$6,$7,$8,$9,$9,nextval('rank_order_seq'))`,
        [cfg.id, `SEED${String(i).padStart(2, '0')}`, ids[a], cfg.environment, JSON.stringify(cfg), s.winner, s.scoreA, s.scoreB, playedAt],
      );
      for (const p of cfg.participants)
        await c.query(`INSERT INTO match_participants (match_id, participant_id, profile_id, name, side, slot, accepted_at) VALUES ($1,$2::text,$2::uuid,$3,$4,0,$5)`, [cfg.id, p.id, p.name, p.side, playedAt]);
      await c.query(`INSERT INTO match_revisions (match_id, revision, rounds, submitted_by) VALUES ($1,1,$2,$3)`, [cfg.id, JSON.stringify(d.rounds), ids[a]]);
      for (const side of ['A', 'B']) await c.query(`INSERT INTO confirmations (match_id, revision, side, profile_id) VALUES ($1,1,$2,$3)`, [cfg.id, side, side === 'A' ? ids[a] : ids[b]]);
    }
    const r = await rebuildFrom(c, 0);
    console.log(`Seeded ${SEED_PLAYERS.length} fictional profiles and ${r.matches} confirmed matches.`);
  });
}

async function main() {
  const cmd = process.argv[2];
  const db = createPool();
  try {
    if (cmd === 'migrate') console.log('Applied:', (await migrate(db)).join(', ') || 'nothing new');
    else if (cmd === 'seed') {
      await migrate(db);
      await seed(db);
    } else if (cmd === 'recalc') {
      const from = process.argv[3] ?? '0';
      const r = await tx(db, (c) => rebuildFrom(c, from));
      console.log(`Rebuilt ratings, round facts and defense inputs for ${r.matches} matches from rank order ${from}.`);
    } else {
      console.log('Usage: cli.ts migrate | seed | recalc [fromRankOrder]');
      process.exitCode = 1;
    }
  } finally {
    await db.end();
  }
}

if (require.main === module) main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export { seed };
