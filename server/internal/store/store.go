// Package store is the repository layer over SQLite (self-host, WAL) and
// PostgreSQL (SaaS). Both use database/sql and the same queries; the only
// dialect gap is the placeholder style, handled by Store.q.
//
// Domain payloads (UserProfile, WeeklyPlan, SkillPortfolioItem,
// VaultEnvelope) are stored as opaque JSON documents: the API/engine own their
// shape (.docs/data-contracts.md), the store owns keys, revisions and atomicity.
package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib" // registers "pgx"
	"modernc.org/sqlite"

	"life-gamification/server/migrations"
)

// Driver names accepted by Open.
const (
	SQLite   = "sqlite"
	Postgres = "postgres"
)

var (
	ErrNotFound  = errors.New("store: not found")
	ErrDuplicate = errors.New("store: duplicate key")
	// ErrConflict means the profile revision moved since the caller read it.
	ErrConflict = errors.New("store: revision conflict")
)

// Store is safe for concurrent use.
type Store struct {
	DB     *sql.DB
	driver string
}

// Open connects and applies pending migrations. For SQLite, dsn is a file
// path (or ":memory:"); WAL, busy_timeout, foreign keys and immediate write
// transactions are set here. For Postgres, dsn is a pgx connection URL.
func Open(ctx context.Context, driver, dsn string) (*Store, error) {
	var db *sql.DB
	var err error
	switch driver {
	case SQLite:
		db, err = sql.Open("sqlite", sqliteDSN(dsn))
		if err == nil && dsn == ":memory:" {
			db.SetMaxOpenConns(1) // each :memory: connection is its own database
		}
	case Postgres:
		db, err = sql.Open("pgx", dsn)
	default:
		return nil, fmt.Errorf("store: unknown driver %q", driver)
	}
	if err != nil {
		return nil, err
	}
	s := &Store{DB: db, driver: driver}
	if err := s.Migrate(ctx); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

func sqliteDSN(path string) string {
	v := url.Values{}
	v.Add("_pragma", "busy_timeout(5000)")
	v.Add("_pragma", "foreign_keys(1)")
	v.Add("_pragma", "journal_mode(WAL)")
	v.Add("_pragma", "synchronous(NORMAL)")
	v.Set("_txlock", "immediate")
	return "file:" + path + "?" + v.Encode()
}

// Close closes the pool.
func (s *Store) Close() error { return s.DB.Close() }

// Ping checks the database for /healthz.
func (s *Store) Ping(ctx context.Context) error { return s.DB.PingContext(ctx) }

// q rewrites ? placeholders to $n for Postgres. Queries here never contain a
// literal '?', so a plain scan is enough.
func (s *Store) q(query string) string {
	if s.driver != Postgres {
		return query
	}
	var b strings.Builder
	n := 0
	for _, r := range query {
		if r == '?' {
			n++
			b.WriteString("$" + strconv.Itoa(n))
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}

// Migrate applies migrations/<driver>/*.sql in name order, each in its own
// transaction, recording versions in schema_migrations.
func (s *Store) Migrate(ctx context.Context) error {
	if _, err := s.DB.ExecContext(ctx,
		`CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)`); err != nil {
		return fmt.Errorf("store: migrations table: %w", err)
	}
	names, err := fs.Glob(migrations.FS, s.driver+"/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(names)
	for _, name := range names {
		version := strings.TrimSuffix(name[len(s.driver)+1:], ".sql")
		body, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			return err
		}
		if err := s.tx(ctx, func(tx *sql.Tx) error {
			var one int
			err := tx.QueryRowContext(ctx, s.q(`SELECT 1 FROM schema_migrations WHERE version = ?`), version).Scan(&one)
			if err == nil {
				return nil // already applied
			}
			if !errors.Is(err, sql.ErrNoRows) {
				return err
			}
			// ponytail: whole-line "--" comments are dropped, then the file is
			// split on ';', so no ';' inside SQL strings. Switch to a migration
			// tool if triggers/functions are needed.
			for _, stmt := range strings.Split(stripComments(string(body)), ";") {
				if strings.TrimSpace(stmt) == "" {
					continue
				}
				if _, err := tx.ExecContext(ctx, stmt); err != nil {
					return err
				}
			}
			_, err = tx.ExecContext(ctx, s.q(`INSERT INTO schema_migrations (version) VALUES (?)`), version)
			return err
		}); err != nil {
			return fmt.Errorf("store: migration %s: %w", name, err)
		}
	}
	return nil
}

func stripComments(stmt string) string {
	var out []string
	for _, line := range strings.Split(stmt, "\n") {
		if !strings.HasPrefix(strings.TrimSpace(line), "--") {
			out = append(out, line)
		}
	}
	return strings.Join(out, "\n")
}

func (s *Store) tx(ctx context.Context, fn func(*sql.Tx) error) error {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		tx.Rollback()
		return err
	}
	return tx.Commit()
}

func isDuplicate(err error) bool {
	var se *sqlite.Error
	if errors.As(err, &se) {
		return se.Code() == 2067 || se.Code() == 1555 // SQLITE_CONSTRAINT_UNIQUE, _PRIMARYKEY
	}
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505" // unique_violation
}

func wrap(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, sql.ErrNoRows):
		return ErrNotFound
	case isDuplicate(err):
		return fmt.Errorf("%w: %v", ErrDuplicate, err)
	}
	return err
}

// ---- users & sessions ----

// User is an account row. PasswordHash is produced by internal/auth.
type User struct {
	ID           string
	Email        string
	PasswordHash string
	CreatedAt    time.Time
}

// CreateUser inserts u. Returns ErrDuplicate when id or email is taken.
func (s *Store) CreateUser(ctx context.Context, u User) error {
	_, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)`),
		u.ID, u.Email, u.PasswordHash, u.CreatedAt.UnixMilli())
	return wrap(err)
}

// UserByEmail returns ErrNotFound when no user has that email.
func (s *Store) UserByEmail(ctx context.Context, email string) (User, error) {
	u := User{Email: email}
	var ms int64
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT id, password_hash, created_at FROM users WHERE email = ?`), email).
		Scan(&u.ID, &u.PasswordHash, &ms)
	u.CreatedAt = time.UnixMilli(ms).UTC()
	return u, wrap(err)
}

// SetPremium turns Premium on or off for the account with that email. Returns ErrNotFound when there is none.
func (s *Store) SetPremium(ctx context.Context, email string, on bool) error {
	value := 0
	if on {
		value = 1
	}
	done, err := s.DB.ExecContext(ctx, s.q(`UPDATE users SET premium = ? WHERE email = ?`), value, email)
	if err != nil {
		return wrap(err)
	}
	if n, err := done.RowsAffected(); err != nil || n == 0 {
		return errors.Join(err, ErrNotFound)
	}
	return nil
}

// Premium tells whether the account has Premium.
func (s *Store) Premium(ctx context.Context, userID string) (bool, error) {
	var value int
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT premium FROM users WHERE id = ?`), userID).Scan(&value)
	return value == 1, wrap(err)
}

// CreateSession stores a session by the hash of its cookie token; the raw
// token is never stored.
func (s *Store) CreateSession(ctx context.Context, tokenHash, userID string, expiresAt time.Time) error {
	_, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`),
		tokenHash, userID, expiresAt.UnixMilli())
	return wrap(err)
}

// SessionUser returns the user ID of an unexpired session, else ErrNotFound.
func (s *Store) SessionUser(ctx context.Context, tokenHash string, now time.Time) (string, error) {
	var id string
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?`),
		tokenHash, now.UnixMilli()).Scan(&id)
	return id, wrap(err)
}

// DeleteSession removes one session (logout). Missing sessions are not an error.
func (s *Store) DeleteSession(ctx context.Context, tokenHash string) error {
	_, err := s.DB.ExecContext(ctx, s.q(`DELETE FROM sessions WHERE token_hash = ?`), tokenHash)
	return err
}

// DeleteExpiredSessions prunes sessions expired at now.
func (s *Store) DeleteExpiredSessions(ctx context.Context, now time.Time) error {
	_, err := s.DB.ExecContext(ctx, s.q(`DELETE FROM sessions WHERE expires_at <= ?`), now.UnixMilli())
	return err
}

// ---- profile & intents ----

// Profile is the stored UserProfile JSON document and its server revision.
type Profile struct {
	UserID    string
	Revision  int64
	Data      json.RawMessage
	UpdatedAt time.Time
}

// GetProfile returns ErrNotFound when the user has no profile yet.
func (s *Store) GetProfile(ctx context.Context, userID string) (Profile, error) {
	p := Profile{UserID: userID}
	var data string
	var ms int64
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT revision, data, updated_at FROM profiles WHERE user_id = ?`), userID).
		Scan(&p.Revision, &data, &ms)
	p.Data, p.UpdatedAt = json.RawMessage(data), time.UnixMilli(ms).UTC()
	return p, wrap(err)
}

// SaveProfile writes data as revision expectedRev+1 and records eventIDs
// (ActivityIntent.clientEventId) as processed, all in one transaction.
// expectedRev 0 creates the profile. Returns the new revision, ErrConflict
// if the stored revision is not expectedRev, or ErrDuplicate if any event ID
// was already processed (nothing is written then).
func (s *Store) SaveProfile(ctx context.Context, userID string, expectedRev int64, data json.RawMessage, eventIDs []string, now time.Time) (int64, error) {
	next := expectedRev + 1
	err := s.tx(ctx, func(tx *sql.Tx) error {
		for _, id := range eventIDs {
			if _, err := tx.ExecContext(ctx, s.q(`INSERT INTO processed_intents (user_id, client_event_id, processed_at) VALUES (?, ?, ?)`),
				userID, id, now.UnixMilli()); err != nil {
				return wrap(err)
			}
		}
		if expectedRev == 0 {
			_, err := tx.ExecContext(ctx, s.q(`INSERT INTO profiles (user_id, revision, data, updated_at) VALUES (?, ?, ?, ?)`),
				userID, next, string(data), now.UnixMilli())
			if isDuplicate(err) {
				return ErrConflict
			}
			return err
		}
		res, err := tx.ExecContext(ctx, s.q(`UPDATE profiles SET revision = ?, data = ?, updated_at = ? WHERE user_id = ? AND revision = ?`),
			next, string(data), now.UnixMilli(), userID, expectedRev)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil {
			return err
		} else if n == 0 {
			return ErrConflict
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	return next, nil
}

// IntentProcessed reports whether clientEventID was already applied for userID.
func (s *Store) IntentProcessed(ctx context.Context, userID, clientEventID string) (bool, error) {
	var one int
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT 1 FROM processed_intents WHERE user_id = ? AND client_event_id = ?`),
		userID, clientEventID).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

// ---- keyed JSON documents: weekly plans, skills, vault ----

// Doc tables: one JSON document per (user, key).
const (
	WeeklyPlans = "weekly_plans"    // key: weekKey, e.g. "2026-W49"
	Skills      = "skills"          // key: SkillPortfolioItem.id
	Vault       = "vault_envelopes" // key: scope; ciphertext envelope only
)

// docKeyCol whitelists table names, so string-built SQL below is safe.
var docKeyCol = map[string]string{WeeklyPlans: "week_key", Skills: "skill_id", Vault: "scope"}

func keyCol(table string) (string, error) {
	col, ok := docKeyCol[table]
	if !ok {
		return "", fmt.Errorf("store: unknown doc table %q", table)
	}
	return col, nil
}

// PutDoc inserts or replaces the document at (userID, key) in table.
func (s *Store) PutDoc(ctx context.Context, table, userID, key string, data json.RawMessage) error {
	col, err := keyCol(table)
	if err != nil {
		return err
	}
	_, err = s.DB.ExecContext(ctx, s.q(`INSERT INTO `+table+` (user_id, `+col+`, data) VALUES (?, ?, ?)
		ON CONFLICT (user_id, `+col+`) DO UPDATE SET data = excluded.data`), userID, key, string(data))
	return wrap(err)
}

// GetDoc returns ErrNotFound when the document is missing.
func (s *Store) GetDoc(ctx context.Context, table, userID, key string) (json.RawMessage, error) {
	col, err := keyCol(table)
	if err != nil {
		return nil, err
	}
	var data string
	err = s.DB.QueryRowContext(ctx, s.q(`SELECT data FROM `+table+` WHERE user_id = ? AND `+col+` = ?`), userID, key).Scan(&data)
	return json.RawMessage(data), wrap(err)
}

// ListDocs returns all of userID's documents in table, ordered by key.
func (s *Store) ListDocs(ctx context.Context, table, userID string) ([]json.RawMessage, error) {
	col, err := keyCol(table)
	if err != nil {
		return nil, err
	}
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT data FROM `+table+` WHERE user_id = ? ORDER BY `+col), userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []json.RawMessage
	for rows.Next() {
		var data string
		if err := rows.Scan(&data); err != nil {
			return nil, err
		}
		out = append(out, json.RawMessage(data))
	}
	return out, rows.Err()
}

// DeleteDoc removes a document. Missing documents are not an error.
func (s *Store) DeleteDoc(ctx context.Context, table, userID, key string) error {
	col, err := keyCol(table)
	if err != nil {
		return err
	}
	_, err = s.DB.ExecContext(ctx, s.q(`DELETE FROM `+table+` WHERE user_id = ? AND `+col+` = ?`), userID, key)
	return err
}

// ---- health signals & credentials ----

// HealthSignal is a persisted health telemetry row for one user.
type HealthSignal struct {
	ID             string
	UserID         string
	Source         string
	Steps          int
	DistanceMeters float64
	ActiveMinutes  int
	SleepMinutes   int
	WorkoutType    string
	RecordedAt     time.Time
	CreatedAt      time.Time
	DedupeKey      string // empty stores SQL NULL (no dedupe); non-empty deduplicates per user
}

// SaveHealthSignal inserts h unless (UserID, DedupeKey) already exists.
// Returns inserted == false, nil when deduplicated.
func (s *Store) SaveHealthSignal(ctx context.Context, h HealthSignal) (bool, error) {
	var dk sql.NullString
	if h.DedupeKey != "" {
		dk = sql.NullString{String: h.DedupeKey, Valid: true}
	}
	res, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO health_signals
		(id, user_id, source, steps, distance_meters, active_minutes, sleep_minutes, workout_type, recorded_at, created_at, dedupe_key)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (user_id, dedupe_key) DO NOTHING`),
		h.ID, h.UserID, h.Source, h.Steps, h.DistanceMeters, h.ActiveMinutes, h.SleepMinutes,
		h.WorkoutType, h.RecordedAt.UTC().UnixMilli(), h.CreatedAt.UTC().UnixMilli(), dk)
	if err != nil {
		return false, wrap(err)
	}
	n, err := res.RowsAffected()
	return n > 0, err
}

// ListHealthSignals returns up to limit signals for userID, newest recordedAt first.
func (s *Store) ListHealthSignals(ctx context.Context, userID string, limit int) ([]HealthSignal, error) {
	if limit <= 0 {
		limit = 50
	} else if limit > 200 {
		limit = 200
	}
	rows, err := s.DB.QueryContext(ctx, s.q(`SELECT id, source, steps, distance_meters, active_minutes, sleep_minutes, workout_type, recorded_at, created_at, dedupe_key
		FROM health_signals WHERE user_id = ? ORDER BY recorded_at DESC, created_at DESC LIMIT ?`), userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []HealthSignal
	for rows.Next() {
		var h HealthSignal
		h.UserID = userID
		var recMs, creMs int64
		var dk sql.NullString
		if err := rows.Scan(&h.ID, &h.Source, &h.Steps, &h.DistanceMeters, &h.ActiveMinutes, &h.SleepMinutes, &h.WorkoutType, &recMs, &creMs, &dk); err != nil {
			return nil, err
		}
		h.RecordedAt = time.UnixMilli(recMs).UTC()
		h.CreatedAt = time.UnixMilli(creMs).UTC()
		if dk.Valid {
			h.DedupeKey = dk.String
		}
		out = append(out, h)
	}
	return out, rows.Err()
}

// PutHealthCredential inserts or replaces server-only health credentials for (userID, provider).
func (s *Store) PutHealthCredential(ctx context.Context, userID, provider string, data json.RawMessage, now time.Time) error {
	_, err := s.DB.ExecContext(ctx, s.q(`INSERT INTO health_credentials (user_id, provider, data, updated_at) VALUES (?, ?, ?, ?)
		ON CONFLICT (user_id, provider) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`),
		userID, provider, string(data), now.UTC().UnixMilli())
	return wrap(err)
}

// GetHealthCredential returns ErrNotFound when no credential exists for (userID, provider).
func (s *Store) GetHealthCredential(ctx context.Context, userID, provider string) (json.RawMessage, error) {
	var data string
	err := s.DB.QueryRowContext(ctx, s.q(`SELECT data FROM health_credentials WHERE user_id = ? AND provider = ?`), userID, provider).Scan(&data)
	return json.RawMessage(data), wrap(err)
}

// DeleteHealthCredential removes (userID, provider). Missing rows are not an error.
func (s *Store) DeleteHealthCredential(ctx context.Context, userID, provider string) error {
	_, err := s.DB.ExecContext(ctx, s.q(`DELETE FROM health_credentials WHERE user_id = ? AND provider = ?`), userID, provider)
	return err
}
