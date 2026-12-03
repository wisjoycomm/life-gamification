// Package health normalizes Strava, iOS Shortcut webhook and manual input into HealthSignal.
package health

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	SourceStrava   = "strava"
	SourceShortcut = "ios-shortcut"
	SourceManual   = "manual"

	maxBody  = 64 << 10
	maxSkew  = 48 * time.Hour // recordedAt may not be older/newer than this
	maxSteps = 200000
)

var ErrInvalid = errors.New("invalid health signal")

// Signal is the unified health datum.
type Signal struct {
	Steps          int       `json:"steps"`
	DistanceMeters float64   `json:"distanceMeters"`
	ActiveMinutes  int       `json:"activeMinutes"`
	SleepMinutes   int       `json:"sleepMinutes"`
	WorkoutType    string    `json:"workoutType,omitempty"`
	RecordedAt     time.Time `json:"recordedAt"`
	Source         string    `json:"source"`
}

// Validate bounds-checks a signal; trust boundary for all sources.
func (s Signal) Validate(now time.Time) error {
	switch {
	case s.Steps < 0 || s.Steps > maxSteps,
		s.DistanceMeters < 0 || s.DistanceMeters > 500000,
		s.ActiveMinutes < 0 || s.ActiveMinutes > 1440,
		s.SleepMinutes < 0 || s.SleepMinutes > 1440,
		len(s.WorkoutType) > 40,
		s.RecordedAt.IsZero() || s.RecordedAt.After(now.Add(maxSkew)) || s.RecordedAt.Before(now.Add(-maxSkew*15)):
		return ErrInvalid
	}
	return nil
}

// Sink persists signals (wired to the store by the caller).
type Sink interface {
	SaveSignal(ctx context.Context, userID string, s Signal) error
}

func sign(secret []byte, msg string) string {
	m := hmac.New(sha256.New, secret)
	m.Write([]byte(msg))
	return hex.EncodeToString(m.Sum(nil))
}

func decode(r *http.Request, source string, now time.Time) (Signal, []byte, error) {
	b, err := io.ReadAll(io.LimitReader(r.Body, maxBody+1))
	if err != nil || len(b) > maxBody {
		return Signal{}, nil, ErrInvalid
	}
	var s Signal
	if err := json.Unmarshal(b, &s); err != nil {
		return Signal{}, nil, ErrInvalid
	}
	s.Source = source // never trust client-claimed source
	return s, b, s.Validate(now)
}

// Webhook serves the iOS Shortcut endpoint. Request: header X-User-ID, header
// X-Signature = hex(HMAC-SHA256(per-user secret, body)). secretFor returns nil for unknown users.
func Webhook(secretFor func(ctx context.Context, userID string) []byte, sink Sink, now func() time.Time) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", http.StatusMethodNotAllowed)
			return
		}
		uid := r.Header.Get("X-User-ID")
		secret := secretFor(r.Context(), uid)
		s, body, err := decode(r, SourceShortcut, now())
		sig, _ := hex.DecodeString(r.Header.Get("X-Signature"))
		if len(secret) == 0 || !hmac.Equal(sig, mustHex(sign(secret, string(body)))) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		if err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if err := sink.SaveSignal(r.Context(), uid, s); err != nil {
			http.Error(w, "server", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

func mustHex(s string) []byte { b, _ := hex.DecodeString(s); return b }

// Manual validates user-entered data. userID must come from the authenticated session.
func Manual(ctx context.Context, sink Sink, userID string, s Signal, now time.Time) error {
	s.Source = SourceManual
	if err := s.Validate(now); err != nil {
		return err
	}
	return sink.SaveSignal(ctx, userID, s)
}

// Strava holds server-side OAuth config; the client secret never leaves the server.
type Strava struct {
	ClientID, ClientSecret, RedirectURL string
	StateKey                            []byte       // HMAC key for OAuth state
	HTTP                                *http.Client // defaults to http.DefaultClient
	AuthBase, APIBase                   string       // default Strava hosts; overridable for tests
}

func (c Strava) auth() string { return orDef(c.AuthBase, "https://www.strava.com") }
func (c Strava) api() string  { return orDef(c.APIBase, "https://www.strava.com") }
func (c Strava) cli() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return http.DefaultClient
}
func orDef(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// State returns a signed, expiring state bound to userID (CSRF protection).
func (c Strava) State(userID string, now time.Time) string {
	p := userID + "|" + strconv.FormatInt(now.Add(10*time.Minute).Unix(), 10)
	return hex.EncodeToString([]byte(p)) + "." + sign(c.StateKey, p)
}

// VerifyState returns the userID if state is valid and unexpired.
func (c Strava) VerifyState(state string, now time.Time) (string, error) {
	h, sig, ok := strings.Cut(state, ".")
	pb, err := hex.DecodeString(h)
	if !ok || err != nil || !hmac.Equal([]byte(sig), []byte(sign(c.StateKey, string(pb)))) {
		return "", ErrInvalid
	}
	i := strings.LastIndexByte(string(pb), '|')
	exp, err := strconv.ParseInt(string(pb)[i+1:], 10, 64)
	if i < 0 || err != nil || now.Unix() > exp {
		return "", ErrInvalid
	}
	return string(pb)[:i], nil
}

func (c Strava) AuthURL(state string) string {
	q := url.Values{"client_id": {c.ClientID}, "redirect_uri": {c.RedirectURL}, "response_type": {"code"},
		"scope": {"activity:read"}, "state": {state}, "approval_prompt": {"auto"}}
	return c.auth() + "/oauth/authorize?" + q.Encode()
}

type Token struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresAt    int64  `json:"expires_at"`
}

// Exchange trades an auth code for tokens. Caller stores them server-side only.
func (c Strava) Exchange(ctx context.Context, code string) (Token, error) {
	form := url.Values{"client_id": {c.ClientID}, "client_secret": {c.ClientSecret}, "code": {code}, "grant_type": {"authorization_code"}}
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, c.api()+"/oauth/token", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var t Token
	if err := c.do(req, &t); err != nil {
		return t, err
	}
	if t.AccessToken == "" {
		return t, ErrInvalid
	}
	return t, nil
}

type activity struct {
	Type       string  `json:"sport_type"`
	Distance   float64 `json:"distance"`
	MovingTime int     `json:"moving_time"`
	StartDate  string  `json:"start_date"`
}

// Activities fetches activities after `after` and maps them to signals (invalid ones are dropped).
func (c Strava) Activities(ctx context.Context, access string, after, now time.Time) ([]Signal, error) {
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet,
		fmt.Sprintf("%s/api/v3/athlete/activities?per_page=50&after=%d", c.api(), after.Unix()), nil)
	req.Header.Set("Authorization", "Bearer "+access)
	var acts []activity
	if err := c.do(req, &acts); err != nil {
		return nil, err
	}
	var out []Signal
	for _, a := range acts {
		t, err := time.Parse(time.RFC3339, a.StartDate)
		if err != nil {
			continue
		}
		s := Signal{DistanceMeters: a.Distance, ActiveMinutes: a.MovingTime / 60, WorkoutType: a.Type, RecordedAt: t, Source: SourceStrava}
		if s.Validate(now) == nil {
			out = append(out, s)
		}
	}
	return out, nil
}

func (c Strava) do(req *http.Request, v any) error {
	res, err := c.cli().Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("strava: status %d", res.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(v)
}
