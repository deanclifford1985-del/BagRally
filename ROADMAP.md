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

---

## 5. BagRally Pro subscription (AI Observer + all skins)

- **Price idea:** $5.99/month or $15.99/year, sold through Apple in-app subscriptions (managed with RevenueCat).
- **Unlocks:** AI Observer, Virtual Games & Challenges, and every skin while subscribed. Skins bought one by one stay owned forever, even if the subscription lapses.
- **Pricing check:** $15.99/year is about 22% of 12 months at $5.99 ($71.88), a 78% discount. Most apps price annual at roughly 10 months of monthly (about $49.99–$59.99/year). Decide whether the steep discount is intentional before launch.
- Apple requires a clear paywall: price, renewal terms, Restore Purchases, and links to terms and privacy.

## 6. AI Observer

A phone on a small tripod, aimed at the board, watches every throw and charts it the way a scorer would: landing spot, slide path, hole / board / off, knock-ins and push-offs, who threw.

**How it would work**
- A camera frame processor (react-native-vision-camera in an Expo development build) runs an on-device object-detection model trained on cornhole boards and bags. On-device keeps it fast, works without signal, and avoids streaming video to a server.
- Before the match, players register their bag colors, so the model can tell sides apart.
- Board calibration: the scorer taps the four board corners once, which maps camera pixels onto the app's normalized board coordinates. Slide paths and Shot Maps then work exactly like hand-scored Detailed rounds.
- Events detected: a bag lands (first contact), slides, comes to rest, disappears into the hole, or is moved by a later bag.

**Roll-out in phases**
1. **Assisted mode first.** The AI proposes each throw and the scorer confirms or corrects with one tap. Every correction becomes training data.
2. Auto mode once accuracy is proven, with an "AI confidence" shown per throw. Low-confidence throws still ask for confirmation.

**Hard parts**
- A custom detection model has to be trained. That needs labeled video from many boards, bag colors, lighting conditions (sun, night, indoor) and camera angles. This is real machine-learning work beyond what Replit Agent can generate.
- Telling an air mail from a fast slide, and seeing bags hidden behind other bags.
- Battery and heat during long matches.

## 7. Virtual Games & Challenges

Players compete remotely on their own boards, with the AI Observer scoring each side for accountability.

- **Camera rule for rated virtual games:** the phone sits behind the pitcher's box and must see the thrower and the target board in the same frame for the whole match. The app checks this during calibration and pauses scoring if either one leaves the frame.
- Each side's match is recorded: short clips per throw, plus a continuous low-resolution recording for audits.
- Challenge formats:
  - Live head-to-head: turns alternate in real time.
  - Asynchronous: each player throws their rounds when convenient, and scores are matched round by round.
  - Skill challenges: for example, most holes in 20 bags.

### Verification queue
- Every completed ranked virtual match goes into a public review queue. Other players watch the clips and approve or flag.
- **10 approvals officially log the match** and update ratings.
- Reviewers earn **Bag Tokens** for reviews.
- Guardrails so rewards don't create rubber-stamping:
  - Reward reviews that agree with the final consensus, not every click.
  - Mix in "known answer" matches to measure reviewer accuracy.
  - Track a reviewer reputation score; low-accuracy reviewers lose earning power.
  - No reviewing your own matches, your opponents', or the same player over and over.
- **Early on there won't be 10 reviewers per match.** Use a fallback until the community grows, for example:
  - a high-confidence AI score plus fewer human approvals, or
  - a lower threshold that rises with player count.
- Flagged matches go to a dispute flow, with BagRally staff as the final say.

## 8. Bag Tokens

- Earned by reviewing matches (and possibly daily challenges). Spent later on in-app items.
- **Keep tokens a closed, non-cash currency:** no cash-out, no transfers between players, and no use as entry fees or prize money. Once tokens can be bought, sold or turned into money, App Store rules (digital currency must be sold through in-app purchase) and gambling and money-transmission laws come into play. Have a lawyer review the token rules alongside the prize-pool items in section 2.

## Policy items for video features

- **Recording consent:** everyone in frame should know they're recorded. Ranked virtual games need explicit agreement.
- Clips are visible only to reviewers of that match, auto-deleted after a set period, and removed on account deletion.
- **Apple's user-generated content rules:** the review queue shows other people's video, so it needs report, block and moderation tools.
- Decide on an age minimum for virtual ranked play and the review queue.
- Video storage and bandwidth cost money. Keep clips short and compressed, and budget for it in the subscription price.
