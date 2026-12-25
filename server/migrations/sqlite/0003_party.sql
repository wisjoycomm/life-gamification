-- One party per player. A party exists as long as it has members, and its code is the invitation.
CREATE TABLE party_members (
  user_id   TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  party     TEXT NOT NULL,
  member_id TEXT NOT NULL UNIQUE,
  name      TEXT NOT NULL,
  joined_at INTEGER NOT NULL
);
CREATE INDEX party_members_party ON party_members(party);

-- UTC days on which at least two members finished a Focus session.
CREATE TABLE party_days (
  party TEXT NOT NULL,
  day   TEXT NOT NULL,
  PRIMARY KEY (party, day)
);
