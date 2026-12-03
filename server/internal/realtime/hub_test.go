package realtime

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

type state struct {
	Type, From, To string
	Members        []member
	Boss           struct {
		HP       int
		Defeated bool
	}
}

func TestHub(t *testing.T) {
	h := &Hub{Auth: func(r *http.Request) (string, error) {
		if u := r.Header.Get("X-User"); u != "" {
			return u, nil
		}
		return "", errors.New("no session")
	}}
	srv := httptest.NewServer(h)
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http") + "?party=p1"
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if _, resp, err := websocket.Dial(ctx, url, nil); err == nil || resp.StatusCode != 401 {
		t.Fatalf("unauthenticated upgrade: want 401, got %v", err)
	}
	dial := func(user string) *websocket.Conn {
		c, _, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: http.Header{"X-User": {user}}})
		if err != nil {
			t.Fatal(err)
		}
		return c
	}
	next := func(c *websocket.Conn) state {
		var s state
		_, b, err := c.Read(ctx)
		if err != nil || json.Unmarshal(b, &s) != nil {
			t.Fatalf("read: %v %s", err, b)
		}
		return s
	}
	send := func(c *websocket.Conn, m string) {
		if err := c.Write(ctx, websocket.MessageText, []byte(m)); err != nil {
			t.Fatal(err)
		}
	}

	a := dial("alice")
	if s := next(a); len(s.Members) != 1 || s.Boss.HP != DefaultBossHP {
		t.Fatalf("join state: %+v", s)
	}
	b := dial("bob")
	next(a)
	if s := next(b); len(s.Members) != 2 {
		t.Fatalf("two members: %+v", s)
	}

	send(a, `{"type":"focus","active":true}`)
	for _, c := range []*websocket.Conn{a, b} {
		if s := next(c); !s.Members[0].Focusing || s.Members[0].UserID != "alice" || s.Members[1].Focusing {
			t.Fatalf("focus presence: %+v", s)
		}
	}

	send(b, `{"type":"cheer","to":"alice"}`)
	if s := next(a); s.Type != "cheer" || s.From != "bob" || s.To != "alice" {
		t.Fatalf("cheer: %+v", s)
	}
	next(b)

	h.Damage("p1", 400)
	h.Damage("p1", 5000)
	next(b)
	if s := next(b); s.Boss.HP != 0 || !s.Boss.Defeated {
		t.Fatalf("boss: %+v", s)
	}
	next(a)
	next(a)

	send(b, `{"type":"damage","to":"x"}`) // clients cannot hit the boss
	if _, _, err := b.Read(ctx); websocket.CloseStatus(err) != websocket.StatusUnsupportedData {
		t.Fatalf("invalid message: want close 1003, got %v", err)
	}
	if s := next(a); len(s.Members) != 1 {
		t.Fatalf("leave: %+v", s)
	}
	a.Close(websocket.StatusNormalClosure, "")
}
