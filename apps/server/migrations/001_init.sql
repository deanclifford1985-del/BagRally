-- BagRally initial schema
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE accounts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text,              -- may be an Apple private-relay address
  email_is_relay boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);

-- One row per provider identity. Accounts are identified by (provider, subject), never by email.
CREATE TABLE identities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider      text NOT NULL CHECK (provider IN ('apple','google')),
  subject       text NOT NULL,
  email         text,
  apple_refresh_token text,        -- kept only to revoke on account deletion
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject)
);

CREATE TABLE sessions (
  token_hash    text PRIMARY KEY,
  account_id    uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);

CREATE TABLE profiles (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    uuid UNIQUE REFERENCES accounts(id) ON DELETE SET NULL,
  handle        text UNIQUE,
  display_name  text,
  public_ranking boolean NOT NULL DEFAULT false,
  is_seed       boolean NOT NULL DEFAULT false,  -- fictional preview data only
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{3,20}$')
);

CREATE TABLE matches (
  id            uuid PRIMARY KEY,
  code          text UNIQUE NOT NULL,
  created_by    uuid NOT NULL REFERENCES profiles(id),
  format        text NOT NULL CHECK (format IN ('singles','doubles')),
  environment   text NOT NULL CHECK (environment IN ('indoor','outdoor','unknown')),
  kind          text NOT NULL CHECK (kind IN ('ranked','casual')),
  rules         text NOT NULL,
  venue         text,
  config        jsonb NOT NULL,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','voided')),
  revision      int  NOT NULL DEFAULT 1,
  winner        text CHECK (winner IN ('A','B')),
  score_a       int NOT NULL,
  score_b       int NOT NULL,
  played_at     timestamptz NOT NULL,
  confirmed_at  timestamptz,
  rank_order    bigint UNIQUE,      -- processing order for ratings
  flagged       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE SEQUENCE rank_order_seq;

CREATE TABLE match_participants (
  match_id      uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  participant_id text NOT NULL,     -- id used inside the shared rules (stable from the client)
  profile_id    uuid REFERENCES profiles(id),
  name          text NOT NULL,
  side          text NOT NULL CHECK (side IN ('A','B')),
  slot          int  NOT NULL CHECK (slot IN (0,1)),
  accepted_at   timestamptz,
  PRIMARY KEY (match_id, participant_id)
);
CREATE INDEX ON match_participants (profile_id);

-- Full round data per revision (authoritative mode, timestamps, pitchers, throws, events).
CREATE TABLE match_revisions (
  match_id      uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  revision      int  NOT NULL,
  rounds        jsonb NOT NULL,
  submitted_by  uuid NOT NULL REFERENCES profiles(id),
  note          text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, revision)
);

CREATE TABLE confirmations (
  match_id      uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  revision      int  NOT NULL,
  side          text NOT NULL CHECK (side IN ('A','B')),
  profile_id    uuid NOT NULL REFERENCES profiles(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, revision, side)
);

CREATE TABLE idempotency_keys (
  key           text PRIMARY KEY,
  account_id    uuid NOT NULL,
  response      jsonb NOT NULL,
  status        int  NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Append-only within a rebuild; rows from the earliest affected match onward are rebuilt.
CREATE TABLE rating_ledger (
  id            bigserial PRIMARY KEY,
  profile_id    uuid NOT NULL REFERENCES profiles(id),
  pool          text NOT NULL CHECK (pool IN ('singles','doubles')),
  match_id      uuid NOT NULL REFERENCES matches(id),
  rank_order    bigint NOT NULL,
  pre_rating    double precision NOT NULL,
  post_rating   double precision NOT NULL,
  delta         double precision NOT NULL,
  won           boolean NOT NULL,
  algo_version  text NOT NULL,
  played_at     timestamptz NOT NULL,
  UNIQUE (profile_id, pool, match_id)
);
CREATE INDEX ON rating_ledger (rank_order);

-- One row per player per round pitched in a confirmed ranked match. Frozen pre-match values.
CREATE TABLE round_facts (
  match_id      uuid NOT NULL REFERENCES matches(id),
  round_number  int  NOT NULL,
  profile_id    uuid NOT NULL REFERENCES profiles(id),
  opponent_profile_id uuid REFERENCES profiles(id),
  rank_order    bigint NOT NULL,
  played_at     timestamptz NOT NULL,
  format        text NOT NULL,
  environment   text NOT NULL,
  mode          text NOT NULL,
  raw_for       int NOT NULL,
  raw_against   int NOT NULL,
  opponent_pre_rating double precision NOT NULL,
  holes         int, boards int, misses int, fouls int, near_hole int, push_offs int,
  PRIMARY KEY (match_id, round_number, profile_id)
);
CREATE INDEX ON round_facts (profile_id, played_at);

-- Defense v1 inputs, captured with baselines at match start (singles only).
CREATE TABLE defense_inputs (
  match_id      uuid NOT NULL REFERENCES matches(id),
  round_number  int  NOT NULL,
  defender_id   uuid NOT NULL REFERENCES profiles(id),
  opponent_id   uuid NOT NULL REFERENCES profiles(id),
  rank_order    bigint NOT NULL,
  played_at     timestamptz NOT NULL,
  environment   text NOT NULL,
  detailed      boolean NOT NULL,
  expected_opponent_ppr double precision NOT NULL,
  pool_ppr_at_start double precision NOT NULL,
  pool_source   text NOT NULL,
  calibrating   boolean NOT NULL,
  actual_opponent_raw int NOT NULL,
  placement_opportunities int NOT NULL,
  placement_conversions int NOT NULL,
  algo_version  text NOT NULL,
  PRIMARY KEY (match_id, round_number, defender_id)
);
CREATE INDEX ON defense_inputs (defender_id, played_at);

CREATE TABLE audit_log (
  id            bigserial PRIMARY KEY,
  actor_profile uuid,
  action        text NOT NULL,
  entity        text NOT NULL,
  entity_id     text NOT NULL,
  detail        jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_profile uuid REFERENCES profiles(id),
  target_type   text NOT NULL CHECK (target_type IN ('profile','match')),
  target_id     text NOT NULL,
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz
);

CREATE TABLE review_flags (
  id            bigserial PRIMARY KEY,
  match_id      uuid REFERENCES matches(id),
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);


-- Void of a confirmed match needs a representative from each side.
ALTER TABLE matches ADD COLUMN void_requests text[] NOT NULL DEFAULT '{}';
