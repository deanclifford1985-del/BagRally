# BagRally roadmap

Product notes for features after v1. Nothing here is built yet.

---

## 1. Public website (Netlify)

A web companion where players and fans can browse without the app:
- Global leaderboards (Overall, PPR, Defense) with the same filters as the app
- Tournament and league pages: standings, schedules, results, bonus-payout races
- Player profiles (opted-in players only)
- Event photo galleries
- The App Store privacy and support pages

Hosted on Netlify as a static/front-end site that reads from the BagRally API on Replit. The API and database stay on Replit.

---

## 2. League-friendly admin setup

City leagues, bar leagues and other organizations can run a full season inside BagRally.

**What a league gets**
- League admin role(s): create the season, invite or approve players and teams, and edit schedules
- Season standings, statistics and records (season and all-time league records)
- Match scheduling: weeks, matchups, boards/courts, and times, with reminders to players
- League-scoped leaderboards that sit alongside the global ones
- Results flow through the existing approval system so league matches are verified the same way ranked matches are

**Pricing: a one-time fee per season.** The league pays it, or crowd-funds it (see below).

### Crowd-funded season fee

The league can push the season fee down to its players instead of paying it up front.
- Example: $50 entry fee per player, with BagRally's season fee split to $2.50 per player
- That per-player share is deducted automatically from each entry when a player pays their entry through the app
- The admin chooses the split: a flat amount per player, or the total fee divided across expected entrants
- Admin dashboard shows: entries collected, BagRally fee covered so far, and the remainder owed (if any)

---

## 3. Bonus payouts (leagues and tournaments)

Organizers can set aside part of the prize pool for side awards:
- Examples: **most air mails**, **highest PPR for the season**, most four-baggers, best Defense rating, most improved
- Each bonus is set as a **percentage of the total payout**
- Each bonus has a **live leaderboard** showing who's leading right now and how much they'd win at the current pool size
- The admin sets the minimum games or rounds needed to qualify, so one hot night can't win a season award

**Tracking needed for these**
- **Air mail** (bag goes straight in the hole without touching the board): add an "air mail" toggle on Hole in Detailed scoring, plus an air-mail count option in Quick scoring
- Four-baggers can be derived from Detailed rounds, or entered as a count in Quick rounds

---

## 4. Event photos

- Players take a photo with the iPhone camera (or pick from their library) and attach it to an event: a match, a league night or a tournament
- Examples: the winning team, a crazy board setup
- Photos show on the event page in the app and on the website gallery
- Needs:
  - Camera and photo-library permission prompts
  - Photo storage (object storage behind the API)
  - Report/remove controls, plus admin moderation for league events
  - Photos removed when an account is deleted

---

## Decisions to make before building payments

Collecting entry fees, splitting fees, and paying out prizes means BagRally would be handling other people's money. Settle these before building:

1. **Payment processor.** Use something built for collecting and splitting payments between parties, such as Stripe Connect. BagRally never holds funds itself.
2. **Apple's rules.** Apple has its own rules on which payments must go through in-app purchase. Confirm which category the league season fee falls under (digital feature vs. real-world service) and which the entry fees fall under. Paying for physical, real-world events is generally treated differently from unlocking app features, but this needs checking against the current App Review Guidelines before submission.
3. **Prize pools and payouts.** Entry-fee prize pools and bonus payouts can fall under state rules on contests, prizes and gambling, and those rules vary by state. **Get a lawyer's review before launching paid entries or payouts.**
4. **Taxes and payout reporting.** Paying out prize money can trigger tax reporting for players and for the league. The payment processor can usually handle the forms.
5. **Refunds and disputes.** Decide what happens when a player drops out, a season is cancelled, or a result is contested after payouts.
