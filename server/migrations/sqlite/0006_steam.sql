-- The Steam account that a player linked. "data" is what the server knows of it, a JSON document that counts the
-- week which began on the Monday "week" (UTC).
CREATE TABLE steam_links (
  user_id  TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  steam_id TEXT NOT NULL,
  week     TEXT NOT NULL,
  data     TEXT NOT NULL
);
CREATE INDEX steam_links_week ON steam_links(week);
