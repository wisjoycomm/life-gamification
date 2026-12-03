CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user_id ON sessions(user_id);

-- UserProfile JSON document. revision is the monotonic server version.
CREATE TABLE profiles (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  revision   INTEGER NOT NULL,
  data       TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Idempotency log for ActivityIntent.clientEventId.
CREATE TABLE processed_intents (
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_event_id TEXT NOT NULL,
  processed_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, client_event_id)
);

CREATE TABLE weekly_plans (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  data     TEXT NOT NULL,
  PRIMARY KEY (user_id, week_key)
);

CREATE TABLE skills (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL,
  data     TEXT NOT NULL,
  PRIMARY KEY (user_id, skill_id)
);

-- Ciphertext-only VaultEnvelope; the server never sees plaintext.
CREATE TABLE vault_envelopes (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope   TEXT NOT NULL CHECK (scope IN ('cha_contacts', 'soul_chronicle')),
  data    TEXT NOT NULL,
  PRIMARY KEY (user_id, scope)
);
