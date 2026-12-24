package store

import (
	"context"
	"database/sql"
	"time"
)

// PushDevice is a browser that wants a daily reminder at Minute of the day, on the clocks of Zone.
type PushDevice struct {
	Endpoint string // its address at the browser's push service; whoever knows it can write to the device
	UserID   string
	Minute   int
	Zone     string // IANA name
	Site     string // where the app runs, which push services ask for as a contact
	OpenedAt time.Time
	NextAt   time.Time
}

// PushKey returns the key that signs reminders. The first call keeps fresh as that key.
func (s *Store) PushKey(ctx context.Context, fresh string) (key string, err error) {
	if _, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO push_key (id, private) VALUES (1, ?) ON CONFLICT (id) DO NOTHING`), fresh); err != nil {
		return "", err
	}
	err = s.DB.QueryRowContext(ctx, `SELECT private FROM push_key WHERE id = 1`).Scan(&key)
	return key, wrap(err)
}

// SavePushDevice adds a device or changes it. ErrConflict: the player already has limit others.
func (s *Store) SavePushDevice(ctx context.Context, d PushDevice, limit int) error {
	return s.tx(ctx, func(tx *sql.Tx) error {
		var others int
		if err := tx.QueryRowContext(ctx, s.q(`SELECT COUNT(*) FROM push_devices WHERE user_id = ? AND endpoint <> ?`), d.UserID, d.Endpoint).Scan(&others); err != nil {
			return err
		}
		if others >= limit {
			return ErrConflict
		}
		_, err := tx.ExecContext(ctx, s.q(`INSERT INTO push_devices (endpoint, user_id, minute, zone, site, opened_at, next_at) VALUES (?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, minute = excluded.minute, zone = excluded.zone,
			site = excluded.site, opened_at = excluded.opened_at, next_at = excluded.next_at`),
			d.Endpoint, d.UserID, d.Minute, d.Zone, d.Site, d.OpenedAt.UnixMilli(), d.NextAt.UnixMilli())
		return wrap(err)
	})
}

// DeletePushDevice forgets a device.
func (s *Store) DeletePushDevice(ctx context.Context, endpoint string) error {
	_, err := s.DB.ExecContext(ctx, s.q(`DELETE FROM push_devices WHERE endpoint = ?`), endpoint)
	return err
}

// DuePushDevices lists the devices whose time has come.
func (s *Store) DuePushDevices(ctx context.Context, now time.Time) ([]PushDevice, error) {
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT endpoint, user_id, minute, zone, site, opened_at, next_at FROM push_devices WHERE next_at <= ? ORDER BY next_at`), now.UnixMilli())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PushDevice
	for rows.Next() {
		var d PushDevice
		var opened, next int64
		if err := rows.Scan(&d.Endpoint, &d.UserID, &d.Minute, &d.Zone, &d.Site, &opened, &next); err != nil {
			return nil, err
		}
		d.OpenedAt, d.NextAt = time.UnixMilli(opened).UTC(), time.UnixMilli(next).UTC()
		out = append(out, d)
	}
	return out, rows.Err()
}

// MovePushDevice sets a device's next time. It is false when the device has changed since d was read,
// for example because another server took this turn.
func (s *Store) MovePushDevice(ctx context.Context, d PushDevice, next time.Time) (bool, error) {
	res, err := s.DB.ExecContext(ctx, s.q(`UPDATE push_devices SET next_at = ? WHERE endpoint = ? AND next_at = ?`), next.UnixMilli(), d.Endpoint, d.NextAt.UnixMilli())
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n == 1, err
}
