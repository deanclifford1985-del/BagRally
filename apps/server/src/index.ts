import { createApp } from './app';
import { createPool } from './db';
import { env } from './env';
import { migrate } from './migrate';

async function main() {
  const db = createPool();
  if (process.env.MIGRATE_ON_BOOT !== 'false') {
    const applied = await migrate(db);
    if (applied.length) console.log('Applied migrations:', applied.join(', '));
  }
  // Replit assigns PORT; bind all interfaces so the deployment proxy can reach us.
  createApp(db).listen(env.port, '0.0.0.0', () => console.log(`BagRally API listening on :${env.port}`));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
