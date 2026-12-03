package health

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var now = time.Date(2026, 12, 3, 12, 0, 0, 0, time.UTC)

type mem struct{ got []Signal }

func (m *mem) SaveSignal(_ context.Context, _ string, s Signal) error {
	m.got = append(m.got, s)
	return nil
}

func post(h http.Handler, body, sig string) int {
	r := httptest.NewRequest("POST", "/", strings.NewReader(body))
	r.Header.Set("X-User-ID", "u1")
	r.Header.Set("X-Signature", sig)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w.Code
}

func TestWebhook(t *testing.T) {
	m := &mem{}
	sec := []byte("s3cret")
	h := Webhook(func(_ context.Context, id string) []byte {
		if id == "u1" {
			return sec
		}
		return nil
	}, m, func() time.Time { return now })
	body := `{"steps":9000,"sleepMinutes":420,"recordedAt":"2026-12-03T06:00:00Z","source":"evil"}`
	if c := post(h, body, sign(sec, body)); c != 204 || len(m.got) != 1 || m.got[0].Source != SourceShortcut {
		t.Fatalf("valid: code %d got %+v", c, m.got)
	}
	if c := post(h, body, sign([]byte("x"), body)); c != 401 {
		t.Fatalf("bad sig: %d", c)
	}
	bad := `{"steps":-5,"recordedAt":"2026-12-03T06:00:00Z"}`
	if c := post(h, bad, sign(sec, bad)); c != 400 {
		t.Fatalf("invalid data: %d", c)
	}
	if len(m.got) != 1 {
		t.Fatal("rejected signal saved")
	}
}

func TestManual(t *testing.T) {
	m := &mem{}
	if err := Manual(context.Background(), m, "u1", Signal{Steps: 100, RecordedAt: now, Source: "x"}, now); err != nil || m.got[0].Source != SourceManual {
		t.Fatal(err, m.got)
	}
	if Manual(context.Background(), m, "u1", Signal{ActiveMinutes: 5000, RecordedAt: now}, now) == nil {
		t.Fatal("expected invalid")
	}
}

func TestStravaStateAndActivities(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth/token":
			w.Write([]byte(`{"access_token":"a","refresh_token":"r","expires_at":1}`))
		case "/api/v3/athlete/activities":
			if r.Header.Get("Authorization") != "Bearer a" {
				w.WriteHeader(401)
				return
			}
			w.Write([]byte(`[{"sport_type":"Run","distance":5000,"moving_time":1800,"start_date":"2026-12-02T06:00:00Z"},{"sport_type":"Run","distance":-1,"moving_time":1,"start_date":"2026-12-02T06:00:00Z"}]`))
		}
	}))
	defer srv.Close()
	c := Strava{ClientID: "id", ClientSecret: "sec", RedirectURL: "https://x/cb", StateKey: []byte("k"), APIBase: srv.URL}
	st := c.State("u1", now)
	if id, err := c.VerifyState(st, now); err != nil || id != "u1" {
		t.Fatal(id, err)
	}
	if _, err := c.VerifyState(st, now.Add(11*time.Minute)); err == nil {
		t.Fatal("expired state accepted")
	}
	if _, err := c.VerifyState(st+"0", now); err == nil {
		t.Fatal("tampered state accepted")
	}
	if !strings.Contains(c.AuthURL(st), "scope=activity%3Aread") {
		t.Fatal(c.AuthURL(st))
	}
	tok, err := c.Exchange(context.Background(), "code")
	if err != nil || tok.AccessToken != "a" {
		t.Fatal(tok, err)
	}
	got, err := c.Activities(context.Background(), tok.AccessToken, now.Add(-72*time.Hour), now)
	if err != nil || len(got) != 1 || got[0].ActiveMinutes != 30 || got[0].Source != SourceStrava {
		t.Fatal(got, err)
	}
}
