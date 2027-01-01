package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	wa "github.com/go-webauthn/webauthn/webauthn"
	"github.com/google/uuid"
	"io"
	"life-gamification/server/internal/ai"
	"life-gamification/server/internal/auth"
	"life-gamification/server/internal/health"
	"life-gamification/server/internal/push"
	"life-gamification/server/internal/realtime"
	"life-gamification/server/internal/steam"
	"life-gamification/server/internal/store"
	"mime"
	"net/http"
	"net/mail"
	"net/netip"
	"strings"
	"time"
)

type server struct {
	s       *store.Store
	origin  string // the public address, when it is known
	limits  windows
	proxies []netip.Prefix
	rp      *wa.WebAuthn
	hub     *realtime.Hub
	strava  *health.Strava
	push    push.Sender
	steam   *steam.Client // nil without a key
	ai      *ai.Client    // nil without a key and a model
	aiCalls quota
}
type handler func(http.ResponseWriter, *http.Request, string) error

// Option configures optional dependencies on the API server.
type Option func(*server)

// WithStrava enables the server-side Strava OAuth & sync endpoints.
func WithStrava(cfg health.Strava) Option {
	return func(a *server) {
		if cfg.ClientID != "" && cfg.ClientSecret != "" && cfg.RedirectURL != "" && len(cfg.StateKey) > 0 {
			copyCfg := cfg
			a.strava = &copyCfg
		}
	}
}

var (
	bad          = errors.New("invalid request")
	unauthorized = errors.New("unauthorized")
	unavailable  = errors.New("service unavailable")
)

func New(s *store.Store, origin string, opts ...Option) (http.Handler, error) {
	rp, e := relyingParty(origin)
	if e != nil {
		return nil, e
	}
	sender, e := newSender(context.Background(), s)
	if e != nil {
		return nil, e
	}
	a := &server{
		s:      s,
		origin: origin,
		push:   sender,
		limits: windows{hits: map[string][]time.Time{}},
		rp:     rp,
	}
	a.hub = &realtime.Hub{
		Auth:    func(r *http.Request) (string, error) { return auth.User(s, r) },
		PartyOf: s.PartyOf,
		Load:    a.roster,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(a)
		}
	}
	m := http.NewServeMux()
	m.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		if s.Ping(r.Context()) != nil {
			http.Error(w, "unavailable", 503)
			return
		}
		reply(w, map[string]string{"status": "ok"})
	})
	for _, op := range []string{"register", "login", "logout"} {
		m.HandleFunc("POST /api/v1/auth/"+op, a.route("auth", 10, a.account))
	}
	for route, h := range map[string]handler{
		"GET /api/v1/state":                       a.state,
		"POST /api/v1/actions":                    a.actions,
		"GET /api/v1/skills":                      a.skills,
		"POST /api/v1/skills":                     a.skills,
		"PUT /api/v1/vault/{scope}":               a.vault,
		"GET /api/v1/vault/{scope}":               a.vault,
		"POST /api/v1/vault/webauthn/{op}/{step}": a.biometrics,
		"POST /api/v1/focus/{op}":                 a.session,
		"POST /api/v1/hub/runs/{op}":              a.session,
		"GET /api/v1/hub/raid":                    a.showRaid,
		"POST /api/v1/hub/raid/{op}":              a.raid,
		"GET /api/v1/party":                       a.showParty,
		"POST /api/v1/party/{op}":                 a.party,
		"GET /api/v1/cards":                       a.showCards,
		"POST /api/v1/cards/give":                 a.giveCard,
		"GET /api/v1/push":                        a.pushKey,
		"POST /api/v1/push/{op}":                  a.reminder,
		"GET /api/v1/steam":                       a.showSteam,
		"POST /api/v1/steam/{op}":                 a.changeSteam,
		"GET /api/v1/ai":                          a.showAI,
		"POST /api/v1/ai/{op}":                    a.askAI,
		"GET /api/v1/reports":                     a.report,
		"GET /api/v1/health/signals":              a.healthSignals,
		"POST /api/v1/health/manual":              a.healthManual,
		"POST /api/v1/health/webhook/secret":      a.healthWebhookSecret,
		"GET /api/v1/health/strava/connect":       a.stravaConnect,
		"GET /api/v1/health/strava/callback":      a.stravaCallback,
		"POST /api/v1/health/strava/sync":         a.stravaSync,
	} {
		group := strings.Split(route, "/")[3]
		m.HandleFunc(route, a.route(group, 60, h))
	}
	// WebSocket upgrades require raw http.ResponseWriter (http.Hijacker), mounted directly on m.
	m.HandleFunc("GET /ws/v1/party", func(w http.ResponseWriter, r *http.Request) {
		if !a.limits.allow("ws:"+a.clientIP(r), 30, time.Now()) {
			w.Header().Set("Retry-After", "60")
			http.Error(w, "rate limited", http.StatusTooManyRequests)
			return
		}
		a.hub.ServeHTTP(w, r)
	})
	m.HandleFunc("GET /api/v1/steam/callback", a.steamCallback)
	m.HandleFunc("POST /api/v1/health/webhook", a.healthWebhook)
	m.HandleFunc("POST /api/v1/health/webhook/{userId}", a.healthWebhook)
	return http.NewCrossOriginProtection().Handler(m), nil
}
func (a *server) route(group string, n int, h handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		id := ""
		var err error
		if group != "auth" {
			id, err = auth.User(a.s, r)
			if errors.Is(err, store.ErrNotFound) {
				err = unauthorized
			}
		}
		key := id
		if key == "" {
			key = a.clientIP(r)
		}
		if err == nil && !a.limits.allow(group+":"+key, n, time.Now()) {
			w.Header().Set("Retry-After", "60")
			http.Error(w, "rate limited", 429)
			return
		}
		if err == nil {
			r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
			err = h(w, r, id)
		}
		if err != nil {
			status := 500
			switch {
			case errors.Is(err, bad), errors.Is(err, health.ErrInvalid):
				status = 400
			case errors.Is(err, unauthorized):
				status = 401
			case errors.Is(err, store.ErrNotFound):
				status = 404
			case errors.Is(err, store.ErrConflict), errors.Is(err, store.ErrDuplicate):
				status = 409
			case errors.Is(err, unavailable):
				status = 503
			}
			http.Error(w, http.StatusText(status), status)
		}
	}
}
func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
func body(r *http.Request) ([]byte, error) {
	t, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if t != "application/json" {
		return nil, bad
	}
	b, e := io.ReadAll(r.Body)
	if e != nil {
		return nil, bad
	}
	return bytes.TrimSpace(b), nil
}
func decode(b []byte, v any) error {
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	if len(b) == 0 || bytes.Equal(b, []byte("null")) || d.Decode(v) != nil || d.Decode(new(any)) != io.EOF {
		return bad
	}
	return nil
}
func read(r *http.Request, v any) error {
	b, e := body(r)
	if e != nil {
		return e
	}
	return decode(b, v)
}
func (a *server) account(w http.ResponseWriter, r *http.Request, _ string) error {
	ctx := r.Context()
	if strings.HasSuffix(r.URL.Path, "/logout") {
		if e := auth.Logout(a.s, w, r); e != nil {
			return e
		}
		w.WriteHeader(204)
		return nil
	}
	var in struct{ Email, Password string }
	if e := read(r, &in); e != nil {
		return e
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	addr, e := mail.ParseAddress(email)
	if e != nil || addr.Address != email || len(email) > 254 || len(in.Password) < 1 || len(in.Password) > 1024 {
		return bad
	}
	if !a.limits.allow("account:"+email, 10, time.Now()) {
		w.Header().Set("Retry-After", "60")
		http.Error(w, "rate limited", 429)
		return nil
	}
	var id string
	if strings.HasSuffix(r.URL.Path, "/register") {
		if len(in.Password) < 12 {
			return bad
		}
		id = uuid.NewString()
		if e = a.s.CreateUser(ctx, store.User{ID: id, Email: email, PasswordHash: auth.Hash(in.Password), CreatedAt: time.Now()}); e != nil {
			return e
		}
	} else {
		u, e := a.s.UserByEmail(ctx, email)
		if errors.Is(e, store.ErrNotFound) {
			auth.Matches("pbkdf2-sha256:600000:"+strings.Repeat("00", 16)+":"+strings.Repeat("00", 32), in.Password)
			return unauthorized
		}
		if e != nil {
			return e
		}
		if !auth.Matches(u.PasswordHash, in.Password) {
			return unauthorized
		}
		id = u.ID
	}
	if e = auth.Issue(ctx, a.s, w, id); e != nil {
		return e
	}
	reply(w, map[string]string{"id": id})
	return nil
}
