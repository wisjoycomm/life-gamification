package store

import (
	"context"
	"database/sql"
)

// Card is a tree card that has changed hands. Name is the signature of its owner.
type Card struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Card string `json:"card"`
}

// GiveCard makes `to` the owner of a card, signed with c.Name. The first one who gives a card away is its owner until then.
// ErrConflict: the card belongs to someone else by now.
func (s *Store) GiveCard(ctx context.Context, from, to string, c Card) error {
	return s.tx(ctx, func(tx *sql.Tx) error {
		// One statement: of two gifts at the same time only one can find the card with its owner.
		done, err := tx.ExecContext(ctx, s.q(`INSERT INTO cards (id, user_id, name, card) VALUES (?, ?, ?, ?)
			ON CONFLICT (id) DO UPDATE SET user_id = excluded.user_id, name = excluded.name WHERE cards.user_id = ?`), c.ID, to, c.Name, c.Card, from)
		if err != nil {
			return err
		}
		n, err := done.RowsAffected()
		if err != nil {
			return err
		}
		if n == 0 {
			return ErrConflict
		}
		_, err = tx.ExecContext(ctx, s.q(`INSERT INTO card_givers (card_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING`), c.ID, from)
		return err
	})
}

// Cards lists the cards that were given to a player, and the IDs of those that the player gave away and did not get back.
func (s *Store) Cards(ctx context.Context, userID string) (mine []Card, gone []string, err error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT id, name, card FROM cards WHERE user_id = ? ORDER BY id`), userID)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	mine, gone = []Card{}, []string{}
	for rows.Next() {
		var c Card
		if err := rows.Scan(&c.ID, &c.Name, &c.Card); err != nil {
			return nil, nil, err
		}
		mine = append(mine, c)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	rows.Close() // SQLite has one connection, and the next question needs it.
	left, err := s.DB.QueryContext(ctx, s.q(`SELECT g.card_id FROM card_givers g JOIN cards c ON c.id = g.card_id WHERE g.user_id = ? AND c.user_id <> ? ORDER BY g.card_id`), userID, userID)
	if err != nil {
		return nil, nil, err
	}
	defer left.Close()
	for left.Next() {
		var id string
		if err := left.Scan(&id); err != nil {
			return nil, nil, err
		}
		gone = append(gone, id)
	}
	return mine, gone, left.Err()
}
