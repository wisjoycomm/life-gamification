package api

import (
	"encoding/json"
	"fmt"
	"life-gamification/server/internal/store"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAPI(t *testing.T) {
	s, e := store.Open(t.Context(), store.SQLite, ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	h, e := New(s, "https://life.example")
	if e != nil {
		t.Fatal(e)
	}
	var cookie *http.Cookie
	send := func(method, path, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://life.example/api/v1/"+path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, w.Code, status, w.Body.String())
		}
		return w
	}
	const credentials = `{"email":"Person@example.com","password":"a long passphrase"}`
	send("GET", "state", "", 401)
	cookie = send("POST", "auth/register", credentials, 200).Result().Cookies()[0]
	if !cookie.Secure || !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/" {
		t.Fatal("insecure cookie")
	}
	r := httptest.NewRequest("POST", "https://life.example/api/v1/auth/logout", nil)
	r.AddCookie(cookie)
	r.Header.Set("Origin", "https://other.example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal(w.Code)
	}
	if !strings.Contains(send("GET", "state", "", 200).Body.String(), `"premium":false`) {
		t.Fatal("a new account is not Free")
	}
	if e := s.SetPremium(t.Context(), "person@example.com", true); e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(send("GET", "state", "", 200).Body.String(), `"premium":true`) {
		t.Fatal("the state does not tell that the account has Premium")
	}
	event := fmt.Sprintf(`{"kind":"quest_complete","clientEventId":"04393f5a-f40d-4de4-8b2b-80d92ac6d02d","questId":"2026-12-24:END:end-walk:0","proofType":"health_sync","occurredAt":%q}`, time.Now().UTC().Format(time.RFC3339))
	send("POST", "actions", strings.Replace(event, "{", `{"xp":25,`, 1), 400)
	send("POST", "actions", "["+event+",{}]", 400)
	send("POST", "actions", event, 200)
	send("POST", "actions", event, 200)
	if !strings.Contains(send("GET", "reports?period=weekly", "", 200).Body.String(), `"questsCompleted":1`) {
		t.Fatal("duplicate award")
	}
	if !strings.Contains(send("POST", "actions", strings.Replace(event, "04393", "14393", 1), 200).Body.String(), `"reason":"already_claimed"`) {
		t.Fatal("the same quest paid out twice")
	}
	send("POST", "skills", `{"name":"Art","artifactUrls":["javascript:abc"]}`, 400)
	send("POST", "skills", `{"name":"Art","artifactUrls":["https://example.com/work"]}`, 200)
	box := `{"version":1,"scope":"cha_contacts","ivB64":"AAAAAAAAAAAAAAAA","ciphertextB64":"AAAAAAAAAAAAAAAAAAAAAA==","updatedAt":"2026-01-01T00:00:00Z"}`
	send("PUT", "vault/cha_contacts", strings.Replace(box, "{", `{"notes":"secret",`, 1), 400)
	send("PUT", "vault/cha_contacts", box, 204)
	send("GET", "vault/cha_contacts", "", 200)
	send("POST", "vault/webauthn/register/options", "{}", 200)
	send("POST", "vault/webauthn/unlock/finish", "{}", 401)
	if strings.Contains(send("GET", "state", "", 200).Body.String(), "challenge") {
		t.Fatal("private ceremony data leaked")
	}
	var timer struct{ SessionID string }
	if e = json.Unmarshal(send("POST", "focus/start", `{"durationMinutes":1}`, 200).Body.Bytes(), &timer); e != nil {
		t.Fatal(e)
	}
	sid := fmt.Sprintf(`{"sessionId":%q}`, timer.SessionID)
	send("POST", "focus/complete", sid, 409)
	send("POST", "focus/abandon", sid, 200)
	send("POST", "focus/complete", sid, 404)
	var run struct{ RunToken string }
	if e = json.Unmarshal(send("POST", "hub/runs/start", `{"gameId":"ink-dungeon"}`, 200).Body.Bytes(), &run); e != nil {
		t.Fatal(e)
	}
	result := fmt.Sprintf(`{"gameId":"ink-dungeon","outcome":"win","runToken":%q}`, run.RunToken)
	send("POST", "hub/runs/complete", result, 409)
	result = strings.Replace(result, "win", "abort", 1)
	send("POST", "hub/runs/complete", result, 200)
	send("POST", "hub/runs/complete", result, 404)
	send("POST", "auth/logout", "", 204)
	send("GET", "state", "", 401)
	send("POST", "auth/login", credentials, 200)
	cookie = send("POST", "auth/register", strings.Replace(credentials, "Person", "Other", 1), 200).Result().Cookies()[0]
	send("GET", "vault/cha_contacts", "", 404)
}
func TestSlidingWindow(t *testing.T) {
	l := windows{hits: map[string][]time.Time{}}
	now := time.Now()
	if !l.allow("a", 2, now) || !l.allow("a", 2, now.Add(59*time.Second)) || l.allow("a", 2, now.Add(59*time.Second)) || !l.allow("b", 2, now.Add(59*time.Second)) || !l.allow("a", 2, now.Add(time.Minute)) || l.allow("a", 2, now.Add(time.Minute)) {
		t.Fatal("incorrect sliding window")
	}
}
