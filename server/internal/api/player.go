package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/google/uuid"
	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/store"
	"net/http"
	"time"
)

type obj = map[string]any
type timer struct {
	ID      string
	Started time.Time
	Minutes int
}
type totals struct{ Quests, FocusMinutes, Runs int }
type player struct {
	engine.Profile
	History    map[string]totals `json:"history"`
	Claimed    map[string]string `json:"claimed"`
	Bio        biometric
	Focus, Run *timer
}

// This catalog is server-owned. Test vector quest IDs are never accepted here.
var quests = map[string]engine.Facts{"daily-walk": {StatKey: "END", XP: 25, Micro: true}, "daily-reading": {StatKey: "INT", XP: 25, Micro: true}, "daily-stretch": {StatKey: "DEX", XP: 25, Micro: true}}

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
		return
	}
	if !errors.Is(e, store.ErrNotFound) {
		return
	}
	now := time.Now().UTC()
	p = player{Profile: engine.Profile{ID: id, Level: 1, PeakLevel: 1, Mana: 3, TempoMode: "normal", Difficulty: "casual", Stats: map[string]engine.Stat{}, UpdatedAt: now}, History: map[string]totals{}, Claimed: map[string]string{}}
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
	now := time.Now().UTC()
	y, week := now.ISOWeek()
	focus := 0
	for i := 0; i < (int(now.Weekday())+6)%7+1; i++ {
		focus += p.History[now.AddDate(0, 0, -i).Format(time.DateOnly)].FocusMinutes
	}
	plan := obj{"weekKey": fmt.Sprintf("%04d-W%02d", y, week), "tempoMode": p.TempoMode, "restDaysUsed": 0, "restDaysMax": 2, "cheatDayUsed": false, "quotas": obj{"physicalSessions": engine.Quota{Target: 3}, "focusMinutes": engine.Quota{Done: focus, Target: 360}, "friendTouchpoints": engine.Quota{Target: 2}}}
	available := []obj{}
	for _, k := range []string{"daily-walk", "daily-reading", "daily-stretch"} {
		available = append(available, obj{"id": k, "statKey": quests[k].StatKey, "completed": p.Claimed[k] == now.Format(time.DateOnly)})
	}
	reply(w, obj{"profile": p.Profile, "weeklyPlan": plan, "skills": skills, "quests": available, "buffs": []any{}})
	return nil
}
func uuid4(id string) bool {
	u, e := uuid.Parse(id)
	return e == nil && u.String() == id && u.Version() == 4 && u.Variant() == uuid.RFC4122
}

// ponytail: daily claims currently allow at most two 25-XP micro awards per axis.
// Replay the full UTC day before introducing repeatable quests or larger rewards.
func award(p *player, i engine.Intent, f engine.Facts) error {
	v, e := engine.Replay(p.Profile, engine.WeeklyPlan{}, []engine.Intent{i}, func(engine.Intent) (engine.Facts, error) { return f, nil }, time.Time{})
	if e != nil {
		return bad
	}
	p.Profile = v
	return nil
}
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
	ctx := r.Context()
	p, e := a.load(ctx, id)
	if e != nil {
		return e
	}
	rev := p.Revision
	now := time.Now().UTC()
	day := now.Format(time.DateOnly)
	ids := []string{}
	seen := map[string]bool{}
	for _, i := range events {
		f, ok := quests[i.QuestID]
		if !ok || i.Kind != "quest_complete" || !uuid4(i.ClientEventID) || i.OccurredAt.IsZero() || i.OccurredAt.After(now.Add(time.Minute)) || i.SessionID != "" || i.SkillID != "" || i.DurationMinutes != 0 || (i.StatKey != "" && i.StatKey != f.StatKey) {
			return bad
		}
		done, e := a.s.IntentProcessed(ctx, id, i.ClientEventID)
		if e != nil {
			return e
		}
		if done || seen[i.ClientEventID] {
			continue
		}
		if p.Claimed[i.QuestID] == day {
			return store.ErrConflict
		}
		i.OccurredAt = now
		if e = award(&p, i, f); e != nil {
			return e
		}
		p.Claimed[i.QuestID] = day
		t := p.History[day]
		t.Quests++
		p.History[day] = t
		ids = append(ids, i.ClientEventID)
		seen[i.ClientEventID] = true
	}
	if len(ids) > 0 {
		if e = a.save(ctx, &p, ids, rev, now); e != nil {
			return e
		}
	}
	reply(w, obj{"status": "confirmed", "profile": p.Profile})
	return nil
}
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
