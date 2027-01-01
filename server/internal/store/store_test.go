package store

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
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
			for _, tbl := range []string{"card_givers", "cards", "steam_links", "raid_fighters", "raids", "push_key", "push_devices", "party_days", "party_members", "health_credentials", "health_signals", "vault_envelopes", "skills", "weekly_plans", "processed_intents", "profiles", "sessions", "users"} {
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
	for _, on := range []bool{false, true, false} {
		must(s.SetPremium(ctx, u.Email, on))
		if got, err := s.Premium(ctx, u.ID); err != nil || got != on {
			t.Fatalf("premium: %v %v, want %v", got, err, on)
		}
	}
	if err := s.SetPremium(ctx, "nobody@example.com", true); !errors.Is(err, ErrNotFound) {
		t.Fatalf("premium of nobody: %v", err)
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

func TestPartiesAndReminders(t *testing.T) {
	for name, s := range backends(t) {
		t.Run(name, func(t *testing.T) {
			ctx, now := t.Context(), time.UnixMilli(1_800_000_000_000).UTC()
			must := func(err error) {
				t.Helper()
				if err != nil {
					t.Fatal(err)
				}
			}
			for _, id := range []string{"an", "lan", "tuan"} {
				must(s.CreateUser(ctx, User{ID: id, Email: id, CreatedAt: now}))
			}
			member := func(id string) PartyMember { // The IDs sort the other way round: only joining gives the order.
				return PartyMember{UserID: id, ID: string(rune('z'-len(id))) + id, Name: id, JoinedAt: now}
			}

			if left, err := s.CreateParty(ctx, "one", member("an")); err != nil || left != "" {
				t.Fatal(left, err)
			}
			if _, err := s.JoinParty(ctx, "none", member("lan"), 2); !errors.Is(err, ErrNotFound) {
				t.Fatal(err)
			}
			_, err := s.JoinParty(ctx, "one", member("lan"), 2)
			must(err)
			if _, err := s.JoinParty(ctx, "one", member("tuan"), 2); !errors.Is(err, ErrConflict) {
				t.Fatal(err)
			}
			for _, day := range []string{"2026-12-24", "2026-12-25", "2026-12-24"} {
				must(s.AddPartyDay(ctx, "one", day))
			}
			members, err := s.PartyMembers(ctx, "one")
			days, err2 := s.PartyDays(ctx, "one")
			if err != nil || err2 != nil || len(members) != 2 || members[0] != member("an") || len(days) != 2 || days[0] != "2026-12-25" {
				t.Fatal(members, err, days, err2)
			}
			left, err := s.CreateParty(ctx, "two", member("an"))
			if err != nil || left != "one" {
				t.Fatal(left, err)
			}
			left, err = s.LeaveParty(ctx, "lan")
			days, err2 = s.PartyDays(ctx, "one")
			if err != nil || err2 != nil || left != "one" || len(days) != 0 {
				t.Fatal(left, err, days, err2)
			}

			for _, fresh := range []string{"first", "second"} {
				if key, err := s.PushKey(ctx, fresh); err != nil || key != "first" {
					t.Fatal(key, err)
				}
			}
			d := PushDevice{Endpoint: "e", UserID: "an", Minute: 1200, Zone: "Asia/Ho_Chi_Minh", Site: "https://life.example", OpenedAt: now, NextAt: now.Add(time.Hour)}
			must(s.SavePushDevice(ctx, d, 1))
			d.Minute, d.Zone, d.Site, d.OpenedAt, d.NextAt = 60, "UTC", "https://other.example", now.Add(time.Minute), now.Add(2*time.Hour)
			must(s.SavePushDevice(ctx, d, 1))
			other := d
			other.Endpoint = "f"
			if err := s.SavePushDevice(ctx, other, 1); !errors.Is(err, ErrConflict) {
				t.Fatal(err)
			}
			due := func(at time.Time, want ...PushDevice) {
				t.Helper()
				if got, err := s.DuePushDevices(ctx, at); err != nil || !slices.Equal(got, want) {
					t.Fatalf("due %+v %v, want %+v", got, err, want)
				}
			}
			due(d.NextAt.Add(-time.Millisecond))
			due(d.NextAt, d)
			for _, want := range []bool{true, false} { // The second server comes too late.
				if moved, err := s.MovePushDevice(ctx, d, now.Add(26*time.Hour)); err != nil || moved != want {
					t.Fatal(moved, err)
				}
			}
			due(d.NextAt)
			must(s.DeletePushDevice(ctx, "e"))
			due(now.AddDate(1, 0, 0))
		})
	}
}

func TestRaids(t *testing.T) {
	for name, s := range backends(t) {
		t.Run(name, func(t *testing.T) {
			ctx, now := t.Context(), time.UnixMilli(1_800_000_000_000).UTC()
			must := func(err error) {
				t.Helper()
				if err != nil {
					t.Fatal(err)
				}
			}
			for _, id := range []string{"an", "lan"} {
				must(s.CreateUser(ctx, User{ID: id, Email: id, CreatedAt: now}))
			}
			_, err := s.CreateParty(ctx, "one", PartyMember{UserID: "an", ID: "public-an", Name: "An", JoinedAt: now})
			must(err)
			if _, err := s.LastRaid(ctx, "one"); !errors.Is(err, ErrNotFound) {
				t.Fatal(err)
			}

			r := Raid{Party: "one", Week: "2026-12-21", Level: 1, MaxHP: 100, HP: 100}
			must(s.SaveFight(ctx, r, "an", "", Fighter{0, 1, "a"}, 0))
			must(s.SaveFight(ctx, r, "an", "a", Fighter{30, 1, "b"}, 30))
			must(s.SaveFight(ctx, Raid{r.Party, r.Week, 1, 100, 70}, "lan", "", Fighter{20, 1, "c"}, 20))
			// Neither a hit on an old state of the wyrm nor one in an old state of the fight counts.
			for _, c := range []struct {
				hp     int
				before string
			}{{70, "b"}, {50, "a"}, {50, ""}} {
				if err := s.SaveFight(ctx, Raid{r.Party, r.Week, 1, 100, c.hp}, "an", c.before, Fighter{50, 2, "d"}, 50); !errors.Is(err, ErrConflict) {
					t.Fatalf("%+v: %v", c, err)
				}
			}
			fighters, err := s.Fighters(ctx, "one", r.Week)
			last, err2 := s.LastRaid(ctx, "one")
			if err != nil || err2 != nil || len(fighters) != 2 || fighters["an"] != (Fighter{30, 1, "b"}) || last != (Raid{"one", r.Week, 1, 100, 50}) {
				t.Fatal(fighters, err, last, err2)
			}

			won := func(user, after, want string) {
				t.Helper()
				if week, err := s.WonRaid(ctx, user, after); err != nil || week != want {
					t.Fatalf("won %q %v, want %q", week, err, want)
				}
			}
			won("an", "", "")
			must(s.SaveFight(ctx, last, "lan", "c", Fighter{70, 1, "e"}, 50))
			won("an", "", r.Week)
			won("an", r.Week, "")

			// The other party's fights count too, but someone who only watched has won nothing.
			must(s.SaveFight(ctx, Raid{"two", r.Week, 1, 100, 100}, "an", "", Fighter{0, 2, "f"}, 100))
			if n, err := s.RaidFights(ctx, "an", r.Week); err != nil || n != 3 {
				t.Fatal(n, err)
			}
			must(s.SaveFight(ctx, Raid{"one", "2026-12-28", 2, 200, 200}, "lan", "", Fighter{0, 1, "g"}, 200))
			won("an", r.Week, "")
			won("lan", r.Week, "")
			won("lan", "", r.Week)

			// Party "two" has no members, so its old raid goes as well. The new raid of "one" stays.
			must(s.ForgetRaids(ctx, "one", "2026-12-28"))
			won("an", "", "")
			if last, err := s.LastRaid(ctx, "one"); err != nil || last.Week != "2026-12-28" {
				t.Fatal(last, err)
			}
			if _, err := s.LastRaid(ctx, "two"); !errors.Is(err, ErrNotFound) {
				t.Fatal(err)
			}
			if n, err := s.RaidFights(ctx, "an", r.Week); err != nil || n != 0 {
				t.Fatal(n, err)
			}
			// A party that still has members keeps its raid when another one tidies up.
			must(s.ForgetRaids(ctx, "two", "2027-01-04"))
			if last, err := s.LastRaid(ctx, "one"); err != nil || last.Level != 2 {
				t.Fatal(last, err)
			}
		})
	}
}

func TestSteamLinks(t *testing.T) {
	ctx := context.Background()
	for name, s := range backends(t) {
		t.Run(name, func(t *testing.T) {
			must := func(err error) {
				t.Helper()
				if err != nil {
					t.Fatal(err)
				}
			}
			for _, id := range []string{"an", "lan"} {
				must(s.CreateUser(ctx, User{ID: id, Email: id, PasswordHash: "x", CreatedAt: time.Now()}))
			}
			if _, err := s.SteamLink(ctx, "an"); !errors.Is(err, ErrNotFound) {
				t.Fatal(err)
			}
			link := SteamLink{"an", "1", "2026-12-14", "a"}
			must(s.LinkSteam(ctx, link))
			must(s.LinkSteam(ctx, SteamLink{"lan", "2", "2026-12-21", "x"}))
			if old, err := s.OldSteamLinks(ctx, "2026-12-21"); err != nil || len(old) != 1 || old[0] != link {
				t.Fatal(old, err)
			}
			link.Week, link.Data = "2026-12-21", "b"
			must(s.SaveSteam(ctx, link, "a"))
			if err := s.SaveSteam(ctx, SteamLink{"an", "1", "2026-12-21", "c"}, "a"); !errors.Is(err, ErrConflict) {
				t.Fatalf("saved over newer data: %v", err)
			}
			if old, err := s.OldSteamLinks(ctx, "2026-12-21"); err != nil || len(old) != 0 {
				t.Fatal(old, err)
			}
			// Another account takes the place of the first. News of the first one that come late are dropped.
			must(s.LinkSteam(ctx, SteamLink{"an", "3", "2026-12-21", "b"}))
			if err := s.SaveSteam(ctx, link, "b"); !errors.Is(err, ErrConflict) {
				t.Fatalf("saved for another account: %v", err)
			}
			must(s.UnlinkSteam(ctx, "an"))
			if _, err := s.SteamLink(ctx, "an"); !errors.Is(err, ErrNotFound) {
				t.Fatal(err)
			}
			if l, err := s.SteamLink(ctx, "lan"); err != nil || l.SteamID != "2" {
				t.Fatal(l, err)
			}
		})
	}
}
