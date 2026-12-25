package api

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"life-gamification/server/internal/health"
	"life-gamification/server/internal/store"
)

func signHMAC(secret, msg string) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(msg))
	return hex.EncodeToString(m.Sum(nil))
}

func TestPartyWebSocketAndHubRun(t *testing.T) {
	s, err := store.Open(t.Context(), store.SQLite, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	h, err := New(s, "https://life.example")
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(h)
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws/v1/party"
	if _, resp, err := websocket.Dial(ctx, wsURL, nil); err == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated ws: want 401, got %v %+v", err, resp)
	}

	register := func(email string) *http.Cookie {
		req, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/v1/auth/register",
			strings.NewReader(fmt.Sprintf(`{"email":%q,"password":"a long passphrase"}`, email)))
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK || len(resp.Cookies()) == 0 {
			t.Fatalf("register %s: status %d", email, resp.StatusCode)
		}
		return resp.Cookies()[0]
	}

	c1 := register("alice@example.com")
	c2 := register("bob@example.com")
	enter := func(c *http.Cookie, op, body string) (party struct{ Code string }) {
		req, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/v1/party/"+op, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(c)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if err := json.NewDecoder(resp.Body).Decode(&party); err != nil || party.Code == "" {
			t.Fatalf("party %s: %d %v", op, resp.StatusCode, err)
		}
		return
	}
	squad := enter(c1, "create", `{"name":"Alice"}`).Code
	enter(c2, "join", fmt.Sprintf(`{"code":%q,"name":"Bob"}`, squad))

	dial := func(c *http.Cookie) *websocket.Conn {
		conn, _, err := websocket.Dial(ctx, wsURL, &websocket.DialOptions{
			HTTPHeader: http.Header{"Cookie": {c.Name + "=" + c.Value}},
		})
		if err != nil {
			t.Fatal(err)
		}
		return conn
	}
	type msg struct {
		Type    string
		Members []struct {
			Name   string
			Online bool
			Since  *time.Time
		}
	}
	readMsg := func(conn *websocket.Conn) msg {
		_, b, err := conn.Read(ctx)
		if err != nil {
			t.Fatal(err)
		}
		var m msg
		if err := json.Unmarshal(b, &m); err != nil {
			t.Fatal(err)
		}
		return m
	}

	ws1 := dial(c1)
	defer ws1.Close(websocket.StatusNormalClosure, "")
	if m := readMsg(ws1); m.Type != "party" || len(m.Members) != 2 || !m.Members[0].Online || m.Members[1].Online {
		t.Fatalf("join1: %+v", m)
	}

	ws2 := dial(c2)
	defer ws2.Close(websocket.StatusNormalClosure, "")
	readMsg(ws1)
	if m := readMsg(ws2); len(m.Members) != 2 || !m.Members[0].Online || !m.Members[1].Online {
		t.Fatalf("join2: %+v", m)
	}

	if err := ws1.Write(ctx, websocket.MessageText, []byte(`{"type":"focus","active":true,"target":"PROF","elapsed":0}`)); err != nil {
		t.Fatal(err)
	}
	for _, conn := range []*websocket.Conn{ws1, ws2} {
		m := readMsg(conn)
		focusingCount := 0
		for _, mem := range m.Members {
			if mem.Since != nil && mem.Name == "Alice" {
				focusingCount++
			}
		}
		if focusingCount != 1 {
			t.Fatalf("focus broadcast: %+v", m)
		}
	}

	// Start a hub run for alice and backdate its start time, so that complete succeeds.
	startReq, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/v1/hub/runs/start", strings.NewReader(`{"gameId":"ink-dungeon"}`))
	startReq.Header.Set("Content-Type", "application/json")
	startReq.AddCookie(c1)
	startResp, err := http.DefaultClient.Do(startReq)
	if err != nil {
		t.Fatal(err)
	}
	var startBody struct {
		RunToken string `json:"runToken"`
	}
	if err := json.NewDecoder(startResp.Body).Decode(&startBody); err != nil {
		t.Fatal(err)
	}
	startResp.Body.Close()
	if startResp.StatusCode != http.StatusOK || startBody.RunToken == "" {
		t.Fatalf("run start failed: %d", startResp.StatusCode)
	}

	stateReq, _ := http.NewRequest(http.MethodGet, srv.URL+"/api/v1/state", nil)
	stateReq.AddCookie(c1)
	stateResp, err := http.DefaultClient.Do(stateReq)
	if err != nil {
		t.Fatal(err)
	}
	var st struct {
		Profile struct {
			ID string `json:"id"`
		} `json:"profile"`
	}
	if err := json.NewDecoder(stateResp.Body).Decode(&st); err != nil {
		t.Fatal(err)
	}
	stateResp.Body.Close()

	row, err := s.GetProfile(ctx, st.Profile.ID)
	if err != nil {
		t.Fatal(err)
	}
	var pl player
	if err := json.Unmarshal(row.Data, &pl); err != nil {
		t.Fatal(err)
	}
	pl.Run.Started = time.Now().UTC().Add(-2 * time.Minute)
	pl.Revision = int(row.Revision) + 1
	patched, _ := json.Marshal(pl)
	if _, err := s.SaveProfile(ctx, st.Profile.ID, row.Revision, patched, nil, time.Now().UTC()); err != nil {
		t.Fatal(err)
	}

	complete := func(more string) int {
		req, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/v1/hub/runs/complete",
			strings.NewReader(fmt.Sprintf(`{"runToken":%q,"gameId":"ink-dungeon","outcome":"win","score":8,"durationMs":65000%s}`, startBody.RunToken, more)))
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(c1)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		return resp.StatusCode
	}
	if code := complete(`,"bossDamageDealt":9999`); code != http.StatusBadRequest {
		t.Fatalf("a device cannot say how hard it hit the raid boss: %d", code)
	}
	if code := complete(""); code != http.StatusOK {
		t.Fatalf("run complete failed: %d", code)
	}
	row, err = s.GetProfile(ctx, st.Profile.ID)
	if err != nil {
		t.Fatal(err)
	}
	pl = player{}
	if err := json.Unmarshal(row.Data, &pl); err != nil || pl.Shards != 1 || pl.Run != nil {
		t.Fatalf("after a won run: %d Shards, %+v, %v", pl.Shards, pl.Run, err)
	}
}

func TestHealthManualAndWebhook(t *testing.T) {
	s, err := store.Open(t.Context(), store.SQLite, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	h, err := New(s, "https://life.example")
	if err != nil {
		t.Fatal(err)
	}

	send := func(cookie *http.Cookie, method, path, body string, headers map[string]string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://life.example"+path, strings.NewReader(body))
		if body != "" {
			r.Header.Set("Content-Type", "application/json")
		}
		if cookie != nil {
			r.AddCookie(cookie)
		}
		for k, v := range headers {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, w.Code, want, w.Body.String())
		}
		return w
	}

	send(nil, "GET", "/api/v1/health/signals", "", nil, 401)
	send(nil, "POST", "/api/v1/health/manual", `{"steps":100}`, nil, 401)

	c1 := send(nil, "POST", "/api/v1/auth/register", `{"email":"u1@example.com","password":"a long passphrase"}`, nil, 200).Result().Cookies()[0]
	c2 := send(nil, "POST", "/api/v1/auth/register", `{"email":"u2@example.com","password":"a long passphrase"}`, nil, 200).Result().Cookies()[0]

	nowISO := time.Now().UTC().Format(time.RFC3339)
	send(c1, "POST", "/api/v1/health/manual", fmt.Sprintf(`{"steps":-1,"recordedAt":%q}`, nowISO), nil, 400)
	manualResp := send(c1, "POST", "/api/v1/health/manual",
		fmt.Sprintf(`{"steps":8500,"sleepMinutes":440,"source":"strava","recordedAt":%q}`, nowISO), nil, 201)
	if !strings.Contains(manualResp.Body.String(), `"source":"manual"`) {
		t.Fatalf("expected forced manual source, got %s", manualResp.Body.String())
	}

	var sec struct {
		UserID string `json:"userId"`
		Secret string `json:"secret"`
	}
	secResp := send(c1, "POST", "/api/v1/health/webhook/secret", "", nil, 200)
	if err := json.Unmarshal(secResp.Body.Bytes(), &sec); err != nil || sec.UserID == "" || len(sec.Secret) != 64 {
		t.Fatalf("unexpected secret payload: %s %v", secResp.Body.String(), err)
	}
	if strings.Contains(send(c1, "GET", "/api/v1/state", "", nil, 200).Body.String(), sec.Secret) {
		t.Fatal("webhook secret leaked in state")
	}

	hookBody := fmt.Sprintf(`{"steps":12000,"activeMinutes":45,"recordedAt":%q,"source":"manual"}`, nowISO)
	send(nil, "POST", "/api/v1/health/webhook/"+sec.UserID, hookBody, map[string]string{
		"X-Signature": signHMAC("wrong", hookBody),
	}, 401)
	send(nil, "POST", "/api/v1/health/webhook/"+sec.UserID, hookBody, map[string]string{
		"X-User-ID":   "other-user",
		"X-Signature": signHMAC(sec.Secret, hookBody),
	}, 400)
	badHookBody := fmt.Sprintf(`{"steps":9999999,"recordedAt":%q}`, nowISO)
	send(nil, "POST", "/api/v1/health/webhook/"+sec.UserID, badHookBody, map[string]string{
		"X-Signature": signHMAC(sec.Secret, badHookBody),
	}, 400)
	send(nil, "POST", "/api/v1/health/webhook/"+sec.UserID, hookBody, map[string]string{
		"X-Signature": signHMAC(sec.Secret, hookBody),
	}, 204)
	send(nil, "POST", "/api/v1/health/webhook", hookBody, map[string]string{
		"X-User-ID":   sec.UserID,
		"X-Signature": signHMAC(sec.Secret, hookBody),
	}, 204)

	var list struct {
		Signals []health.Signal `json:"signals"`
	}
	sigResp := send(c1, "GET", "/api/v1/health/signals", "", nil, 200)
	if err := json.Unmarshal(sigResp.Body.Bytes(), &list); err != nil || len(list.Signals) != 3 {
		t.Fatalf("expected 3 signals for u1, got %s %v", sigResp.Body.String(), err)
	}
	sigResp2 := send(c2, "GET", "/api/v1/health/signals", "", nil, 200)
	if !strings.Contains(sigResp2.Body.String(), `"signals":[]`) {
		t.Fatalf("expected empty signals for u2, got %s", sigResp2.Body.String())
	}
}

func TestHealthStravaFlow(t *testing.T) {
	s, err := store.Open(t.Context(), store.SQLite, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	// Without Strava configured, Strava routes return 503.
	hNoStrava, err := New(s, "https://life.example")
	if err != nil {
		t.Fatal(err)
	}
	regReq := httptest.NewRequest("POST", "https://life.example/api/v1/auth/register",
		strings.NewReader(`{"email":"strava@example.com","password":"a long passphrase"}`))
	regReq.Header.Set("Content-Type", "application/json")
	regW := httptest.NewRecorder()
	hNoStrava.ServeHTTP(regW, regReq)
	c1 := regW.Result().Cookies()[0]

	unavailReq := httptest.NewRequest("GET", "https://life.example/api/v1/health/strava/connect", nil)
	unavailReq.AddCookie(c1)
	unavailW := httptest.NewRecorder()
	hNoStrava.ServeHTTP(unavailW, unavailReq)
	if unavailW.Code != 503 {
		t.Fatalf("expected 503 without Strava config, got %d", unavailW.Code)
	}

	recentDate := time.Now().UTC().Add(-2 * time.Hour).Format(time.RFC3339)
	stravaMock := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth/token":
			w.Write([]byte(`{"access_token":"strava-access-secret","refresh_token":"strava-refresh-secret","expires_at":9999999999}`))
		case "/api/v3/athlete/activities":
			if r.Header.Get("Authorization") != "Bearer strava-access-secret" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			w.Write([]byte(fmt.Sprintf(`[{"sport_type":"Run","distance":5200,"moving_time":1800,"start_date":%q},{"sport_type":"Run","distance":-50,"moving_time":10,"start_date":%q}]`, recentDate, recentDate)))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer stravaMock.Close()

	h, err := New(s, "https://life.example", WithStrava(health.Strava{
		ClientID:     "client-1",
		ClientSecret: "client-secret",
		RedirectURL:  "https://life.example/api/v1/health/strava/callback",
		StateKey:     []byte("state-hmac-key"),
		APIBase:      stravaMock.URL,
		AuthBase:     stravaMock.URL,
	}))
	if err != nil {
		t.Fatal(err)
	}

	send := func(cookie *http.Cookie, method, path string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://life.example"+path, nil)
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, w.Code, want, w.Body.String())
		}
		return w
	}

	c2 := func() *http.Cookie {
		r := httptest.NewRequest("POST", "https://life.example/api/v1/auth/register",
			strings.NewReader(`{"email":"other@example.com","password":"a long passphrase"}`))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Result().Cookies()[0]
	}()

	connW := send(c1, "GET", "/api/v1/health/strava/connect", 200)
	var conn struct {
		URL string `json:"url"`
	}
	if err := json.Unmarshal(connW.Body.Bytes(), &conn); err != nil {
		t.Fatal(err)
	}
	parsed, err := url.Parse(conn.URL)
	if err != nil {
		t.Fatal(err)
	}
	state := parsed.Query().Get("state")
	if state == "" {
		t.Fatalf("missing state in %s", conn.URL)
	}

	send(c1, "GET", "/api/v1/health/strava/callback?code=ok&state=tampered", 400)
	send(c2, "GET", "/api/v1/health/strava/callback?code=ok&state="+url.QueryEscape(state), 400)
	cbW := send(c1, "GET", "/api/v1/health/strava/callback?code=ok&state="+url.QueryEscape(state), 200)
	if strings.Contains(cbW.Body.String(), "strava-access-secret") || strings.Contains(cbW.Body.String(), "strava-refresh-secret") {
		t.Fatal("strava tokens leaked in callback response")
	}

	sync1 := send(c1, "POST", "/api/v1/health/strava/sync", 200)
	if !strings.Contains(sync1.Body.String(), `"imported":1`) {
		t.Fatalf("expected 1 imported strava activity, got %s", sync1.Body.String())
	}
	sync2 := send(c1, "POST", "/api/v1/health/strava/sync", 200)
	if !strings.Contains(sync2.Body.String(), `"imported":0`) {
		t.Fatalf("expected deduplicated 0 on second sync, got %s", sync2.Body.String())
	}
	sigW := send(c1, "GET", "/api/v1/health/signals", 200)
	if !strings.Contains(sigW.Body.String(), `"source":"strava"`) {
		t.Fatalf("expected strava signal in list, got %s", sigW.Body.String())
	}
}
