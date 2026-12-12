package store

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// Postgres runs only when LIFEOS_TEST_PG_DSN points at an empty test database,
// e.g. postgres://postgres:test@localhost:5432/postgres?sslmode=disable
func backends(t *testing.T) map[string]*Store {
	t.Helper()
	ctx := context.Background()
	out := map[string]*Store{}
	s, err := Open(ctx, SQLite, filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	var mode string
	if err := s.DB.QueryRow("PRAGMA journal_mode").Scan(&mode); err != nil || mode != "wal" {
		t.Fatalf("journal_mode %q %v", mode, err)
	}
	out[SQLite] = s
	if dsn := os.Getenv("LIFEOS_TEST_PG_DSN"); dsn != "" {
		p, err := Open(ctx, Postgres, dsn)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			for _, tbl := range []string{"health_credentials", "health_signals", "vault_envelopes", "skills", "weekly_plans", "processed_intents", "profiles", "sessions", "users"} {
				p.DB.Exec("DELETE FROM " + tbl)
			}
			p.Close()
		})
		out[Postgres] = p
	}
	return out
}

func TestStore(t *testing.T) {
	for name, s := range backends(t) {
		t.Run(name, func(t *testing.T) { exercise(t, s) })
	}
}

func exercise(t *testing.T, s *Store) {
	ctx := context.Background()
	now := time.UnixMilli(1_800_000_000_000).UTC()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}

	// migrations are idempotent
	must(s.Migrate(ctx))
	must(s.Ping(ctx))

	// users
	u := User{ID: "u1", Email: "a@example.com", PasswordHash: "h", CreatedAt: now}
	must(s.CreateUser(ctx, u))
	if err := s.CreateUser(ctx, User{ID: "u2", Email: u.Email, CreatedAt: now}); !errors.Is(err, ErrDuplicate) {
		t.Fatalf("dup email: %v", err)
	}
	got, err := s.UserByEmail(ctx, u.Email)
	must(err)
	if got != u {
		t.Fatalf("user %+v != %+v", got, u)
	}
	if _, err := s.UserByEmail(ctx, "x@example.com"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing user: %v", err)
	}

	// sessions
	must(s.CreateSession(ctx, "tok", "u1", now.Add(time.Hour)))
	if id, err := s.SessionUser(ctx, "tok", now); err != nil || id != "u1" {
		t.Fatalf("session: %q %v", id, err)
	}
	if _, err := s.SessionUser(ctx, "tok", now.Add(2*time.Hour)); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expired session: %v", err)
	}
	must(s.DeleteExpiredSessions(ctx, now.Add(2*time.Hour)))
	if _, err := s.SessionUser(ctx, "tok", now); !errors.Is(err, ErrNotFound) {
		t.Fatalf("pruned session: %v", err)
	}
	if err := s.CreateSession(ctx, "tok2", "nobody", now); err == nil {
		t.Fatal("foreign key not enforced")
	}

	// profile revisions + idempotent intents
	if _, err := s.GetProfile(ctx, "u1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("no profile: %v", err)
	}
	rev, err := s.SaveProfile(ctx, "u1", 0, json.RawMessage(`{"level": 1}`), nil, now)
	must(err)
	if rev != 1 {
		t.Fatalf("rev %d", rev)
	}
	if _, err := s.SaveProfile(ctx, "u1", 0, json.RawMessage(`{}`), nil, now); !errors.Is(err, ErrConflict) {
		t.Fatalf("double create: %v", err)
	}
	rev, err = s.SaveProfile(ctx, "u1", 1, json.RawMessage(`{"level": 2}`), []string{"e1", "e2"}, now)
	must(err)
	if _, err := s.SaveProfile(ctx, "u1", 1, json.RawMessage(`{}`), nil, now); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale rev: %v", err)
	}
	if _, err := s.SaveProfile(ctx, "u1", rev, json.RawMessage(`{"level": 9}`), []string{"e3", "e2"}, now); !errors.Is(err, ErrDuplicate) {
		t.Fatalf("replayed intent: %v", err)
	}
	p, err := s.GetProfile(ctx, "u1")
	must(err)
	if p.Revision != 2 || !jsonEq(p.Data, `{"level":2}`) || !p.UpdatedAt.Equal(now) {
		t.Fatalf("profile %+v %s", p, p.Data)
	}
	for id, want := range map[string]bool{"e1": true, "e2": true, "e3": false} {
		if ok, err := s.IntentProcessed(ctx, "u1", id); err != nil || ok != want {
			t.Fatalf("intent %s: %v %v", id, ok, err)
		}
	}

	// docs
	must(s.PutDoc(ctx, Skills, "u1", "b", json.RawMessage(`{"id":"b"}`)))
	must(s.PutDoc(ctx, Skills, "u1", "a", json.RawMessage(`{"id":"a"}`)))
	must(s.PutDoc(ctx, Skills, "u1", "a", json.RawMessage(`{"id":"a","xp":5}`)))
	list, err := s.ListDocs(ctx, Skills, "u1")
	must(err)
	if len(list) != 2 || !jsonEq(list[0], `{"id":"a","xp":5}`) || !jsonEq(list[1], `{"id":"b"}`) {
		t.Fatalf("list %s", list)
	}
	must(s.DeleteDoc(ctx, Skills, "u1", "a"))
	if _, err := s.GetDoc(ctx, Skills, "u1", "a"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted doc: %v", err)
	}
	must(s.PutDoc(ctx, WeeklyPlans, "u1", "2026-W49", json.RawMessage(`{"weekKey":"2026-W49"}`)))
	must(s.PutDoc(ctx, Vault, "u1", "cha_contacts", json.RawMessage(`{"version":1}`)))
	if err := s.PutDoc(ctx, Vault, "u1", "other", json.RawMessage(`{}`)); err == nil {
		t.Fatal("vault scope check not enforced")
	}
	if err := s.PutDoc(ctx, "users; --", "u1", "k", nil); err == nil {
		t.Fatal("unknown table accepted")
	}

	// health signals & credentials
	must(s.CreateUser(ctx, User{ID: "u2", Email: "b@example.com", PasswordHash: "h", CreatedAt: now}))
	ins, err := s.SaveHealthSignal(ctx, HealthSignal{
		ID: "hs1", UserID: "u1", Source: "manual", Steps: 5000, RecordedAt: now.Add(-time.Hour), CreatedAt: now,
	})
	must(err)
	if !ins {
		t.Fatal("expected first manual insert")
	}
	ins, err = s.SaveHealthSignal(ctx, HealthSignal{
		ID: "hs2", UserID: "u1", Source: "manual", Steps: 6000, RecordedAt: now, CreatedAt: now,
	})
	must(err)
	if !ins {
		t.Fatal("expected second manual insert with empty dedupeKey")
	}
	ins, err = s.SaveHealthSignal(ctx, HealthSignal{
		ID: "hs3", UserID: "u1", Source: "strava", DistanceMeters: 5000, ActiveMinutes: 30, WorkoutType: "Run",
		RecordedAt: now.Add(-30 * time.Minute), CreatedAt: now, DedupeKey: "strava:1",
	})
	must(err)
	if !ins {
		t.Fatal("expected strava insert")
	}
	ins, err = s.SaveHealthSignal(ctx, HealthSignal{
		ID: "hs4", UserID: "u1", Source: "strava", DistanceMeters: 5000, ActiveMinutes: 30, WorkoutType: "Run",
		RecordedAt: now.Add(-30 * time.Minute), CreatedAt: now, DedupeKey: "strava:1",
	})
	must(err)
	if ins {
		t.Fatal("expected duplicate strava signal to be ignored")
	}
	ins, err = s.SaveHealthSignal(ctx, HealthSignal{
		ID: "hs5", UserID: "u2", Source: "manual", Steps: 100, RecordedAt: now.Add(time.Hour), CreatedAt: now,
	})
	must(err)
	if !ins {
		t.Fatal("expected u2 insert")
	}
	sigs, err := s.ListHealthSignals(ctx, "u1", 2)
	must(err)
	if len(sigs) != 2 || sigs[0].ID != "hs2" || sigs[1].ID != "hs3" || sigs[1].DedupeKey != "strava:1" {
		t.Fatalf("list signals: %+v", sigs)
	}

	must(s.PutHealthCredential(ctx, "u1", "ios-shortcut", json.RawMessage(`{"secret":"abc"}`), now))
	must(s.PutHealthCredential(ctx, "u1", "ios-shortcut", json.RawMessage(`{"secret":"xyz"}`), now.Add(time.Minute)))
	cred, err := s.GetHealthCredential(ctx, "u1", "ios-shortcut")
	must(err)
	if !jsonEq(cred, `{"secret":"xyz"}`) {
		t.Fatalf("cred %s", cred)
	}
	if err := s.PutHealthCredential(ctx, "u1", "bad-provider", json.RawMessage(`{}`), now); err == nil {
		t.Fatal("invalid provider accepted")
	}
	must(s.DeleteHealthCredential(ctx, "u1", "ios-shortcut"))
	if _, err := s.GetHealthCredential(ctx, "u1", "ios-shortcut"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted cred: %v", err)
	}
}

func jsonEq(got json.RawMessage, want string) bool {
	var a, b any
	return json.Unmarshal(got, &a) == nil && json.Unmarshal([]byte(want), &b) == nil &&
		string(mustMarshal(a)) == string(mustMarshal(b))
}

func mustMarshal(v any) []byte { b, _ := json.Marshal(v); return b }

func TestPlaceholders(t *testing.T) {
	s := &Store{driver: Postgres}
	if got := s.q("a = ? AND b = ?"); got != "a = $1 AND b = $2" {
		t.Fatal(got)
	}
}
