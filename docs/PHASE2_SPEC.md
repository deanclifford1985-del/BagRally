# BAGRALLY MOBILE
## Phase 2 — Competitive Cornhole Platform Expansion

### 1. Project Objective

Continue development of the existing BagRally Mobile application.

BagRally is being developed as a premium, mobile-first competitive cornhole platform that will compete with existing cornhole scoring and tournament management applications while offering significantly deeper player progression, statistics, remote competition, customization and social interaction.

The existing application has already been published through Replit and is being configured for Apple App Store distribution and RevenueCat in-app purchases.

This is a continuation of the existing application, NOT a rebuild.

Before writing code:

- Inspect the existing application architecture.
- Inspect the current database schema.
- Inspect authentication and player profiles.
- Inspect existing scoring systems.
- Inspect the existing user interface and purchased skin system.
- Inspect RevenueCat integration.
- Preserve existing player accounts, statistics, purchases and data.
- Create a Git checkpoint before implementing major changes.
- Identify which requested features already exist and extend them rather than duplicating them.

Maintain the existing BagRally visual identity, default board design and purchasable skins.

---

# 2. MAIN MENU REDESIGN

Expand the main menu to include the following primary destinations:

- Play Now
- Tournaments
- Leagues
- Virtual Cornhole
- Leaderboards
- My Career
- Friends
- BagRally Shop
- Settings

The main menu should also display relevant personalized information:

- Current competitive rating
- Current PPR
- Defensive rating
- Active tournaments
- Upcoming league matches
- Pending friend challenges
- Virtual matches awaiting the player's turn
- Recent match results
- Current win streak

Use a modern, polished sports application aesthetic with smooth animations and intuitive navigation.

Do not overcrowd the primary interface.

---

# 3. UNIVERSAL MATCH ENGINE

All game modes should utilize the same underlying match engine.

Do not build completely separate scoring systems for casual, ranked, league, tournament and virtual games.

A match should contain:

- Match ID
- Match type
- Participants
- Teams
- Scoring mode
- Ruleset
- Round history
- Individual throws when available
- Match status
- Location when voluntarily provided
- Indoor or outdoor classification
- Date and time
- Competitive eligibility
- Score confirmations
- Match result
- Dispute status
- Associated league or tournament

Supported match types:

- Casual Singles
- Casual Doubles
- Ranked Singles
- Ranked Doubles
- League Match
- Tournament Match
- Virtual Match
- Practice

## Existing Scoring Modes

Preserve both existing scoring modes.

### Quick Score

Players enter each team's raw round score.

The application automatically calculates cancellation scoring and adds the appropriate points to the winning team's match score.

### Detailed Score

Players record the actual position of each bag on an interactive cornhole board.

Maintain:

- Automatic thrower rotation
- Individual bag placement
- Bags in the hole
- Bags on the board
- Missed bags
- Fouls
- Knock-ins
- Knock-offs
- Bag repositioning
- Undo functionality
- End-of-round confirmation

Bag markers must remain stationary on the virtual board when the active thrower changes.

## Default Rules

- Four bags per team per round
- Hole: 3 points
- Board: 1 point
- Miss or foul: 0 points
- Cancellation scoring
- First team to reach or exceed 21 after a completed round wins
- Round winner throws first in the following round
- A tied round preserves the previous opening thrower

Allow organizers to configure alternative rules for private leagues and tournaments.

Custom rules must not automatically qualify for official BagRally competitive rankings.

---

# 4. BAGRALLY TOURNAMENT CENTER

Create a complete tournament creation and management system.

## Tournament Discovery

Players can browse:

- Local tournaments
- Upcoming tournaments
- Public tournaments
- Private invitation tournaments
- Tournaments hosted by friends
- Virtual tournaments
- Completed tournaments

Provide filters for:

- Location
- Date
- Singles or doubles
- Skill level
- Tournament format
- Indoor or outdoor
- Physical or virtual
- Registration availability

## Tournament Creation

Tournament organizers can configure:

- Tournament name
- Tournament logo or cover image
- Description
- Location
- Start date and time
- Registration deadline
- Maximum participants
- Public or private visibility
- Singles or doubles
- Number of available boards
- Skill divisions
- Scoring rules
- Quick or Detailed scoring
- Registration approval requirements
- Competitive rating eligibility

## Tournament Formats

Support:

### Single Elimination

Players are eliminated after losing one match.

### Double Elimination

Create winners and losers brackets with an optional grand-final bracket reset.

### Round Robin

Each player or team competes against every other participant within their assigned group.

### Pool Play

Players are divided into groups, with qualifying players advancing into a championship bracket.

### Swiss System

Players compete in a predetermined number of rounds and are paired with opponents based on current tournament performance.

### Blind Draw Doubles

Players register individually.

The application randomly assigns doubles partners, with an optional rating-balanced pairing configuration.

### Bring Your Own Partner

Players register as established doubles teams.

## Live Tournament Management

Provide tournament organizers with a dedicated management dashboard containing:

- Registered players
- Check-in status
- Bracket view
- Available boards
- Active matches
- Upcoming matches
- Completed matches
- Match disputes
- Player withdrawals
- Disqualifications
- Tournament announcements

Automatically assign matches to available boards when enabled.

Example:

Board 4

- Players: Team A vs. Team B
- Status: Ready to Play
- Assigned at: 7:35 PM

Send notifications to participants when their board is ready.

## Interactive Brackets

Create beautiful, zoomable and horizontally scrollable tournament brackets.

Each matchup should display:

- Player avatars
- Player or team names
- Scores
- Match status
- Competitive ratings
- Board assignments
- Advancement path

Update brackets automatically when matches are finalized.

## Spectator Mode

Allow friends and spectators to view:

- Live scores
- Current brackets
- Upcoming matches
- Tournament standings
- Player statistics

Spectators cannot modify scores.

## Tournament History

Completed tournaments remain available in player profiles.

Track:

- Championships
- Second-place finishes
- Third-place finishes
- Tournament appearances
- Tournament win percentage
- Tournament PPR
- Tournament defensive performance
- Highest tournament placement

Do not implement real-money wagering or prize-pool processing in this phase.

---

# 5. BAGRALLY LEAGUE CENTER

Create persistent leagues that can operate over multiple seasons and years.

## League Creation

Allow users to create and manage their own cornhole leagues.

League configuration:

- League name
- League logo
- Description
- Location
- League commissioner
- Assistant commissioners
- Public or private membership
- Invitation code
- Maximum players
- Maximum teams
- Singles or doubles
- Season start and end dates
- Scheduled game days
- Matches per week
- League divisions
- League scoring rules
- Playoff format
- Number of playoff qualifiers
- Competitive eligibility

## League Formats

Support:

- Individual singles leagues
- Fixed-partner doubles leagues
- Rotating-partner doubles leagues
- Team-based leagues
- Ladder leagues
- Remote virtual leagues

## League Home Page

Each league should have its own dedicated home page containing:

- League announcements
- Current standings
- Upcoming schedule
- Recent results
- Player leaderboard
- Team leaderboard
- League statistics
- League history
- Members
- Playoff picture

## Standings

Track:

- Matches played
- Wins
- Losses
- Win percentage
- League points
- Points scored
- Points allowed
- Point differential
- PPR
- Opponent PPR
- Defensive rating where eligible
- Current streak
- Games behind

Allow commissioners to configure standings and tiebreaker rules.

Default standings order:

1. Match win percentage
2. Head-to-head result when applicable
3. Point differential
4. PPR

## Scheduling

Provide automatic schedule generation.

Support:

- Weekly matches
- Round-robin scheduling
- Divisional scheduling
- Home and away scheduling
- Manual match creation
- Match rescheduling
- Bye weeks

Notify players of upcoming matches and schedule changes.

## League Playoffs

At the end of the regular season, automatically generate playoff brackets based on league standings and commissioner settings.

Support:

- Top 4
- Top 6
- Top 8
- Top 16
- Custom playoff qualification

League championships should be permanently recorded in player career profiles.

## Multi-Season History

Do not delete league history when starting a new season.

Archive:

- Previous standings
- Past champions
- Season records
- Previous rosters
- Player statistics
- League awards

A league commissioner should be able to start a new season while retaining the league's existing membership and identity.

## League Awards

Automatically calculate awards such as:

- League Champion
- Most Valuable Player
- Highest PPR
- Best Defensive Player
- Most Improved Player
- Highest Win Percentage
- Longest Winning Streak

Display earned awards in player profiles.

---

# 6. VIRTUAL CORNHOLE

Virtual Cornhole is a remote competitive experience where players use real cornhole boards and real bags while competing against another player through BagRally.

This is NOT initially a video game simulation of throwing bags.

The objective is to allow two players in completely different physical locations to compete in a real cornhole match.

For example:

A player in Texas can play a match against a player in Florida while both players are physically throwing bags at their own boards.

## Virtual Game Types

### Live Virtual Match

Both players connect simultaneously and alternate turns in real time.

### Asynchronous Virtual Match

Players complete their turns when available.

The opponent receives a notification when it becomes their turn.

Allow a configurable turn expiration, such as 24 hours.

### Friend Challenge

Players challenge an existing BagRally friend directly.

### Open Challenge

Players create a challenge that another eligible player can accept.

### Virtual Ranked Match

Players compete for competitive progression under a separate Virtual Rating, subject to verification requirements.

### Virtual League

A full league consisting of remote cornhole matches.

### Virtual Tournament

Players participate in remotely organized tournaments.

## Live Virtual Match Workflow

1. Player A creates a match or challenges Player B.
2. Player B accepts.
3. Both players confirm readiness.
4. Confirm match rules and board distance.
5. Determine the opening player.
6. Player A physically throws their first bag.
7. Player A records the result.
8. Player B is notified that it is their turn.
9. Player B physically throws their first bag.
10. Continue until both players have thrown four bags.
11. Review and confirm round results.
12. Automatically calculate cancellation scoring.
13. Continue until the winning score is reached.
14. Both players confirm the final match result.

## Virtual Match Interface

Display two clearly distinguishable cornhole boards.

Each board represents the actual physical board being used by that player.

The application should display:

- Both players' boards
- Bag placements
- Current thrower
- Current round
- Remaining bags
- Current match score
- Current raw round points
- PPR
- Connection status
- Opponent readiness

Because players are using separate physical boards, a bag thrown by one player cannot physically knock an opponent's bag into the hole or off the board.

Do not simulate this behavior artificially.

Virtual Cornhole is a distinct competitive format and must maintain its own statistics.

## Virtual Match Verification

Provide multiple verification classifications:

### Unverified

Self-reported matches for casual play and practice.

### Mutually Confirmed

Both participants confirm round scores and final results.

### Video Verified

Future optional verification using live cameras or recorded rounds.

Initially implement self-reported and mutually confirmed matches.

Reserve the architecture for future video verification without requiring it for this release.

Allow players to report questionable matches and dispute incorrect scores.

Do not represent mutually confirmed results as independently verified physical performances.

## Virtual Match Statistics

Maintain separate:

- Virtual competitive rating
- Virtual PPR
- Virtual wins and losses
- Virtual win streak
- Virtual tournament history
- Virtual league history

Do not merge virtual defensive ratings with traditional in-person defensive ratings.

The physical interaction between bags on a shared board is an important part of traditional cornhole defense that does not exist in the same way during remote play.

---

# 7. PLAYER CAREER SYSTEM

Expand existing player profiles into comprehensive competitive career pages.

Each player should have:

- Profile image
- Display name
- Unique BagRally username
- Optional hometown
- Favorite playing location
- Player biography
- Member since date
- Preferred bag brand
- Favorite board skin
- Friends
- Competitive history

## Career Statistics

Track:

- Total matches
- Wins
- Losses
- Win percentage
- Total rounds
- Total bags thrown where available
- Bags in the hole
- Bags on the board
- Missed bags
- Hole percentage
- Board percentage
- PPR
- Points allowed
- Highest PPR match
- Average opponent rating
- Longest winning streak
- Current winning streak

Maintain separate statistics for:

- Singles
- Doubles
- Virtual
- Casual
- Ranked
- League
- Tournament
- Indoor
- Outdoor

Only calculate detailed throw-based statistics from matches where individual throw data is available.

Do not fabricate missing historical data.

## Performance Analytics

Create interactive charts displaying:

- PPR over time
- Competitive rating over time
- Win percentage over time
- Defensive rating over time
- Performance against different opponent skill levels
- Indoor versus outdoor performance
- Performance by playing location
- Performance with different doubles partners

Allow filtering by:

- Last 7 days
- Last 30 days
- Current season
- Last 12 months
- All time

## Bag Placement Heatmaps

For Detailed Score matches, create an aggregated cornhole board heatmap.

Show where players consistently land their bags.

Allow players to identify:

- Preferred landing zones
- Left or right bias
- Short throws
- Long throws
- Blocking tendencies
- Hole conversion tendencies

Use final recorded positions and throw positions appropriately rather than treating them as identical.

---

# 8. COMPETITIVE RATING SYSTEM

Preserve and extend the existing Elo-based competitive rating system.

Default starting rating: 1500.

Default Elo K-factor: 32.

Maintain independent ratings for:

- Ranked Singles
- Ranked Doubles
- Virtual Singles
- Virtual Doubles when supported

Calculate official rating changes server-side.

Only eligible, finalized, confirmed matches affect competitive ratings.

Prevent duplicate rating updates if a match is submitted multiple times.

## Proposed Rating Divisions

- Bronze: Below 1200
- Silver: 1200–1399
- Gold: 1400–1599
- Platinum: 1600–1799
- Diamond: 1800–1999
- Master: 2000–2199
- Grandmaster: 2200–2399
- Legend: 2400+

Make division thresholds configurable.

New players should remain provisionally rated until they complete a minimum number of eligible ranked matches.

## Ranked Matchmaking

Allow players to find opponents based on:

- Competitive rating
- Preferred match format
- Physical or virtual play
- Location when appropriate
- Availability

Casual matches should remain available regardless of player rating.

---

# 9. DEFENSIVE RATING

Preserve the existing BagRally defensive rating concept.

Defensive Rating: 0–100.

Existing component weighting:

- 65% opponent PPR suppression
- 20% points prevention
- 15% defensive bag placement

The system should evaluate how effectively players disrupt their opponents' normal performance.

Example:

An opponent normally averages 9.0 PPR.

Against a particular player, that opponent averages only 6.8 PPR.

That performance should positively contribute to the player's defensive rating when enough eligible data exists.

Preserve the existing eligibility requirements:

- 60 eligible singles rounds
- Five unique opponents
- 30 defensive placement opportunities for a full rating

Calculate defensive placement only when suitable Detailed Score data exists.

Display provisional or insufficient-data classifications when eligibility requirements are not met.

Do not apply traditional defensive placement ratings to Virtual Cornhole.

Avoid rewarding players for repeatedly playing weak opponents or manipulating opponent statistics.

---

# 10. GLOBAL LEADERBOARDS

Expand leaderboards to include:

- Overall Competitive Rating
- Singles Rating
- Doubles Rating
- Virtual Rating
- Highest PPR
- Best Defensive Rating
- Most Wins
- Highest Win Percentage
- Tournament Championships
- League Championships
- Longest Win Streak

Provide geographic filtering where appropriate and supported by voluntarily provided location information:

- Global
- Country
- State
- City
- Friends
- League
- Tournament

Provide seasonal and all-time leaderboards.

Players should meet minimum participation requirements before appearing on official performance leaderboards.

---

# 11. FRIENDS AND SOCIAL FEATURES

Allow players to:

- Search by username
- Send friend requests
- Accept or decline requests
- Challenge friends
- Invite friends into leagues
- Invite friends into tournaments
- View friends' public statistics
- Compare career performance
- View head-to-head records
- Share match results

## Head-to-Head Comparison

Create a dedicated rivalry page between two players.

Display:

- Total matches against each other
- Wins
- Losses
- Win percentage
- Average PPR
- Recent results
- Longest winning streak against each other
- Highest-scoring performances

Protect private account information.

Include blocking and reporting functionality.

---

# 12. PRACTICE MODE

Create a solo practice mode that does not require an opponent.

## Practice Challenges

### Standard Practice

Players throw as many rounds as desired and track their PPR.

### Perfect Round Challenge

Track rounds resulting in all four bags in the hole.

### 100 Bag Challenge

Record results across 100 individual throws.

### Consistency Challenge

Measure how consistently players achieve a selected PPR target across multiple rounds.

### Placement Challenge

Players practice landing bags in designated areas of the board.

### Personal Best

Allow players to compete against their previous practice records.

Practice statistics should be separate from official competitive statistics.

---

# 13. ACHIEVEMENTS AND PLAYER PROGRESSION

Add a persistent achievement system.

Example achievements:

- First Victory
- First Ranked Victory
- First Perfect Round
- Ten Perfect Rounds
- Century Club — 100 Wins
- Road Warrior — Wins at 10 Locations
- Sharpshooter — Maintain 10 PPR
- Defensive Wall — Achieve an Eligible 90 Defensive Rating
- League Champion
- Tournament Champion
- Undefeated Tournament Champion
- Virtual Warrior — 50 Virtual Wins
- Rivalry Master — 25 Wins Against One Opponent

Include progression tracking and achievement unlock animations.

Achievements may reward:

- Profile badges
- Titles
- Avatar frames
- Cosmetic board skins
- Cosmetic bag designs

Do not provide competitive statistical advantages for purchases or achievements.

---

# 14. BAGRALLY SHOP AND MONETIZATION

Preserve the existing BagRally Shop and RevenueCat integration.

The existing default skin must remain free.

Individual premium skins should remain available at the planned $0.99 price point where configured.

Potential future premium cosmetics:

- Board skins
- Bag designs
- Scoreboard themes
- Profile frames
- Victory animations
- Tournament themes
- League branding themes

All purchases must be cosmetic.

Do not introduce pay-to-win mechanics.

Use Apple In-App Purchases and RevenueCat for applicable digital purchases.

Include:

- Purchase restoration
- Ownership verification
- Persistent entitlements
- Purchase error handling
- Sandbox testing
- Prevention of duplicate purchases

Do not hardcode private Apple API credentials into the application.

Do not introduce new subscriptions or paid league-management features until explicitly approved.

---

# 15. NOTIFICATIONS

Implement appropriate in-app notifications and native push notifications where supported.

Notify players about:

- Friend requests
- Accepted challenges
- Virtual match turns
- Match invitations
- Upcoming league matches
- Tournament check-in
- Board assignments
- Tournament advancement
- League announcements
- Championship results
- Achievement unlocks

Allow users to individually configure notification categories.

Support deep links that open the associated match, tournament or league when a notification is selected.

---

# 16. DATABASE AND BACKEND

Extend the existing database using safe migrations.

Potential entities include:

- Players
- PlayerProfiles
- PlayerRatings
- PlayerStatistics
- Friendships
- Matches
- MatchParticipants
- MatchRounds
- BagThrows
- MatchConfirmations
- MatchDisputes
- Leagues
- LeagueSeasons
- LeagueMembers
- LeagueTeams
- LeagueSchedules
- LeagueStandings
- LeagueAwards
- Tournaments
- TournamentParticipants
- TournamentBrackets
- TournamentMatches
- TournamentBoards
- VirtualChallenges
- Achievements
- PlayerAchievements
- Cosmetics
- PlayerEntitlements
- Notifications
- AuditLogs

Adapt these entities to the current database architecture instead of blindly creating duplicate tables.

## Backend Requirements

- Server-authoritative scoring and ratings
- Secure authentication
- Role-based permissions
- Reliable database transactions
- Real-time match synchronization
- Real-time tournament updates
- Reconnection support
- Duplicate submission prevention
- Match recovery after disconnection
- Protection against unauthorized score changes
- Database backups
- Administrative audit trails

For live multiplayer, ensure that two physical devices can interact with the same match without overwriting each other's actions.

Never expose sensitive credentials to the client.

---

# 17. MOBILE USER EXPERIENCE

Maintain excellent support for:

- iPhone
- iPad
- Different screen sizes
- Portrait orientation
- Landscape orientation where useful for brackets and detailed scoring
- Touch controls
- Accessible text sizes
- Dark mode where supported

Maintain the existing BagRally branding and premium visual design.

Create polished interfaces for:

- Tournament lobby
- Interactive brackets
- League home page
- League standings
- League schedule
- Virtual matchmaking
- Live virtual match
- Career statistics
- Player comparison
- Practice challenges
- Achievement collection

Use existing application components wherever possible.

Avoid replacing working interfaces solely for cosmetic reasons.

---

# 18. DEVELOPMENT ORDER

Implement this expansion incrementally.

## Phase 2A — Shared Infrastructure

- Audit existing application
- Extend universal match engine
- Implement match confirmations
- Implement real-time synchronization
- Expand player profiles
- Implement friends and challenges
- Preserve existing scoring and purchases

## Phase 2B — Virtual Cornhole

- Friend challenges
- Live remote matches
- Remote board interfaces
- Round confirmations
- Match recovery
- Asynchronous matches
- Separate virtual statistics

## Phase 2C — Tournament Center

- Tournament creation
- Registration
- Check-in
- Single elimination
- Double elimination
- Live brackets
- Board assignments
- Spectator viewing
- Additional tournament formats

## Phase 2D — League Center

- League creation
- Invitations
- Seasons
- Scheduling
- Standings
- League matches
- Playoffs
- Historical records

## Phase 2E — Career and Progression

- Expanded statistics
- Career analytics
- Bag placement heatmaps
- Achievements
- Practice challenges
- Global leaderboards
- Competitive divisions

## Phase 2F — Quality Assurance

- Multiplayer device testing
- Tournament bracket validation
- League standings validation
- Rating calculations
- Score confirmation testing
- Network interruption testing
- RevenueCat sandbox testing
- TestFlight testing
- Mobile interface optimization

---

# 19. TESTING AND ACCEPTANCE CRITERIA

Do not consider a feature complete because its user interface exists.

Every feature must have functioning backend logic and persistent data.

Demonstrate the following:

1. Two separate players can create accounts and become friends.
2. Two players can complete a live virtual match on separate devices.
3. Disconnecting and reconnecting does not lose match progress.
4. A match cannot update ratings twice.
5. An organizer can create and complete an eight-player single-elimination tournament.
6. An organizer can complete a double-elimination tournament with correct advancement.
7. A commissioner can create a league, generate its schedule and complete a season.
8. League standings update correctly after matches.
9. League history remains available when starting a new season.
10. Player career statistics update from eligible completed matches.
11. Virtual statistics remain separate from traditional statistics.
12. Existing scoring modes continue to operate correctly.
13. Existing user accounts and purchased skins remain intact.
14. Unauthorized players cannot modify another player's scores.
15. Existing Apple publishing configuration remains functional.

---

# 20. FINAL INSTRUCTIONS

Begin by auditing the existing BagRally Mobile project.

Provide a concise implementation plan identifying:

- Existing completed systems
- Systems requiring modification
- New database migrations
- New backend services
- New interfaces
- Risks to existing functionality
- Required testing

Then proceed with Phase 2A.

Implement subsequent phases incrementally with working, testable checkpoints.

Do not deploy untested changes directly into the live production application.

Do not remove existing features, reset user accounts, replace production credentials, alter the registered Apple Bundle ID or introduce unapproved monetization.

The ultimate goal is to make BagRally the central platform for a cornhole player's entire competitive experience, from their first backyard game to league championships, national tournaments and remote competition.

Build for long-term scalability, reliability and player retention.