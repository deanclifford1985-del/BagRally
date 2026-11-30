/** All secrets live server-side (Replit Secrets). The iOS app only ever sees API_URL. */
export const env = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? '',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  /** iOS bundle identifier = Sign in with Apple audience. */
  appleBundleId: process.env.APPLE_BUNDLE_ID ?? 'app.replit.bagrallymobile',
  /** Every iOS bundle ID allowed to sign in with Apple (comma-separated APPLE_BUNDLE_IDS). */
  appleBundleIds: (process.env.APPLE_BUNDLE_IDS ?? process.env.APPLE_BUNDLE_ID ?? 'app.replit.bagrallymobile,com.bagrally.app')
    .split(',').map((s) => s.trim()).filter(Boolean),
  /** Optional: enables Apple token revocation on account deletion. */
  appleTeamId: process.env.APPLE_TEAM_ID ?? '',
  appleKeyId: process.env.APPLE_KEY_ID ?? '',
  applePrivateKey: (process.env.APPLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  /** Comma-separated Google OAuth client ids allowed as audience (iOS client id). */
  googleClientIds: (process.env.GOOGLE_CLIENT_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  sessionDays: Number(process.env.SESSION_DAYS ?? 60),
  /** Matches between the same two profiles in 24h beyond this are flagged for review. */
  repeatMatchFlagThreshold: Number(process.env.REPEAT_MATCH_FLAG ?? 8),
  enableDevPreview: process.env.ENABLE_DEV_PREVIEW === 'true',
};
