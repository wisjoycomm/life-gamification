package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/google/uuid"
	"life-gamification/server/internal/auth"
	"life-gamification/server/internal/store"
)

type partyReply struct {
	Code, Me string
	Streak   int
	Members  []struct {
		ID, Name      string
		Online, Today bool
	}
}

func (p partyReply) names() (out string) {
	for _, m := range p.Members {
		out += m.Name
		if m.ID == p.Me {
			out += "*"
		}
		if m.Today {
			out += "+"
		}
		out += " "
	}
	return strings.TrimSpace(out)
}

// friends serves one database to several players. Each call of register adds one.
func friends(t *testing.T, opts ...Option) (s *store.Store, url string, register func() person) {
	t.Helper()
	s, e := store.Open(t.Context(), store.SQLite, ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	h, e := New(s, "https://life.example", opts...)
	if e != nil {
		t.Fatal(e)
	}
	srv := httptest.NewServer(h)
	t.Cleanup(func() { srv.Close(); s.Close() })
	n := 0
	return s, srv.URL, func() person {
		n++
		id := fmt.Sprint("player", n)
		if e := s.CreateUser(t.Context(), store.User{ID: id, Email: id, PasswordHash: "none", CreatedAt: time.Now()}); e != nil {
			t.Fatal(e)
		}
		w := httptest.NewRecorder() // Signed in without a password: hashing one takes most of a second here.
		if e := auth.Issue(t.Context(), s, w, id); e != nil {
			t.Fatal(e)
		}
		return person{t: t, url: srv.URL, cookie: w.Result().Cookies()[0]}
	}
}

type person struct {
	t      *testing.T
	url    string
	cookie *http.Cookie
}

func (p person) call(method, path string, in any, status int) (out partyReply) {
	p.t.Helper()
	p.ask(method, path, in, status, &out)
	return out
}
func (p person) ask(method, path string, in any, status int, out any) {
	p.t.Helper()
	b, _ := json.Marshal(in)
	r, _ := http.NewRequest(method, p.url+"/api/v1/"+path, bytes.NewReader(b))
	r.Header.Set("Content-Type", "application/json")
	r.AddCookie(p.cookie)
	res, e := http.DefaultClient.Do(r)
	if e != nil {
		p.t.Fatal(e)
	}
	defer res.Body.Close()
	if res.StatusCode != status {
		p.t.Fatalf("%s %s: got %d, want %d", method, path, res.StatusCode, status)
	}
	if status == 200 {
		if e := json.NewDecoder(res.Body).Decode(out); e != nil {
			p.t.Fatal(e)
		}
	}
}
func (p person) focus(at time.Time) {
	p.t.Helper()
	p.call("POST", "actions", obj{"clientEventId": uuid.NewString(), "kind": "focus_complete", "statKey": "INT", "durationMinutes": 25, "occurredAt": at}, 200)
}

func TestParty(t *testing.T) {
	_, _, register := friends(t)
	an, binh, chi := register(), register(), register()

	if p := an.call("GET", "party", nil, 200); p.Code != "" {
		t.Fatalf("a new player already has a party: %+v", p)
	}
	an.call("POST", "party/leave", nil, 404)
	first := an.call("POST", "party/create", obj{"name": "  An\u202e\n "}, 200)
	if len(first.Code) < 26 || first.names() != "An*" {
		t.Fatalf("create: %+v", first)
	}
	if p := binh.call("POST", "party/join", obj{"code": first.Code, "name": "Bình"}, 200); p.names() != "An Bình*" || p.Code != first.Code {
		t.Fatalf("join: %+v", p)
	}
	if p := an.call("GET", "party", nil, 200); p.names() != "An* Bình" || p.Me != first.Me {
		t.Fatalf("the other member sees: %+v", p)
	}

	for _, name := range []string{"", "  ", "\u200d", "\u202e", strings.Repeat("ă", nameLimit+1)} {
		chi.call("POST", "party/join", obj{"code": first.Code, "name": name}, 400)
	}
	chi.call("POST", "party/join", obj{"code": strings.Repeat("A", 26), "name": "Chi"}, 404)
	chi.call("POST", "party/join", obj{"code": "", "name": "Chi"}, 404)
	chi.call("POST", "party/burn", obj{"name": "Chi"}, 404)
	chi.call("POST", "party/create", obj{"name": "Chi", "code": "mine"}, 200)
	if p := chi.call("GET", "party", nil, 200); p.Code == "mine" {
		t.Fatal("a player chose the code")
	}

	// The same party again is a new name, and nothing else changes.
	if p := binh.call("POST", "party/join", obj{"code": first.Code, "name": strings.Repeat("ă", nameLimit)}, 200); p.names() != "An "+strings.Repeat("ă", nameLimit)+"*" {
		t.Fatalf("rename: %+v", p)
	}
	// Another party means leaving this one, and an empty party is gone.
	if p := an.call("POST", "party/create", obj{"name": "An 👨\u200d👩\u200d👧"}, 200); p.Code == first.Code || p.names() != "An 👨\u200d👩\u200d👧*" {
		t.Fatalf("move: %+v", p)
	}
	binh.call("POST", "party/leave", nil, 204)
	an.call("POST", "party/join", obj{"code": first.Code, "name": "An"}, 404)
	if p := an.call("GET", "party", nil, 200); len(p.Members) != 1 {
		t.Fatalf("a refused invitation cost the party: %+v", p)
	}
}

func TestPartyIsFull(t *testing.T) {
	s, _, register := friends(t)
	an, binh := register(), register()
	p := an.call("POST", "party/create", obj{"name": "An"}, 200)
	for n := range partySize - 1 {
		id := fmt.Sprint("filler", n)
		if e := s.CreateUser(t.Context(), store.User{ID: id, Email: id, PasswordHash: "x", CreatedAt: time.Now()}); e != nil {
			t.Fatal(e)
		}
		if _, e := s.JoinParty(t.Context(), p.Code, store.PartyMember{UserID: id, ID: id, Name: id, JoinedAt: time.Now()}, partySize); e != nil {
			t.Fatal(e)
		}
	}
	binh.call("POST", "party/join", obj{"code": p.Code, "name": "Bình"}, 409)
	if p := an.call("POST", "party/join", obj{"code": p.Code, "name": "An An"}, 200); len(p.Members) != partySize {
		t.Fatalf("a member of a full party cannot change the name: %+v", p)
	}
}

func TestPartyStreak(t *testing.T) {
	s, url, register := friends(t)
	an, binh, chi := register(), register(), register()
	code := an.call("POST", "party/create", obj{"name": "An"}, 200).Code
	binh.call("POST", "party/join", obj{"code": code, "name": "Bình"}, 200)

	socket, _, e := websocket.Dial(t.Context(), "ws"+strings.TrimPrefix(url, "http")+"/ws/v1/party", &websocket.DialOptions{HTTPHeader: http.Header{"Cookie": {an.cookie.Name + "=" + an.cookie.Value}}})
	if e != nil {
		t.Fatal(e)
	}
	defer socket.CloseNow()
	hears := func() (p partyReply) {
		t.Helper()
		_, b, e := socket.Read(t.Context())
		if e != nil || json.Unmarshal(b, &p) != nil {
			t.Fatalf("%v %s", e, b)
		}
		return
	}
	hears()

	now := time.Now()
	binh.focus(now)
	if p := hears(); p.names() != "An* Bình+" || p.Streak != 0 {
		t.Fatalf("one member focused: %+v", p)
	}
	an.focus(now)
	if p := hears(); p.names() != "An*+ Bình+" || p.Streak != 1 {
		t.Fatalf("both focused: %+v", p)
	}

	// A session of yesterday that arrives today counts for those who were members then.
	an.focus(now.AddDate(0, 0, -1))
	binh.focus(now.AddDate(0, 0, -1))
	hears()
	if p := hears(); p.Streak != 1 {
		t.Fatalf("a day before the party counted: %+v", p)
	}
	if _, e := s.DB.Exec(`UPDATE party_members SET joined_at = 0`); e != nil {
		t.Fatal(e)
	}
	if p := an.call("GET", "party", nil, 200); p.Streak != 2 {
		t.Fatalf("yesterday and today: %+v", p)
	}
	// Nothing that others did before they came, and nothing they take away.
	chi.focus(now)
	binh.call("POST", "party/leave", nil, 204)
	if p := hears(); p.Streak != 2 || p.names() != "An*+" {
		t.Fatalf("after one left: %+v", p)
	}
	if p := chi.call("POST", "party/join", obj{"code": code, "name": "Chi"}, 200); p.Streak != 2 || p.names() != "An+ Chi*+" {
		t.Fatalf("a new member: %+v", p)
	}
	// The last one out ends it.
	an.call("POST", "party/leave", nil, 204)
	chi.call("POST", "party/leave", nil, 204)
	if days, e := s.PartyDays(t.Context(), code); e != nil || len(days) != 0 {
		t.Fatalf("days of a party without members: %v %v", days, e)
	}
}

func TestStreak(t *testing.T) {
	now := time.Date(2027, 3, 2, 0, 30, 0, 0, time.UTC)
	for _, v := range []struct {
		days string
		want int
	}{
		{"", 0},
		{"2027-03-02", 1},
		{"2027-03-01", 1},
		{"2027-02-28", 0},
		{"2027-03-02 2027-03-01 2027-02-28", 3},
		{"2027-03-01 2027-02-28 2027-02-26", 2},
		{"2027-03-02 2027-02-28", 1},
	} {
		if got := streak(strings.Fields(v.days), now); got != v.want {
			t.Errorf("%q: got %d, want %d", v.days, got, v.want)
		}
	}
}
