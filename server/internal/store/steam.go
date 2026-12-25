package store

import (
	"context"
	"database/sql"
)

// SteamLink is the Steam account that a player linked. Data is what is known of it in the week that began on the
// Monday Week, as JSON.
type SteamLink struct{ UserID, SteamID, Week, Data string }

// SteamLink returns a player's link or ErrNotFound.
func (s *Store) SteamLink(ctx context.Context, userID string) (SteamLink, error) {
	l := SteamLink{UserID: userID}
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT steam_id, week, data FROM steam_links WHERE user_id = ?`), userID).Scan(&l.SteamID, &l.Week, &l.Data)
	return l, wrap(err)
}

// LinkSteam stores a new link in place of an older one.
func (s *Store) LinkSteam(ctx context.Context, l SteamLink) error {
	_, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO steam_links (user_id, steam_id, week, data) VALUES (?, ?, ?, ?)
		ON CONFLICT (user_id) DO UPDATE SET steam_id = excluded.steam_id, week = excluded.week, data = excluded.data`), l.UserID, l.SteamID, l.Week, l.Data)
	return wrap(err)
}

// SaveSteam stores new data. before is the data as it was read: when it has changed since, nothing is written and the
// answer is ErrConflict.
func (s *Store) SaveSteam(ctx context.Context, l SteamLink, before string) error {
	return s.tx(ctx, func(tx *sql.Tx) error {
		return s.changeOne(ctx, tx, `UPDATE steam_links SET week = ?, data = ? WHERE user_id = ? AND steam_id = ? AND data = ?`, l.Week, l.Data, l.UserID, l.SteamID, before)
	})
}

// UnlinkSteam forgets a player's link and everything known of it.
func (s *Store) UnlinkSteam(ctx context.Context, userID string) error {
	_, err := s.DB.ExecContext(ctx, s.q(`DELETE FROM steam_links WHERE user_id = ?`), userID)
	return err
}

// OldSteamLinks returns links that still count a week from before the given one, at most 500.
func (s *Store) OldSteamLinks(ctx context.Context, week string) ([]SteamLink, error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT user_id, steam_id, week, data FROM steam_links WHERE week < ? ORDER BY week, user_id LIMIT 500`), week)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SteamLink
	for rows.Next() {
		var l SteamLink
		if err := rows.Scan(&l.UserID, &l.SteamID, &l.Week, &l.Data); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}
