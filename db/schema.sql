-- Kite SaaS schema. Safe to run more than once (npm run db:migrate). PostgreSQL 13+.
-- Every customer is a workspace. Every table that holds customer data has workspace_id, and every query filters on it.

CREATE TABLE IF NOT EXISTS users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE,         -- always lower case
  name           text NOT NULL,
  password_hash  text NOT NULL,
  verified_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspaces (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  brand          jsonb NOT NULL DEFAULT '{}'::jsonb,
  plan           jsonb NOT NULL DEFAULT '{}'::jsonb,
  paused         boolean NOT NULL DEFAULT false,
  credits        int NOT NULL DEFAULT 0 CHECK (credits >= 0),
  step           int NOT NULL DEFAULT 1,       -- onboarding step reached
  onboarded_at   timestamptz,
  last_tick_at   timestamptz,
  low_mail_at    timestamptz,
  seen_at        timestamptz NOT NULL DEFAULT now(), -- when the notifications were last opened
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS seen_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

-- Six-digit codes sent by email: 'verify' a new address, or 'reset' a password.
CREATE TABLE IF NOT EXISTS email_codes (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('verify', 'reset')),
  code_hash   text NOT NULL,
  tries       int NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  PRIMARY KEY (user_id, kind)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key           text PRIMARY KEY,
  window_start  timestamptz NOT NULL DEFAULT now(),
  n             int NOT NULL DEFAULT 0
);

-- Work leases: whoever holds a key does the work; a crashed holder loses it after a few minutes.
CREATE TABLE IF NOT EXISTS leases (
  key    text PRIMARY KEY,
  owner  text NOT NULL,
  until  timestamptz NOT NULL
);

-- What to post about. Made from the website during onboarding, then edited by the customer.
CREATE TABLE IF NOT EXISTS topics (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title         text NOT NULL,
  service       text NOT NULL DEFAULT '',
  source        text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'user')),
  active        boolean NOT NULL DEFAULT true,
  used_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS topics_title_idx ON topics (workspace_id, lower(title));

-- One connected account per platform per workspace. Tokens are AES-256-GCM encrypted with ENCRYPTION_KEY.
CREATE TABLE IF NOT EXISTS accounts (
  workspace_id        uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  platform            text NOT NULL CHECK (platform IN ('linkedin', 'instagram')),
  account_id          text NOT NULL,
  account_name        text NOT NULL,
  access_token_enc    text NOT NULL,
  refresh_token_enc   text,
  expires_at          timestamptz,
  refresh_expires_at  timestamptz,
  meta                jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, platform)
);

-- OAuth state values, so callbacks can only complete a flow this app started for this workspace.
CREATE TABLE IF NOT EXISTS oauth_states (
  state          text PRIMARY KEY,
  workspace_id   uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  platform       text NOT NULL,
  mode           text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Post images and logos, served at /media/<id>.jpg (ids are random, so they cannot be listed or guessed).
CREATE TABLE IF NOT EXISTS images (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  mime          text NOT NULL,
  data          bytea NOT NULL,
  keep          boolean NOT NULL DEFAULT false,   -- logos: never cleaned up
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_ws_idx ON images (workspace_id, created_at);

-- The customer's own photos for their posts. The picture itself is in images, under the same id.
CREATE TABLE IF NOT EXISTS photos (
  id            uuid PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  thumb_id      uuid NOT NULL,
  about         text NOT NULL DEFAULT '',        -- what it shows, noted once after the upload
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photos_ws_idx ON photos (workspace_id, created_at);

-- PDFs the customer uploaded to post as they are. The file is in images, under the same id.
CREATE TABLE IF NOT EXISTS documents (
  id            uuid PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name          text NOT NULL,
  pages         int NOT NULL,
  text          text NOT NULL DEFAULT '',
  preview_ids   uuid[] NOT NULL DEFAULT '{}',    -- the first pages as pictures
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS posts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  day           date NOT NULL,
  slot          int NOT NULL DEFAULT 0,       -- 0, 1, 2: first, second, third planned post of the day
  extra         int NOT NULL DEFAULT 0,       -- 1, 2, ...: made by hand on the Create page
  platform      text NOT NULL CHECK (platform IN ('linkedin', 'instagram')),
  kind          text NOT NULL DEFAULT 'single' CHECK (kind IN ('text', 'poll', 'single', 'carousel', 'document')),
  status        text NOT NULL CHECK (status IN ('draft', 'scheduled', 'publishing', 'published', 'failed', 'skipped')),
  service       text NOT NULL,
  format        text NOT NULL,
  topic         jsonb NOT NULL,
  body          text NOT NULL,
  poll          jsonb,                        -- { question, options }
  image_id      uuid REFERENCES images(id) ON DELETE SET NULL,
  slide_ids     uuid[] NOT NULL DEFAULT '{}', -- carousel and document pages, the cover first
  image_alt     text,
  scheduled_at  timestamptz NOT NULL,
  slot_hour     int NOT NULL,
  published_at  timestamptz,
  external_id   text,
  external_url  text,
  attempts      int NOT NULL DEFAULT 0,
  last_error    text,
  metrics       jsonb,
  metrics_at    timestamptz,
  agent_trace   jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, day, platform, slot, extra)
);
-- The customer's own PDF, posted instead of drawn pages.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS pdf_id uuid REFERENCES images(id) ON DELETE SET NULL;
-- X and Threads were added in December 2026.
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_platform_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_platform_check CHECK (platform IN ('linkedin', 'instagram', 'threads', 'x'));
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_platform_check;
ALTER TABLE posts ADD CONSTRAINT posts_platform_check CHECK (platform IN ('linkedin', 'instagram', 'threads', 'x'));
CREATE INDEX IF NOT EXISTS posts_due_idx ON posts (status, scheduled_at);
CREATE INDEX IF NOT EXISTS posts_ws_idx ON posts (workspace_id, day DESC);

-- Every credit in or out. The unique key makes a repeated payment message or retry count once.
CREATE TABLE IF NOT EXISTS credit_ledger (
  id            bigserial PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  delta         int NOT NULL,
  reason        text NOT NULL CHECK (reason IN ('welcome', 'recharge', 'post', 'refund', 'gift')),
  ref           text NOT NULL,
  note          text NOT NULL DEFAULT '',
  settled       boolean NOT NULL DEFAULT true, -- false while a post is being made; refunded if it never arrives
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, reason, ref)
);

CREATE TABLE IF NOT EXISTS payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid REFERENCES workspaces(id) ON DELETE SET NULL, -- kept for the books after an account is deleted
  email         text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('manual', 'auto')),
  pack          text NOT NULL,
  credits       int NOT NULL,
  amount_paise  int NOT NULL,
  gst_paise     int NOT NULL DEFAULT 0,
  save_method   text,                          -- 'upi' or 'card' when this payment also sets up auto-recharge
  order_id      text UNIQUE,
  payment_id    text UNIQUE,
  status        text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  error         text,
  checked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  paid_at       timestamptz
);
CREATE INDEX IF NOT EXISTS payments_ws_idx ON payments (workspace_id, created_at DESC);
-- Never two automatic charges in flight for one customer.
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_open_auto ON payments (workspace_id) WHERE kind = 'auto' AND status = 'created';

CREATE TABLE IF NOT EXISTS billing (
  workspace_id   uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  customer_id    text,
  contact        text,
  token_id       text,
  method         text,
  auto_on        boolean NOT NULL DEFAULT false,
  auto_pack      text,
  monthly_limit  int NOT NULL DEFAULT 2,
  fails          int NOT NULL DEFAULT 0,
  last_error     text,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_log (
  id            bigserial PRIMARY KEY,
  workspace_id  uuid REFERENCES workspaces(id) ON DELETE CASCADE, -- null: about the whole app, shown to nobody
  at            timestamptz NOT NULL DEFAULT now(),
  level         text NOT NULL CHECK (level IN ('info', 'warn', 'error')),
  message       text NOT NULL,
  detail        jsonb
);
CREATE INDEX IF NOT EXISTS job_log_ws_idx ON job_log (workspace_id, at DESC);

-- What the agents are doing right now, for the live progress card.
CREATE TABLE IF NOT EXISTS run_status (
  workspace_id  uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  running       boolean NOT NULL DEFAULT false,
  trigger       text,
  step          text,
  detail        text,
  done          jsonb NOT NULL DEFAULT '[]',
  started_at    timestamptz,
  updated_at    timestamptz,
  finished_at   timestamptz,
  outcome       text,
  message       text
);
