-- The wyrm that a party fights in one week. "week" is the Monday (UTC) on which it began.
CREATE TABLE raids (
  party  TEXT NOT NULL,
  week   TEXT NOT NULL,
  level  INTEGER NOT NULL,
  max_hp INTEGER NOT NULL,
  hp     INTEGER NOT NULL,
  PRIMARY KEY (party, week)
);

-- What each player did in it. "fights" counts those begun, and "fight" is the last one as a JSON document.
CREATE TABLE raid_fighters (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week    TEXT NOT NULL,
  party   TEXT NOT NULL,
  damage  INTEGER NOT NULL,
  fights  INTEGER NOT NULL,
  fight   TEXT NOT NULL,
  PRIMARY KEY (user_id, week, party)
);
CREATE INDEX raid_fighters_party ON raid_fighters(party, week);
