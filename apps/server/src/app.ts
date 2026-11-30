import express from 'express';
import type { Db } from './db';
import { env } from './env';
import { errorHandler } from './http';
import { authRoutes } from './routes/auth';
import { matchRoutes } from './routes/matches';
import { statsRoutes } from './routes/stats';
import { remoteKeys, type VerifyOptions } from './auth/providers';

export function createApp(db: Db, verify?: Partial<VerifyOptions>) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const v: VerifyOptions = {
    keys: verify?.keys ?? remoteKeys(),
    appleAudience: verify?.appleAudience ?? env.appleBundleIds,
    googleAudiences: verify?.googleAudiences ?? env.googleClientIds,
  };

  app.get('/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ ok: true, db: 'up', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ ok: false, db: 'down' });
    }
  });

  // Public pages linked from the app and App Store Connect.
  app.get('/privacy', (_req, res) => res.type('html').send(staticPage('Privacy', PRIVACY)));
  app.get('/support', (_req, res) => res.type('html').send(staticPage('Support', SUPPORT)));

  app.use(authRoutes(db, v));
  app.use(matchRoutes(db));
  app.use(statsRoutes(db));
  app.use((_req, res) => res.status(404).json({ error: 'not_found' }));
  app.use(errorHandler);
  return app;
}

const staticPage = (title: string, body: string) =>
  `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>BagRally ${title}</title>
<style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#1b1b1b}</style>${body}`;

const PRIVACY = `<h1>BagRally Privacy</h1>
<p>BagRally stores the match scores you record. Guest scoring stays on your device.</p>
<p>If you sign in with Apple or Google we store the provider's account identifier and, if shared, an email address (which may be an Apple private relay address). We never require your exact location.</p>
<p>Your public profile and rankings appear only if you opt in. You can delete your account in the app under Profile → Account → Delete account; this removes your sign-in identities and anonymizes your profile. Confirmed match results remain for your opponents' records, shown as "Deleted player".</p>
<p>Contact: see the Support page.</p>`;

const SUPPORT = `<h1>BagRally Support</h1><p>Questions, bugs or a disputed result? Email <a href="mailto:support@bagrally.app">support@bagrally.app</a> (replace with your support address before submission).</p>`;
