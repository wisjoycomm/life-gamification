CREATE TABLE health_signals (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source          TEXT NOT NULL CHECK (source IN ('strava', 'ios-shortcut', 'manual')),
  steps           INTEGER NOT NULL,
  distance_meters DOUBLE PRECISION NOT NULL,
  active_minutes  INTEGER NOT NULL,
  sleep_minutes   INTEGER NOT NULL,
  workout_type    TEXT NOT NULL DEFAULT '',
  recorded_at     BIGINT NOT NULL,
  created_at      BIGINT NOT NULL,
  dedupe_key      TEXT,
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX health_signals_user_recorded ON health_signals(user_id, recorded_at DESC);

CREATE TABLE health_credentials (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL CHECK (provider IN ('ios-shortcut', 'strava')),
  data       JSONB NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, provider)
);
