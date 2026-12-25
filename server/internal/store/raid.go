package store

import (
	"context"
	"database/sql"
)

// Raid is the wyrm of one party in one week. Week is the Monday on which it began ("2026-12-21").
type Raid struct {
	Party, Week      string
	Level, MaxHP, HP int
}

// Fighter is what one player did in a raid.
type Fighter struct {
	Damage int    // in all fights
	Fights int    // begun
	Fight  string // the last one, as JSON
}

// LastRaid returns a party's latest raid, which can be from an earlier week, or ErrNotFound.
func (s *Store) LastRaid(ctx context.Context, party string) (Raid, error) {
	r := Raid{Party: party}
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT week, level, max_hp, hp FROM raids WHERE party = ? ORDER BY week DESC LIMIT 1`), party).
		Scan(&r.Week, &r.Level, &r.MaxHP, &r.HP)
	return r, wrap(err)
}

// Fighters returns everyone who fought in a raid, by user ID.
func (s *Store) Fighters(ctx context.Context, party, week string) (map[string]Fighter, error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT user_id, damage, fights, fight FROM raid_fighters WHERE party = ? AND week = ?`), party, week)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]Fighter{}
	for rows.Next() {
		var id string
		var f Fighter
		if err := rows.Scan(&id, &f.Damage, &f.Fights, &f.Fight); err != nil {
			return nil, err
		}
		out[id] = f
	}
	return out, rows.Err()
}

// RaidFights counts the fights a player has begun in a week, with every party.
func (s *Store) RaidFights(ctx context.Context, userID, week string) (n int, err error) {
	err = s.DB.QueryRowContext(ctx, s.q(`SELECT COALESCE(SUM(fights), 0) FROM raid_fighters WHERE user_id = ? AND week = ?`), userID, week).Scan(&n)
	return n, err
}

// WonRaid returns the first week after the given one in which the player helped to defeat a wyrm, or "".
func (s *Store) WonRaid(ctx context.Context, userID, after string) (week string, err error) {
	err = s.DB.QueryRowContext(ctx, s.q(`SELECT COALESCE(MIN(f.week), '') FROM raid_fighters f JOIN raids r ON r.party = f.party AND r.week = f.week
		WHERE f.user_id = ? AND f.week > ? AND f.damage > 0 AND r.hp = 0`), userID, after).Scan(&week)
	return week, err
}

// SaveFight stores what a player did in raid r and takes hit from its health. before is the player's last fight
// as it was read. When that or the health has changed since, nothing is written and the answer is ErrConflict.
func (s *Store) SaveFight(ctx context.Context, r Raid, userID, before string, f Fighter, hit int) error {
	return s.tx(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, s.q(`INSERT INTO raids (party, week, level, max_hp, hp) VALUES (?, ?, ?, ?, ?) ON CONFLICT (party, week) DO NOTHING`),
			r.Party, r.Week, r.Level, r.MaxHP, r.HP); err != nil {
			return err
		}
		if err := s.changeOne(ctx, tx, `UPDATE raids SET hp = ? WHERE party = ? AND week = ? AND hp = ?`, r.HP-hit, r.Party, r.Week, r.HP); err != nil {
			return err
		}
		return s.changeOne(ctx, tx, `INSERT INTO raid_fighters (user_id, week, party, damage, fights, fight) VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT (user_id, week, party) DO UPDATE SET damage = excluded.damage, fights = excluded.fights, fight = excluded.fight WHERE raid_fighters.fight = ?`,
			userID, r.Week, r.Party, f.Damage, f.Fights, f.Fight, before)
	})
}

// changeOne answers ErrConflict when the statement changed nothing.
func (s *Store) changeOne(ctx context.Context, tx *sql.Tx, query string, args ...any) error {
	res, err := tx.ExecContext(ctx, s.q(query), args...)
	if err != nil {
		return wrap(err)
	}
	if n, err := res.RowsAffected(); err != nil || n > 0 {
		return err
	}
	return ErrConflict
}

// ForgetRaids deletes the raids from before a week, but only of this party and of parties that nobody is left in.
// The others still need theirs: it says how strong their next wyrm is.
func (s *Store) ForgetRaids(ctx context.Context, party, week string) error {
	return s.tx(ctx, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, s.q(`DELETE FROM raids WHERE week < ? AND (party = ? OR party NOT IN (SELECT party FROM party_members))`), week, party); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `DELETE FROM raid_fighters WHERE NOT EXISTS (SELECT 1 FROM raids r WHERE r.party = raid_fighters.party AND r.week = raid_fighters.week)`)
		return err
	})
}
