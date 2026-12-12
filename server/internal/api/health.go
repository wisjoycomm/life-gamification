package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"life-gamification/server/internal/health"
	"life-gamification/server/internal/store"
)

type healthSink struct {
	s      *store.Store
	dedupe bool
	saved  int
}

func (k *healthSink) SaveSignal(ctx context.Context, userID string, sig health.Signal) error {
	dedupeKey := ""
	if k.dedupe {
		dedupeKey = fmt.Sprintf("%s:%d:%s", sig.Source, sig.RecordedAt.UTC().UnixMilli(), sig.WorkoutType)
	}
	inserted, err := k.s.SaveHealthSignal(ctx, store.HealthSignal{
		ID:             uuid.NewString(),
		UserID:         userID,
		Source:         sig.Source,
		Steps:          sig.Steps,
		DistanceMeters: sig.DistanceMeters,
		ActiveMinutes:  sig.ActiveMinutes,
		SleepMinutes:   sig.SleepMinutes,
		WorkoutType:    sig.WorkoutType,
		RecordedAt:     sig.RecordedAt.UTC(),
		CreatedAt:      time.Now().UTC(),
		DedupeKey:      dedupeKey,
	})
	if err != nil {
		return err
	}
	if inserted {
		k.saved++
	}
	return nil
}

type webhookCred struct {
	Secret string `json:"secret"`
}

type stravaCred struct {
	Token      health.Token `json:"token"`
	LastSyncAt time.Time    `json:"lastSyncAt"`
}

func (a *server) webhookSecretFor(ctx context.Context, userID string) []byte {
	if userID == "" {
		return nil
	}
	raw, err := a.s.GetHealthCredential(ctx, userID, health.SourceShortcut)
	if err != nil {
		return nil
	}
	var c webhookCred
	if json.Unmarshal(raw, &c) != nil || c.Secret == "" {
		return nil
	}
	return []byte(c.Secret)
}

func (a *server) healthWebhook(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")

	pathUser := r.PathValue("userId")
	hdrUser := r.Header.Get("X-User-ID")
	if pathUser != "" {
		if hdrUser != "" && hdrUser != pathUser {
			http.Error(w, http.StatusText(http.StatusBadRequest), http.StatusBadRequest)
			return
		}
		if hdrUser == "" {
			r.Header.Set("X-User-ID", pathUser)
			hdrUser = pathUser
		}
	}

	rateKey := hdrUser
	if rateKey == "" {
		rateKey, _, _ = net.SplitHostPort(r.RemoteAddr)
	}
	if !a.limits.allow("health-webhook:"+rateKey, 60, time.Now()) {
		w.Header().Set("Retry-After", "60")
		http.Error(w, "rate limited", http.StatusTooManyRequests)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	health.Webhook(a.webhookSecretFor, &healthSink{s: a.s}, time.Now).ServeHTTP(w, r)
}

func (a *server) healthWebhookSecret(w http.ResponseWriter, r *http.Request, id string) error {
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return err
	}
	secret := hex.EncodeToString(raw[:])
	b, err := json.Marshal(webhookCred{Secret: secret})
	if err != nil {
		return err
	}
	if err := a.s.PutHealthCredential(r.Context(), id, health.SourceShortcut, b, time.Now().UTC()); err != nil {
		return err
	}
	reply(w, obj{"userId": id, "secret": secret})
	return nil
}

func (a *server) healthManual(w http.ResponseWriter, r *http.Request, id string) error {
	var in health.Signal
	if err := read(r, &in); err != nil {
		return err
	}
	if err := health.Manual(r.Context(), &healthSink{s: a.s}, id, in, time.Now().UTC()); err != nil {
		return err
	}
	in.Source = health.SourceManual
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(in)
	return nil
}

func (a *server) healthSignals(w http.ResponseWriter, r *http.Request, id string) error {
	limit := 50
	if rawLimit := r.URL.Query().Get("limit"); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed <= 0 {
			return bad
		}
		limit = parsed
	}
	rows, err := a.s.ListHealthSignals(r.Context(), id, limit)
	if err != nil {
		return err
	}
	out := make([]health.Signal, 0, len(rows))
	for _, row := range rows {
		out = append(out, health.Signal{
			Steps:          row.Steps,
			DistanceMeters: row.DistanceMeters,
			ActiveMinutes:  row.ActiveMinutes,
			SleepMinutes:   row.SleepMinutes,
			WorkoutType:    row.WorkoutType,
			RecordedAt:     row.RecordedAt,
			Source:         row.Source,
		})
	}
	reply(w, obj{"signals": out})
	return nil
}

func (a *server) stravaConnect(w http.ResponseWriter, r *http.Request, id string) error {
	if a.strava == nil {
		return unavailable
	}
	state := a.strava.State(id, time.Now().UTC())
	reply(w, obj{"url": a.strava.AuthURL(state)})
	return nil
}

func (a *server) stravaCallback(w http.ResponseWriter, r *http.Request, id string) error {
	if a.strava == nil {
		return unavailable
	}
	now := time.Now().UTC()
	code := r.URL.Query().Get("code")
	state := r.URL.Query().Get("state")
	uid, err := a.strava.VerifyState(state, now)
	if code == "" || err != nil || uid != id {
		return bad
	}
	tok, err := a.strava.Exchange(r.Context(), code)
	if err != nil {
		return bad
	}
	b, err := json.Marshal(stravaCred{Token: tok})
	if err != nil {
		return err
	}
	if err := a.s.PutHealthCredential(r.Context(), id, health.SourceStrava, b, now); err != nil {
		return err
	}
	reply(w, obj{"connected": true})
	return nil
}

func (a *server) stravaSync(w http.ResponseWriter, r *http.Request, id string) error {
	if a.strava == nil {
		return unavailable
	}
	raw, err := a.s.GetHealthCredential(r.Context(), id, health.SourceStrava)
	if err != nil {
		return err
	}
	var cred stravaCred
	if err := json.Unmarshal(raw, &cred); err != nil || cred.Token.AccessToken == "" {
		return errors.New("corrupt strava credential")
	}
	now := time.Now().UTC()
	after := cred.LastSyncAt
	if after.IsZero() {
		after = now.Add(-7 * 24 * time.Hour)
	}
	signals, err := a.strava.Activities(r.Context(), cred.Token.AccessToken, after, now)
	if err != nil {
		return err
	}
	sink := &healthSink{s: a.s, dedupe: true}
	for _, sig := range signals {
		if err := sink.SaveSignal(r.Context(), id, sig); err != nil {
			return err
		}
	}
	cred.LastSyncAt = now
	b, err := json.Marshal(cred)
	if err != nil {
		return err
	}
	if err := a.s.PutHealthCredential(r.Context(), id, health.SourceStrava, b, now); err != nil {
		return err
	}
	reply(w, obj{"imported": sink.saved})
	return nil
}
