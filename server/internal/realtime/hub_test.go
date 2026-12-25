package realtime

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
)

type sent struct {
	Type, Code, Me, From, Name string
	Now                        time.Time
	Members                    []person
	Boss                       Boss
}

// club is a hub whose database is a list of names. A name is the account, its upper case the public ID.
type club struct {
	*Hub
	t   *testing.T
	url string
	mu  sync.Mutex
	in  []string
	out map[string]bool // signed out
	hp  int             // of the boss
}

func newClub(t *testing.T, members ...string) *club {
	c := &club{t: t, in: members, out: map[string]bool{}, hp: 1000}
	c.Hub = &Hub{
		Auth: func(r *http.Request) (string, error) {
			c.mu.Lock()
			defer c.mu.Unlock()
			if u := r.Header.Get("X-User"); u != "" && !c.out[u] {
				return u, nil
			}
			return "", errors.New("no session")
		},
		PartyOf: func(_ context.Context, user string) (string, error) {
			c.mu.Lock()
			defer c.mu.Unlock()
			if slices.Contains(c.in, user) {
				return "p1", nil
			}
			return "", errors.New("no party")
		},
		Load: func(context.Context, string) (r Roster, _ error) {
			c.mu.Lock()
			defer c.mu.Unlock()
			for _, u := range c.in {
				r.Members = append(r.Members, Member{User: u, ID: strings.ToUpper(u), Name: "name of " + u, Damage: 1000 - c.hp})
			}
			r.Boss = Boss{Level: 2, HP: c.hp, MaxHP: 1000}
			return r, nil
		},
	}
	srv := httptest.NewServer(c.Hub)
	t.Cleanup(srv.Close)
	c.url = "ws" + strings.TrimPrefix(srv.URL, "http")
	return c
}
func (c *club) dial(user string, headers ...string) (*websocket.Conn, int) {
	h := http.Header{"X-User": {user}}
	for n := 0; n < len(headers); n += 2 {
		h.Set(headers[n], headers[n+1])
	}
	conn, res, err := websocket.Dial(c.t.Context(), c.url, &websocket.DialOptions{HTTPHeader: h})
	if res == nil {
		c.t.Fatal(err)
	}
	if err == nil {
		c.t.Cleanup(func() { conn.CloseNow() })
	}
	return conn, res.StatusCode
}
func (c *club) enter(user string) *websocket.Conn {
	c.t.Helper()
	conn, status := c.dial(user)
	if status != http.StatusSwitchingProtocols {
		c.t.Fatalf("%s: status %d", user, status)
	}
	return conn
}
func (c *club) next(conn *websocket.Conn) (s sent) {
	c.t.Helper()
	ctx, cancel := context.WithTimeout(c.t.Context(), 5*time.Second)
	defer cancel()
	_, b, err := conn.Read(ctx)
	if err != nil || json.Unmarshal(b, &s) != nil {
		c.t.Fatalf("read: %v %s", err, b)
	}
	return s
}
func (c *club) say(conn *websocket.Conn, m string) {
	c.t.Helper()
	if err := conn.Write(c.t.Context(), websocket.MessageText, []byte(m)); err != nil {
		c.t.Fatal(err)
	}
}

// ends reads until the server closes the connection.
func (c *club) ends(conn *websocket.Conn) websocket.StatusCode {
	c.t.Helper()
	ctx, cancel := context.WithTimeout(c.t.Context(), 5*time.Second)
	defer cancel()
	for {
		if _, _, err := conn.Read(ctx); err != nil {
			if ctx.Err() != nil {
				c.t.Fatal("still open")
			}
			return websocket.CloseStatus(err)
		}
	}
}

func online(s sent) (names string) {
	for _, m := range s.Members {
		if m.Online {
			names += m.ID + " "
		}
	}
	return strings.TrimSpace(names)
}

func TestHub(t *testing.T) {
	c := newClub(t, "alice", "bob")
	if _, status := c.dial(""); status != http.StatusUnauthorized {
		t.Fatalf("without a session: %d", status)
	}
	if _, status := c.dial("carol"); status != http.StatusNotFound {
		t.Fatalf("without a party: %d", status)
	}
	a := c.enter("alice")
	if s := c.next(a); s.Type != "party" || s.Code != "p1" || s.Me != "ALICE" || len(s.Members) != 2 || online(s) != "ALICE" || s.Boss != (Boss{Level: 2, HP: 1000, MaxHP: 1000}) {
		t.Fatalf("first member online: %+v", s)
	}
	b := c.enter("bob")
	c.next(a)
	if s := c.next(b); s.Me != "BOB" || online(s) != "ALICE BOB" {
		t.Fatalf("second member online: %+v", s)
	}

	c.say(a, `{"type":"focus","active":true,"target":"INT","elapsed":600}`)
	for _, conn := range []*websocket.Conn{a, b} {
		s := c.next(conn)
		who, other := s.Members[0], s.Members[1]
		if who.Since == nil || who.Target != "INT" || other.Since != nil || s.Now.Sub(*who.Since).Round(time.Minute) != 10*time.Minute {
			t.Fatalf("a session that has run for ten minutes: %+v", s)
		}
	}
	c.say(a, `{"type":"focus","active":false}`)
	c.next(a)
	if s := c.next(b); s.Members[0].Since != nil || s.Members[0].Target != "" {
		t.Fatalf("after the session: %+v", s)
	}

	c.say(b, `{"type":"cheer","to":"ALICE"}`)
	c.say(b, `{"type":"cheer","to":"ALICE"}`) // too soon
	if s := c.next(a); s.Type != "cheer" || s.From != "BOB" || s.Name != "name of bob" {
		t.Fatalf("cheer: %+v", s)
	}

	c.mu.Lock()
	c.hp = 600
	c.mu.Unlock()
	c.Publish(t.Context(), "p1")
	for _, conn := range []*websocket.Conn{a, b} {
		if s := c.next(conn); s.Boss.HP != 600 || s.Members[0].Damage != 400 {
			t.Fatalf("the cheer reached someone else or came twice, or the boss is wrong: %+v", s)
		}
	}

	c.say(b, `{"type":"damage","to":"x"}`) // clients cannot hit the boss
	if code := c.ends(b); code != websocket.StatusUnsupportedData {
		t.Fatalf("invalid message: want close 1003, got %d", code)
	}
	if s := c.next(a); online(s) != "ALICE" {
		t.Fatalf("after one left: %+v", s)
	}
}

func TestHubCutsOffWhoeverLeft(t *testing.T) {
	c := newClub(t, "alice", "bob")
	c.Beat = 20 * time.Millisecond
	a := c.enter("alice")
	c.next(a)
	b := c.enter("bob")
	c.next(a)
	c.mu.Lock()
	c.in = []string{"alice"}
	c.mu.Unlock()
	c.Publish(t.Context(), "p1")
	if s := c.next(a); len(s.Members) != 1 || online(s) != "ALICE" {
		t.Fatalf("the others: %+v", s)
	}
	c.ends(b)

	c.mu.Lock()
	c.out["alice"] = true
	c.mu.Unlock()
	if code := c.ends(a); code != websocket.StatusPolicyViolation {
		t.Fatalf("signed out elsewhere: close %d", code)
	}
}

func TestHubRefusesOtherSitesAndFloods(t *testing.T) {
	c := newClub(t, "alice")
	for _, v := range []struct {
		origin, forwarded string
		want              int
	}{
		{"https://life.example", "", http.StatusForbidden},
		{"https://life.example", "life.example", http.StatusSwitchingProtocols},
		{"https://life.example:8443", "life.example:8443", http.StatusSwitchingProtocols},
		{"http://[::1]:3000", "[::1]:3000", http.StatusSwitchingProtocols},
		{"https://evil.example", "life.example", http.StatusForbidden},
		{"https://evil.example", "*", http.StatusForbidden},
	} {
		if _, status := c.dial("alice", "Origin", v.origin, "X-Forwarded-Host", v.forwarded); status != v.want {
			t.Errorf("origin %s behind %q: got %d, want %d", v.origin, v.forwarded, status, v.want)
		}
	}

	c = newClub(t, "alice")
	first := c.enter("alice")
	c.next(first) // The hub counts a device only after it has answered the upgrade, and then sends it the party.
	for range maxDevices - 1 {
		c.next(c.enter("alice"))
	}
	if code := c.ends(c.enter("alice")); code != websocket.StatusTryAgainLater {
		t.Errorf("one device too many: close %d", code)
	}
	for range maxMessages + 1 {
		c.say(first, `{"type":"cheer","to":"X"}`)
	}
	if code := c.ends(first); code != websocket.StatusUnsupportedData {
		t.Errorf("flood: close %d", code)
	}
}
