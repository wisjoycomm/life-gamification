-- The key that signs reminders, made once. A browser takes messages only from the key it subscribed with.
CREATE TABLE push_key (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  private TEXT NOT NULL
);

-- Devices that want a daily reminder. The endpoint is the device's address at its browser's push service.
-- "minute" is the time of day in "zone", "site" the address of the app, "opened_at" its last visit there.
CREATE TABLE push_devices (
  endpoint  TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  minute    INTEGER NOT NULL,
  zone      TEXT NOT NULL,
  site      TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  next_at   INTEGER NOT NULL
);
CREATE INDEX push_devices_next ON push_devices(next_at);
CREATE INDEX push_devices_user ON push_devices(user_id);
