package api

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/google/uuid"
	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/store"
	"net/http"
	"slices"
	"time"
)

type obj = map[string]any
type timer struct {
	ID      string
	Started time.Time
	Minutes int
}
type totals struct {
	Quests, FocusMinutes, Runs int
	Other                      int `json:",omitempty"` // tempo changes, Rest Days, planted seeds and abandoned sessions
}
type player struct {
	engine.Profile
	// ponytail: the row holds every UTC day (about 100 bytes each); move old days to their own table when rows get large.
	Days       map[string]*engine.Day `json:"days"`
	History    map[string]totals      `json:"history"`
	Claimed    map[string]string      `json:"claimed"`
	Bio        biometric
	Focus, Run *timer
}

func (a *server) load(ctx context.Context, id string) (p player, e error) {
	row, e := a.s.GetProfile(ctx, id)
	if e == nil {
		e = json.Unmarshal(row.Data, &p)
		if p.Claimed == nil {
			p.Claimed = map[string]string{}
		}
		if p.History == nil {
			p.History = map[string]totals{}
		}
		if p.Days == nil {
			p.Days = map[string]*engine.Day{}
		}
		return
	}
	if !errors.Is(e, store.ErrNotFound) {
		return
	}
	now := time.Now().UTC()
	p = player{Profile: engine.Profile{ID: id, Level: 1, PeakLevel: 1, Mana: 3, TempoMode: "normal", Difficulty: "casual", Stats: map[string]engine.Stat{}, UpdatedAt: now}, Days: map[string]*engine.Day{}, History: map[string]totals{}, Claimed: map[string]string{}}
	for _, k := range []string{"STR", "END", "DEX", "INT", "WIS", "PROF", "CHA", "SOUL"} {
		p.Stats[k] = engine.Stat{Value: 1, RankCeiling: 2, LastActiveAt: now, RustState: "active"}
	}
	return p, nil
}
func (a *server) save(ctx context.Context, p *player, ids []string, rev int, now time.Time) error {
	p.Revision = rev + 1
	p.UpdatedAt = now
	b, e := json.Marshal(p)
	if e != nil {
		return e
	}
	_, e = a.s.SaveProfile(ctx, p.ID, int64(rev), b, ids, now)
	return e
}
func (a *server) state(w http.ResponseWriter, r *http.Request, id string) error {
	p, e := a.load(r.Context(), id)
	if e != nil {
		return e
	}
	skills, e := a.s.ListDocs(r.Context(), store.Skills, id)
	if e != nil {
		return e
	}
	if skills == nil {
		skills = []json.RawMessage{}
	}
	premium, e := a.s.Premium(r.Context(), id)
	if e != nil {
		return e
	}
	// The profile is as of the last action. The client closes the days since then itself, like Settle.
	plan := engine.WeeklyPlan{TempoMode: p.TempoMode, Quotas: engine.WeekQuotas(p.Days, utcDay(time.Now()))}
	reply(w, obj{"profile": p.Profile, "days": p.Days, "weeklyPlan": plan, "skills": skills, "buffs": []any{}, "premium": premium})
	return nil
}
func uuid4(id string) bool {
	u, e := uuid.Parse(id)
	return e == nil && u.String() == id && u.Version() == 4 && u.Variant() == uuid.RFC4122
}

// award applies a resolved intent. The stored day counters make the daily caps hold across requests.
func award(p *player, i engine.Intent, f engine.Facts) error {
	v, e := engine.Apply(engine.Settle(p.Profile, p.Days, i.OccurredAt), p.Days, i, f)
	if e != nil {
		return bad
	}
	p.Profile = v
	return nil
}

const (
	alreadyClaimed engine.Rejection = "already_claimed"
	dailyLimit     engine.Rejection = "daily_limit"
)

type result struct {
	ClientEventID string           `json:"clientEventId"`
	Status        string           `json:"status"`
	Reason        engine.Rejection `json:"reason,omitempty"`
}

// actions takes one intent or a batch and answers for each, in order. An intent that earns nothing is
// rejected alone. A request that cannot be read gets a 400 and changes nothing.
func (a *server) actions(w http.ResponseWriter, r *http.Request, id string) error {
	b, e := body(r)
	if e != nil {
		return e
	}
	var events []engine.Intent
	if len(b) > 0 && b[0] == '[' {
		e = decode(b, &events)
	} else {
		events = make([]engine.Intent, 1)
		e = decode(b, &events[0])
	}
	if e != nil || len(events) == 0 || len(events) > 64 {
		return bad
	}
	now := time.Now().UTC()
	for n, i := range events {
		if !uuid4(i.ClientEventID) || i.OccurredAt.IsZero() {
			return bad
		}
		// A wrong device clock must not cost the player the reward: count the activity today.
		if i.OccurredAt.After(now) || i.OccurredAt.Year() < 2020 {
			events[n].OccurredAt = now
		}
	}
	var out obj
	for range 3 { // another device can save between our read and our write
		out, e = a.apply(r.Context(), id, events, now)
		if !errors.Is(e, store.ErrConflict) && !errors.Is(e, store.ErrDuplicate) {
			break
		}
	}
	if e != nil {
		return e
	}
	for n, v := range out["results"].([]result) {
		if events[n].Kind == "focus_complete" && v.Status == "confirmed" {
			a.focused(r.Context(), id)
			break
		}
	}
	reply(w, out)
	return nil
}
func (a *server) apply(ctx context.Context, id string, events []engine.Intent, now time.Time) (obj, error) {
	p, e := a.load(ctx, id)
	if e != nil {
		return nil, e
	}
	rev := p.Revision
	used := []string{}
	results := []result{}
	days := map[string]*engine.Day{}
	for _, i := range events {
		keys, e := a.applyOne(ctx, &p, used, i)
		var reason engine.Rejection
		if e != nil && !errors.As(e, &reason) {
			return nil, e
		}
		status := "confirmed"
		if reason != "" {
			status = "rejected"
		}
		results = append(results, result{i.ClientEventID, status, reason})
		used = append(used, keys...)
		for shift := range 3 { // The day on the player's own calendar can be the one before or after the UTC day.
			if day := utcDay(i.OccurredAt.AddDate(0, 0, shift-1)); p.Days[day] != nil {
				days[day] = p.Days[day]
			}
		}
	}
	if len(used) > 0 {
		if e = a.save(ctx, &p, used, rev, now); e != nil {
			return nil, e
		}
	}
	return obj{"results": results, "profile": p.Profile, "days": days}, nil
}

// applyOne returns the keys that must never pay out again: the event ID and, for a quest or a daily
// check-in, its claim. Claims hold a colon, so they never equal an event ID (a UUID).
func (a *server) applyOne(ctx context.Context, p *player, used []string, i engine.Intent) ([]string, error) {
	taken := func(key string) (bool, error) {
		if slices.Contains(used, key) {
			return true, nil
		}
		return a.s.IntentProcessed(ctx, p.ID, key)
	}
	if done, e := taken(i.ClientEventID); done || e != nil {
		return nil, e
	}
	f, e := engine.Resolve(engine.Settle(p.Profile, p.Days, i.OccurredAt), p.Days, i)
	if e != nil {
		return nil, e
	}
	keys, day := []string{i.ClientEventID}, utcDay(i.OccurredAt)
	t := p.History[day]
	switch i.Kind {
	case "quest_complete":
		keys = append(keys, "quest:"+i.QuestID)
		t.Quests++
	case "soul_step_meta":
		keys = append(keys, "soul:"+day)
	case "focus_complete":
		t.FocusMinutes += i.DurationMinutes
	case "tempo_change", "rest_day_activate", "seed_plant", "focus_abandon":
		t.Other++
	}
	if done, e := taken(keys[len(keys)-1]); e != nil {
		return nil, e
	} else if done {
		return nil, alreadyClaimed
	}
	// Far above what a person can do, so it only stops a script from filling the disk.
	if t.Quests > 100 || t.FocusMinutes > 24*60 || t.Other > 100 {
		return nil, dailyLimit
	}
	if e := award(p, i, f); e != nil {
		return nil, e
	}
	p.History[day] = t
	return keys, nil
}
func utcDay(t time.Time) string { return t.UTC().Format(time.DateOnly) }
func (a *server) report(w http.ResponseWriter, r *http.Request, id string) error {
	now := time.Now().UTC()
	start := now
	switch r.URL.Query().Get("period") {
	case "weekly":
		start = now.AddDate(0, 0, -(int(now.Weekday())+6)%7)
	case "monthly":
		start = now.AddDate(0, 0, 1-now.Day())
	case "yearly":
		start = time.Date(now.Year(), 1, 1, 0, 0, 0, 0, time.UTC)
	default:
		return bad
	}
	p, e := a.load(r.Context(), id)
	if e != nil {
		return e
	}
	var t totals
	for d, v := range p.History {
		if d >= start.Format(time.DateOnly) && d <= now.Format(time.DateOnly) {
			t.Quests += v.Quests
			t.FocusMinutes += v.FocusMinutes
			t.Runs += v.Runs
		}
	}
	reply(w, obj{"period": r.URL.Query().Get("period"), "questsCompleted": t.Quests, "focusMinutes": t.FocusMinutes, "runsCompleted": t.Runs})
	return nil
}
