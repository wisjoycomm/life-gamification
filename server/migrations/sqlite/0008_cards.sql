-- Tree cards that were given to someone. A card keeps its ID for good, and has one owner at a time. `card` is the text
-- that draws it, and `name` the signature of its owner. A card that nobody gave away is only on its player's device.
CREATE TABLE cards (
  id      TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  card    TEXT NOT NULL
);
CREATE INDEX cards_user ON cards(user_id);

-- Everyone who has given this card away, so that their devices let go of it.
CREATE TABLE card_givers (
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, user_id)
);
CREATE INDEX card_givers_user ON card_givers(user_id);
