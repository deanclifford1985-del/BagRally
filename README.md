# BagRally

BagRally (working title) is a native iPhone app for scoring cornhole, with ranked play and stats.

| Part | Path | Stack |
|---|---|---|
| Scoring rules, ratings, analytics (shared) | `packages/shared` | TypeScript, pure functions, Vitest |
| API | `apps/server` | Express + TypeScript, PostgreSQL, deployed on Replit |
| iOS app | `apps/mobile` | Expo SDK 58, Expo Router, React Native, EAS Build/Submit |

The client and the server import the same rules from `@bagrally/shared`. A round scored offline on the phone is re-checked by exactly the same code on the server.

---

## 1. Status at handoff

**Verified in Claude's workspace (Linux, Node 22, Postgres 16)**

| Check | Command | Result |
|---|---|---|
| Rules & analytics | `npm run test:rules` | 36/36 pass |
| API integration (real Postgres) | `npm run test:api` | 13/13 pass |
| Skin contrast (10 skins) | `npm run check:skins` | all pass |
| Typecheck (shared, server, app) | `npm run typecheck` | clean |
| iOS JS bundle | `cd apps/mobile && npx expo export --platform ios` | builds |
| Expo project health | `cd apps/mobile && npx expo-doctor` | 20/20 |
| Server build + seed + leaderboards | `npm run server:build && npm run db:seed` | 90 seeded matches; Overall/PPR/Defense boards return ranked rows |

**Not verified yet.** These need your accounts or a physical iPhone; see §7 and §8:
- Running on device
- Real Apple and Google sign-in
- StoreKit purchases
- TestFlight

### Acceptance checks covered by automated tests

**Rules** (`packages/shared/test/rules.test.ts`):
- 7–4 cancels to +3.
- A tied round scores nothing and keeps the opener.
- An 18–16 match ends 22–16 after a +4 round.
- 11 is rejected as a total.
- 8 throws alternate correctly whichever side opens.
- Undo after a miss restores the previous thrower.
- A knocked-in bag keeps its original thrower and placement.
- Editing does not use up a throw.
- In doubles, points go to whoever actually pitched.
- The scoring draft survives a restart (JSON round-trip).
- Quick rounds count toward PPR.
- Mode switching keeps each round's original data.
- Correcting a round moves later openers to match.

**Analytics** (`analytics.test.ts`):
- Elo, including the doubles team mean.
- Indoor/outdoor/unknown splits and opponent rating-band splits on known fixtures.
- A strong opponent held below their baseline.
- A weaker opponent who scored a lower raw PPR.
- The 40-round cap per opponent.
- Full vs provisional Defense qualification.
- Blocker-zone boundaries, opportunities and conversion via a linked move.

**API** (`apps/server/test/api.test.ts`):
- Apple nonce check, relay email, and wrong-audience rejection.
- Google sign-in.
- Linking an account only after confirmation and re-authentication.
- In-app account deletion.
- The server rejects impossible scoring and wrong openers.
- An offline submission replayed with the same idempotency key doesn't apply Elo twice.
- Three approvals sent at once publish exactly once.
- Mismatched revisions are rejected.
- Guests stay private.
- A correction needs both sides to reconfirm, and later ratings are rebuilt in order; a full recalculation gives an identical ledger.
- Doubles uses its own rating pool.
- Leaderboard filters, unsupported-filter labels, pinned rank, and hidden opted-out profiles.

---

## 2. Skins (from the BagRally Skin Catalog)

All 10 skins from the catalog are implemented in `apps/mobile/src/theme/skins.ts`.
- **Pro Tour** (#05) is included free and equipped on first launch.
- The other nine are **$0.99 non-consumable in-app purchases**: Court Classic, Friday Night, High Noon, Backyard League, Court Blueprint, Clubhouse, Utility, Sunset Social and Defense Lab.

How skins work in the app:
- **Settings → Skins** (also reachable from Profile) lets players preview any skin with sample scores, buy it, equip it, switch among owned skins, and Restore Purchases.
- The equipped skin restyles the whole app: scoreboard panel, "Riley throws" banner with bag dots, board markers, Hole/Miss buttons, Undo/Review Round, the Global Leaderboard banner, and the "Your rank" bar.
- Skins are cosmetic only. They never affect scoring, stats or rankings.
- Ownership comes from StoreKit and is tied to the player's Apple ID, not their BagRally account, so guests can buy skins too. Ownership is cached on the phone so owned skins work offline.

Colors were sampled from the PDF. Two accents were darkened slightly so white text passes contrast in sunlight:
- Court Classic coral: `#F17466` → `#C8453A`
- High Noon orange: `#F4822C` → `#BF5210`

`npm run check:skins` enforces these contrast minimums on every skin:
- Body text: 4.5:1
- Text on the main background and surface: 7:1

**App Store Connect product IDs** (create each as *Non-Consumable*, $0.99 / Tier 1):

```
com.bagrally.app.skin.court_classic
com.bagrally.app.skin.friday_night
com.bagrally.app.skin.high_noon
com.bagrally.app.skin.backyard_league
com.bagrally.app.skin.court_blueprint
com.bagrally.app.skin.clubhouse
com.bagrally.app.skin.utility
com.bagrally.app.skin.sunset_social
com.bagrally.app.skin.defense_lab
```

If you change the bundle ID, the prefix changes too. Edit `BUNDLE` in `skins.ts`.

---

## 3. Local setup (Claude's workspace or your Mac)

```bash
npm install                      # from repo root (npm workspaces)
cp .env.example .env             # fill DATABASE_URL at minimum
export $(grep -v '^#' .env | xargs)
npm run db:migrate               # apply apps/server/migrations/*.sql
npm run db:seed                  # optional: fictional demo_* players (dev preview only)
npm run server:dev               # API on :3000, GET /health
npm test                         # rules + API + skin contrast
```

The API tests expect Postgres at `postgres://postgres@localhost:5433/bagrally_test`. Override it with `TEST_DATABASE_URL`. The tests drop and recreate the `public` schema of that database, so never point them at real data.

Ratings recalculation (versioned and deterministic):

```bash
npm run ratings:recalc           # rebuild everything
npm run ratings:recalc -- 120    # rebuild from rank order 120 onward
```

---

## 4. Replit (API + Postgres)

1. Create a Repl from this repo (Import from GitHub, or upload the zip). `.replit` is included.
2. Add a **PostgreSQL** database from the Replit Database tool. This sets `DATABASE_URL` automatically.
3. **Secrets** (Tools → Secrets):

   | Secret | Value |
   |---|---|
   | `APPLE_BUNDLE_ID` | `com.bagrally.app` (or your bundle ID) |
   | `GOOGLE_CLIENT_IDS` | your Google **iOS** OAuth client ID (comma-separate if you have more) |
   | `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | optional but recommended: a Sign in with Apple key (.p8 contents, `\n` for newlines). This lets account deletion revoke Apple tokens. |
   | `ENABLE_DEV_PREVIEW` | `false` in production |

4. Press **Run** for development. Migrations apply automatically on boot (`MIGRATE_ON_BOOT=false` to disable).
5. **Deploy** → Autoscale. Settings are already in `.replit`:
   - Build: `npm ci … && npm run server:build`
   - Run: `npm run server:start`
   - The server binds `0.0.0.0:$PORT`.
6. Check `https://<your-deployment>.replit.app/health` → `{"ok":true,"db":"up"}`.
7. Your production API URL is that deployment URL. Put it in `apps/mobile/eas.json` (`EXPO_PUBLIC_API_URL`, all three profiles).

The privacy page is served at `/privacy` and the support page at `/support`. Use these URLs in App Store Connect. **Edit the support email in `apps/server/src/app.ts` first.**

---

## 5. iOS app: development build on a physical iPhone

Sign in with Apple, Google Sign-In and StoreKit all need native code, so **Expo Go won't work**. Use a development build.

```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest init                       # creates the EAS project; copy the id to EAS_PROJECT_ID
npx eas-cli@latest device:create              # register your iPhone (opens a URL on the phone)
npx eas-cli@latest build --profile development --platform ios
# install the build from the link/QR, then:
npx expo start --dev-client
```

Set these EAS environment variables:

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_API_URL` | your Replit deployment URL |
| `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_WEB_CLIENT_ID` | from Google Cloud |
| `GOOGLE_IOS_URL_SCHEME` | the reversed iOS client ID |
| `BAGRALLY_BUNDLE_ID` | your bundle ID |
| `EAS_PROJECT_ID` | from `eas init` |

Set them on expo.dev (Project → Environment variables) or with `eas env:create`.

The bundle ID and capabilities are set in `app.config.ts`:
- Sign in with Apple capability (`usesAppleSignIn`)
- Google URL scheme
- Secure Store
- Privacy manifest

Never edit `ios/` by hand.

**StoreKit testing:** create the nine products in App Store Connect first. Then sign in with a **Sandbox Apple Account** under Settings → Developer → Sandbox Apple Account on the iPhone and buy a skin in the dev build. Test Restore Purchases after deleting and reinstalling the app.

---

## 6. TestFlight and App Store

```bash
cd apps/mobile
npx eas-cli@latest build --profile production --platform ios
npx eas-cli@latest submit --profile production --platform ios   # uploads to App Store Connect → TestFlight
```

Fill `submit.production.ios.ascAppId` and `appleTeamId` in `eas.json`, or let `eas submit` prompt you. Build numbers auto-increment remotely.

Already handled for App Review:
- In-app account deletion: Profile → Account & sign-in → Delete account. It also revokes Apple tokens when the Apple key is configured.
- Sign in with Apple is offered next to Google.
- Guest mode needs no login.
- Restore Purchases is in Skins.
- Privacy and support screens and URLs exist.
- No exact location is required.
- Public ranking is opt-in.
- There are report controls (`POST /reports`).
- The fictional preview data is labeled and only shown in dev builds.

---

## 7. Things only you can do (accounts and credentials)

- [ ] **Apple Developer Program** membership ($99/yr). Note your **Team ID**.
- [ ] Register the bundle ID (`com.bagrally.app` or yours) with the **Sign in with Apple** and **In-App Purchase** capabilities. EAS can do this when it builds.
- [ ] Create a **Sign in with Apple key** (.p8). Put its Team ID, Key ID and contents in Replit Secrets so tokens can be revoked on deletion.
- [ ] **Google Cloud**: OAuth consent screen, plus an **iOS** OAuth client (bundle ID) and a **Web** client. Put the iOS client ID in `GOOGLE_CLIENT_IDS` (server) and `GOOGLE_IOS_CLIENT_ID` (app), and the reversed client ID in `GOOGLE_IOS_URL_SCHEME`.
- [ ] **App Store Connect**: create the app record, then the **nine non-consumable products** in §2 (each needs a display name, a description and a review screenshot of the Skins screen).
- [ ] **Paid Apps Agreement**, tax forms and banking. **Skins can't be sold, even in TestFlight, until this is active.**
- [ ] App Privacy questionnaire:
  - Collected and linked to the user: email (optional), user ID, gameplay content (match results).
  - Purchases are handled by Apple.
  - No tracking.
- [ ] App Review notes: explain that guest scoring needs no account, and that ranked approval needs two accounts. Provide two test accounts or a short video.
- [ ] Replace the support email in `apps/server/src/app.ts` and set a final app name and icon (`apps/mobile/assets/icon.png` is still the Expo placeholder).
- [ ] An Expo account for EAS (free tier works).
- [ ] Replit: a Postgres database, Secrets, and an Autoscale deployment (needs a paid Replit plan for always-on).

---

## 8. Physical iPhone checklist

Tick each item on a real device:

- [ ] First launch: onboarding → Pro Tour skin equipped.
- [ ] Guest scoring in airplane mode: Quick round 7–4 → +3 preview → confirm; 11 is never selectable.
- [ ] Detailed: 8 taps alternate shooters for each opener. The board and markers stay put. Flip View rotates the picture only.
- [ ] Knock a bag in: select bag → Hole → the shooter doesn't change; raw totals update.
- [ ] Undo after a miss returns to the previous shooter.
- [ ] Force-quit mid-round → reopen → the draft resumes on the same bag.
- [ ] Sign in with Apple (try "Hide My Email") and with Google. Link the second provider and confirm the re-auth prompt.
- [ ] Ranked singles on two phones: submit → share code → the other phone approves → the result shows Confirmed and appears on the leaderboards.
- [ ] Approve while offline, then reconnect: the rating changes only once.
- [ ] Skins: preview every skin; buy one with a Sandbox account; equip it; switch back; delete and reinstall the app → Restore Purchases.
- [ ] VoiceOver: the active shooter is announced; every button has a name; the "Spots" list lets you log a board bag without a precise tap.
- [ ] Largest Dynamic Type on the smallest supported iPhone: scoring controls stay on screen and usable.
- [ ] Haptics toggle works. Delete the account → signed out, and the handle disappears from leaderboards.

---

## 9. Rating and stats definitions (v1, versioned)

All of these are versioned starting values, defined in `packages/shared/src`.

- **Elo** `elo-v1`:
  - Start 1500, K = 32.
  - Expected = 1/(1+10^((opp−you)/400)).
  - Singles and doubles are rated separately.
  - Doubles uses each team's mean pre-match rating, and the team's change applies to each member.
  - Profiles are provisional until 10 verified matches.
- **PPR**: raw points per four-bag round before cancellation. Zero rounds count. Quick rounds count. Splits:
  - Indoor / outdoor / unknown
  - Singles / doubles
  - Opponent pre-match rating band: <1400, 1400–1599, 1600–1799, 1800+
- **Defense** `defense-v1`:
  - Singles only; an observational metric.
  - Weights: suppression 65% / prevention 20% / placement 15%.
  - Expected opponent PPR uses 30 pseudo-rounds toward the pool average.
  - Pool fallback: same environment → all singles → 6.0, flagged as calibrating.
  - Caps: last 40 rounds per opponent.
  - Score: N/(N+30) stabilization, then 50 + 15×diff.
  - Placement: 20-opportunity prior at 25%.
  - Blocker zone `blocker-v1`: ±0.17 board width, 0.22 board length in front of the hole. Test with players before treating it as settled.
  - The full rank needs 60 rounds, 5 opponents and 30 placement opportunities. Below that, a provisional two-component estimate shows only on the profile.
- **Publishing**:
  - A ranked result publishes only after an authenticated player from each side confirms the *current* revision and every slot is accepted.
  - A correction to a confirmed match creates a new revision that both sides must reconfirm.
  - Ratings, round facts and defense baselines are rebuilt deterministically from the earliest affected match.

---

## 10. Known gaps and next steps

Planned features (public website, league admin, crowd-funded season fees, bonus payouts, event photos) are in [ROADMAP.md](ROADMAP.md).


- The BagRally wordmark uses system fonts in each skin's style. For exact catalog typography, add licensed font files with `expo-font` and set `display` in `skins.ts`.
- Some decorative touches from the catalog are approximated with solid colors: the Pro Tour gold-flare backgrounds, Court Blueprint's grid, and Sunset Social's gradients. `expo-linear-gradient` can add them per skin.
- The account screen doesn't yet have a "Report" button for matches and profiles. The API endpoint exists.
- House-rule scoring variants are out of scope for v1, as allowed.
