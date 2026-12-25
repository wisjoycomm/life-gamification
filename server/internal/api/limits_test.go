package api

import (
	"net/http/httptest"
	"strings"
	"testing"

	"life-gamification/server/internal/store"
)

func TestClientIP(t *testing.T) {
	for _, c := range []struct{ name, trusted, peer, forwarded, want string }{
		{"no proxy", "", "203.0.113.9:1000", "", "203.0.113.9"},
		{"header from a stranger", "", "203.0.113.9:1000", "1.2.3.4", "203.0.113.9"},
		{"header from an address outside the list", "10.0.0.0/8", "203.0.113.9:1000", "1.2.3.4", "203.0.113.9"},
		{"one trusted proxy", "127.0.0.1", "127.0.0.1:1000", "203.0.113.9", "203.0.113.9"},
		{"two trusted proxies", "127.0.0.1, 10.0.0.0/8", "127.0.0.1:1000", "203.0.113.9, 10.1.2.3", "203.0.113.9"},
		{"forged entry in front of the real one", "127.0.0.1", "127.0.0.1:1000", "1.2.3.4, 203.0.113.9", "203.0.113.9"},
		{"proxy that sends no header", "127.0.0.1", "127.0.0.1:1000", "", "127.0.0.1"},
		{"unreadable header", "127.0.0.1", "127.0.0.1:1000", "unknown", "127.0.0.1"},
		{"IPv6", "::1", "[::1]:1000", "2001:db8::5", "2001:db8::5"},
		{"IPv4 written as IPv6", "127.0.0.1", "[::ffff:127.0.0.1]:1000", "::ffff:203.0.113.9", "203.0.113.9"},
	} {
		proxies, e := ParseProxies(c.trusted)
		if e != nil {
			t.Fatal(e)
		}
		r := httptest.NewRequest("GET", "https://life.example/", nil)
		r.RemoteAddr = c.peer
		if c.forwarded != "" {
			r.Header.Set("X-Forwarded-For", c.forwarded)
		}
		if got := (&server{proxies: proxies}).clientIP(r); got != c.want {
			t.Errorf("%s: got %s, want %s", c.name, got, c.want)
		}
	}
	for _, list := range []string{"proxy.local", "10.0.0.0/40", "10.0.0.1;10.0.0.2"} {
		if _, e := ParseProxies(list); e == nil {
			t.Errorf("%q must be refused at start", list)
		}
	}
}

func TestSignInLimitBehindProxy(t *testing.T) {
	s, e := store.Open(t.Context(), store.SQLite, ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	proxies, _ := ParseProxies("127.0.0.1")
	h, e := New(s, "https://life.example", WithTrustedProxies(proxies))
	if e != nil {
		t.Fatal(e)
	}
	attempt := func(ip string) int {
		r := httptest.NewRequest("POST", "https://life.example/api/v1/auth/login", strings.NewReader("{}"))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Forwarded-For", ip)
		r.RemoteAddr = "127.0.0.1:1000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	for range 10 {
		if got := attempt("203.0.113.9"); got != 400 {
			t.Fatalf("got %d before the limit", got)
		}
	}
	if got := attempt("203.0.113.9"); got != 429 {
		t.Fatalf("got %d, want 429 after ten attempts", got)
	}
	if got := attempt("203.0.113.10"); got != 400 {
		t.Fatalf("one player locked out another: got %d", got)
	}
}
