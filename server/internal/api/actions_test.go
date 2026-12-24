package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/store"
)

type actionReply struct {
	Results    []result
	Profile    engine.Profile
	Days       map[string]engine.Day
	WeeklyPlan engine.WeeklyPlan
	// Only from hub/runs/start.
	PlayerLevel, Mana, HubTickets int
}

// newPlayer registers a player on an empty server and returns a caller that checks the status and reads the reply.
func newPlayer(t *testing.T) func(method, path string, in any, status int) actionReply {
	t.Helper()
	s, e := store.Open(t.Context(), store.SQLite, ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { s.Close() })
	return playerOn(t, s)
}
func playerOn(t *testing.T, s *store.Store) func(method, path string, in any, status int) actionReply {
	t.Helper()
	h, e := New(s, "https://life.example")
	if e != nil {
		t.Fatal(e)
	}
	var cookie *http.Cookie
	call := func(method, path string, in any, status int) (out actionReply) {
		b, _ := json.Marshal(in)
		r := httptest.NewRequest(method, "https://life.example/api/v1/"+path, bytes.NewReader(b))
		r.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Errorf("%s %s: got %d, want %d: %s", method, path, w.Code, status, w.Body)
		} else if status == 200 {
			if e := json.Unmarshal(w.Body.Bytes(), &out); e != nil {
				t.Errorf("%s %s: %v", method, path, e)
			}
		}
		if c := w.Result().Cookies(); len(c) > 0 {
			cookie = c[0]
		}
		return
	}
	call("POST", "auth/register", obj{"email": "person@example.com", "password": "a long passphrase"}, 200)
	return call
}

// quest reports a quest such as "END:end-walk:0" with a witness, which needs no written answer on prompt-free quests.
func quest(code, proof string, at time.Time) obj {
	return obj{"clientEventId": uuid.NewString(), "kind": "quest_complete", "questId": at.Format(time.DateOnly) + ":" + code, "proofType": proof, "occurredAt": at}
}
func outcomes(r actionReply) string {
	out := []string{}
	for _, v := range r.Results {
		out = append(out, strings.TrimSuffix(v.Status+":"+string(v.Reason), ":"))
	}
	return strings.Join(out, " ")
}

func TestActionsAnswerPerIntent(t *testing.T) {
	call := newPlayer(t)
	now := time.Now().UTC()
	walk := quest("END:end-walk:0", "health_sync", now)
	soul := obj{"clientEventId": uuid.NewString(), "kind": "soul_step_meta", "score": 100, "occurredAt": now}
	batch := []obj{
		walk,
		quest("END:end-fly:0", "health_sync", now),
		quest("END:end-walk:0", "health_sync", now),
		walk,
		{"clientEventId": uuid.NewString(), "kind": "rank_up_attempt", "statKey": "END", "sessionId": "trial", "score": 100, "occurredAt": now},
		soul,
		{"clientEventId": uuid.NewString(), "kind": "soul_step_meta", "score": 100, "occurredAt": now},
		{"clientEventId": uuid.NewString(), "kind": "focus_complete", "statKey": "INT", "durationMinutes": 25, "occurredAt": now},
	}
	const want = "confirmed rejected:unknown_quest rejected:already_claimed confirmed rejected:not_locked confirmed rejected:already_claimed confirmed"
	first := call("POST", "actions", batch, 200)
	if got := outcomes(first); got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
	for n, r := range first.Results {
		if r.ClientEventID != batch[n]["clientEventId"] {
			t.Fatalf("result %d is out of order", n)
		}
	}
	// 104 + 95 + 100 XP: the walk and the focus session each buy one step of 100.
	if p := first.Profile; p.Stats["END"].Value != 1.1 || p.Stats["END"].XP != 4 || p.Stats["SOUL"].XP != 95 || p.Stats["INT"].Value != 1.1 || first.Days[utcDay(now)].Credited != 299 {
		t.Fatalf("wrong rewards: %+v %+v", p.Stats, first.Days)
	}
	again := call("POST", "actions", batch, 200)
	if outcomes(again) != want || !reflect.DeepEqual(again.Profile, first.Profile) || !reflect.DeepEqual(again.Days, first.Days) {
		t.Fatalf("a repeated request changed something: %s", outcomes(again))
	}
	if state := call("GET", "state", nil, 200); !reflect.DeepEqual(state.Profile, first.Profile) || !reflect.DeepEqual(state.Days, first.Days) {
		t.Fatalf("state differs from the last reply: %+v", state)
	}
}

func TestActionsKeepDailyCaps(t *testing.T) {
	call := newPlayer(t)
	now := time.Now().UTC()
	var last actionReply
	for salt := range 4 {
		last = call("POST", "actions", quest(fmt.Sprintf("END:end-walk:%d", salt), "self_check", now), 200)
	}
	if d := last.Days[utcDay(now)]; d.Micro["END"] != 3 || d.Credited != 3*59 || outcomes(last) != "confirmed" {
		t.Fatalf("a fourth quest ticked by hand paid out: %+v", d)
	}
	// An activity from before the device was online counts on its own day. A wrong clock counts today.
	before := now.AddDate(0, 0, -5)
	call("POST", "actions", quest("DEX:dex-mob:0", "timer_output", before), 200)
	call("POST", "actions", quest("DEX:dex-mob:0", "timer_output", now.AddDate(3, 0, 0)), 200)
	call("POST", "actions", quest("DEX:dex-mob:0", "timer_output", time.Unix(0, 0).UTC()), 200)
	days := call("GET", "state", nil, 200).Days
	if len(days) != 2 || days[utcDay(before)].Raw["DEX"] != 90 || days[utcDay(now)].Raw["DEX"] != 180 {
		t.Fatalf("wrong days: %+v", days)
	}
	batch := []obj{}
	for salt := range 101 - 6 {
		batch = append(batch, quest(fmt.Sprintf("STR:str-start:%d", salt), "timer_output", now))
	}
	call("POST", "actions", batch[:64], 200)
	if got := outcomes(call("POST", "actions", batch[64:], 200)); !strings.HasSuffix(got, "confirmed rejected:daily_limit") {
		t.Fatalf("no limit after 100 quests in one day: %s", got)
	}
}

func TestRankUpThroughActions(t *testing.T) {
	call := newPlayer(t)
	now := time.Now().UTC()
	for back := range 3 { // 2.0 needs 1,000 XP and one stat earns at most 500 a day
		batch := []obj{}
		for salt := range 6 {
			batch = append(batch, quest(fmt.Sprintf("STR:str-start:%d", salt), "friend_witness", now.AddDate(0, 0, -back)))
		}
		call("POST", "actions", batch, 200)
	}
	trial := obj{"clientEventId": uuid.NewString(), "kind": "rank_up_attempt", "statKey": "STR", "sessionId": "trial-STR-2-1", "score": 80, "occurredAt": now}
	if s := call("GET", "state", nil, 200).Profile.Stats["STR"]; s.Value != 2 || !s.RankLocked {
		t.Fatalf("STR should wait for a trial at 2.0: %+v", s)
	}
	r := call("POST", "actions", trial, 200)
	if s := r.Profile.Stats["STR"]; outcomes(r) != "confirmed" || s.RankLocked || s.RankCeiling != 3 {
		t.Fatalf("the trial did not raise the ceiling: %s %+v", outcomes(r), s)
	}
}

// Two devices that save at the same moment must both keep their progress.
func TestActionsFromTwoDevices(t *testing.T) {
	call := newPlayer(t)
	now := time.Now().UTC()
	for round := range 5 {
		var wg sync.WaitGroup
		for device := range 2 {
			wg.Go(func() {
				id := fmt.Sprintf("PROF:prof-drill:%d", round*2+device)
				if got := outcomes(call("POST", "actions", quest(id, "timer_output", now.AddDate(0, 0, -round)), 200)); got != "confirmed" {
					t.Errorf("round %d: %s", round, got)
				}
			})
		}
		wg.Wait()
	}
	total := 0
	for _, d := range call("GET", "state", nil, 200).Days {
		total += d.Credited
	}
	if total != 10*90 {
		t.Fatalf("credited %d XP, want %d", total, 10*90)
	}
}

func intent(kind string, at time.Time, more obj) obj {
	out := obj{"clientEventId": uuid.NewString(), "kind": kind, "occurredAt": at}
	for k, v := range more {
		out[k] = v
	}
	return out
}

func TestPlanAndItemsThroughActions(t *testing.T) {
	call := newPlayer(t)
	now := time.Now().UTC()
	today := utcDay(now)
	r := call("POST", "actions", []obj{
		intent("tempo_change", now, obj{"tempoMode": "sprint"}),
		intent("tempo_change", now, obj{"tempoMode": "sprint"}),
		intent("rest_day_activate", now, obj{"day": today}),
		intent("rest_day_activate", now, obj{"day": today}),
		intent("rest_day_activate", now, obj{"day": utcDay(now.AddDate(0, 0, 3))}),
		intent("focus_abandon", now, nil),
		intent("seed_plant", now, nil),
		quest("mystery:END:1:0", "self_check", now),
		quest("mystery:END:1:1", "self_check", now),
		quest("INT:int-focus:0", "timer_output", now),
	}, 200)
	const want = "confirmed rejected:no_effect confirmed rejected:no_effect rejected:invalid rejected:no_effect rejected:no_effect confirmed confirmed confirmed"
	if got := outcomes(r); got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
	if d := r.Days[today]; !d.Rest || !d.Item || d.Minutes != 25 || r.Profile.HubTickets != 1 || r.Profile.TempoMode != "sprint" {
		t.Fatalf("wrong day or items: %+v %+v", d, r.Profile)
	}
	plan := engine.WeeklyPlan{TempoMode: "sprint", Quotas: map[string]engine.Quota{
		"physicalSessions": {Done: 1, Target: 3}, "focusMinutes": {Done: 25, Target: 480}, "friendTouchpoints": {Target: 3}, "restDays": {Done: 1, Target: 2}}}
	if got := call("GET", "state", nil, 200).WeeklyPlan; !reflect.DeepEqual(got, plan) {
		t.Fatalf("got %+v, want %+v", got, plan)
	}
	// A ticket pays for the run before Mana does.
	if run := call("POST", "hub/runs/start", obj{"gameId": "ink-dungeon"}, 200); run.HubTickets != 0 || run.Mana != 3 {
		t.Fatalf("the ticket did not pay: %+v", run)
	}
	batch := []obj{}
	for n := range 102 {
		batch = append(batch, intent("tempo_change", now, obj{"tempoMode": []string{"normal", "sprint"}[n%2]}))
	}
	call("POST", "actions", batch[:64], 200)
	if got := outcomes(call("POST", "actions", batch[64:], 200)); !strings.HasSuffix(got, "confirmed rejected:daily_limit rejected:no_effect rejected:daily_limit rejected:no_effect") {
		t.Fatalf("no limit after 100 changes in one day: %s", got)
	}
}

func TestIdleDaysCostStats(t *testing.T) {
	s, e := store.Open(t.Context(), store.SQLite, ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	call := playerOn(t, s)
	u, e := s.UserByEmail(t.Context(), "person@example.com")
	if e != nil {
		t.Fatal(e)
	}
	a, then := &server{s: s}, time.Date(2027, 2, 1, 12, 0, 0, 0, time.UTC)
	p, e := a.load(t.Context(), u.ID)
	if e != nil {
		t.Fatal(e)
	}
	p.Level, p.PeakLevel, p.MaintenanceDay = 3, 3, "2027-01-31"
	for k := range p.Stats {
		p.Stats[k] = engine.Stat{Value: 3.5, RankCeiling: 4, LastActiveAt: then, RustState: "active"}
	}
	if e = a.save(t.Context(), &p, nil, 0, then); e != nil {
		t.Fatal(e)
	}
	now := then.AddDate(0, 0, 20)
	run := engine.Intent{ClientEventID: uuid.NewString(), Kind: "quest_complete", QuestID: "2027-02-21:STR:str-start:0", ProofType: "timer_output", OccurredAt: now}
	if out, e := a.apply(t.Context(), u.ID, []engine.Intent{run}, now); e != nil || outcomes(actionReply{Results: out["results"].([]result)}) != "confirmed" {
		t.Fatal(out, e)
	}
	got := call("GET", "state", nil, 200).Profile
	// The Physical stats fall to 2.9, which costs the level. Level 2 stops the loss.
	if end := got.Stats["END"]; got.Level != 2 || got.PeakLevel != 3 || got.MaintenanceDay != "2027-02-20" || end.Value != 2.9 || end.RustState != "rusty" {
		t.Fatalf("the idle days cost nothing: %+v", got)
	}
	// The Comeback Pact starts with this quest: 95 XP and half as much on top is 142, and 125 of it buy one step.
	if c, str := got.ComebackPact, got.Stats["STR"]; c == nil || !c.ExpiresAt.Equal(now.Add(72*time.Hour)) || str.Value != 3 || str.XP != 17 {
		t.Fatalf("no Comeback Pact on the first activity: %+v %+v", c, str)
	}
}
