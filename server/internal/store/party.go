package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// PartyMember is one player in a party. The others know the player as ID; UserID is never sent to them.
type PartyMember struct {
	UserID   string
	ID       string
	Name     string
	JoinedAt time.Time
}

// PartyOf returns the code of the player's party, or ErrNotFound.
func (s *Store) PartyOf(ctx context.Context, userID string) (string, error) {
	var code string
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT party FROM party_members WHERE user_id = ?`), userID).Scan(&code)
	return code, wrap(err)
}

// CreateParty makes m the first member of a new party. It returns the party m left for it, if any.
func (s *Store) CreateParty(ctx context.Context, code string, m PartyMember) (left string, err error) {
	return s.enterParty(ctx, code, m, func(int) error { return nil })
}

// JoinParty adds m to a party of at most size members and returns the party m left for it, if any.
// ErrNotFound: no such party. ErrConflict: it is full. A member who joins again only changes the name.
func (s *Store) JoinParty(ctx context.Context, code string, m PartyMember, size int) (left string, err error) {
	return s.enterParty(ctx, code, m, func(members int) error {
		switch {
		case members == 0:
			return ErrNotFound
		case members >= size:
			return ErrConflict
		}
		return nil
	})
}

func (s *Store) enterParty(ctx context.Context, code string, m PartyMember, allow func(members int) error) (left string, err error) {
	err = s.tx(ctx, func(tx *sql.Tx) error {
		left = ""
		err := tx.QueryRowContext(ctx, s.q(`SELECT party FROM party_members WHERE user_id = ?`), m.UserID).Scan(&left)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if err == nil && left == code {
			left = ""
			_, err := tx.ExecContext(ctx, s.q(`UPDATE party_members SET name = ? WHERE user_id = ?`), m.Name, m.UserID)
			return err
		}
		var members int
		var last int64
		if err := tx.QueryRowContext(ctx, s.q(`SELECT COUNT(*), COALESCE(MAX(joined_at), 0) FROM party_members WHERE party = ?`), code).Scan(&members, &last); err != nil {
			return err
		}
		if err := allow(members); err != nil {
			return err
		}
		if err := s.leaveParty(ctx, tx, m.UserID, left); err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, s.q(`INSERT INTO party_members (user_id, party, member_id, name, joined_at) VALUES (?, ?, ?, ?, ?)`),
			m.UserID, code, m.ID, m.Name, max(m.JoinedAt.UnixMilli(), last+1)) // Two who join in the same millisecond keep their order.
		return wrap(err)
	})
	if err != nil {
		return "", err
	}
	return left, nil
}

// LeaveParty returns the party the player was in. A player without one gets ErrNotFound.
func (s *Store) LeaveParty(ctx context.Context, userID string) (string, error) {
	var code string
	err := s.tx(ctx, func(tx *sql.Tx) error {
		if err := tx.QueryRowContext(ctx, s.q(`SELECT party FROM party_members WHERE user_id = ?`), userID).Scan(&code); err != nil {
			return wrap(err)
		}
		return s.leaveParty(ctx, tx, userID, code)
	})
	return code, err
}

// leaveParty also forgets the days of a party that nobody is left in.
func (s *Store) leaveParty(ctx context.Context, tx *sql.Tx, userID, code string) error {
	if _, err := tx.ExecContext(ctx, s.q(`DELETE FROM party_members WHERE user_id = ?`), userID); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx, s.q(`DELETE FROM party_days WHERE party = ? AND NOT EXISTS (SELECT 1 FROM party_members WHERE party = ?)`), code, code)
	return err
}

// PartyMembers lists a party in the order in which its members joined.
func (s *Store) PartyMembers(ctx context.Context, code string) ([]PartyMember, error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT user_id, member_id, name, joined_at FROM party_members WHERE party = ? ORDER BY joined_at, member_id`), code)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PartyMember
	for rows.Next() {
		var m PartyMember
		var ms int64
		if err := rows.Scan(&m.UserID, &m.ID, &m.Name, &ms); err != nil {
			return nil, err
		}
		m.JoinedAt = time.UnixMilli(ms).UTC()
		out = append(out, m)
	}
	return out, rows.Err()
}

// AddPartyDay notes a UTC day ("2026-12-24") on which members focused together. Adding it again changes nothing.
func (s *Store) AddPartyDay(ctx context.Context, code, day string) error {
	_, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO party_days (party, day) VALUES (?, ?) ON CONFLICT (party, day) DO NOTHING`), code, day)
	return wrap(err)
}

// PartyDays returns the noted days, newest first.
func (s *Store) PartyDays(ctx context.Context, code string) ([]string, error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT day FROM party_days WHERE party = ? ORDER BY day DESC`), code)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var day string
		if err := rows.Scan(&day); err != nil {
			return nil, err
		}
		out = append(out, day)
	}
	return out, rows.Err()
}
