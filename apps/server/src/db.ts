import pg from 'pg';
import { env } from './env';

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

export function createPool(url = env.databaseUrl): Db {
  if (!url) throw new Error('DATABASE_URL is not set');
  const ssl = /sslmode=require|neon\.tech|replit/.test(url) ? { rejectUnauthorized: false } : undefined;
  return new pg.Pool({ connectionString: url, ssl, max: 10 });
}

export async function tx<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function audit(c: Tx | Db, actor: string | null, action: string, entity: string, entityId: string, detail?: unknown) {
  await c.query('INSERT INTO audit_log (actor_profile, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5)', [
    actor,
    action,
    entity,
    entityId,
    detail === undefined ? null : JSON.stringify(detail),
  ]);
}
