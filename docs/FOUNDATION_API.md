# BagRally Foundation + slim Phase 2A — API contract

Copied from the BagRally server project (Replit) so the separate Bag Rally Mobile
app can build against it. Source of truth: `docs/FOUNDATION_API.md` in the server project.

## Authentication and responses

All new endpoints are below `/v2`, authenticated with the existing bearer session
(`Authorization: Bearer <token>` from `POST /auth/signin`). UUIDs identify profiles,
requests, challenges, devices and operations. The signed-in session determines the
actor. Reports still use the existing `POST /reports`.

### Friends, discovery, blocking

| Method | Path | Body / behavior |
| --- | --- | --- |
| GET | `/players?handle=prefix` | Case-normalized handle prefix; at least two characters |
| GET | `/players/:profileId` | Basic profile; `stats: null` unless public-ranking opt-in |
| GET | `/players/:profileId/head-to-head` | Caller vs target; separate physical/virtual matches, W-L, PPR, recent results |
| GET | `/friends` | Accepted friends |
| GET | `/friend-requests` | Pending incoming/outgoing requests |
| GET | `/friend-requests/:id` | Sender/recipient detail |
| POST | `/friend-requests` | `{ "profileId": "..." }` |
| POST | `/friend-requests/:id/accept` | Recipient only |
| POST | `/friend-requests/:id/decline` | Recipient only |
| POST | `/friend-requests/:id/cancel` | Sender only |
| DELETE | `/friends/:profileId` | Removes friendship both ways |
| GET | `/blocks` | Caller's block list |
| POST / DELETE | `/blocks/:profileId` | Block / unblock |

Blocking is reciprocal for discovery, public profile/stats, friendships, challenge
visibility/eligibility and notifications. It cancels pending direct requests/challenges
and removes friendship; unblocking restores neither. Head-to-head returns up to 1,000
recent shared matches; physical and virtual figures are never combined.

### Challenges

- `GET /challenges` — pending, unexpired incoming/outgoing.
- `GET /challenges?scope=open` — eligible open challenges from other players.
- `GET /challenges/:id` — detail.
- `POST /challenges`:

```json
{
  "recipientId": "omit for open challenges",
  "modality": "virtual",
  "format": "singles",
  "kind": "ranked",
  "scoringMode": "quick",
  "expiresInHours": 24,
  "turnSeconds": 86400
}
```

Modality `physical | virtual`; kind `ranked | casual`; scoring `quick | detailed`.
Direct challenges require friendship. Expiry 1–168 hours; turn duration 60–604800 s
(default 86400).

- `POST /challenges/:id/accept`, `/decline`, `/cancel`. Acceptance is transactional
  (one accepter wins); the response contains `match_id`. Creator is side A / opening
  thrower; accepter is side B.
- Physical acceptance creates a normal pending standard-21 match with both participants
  accepted. Record the result with the existing `POST /matches/:id/revisions`
  (`baseRevision: 1`, complete `rounds`); the other side confirms revision 2 via
  `POST /matches/:id/confirm`.

### Asynchronous virtual protocol

- `GET /virtual-matches` — caller's matches (up to 200).
- `GET /virtual-matches/:id` — participant-only full recovery state.
- Commands: `POST /virtual-matches/:id/<action>`, each with a new UUID `operationId`
  and integer `expectedVersion` (initial 1). Duplicate/stale commands return HTTP 409
  with the current full view in `state`; reconcile before a new operation. Never
  auto-retry a timed-out command with a fresh operation ID.

| Action | Additional body fields |
| --- | --- |
| `throws` | `bag: {result, point?}`, optional `moves: [{throwId, bag}]` (own board only, max 3) |
| `rounds` | `raw`: caller's achievable Quick raw total, after all eight throws |
| `confirm-round` | none |
| `confirm-match` | none |
| `disputes` | `roundNumber`, `reason` |
| `expire` | none; only after the deadline |

Bag results `hole | board | miss | foul`; positions normalized `{x,y}` 0–1. The server
assigns side and throw ID. Exactly eight alternating throws per round, four per player.
Neither client may submit the other side's throws or move bags on the other board.
Quick mode still logs minimal bag outcomes (to keep alternating turns) and optionally a
Quick own-round total; changing it clears round approvals.

State: `playing` → `round_confirmation` → `final_confirmation` → `finalized` (after both
explicit final confirmations). Recovery view includes config, completed rounds, board
history/current bags, approvals, disputes, scores, version, next side, waiting player IDs
and expiry. Verification is `unverified` or `mutually confirmed`; `videoSupported` is false.
A dispute freezes an unfinished match. Expired turns reject new scoring. Neither disputes
nor expiry award an automatic win/Elo.

### Virtual ratings and stats

Ranked virtual singles use the shared Elo formula (1500, K=32) in an independent virtual
ledger, applied once at finalization. Virtual matches never write physical rating,
round-fact or Defense records. Casual virtual matches produce virtual PPR/W-L/streak, no Elo.

### Main menu

`GET /me/summary` returns `ratings: { singles, doubles, virtual }`, physical ranked `ppr`,
`defense` status/thresholds, friend-request counts, pending challenges, virtual matches
awaiting the caller's turn, and separate physical/virtual recent results, W-L, PPR and
current win streaks.

## Push

| Method | Path | Body |
| --- | --- | --- |
| PUT | `/me/push-devices/:deviceUUID` | `{ "expoPushToken": "ExpoPushToken[...]" }` |
| DELETE | `/me/push-devices/:deviceUUID` | Unregister own device |
| GET / PATCH | `/me/notification-preferences` | Per-category booleans |
| GET | `/me/notifications` | Recent own notifications/deep links |

Categories: `friend_requests`, `challenges`, `virtual_turns`, `match_confirmations`
(default on). Notifications carry `data.notificationId` (dedupe on the device) and
`data.deepLink` / `data.url`: `bagrallymobile://matches/<id>`,
`bagrallymobile://challenges/<id>`, `bagrallymobile://friend-requests/<id>`.

Server note: delivery needs the push worker (`npm run push:worker`) running as its own
always-on process or schedule; the Autoscale API alone does not send pushes.
