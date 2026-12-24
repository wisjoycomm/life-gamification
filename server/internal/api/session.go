package api

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"github.com/google/uuid"
	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/store"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var partyIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

func (a *server) session(w http.ResponseWriter, r *http.Request, id string) error {
	ctx := r.Context()
	p, e := a.load(ctx, id)
	if e != nil {
		return e
	}
	rev := p.Revision
	now := time.Now().UTC()
	day := now.Format(time.DateOnly)
	tot := p.History[day]
	result := obj{}
	hub := strings.HasPrefix(r.URL.Path, "/api/v1/hub/")
	op := r.PathValue("op")
	switch {
	case !hub && op == "start":
		var in struct{ DurationMinutes int }
		if e = read(r, &in); e != nil || in.DurationMinutes < 1 || in.DurationMinutes > 180 {
			return bad
		}
		if p.Focus != nil && now.Sub(p.Focus.Started) < 24*time.Hour {
			return store.ErrConflict
		}
		p.Focus = &timer{uuid.NewString(), now, in.DurationMinutes}
		result = obj{"sessionId": p.Focus.ID, "startedAt": now, "durationMinutes": in.DurationMinutes}
	case !hub && (op == "complete" || op == "abandon"):
		var in struct{ SessionID string }
		if e = read(r, &in); e != nil {
			return e
		}
		if p.Focus == nil || p.Focus.ID != in.SessionID {
			return store.ErrNotFound
		}
		if op == "complete" {
			age := now.Sub(p.Focus.Started)
			if age < time.Duration(p.Focus.Minutes)*time.Minute || age >= 24*time.Hour {
				return store.ErrConflict
			}
			tot.FocusMinutes += p.Focus.Minutes
			if p.Claimed["focus"] != day {
				if e = award(&p, engine.Intent{ClientEventID: in.SessionID, Kind: "quest_complete", QuestID: "focus", OccurredAt: now}, engine.Facts{StatKey: "INT", XP: 25, Micro: true}); e != nil {
					return e
				}
				p.Mana++
				p.Claimed["focus"] = day
			}
		}
		p.Focus = nil
	case hub && op == "start":
		var in struct{ GameID string }
		if e = read(r, &in); e != nil || in.GameID != "ink-dungeon" {
			return bad
		}
		if p.Run != nil && now.Sub(p.Run.Started) < 10*time.Minute {
			return store.ErrConflict
		}
		switch {
		case p.HubTickets > 0:
			p.HubTickets--
		case p.Mana > 0:
			p.Mana--
		default:
			return store.ErrConflict
		}
		var key [32]byte
		rand.Read(key[:])
		p.Run = &timer{hex.EncodeToString(key[:]), now, 0}
		fighter := engine.Settle(p.Profile, p.Days, now) // The hero is as rusty as the screens show.
		stats := map[string]float64{}
		for k, v := range fighter.Stats {
			stats[k] = v.Value
		}
		result = obj{"playerLevel": fighter.Level, "stats": stats, "combatStats": fighter.CombatStats(), "mana": p.Mana, "hubTickets": p.HubTickets, "shards": p.Shards, "themeId": "warm-paper", "runToken": runToken(p.Run, id)}
	case hub && op == "complete":
		var in struct {
			RunToken, GameID, Outcome, PartyID string
			Score, DurationMs, BossDamageDealt int
			StatChecksPassed                   []string
		}
		if e = read(r, &in); e != nil || in.GameID != "ink-dungeon" || (in.Outcome != "win" && in.Outcome != "loss" && in.Outcome != "abort") || in.DurationMs < 0 || in.Score < 0 || in.BossDamageDealt < 0 || (in.PartyID != "" && !partyIDPattern.MatchString(in.PartyID)) {
			return bad
		}
		if p.Run == nil || !hmac.Equal([]byte(in.RunToken), []byte(runToken(p.Run, id))) {
			return store.ErrNotFound
		}
		age := now.Sub(p.Run.Started)
		if age >= 10*time.Minute || int64(in.DurationMs) > age.Milliseconds()+1000 || (in.Outcome != "abort" && age < time.Minute) {
			return store.ErrConflict
		}
		if in.Outcome != "abort" {
			tot.Runs++
			if tot.Runs <= 3 {
				p.Shards++
			}
		}
		p.Run = nil
		p.History[day] = tot
		if e = a.save(ctx, &p, nil, rev, now); e != nil {
			return e
		}
		if in.Outcome != "abort" && in.PartyID != "" && in.BossDamageDealt > 0 && a.hub != nil {
			a.hub.Damage(ctx, in.PartyID, min(in.BossDamageDealt, 250))
		}
		result["revision"] = p.Revision
		reply(w, result)
		return nil
	default:
		return store.ErrNotFound
	}
	p.History[day] = tot
	if e = a.save(ctx, &p, nil, rev, now); e != nil {
		return e
	}
	result["revision"] = p.Revision
	reply(w, result)
	return nil
}
func runToken(t *timer, id string) string {
	mac := hmac.New(sha256.New, []byte(t.ID))
	mac.Write([]byte("ink-dungeon:" + id))
	return hex.EncodeToString(mac.Sum(nil))
}
