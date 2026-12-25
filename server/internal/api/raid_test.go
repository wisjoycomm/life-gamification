package api

import (
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
	"life-gamification/server/internal/raid"
)

type raidReply struct {
	Boss       *struct{ Level, HP, MaxHP int }
	Fight      *raid.Fight
	FightsLeft int
	Chest      bool
	Ends       time.Time
}

func (p person) raid(op string, in any, status int) (out raidReply) {
	p.t.Helper()
	method, path := "GET", "hub/raid"
	if op != "" {
		method, path = "POST", path+"/"+op
	}
	p.ask(method, path, in, status, &out)
	return out
}

// fightOn strikes until the fight is over.
func (p person) fightOn(r raidReply) raidReply {
	p.t.Helper()
	for r.Fight.Result == "" {
		r = p.raid("turn", obj{"move": "strike", "round": r.Fight.Round}, 200)
	}
	return r
}

func TestRaid(t *testing.T) {
	s, url, register := friends(t)
	an, binh := register(), register()
	sql := func(query string, args ...any) {
		t.Helper()
		if _, e := s.DB.Exec(query, args...); e != nil {
			t.Fatal(e)
		}
	}

	if r := an.raid("", nil, 200); r.Boss != nil || r.Fight != nil || r.FightsLeft != 0 || r.Chest {
		t.Fatalf("without a party: %+v", r)
	}
	an.raid("start", nil, 404)
	an.raid("turn", obj{"move": "strike", "round": 1}, 404)
	an.raid("claim", nil, 404)
	an.raid("burn", nil, 404)
	code := an.call("POST", "party/create", obj{"name": "An"}, 200).Code
	binh.call("POST", "party/join", obj{"code": code, "name": "Bình"}, 200)
	full := raid.MaxHP(1, 2)
	if r := an.raid("", nil, 200); r.Boss == nil || r.Boss.Level != 1 || r.Boss.HP != full || r.Boss.MaxHP != full || r.FightsLeft != 0 || r.Ends.Weekday() != time.Monday || !r.Ends.After(time.Now()) {
		t.Fatalf("before the first fight: %+v", r)
	}
	an.raid("start", nil, 409) // Nothing done in real life this week.

	now := time.Now()
	an.focus(now)
	an.focus(now) // The same day gives one fight.
	r := an.raid("start", nil, 200)
	if r.Fight == nil || r.Fight.Round != 1 || r.Fight.HP != 100 || r.Fight.Next == "" || r.FightsLeft != 0 {
		t.Fatalf("a new fight: %+v %+v", r, r.Fight)
	}
	if again := an.raid("start", nil, 200); again.Fight.Next != r.Fight.Next || again.Fight.Round != 1 {
		t.Fatalf("the second device got another fight: %+v", again.Fight)
	}

	socket, _, e := websocket.Dial(t.Context(), "ws"+strings.TrimPrefix(url, "http")+"/ws/v1/party", &websocket.DialOptions{HTTPHeader: http.Header{"Cookie": {binh.cookie.Name + "=" + binh.cookie.Value}}})
	if e != nil {
		t.Fatal(e)
	}
	defer socket.CloseNow()
	hears := func() (p struct {
		Boss    struct{ Level, HP, MaxHP int }
		Members []struct{ Damage int }
	}) {
		t.Helper()
		_, b, e := socket.Read(t.Context())
		if e != nil || json.Unmarshal(b, &p) != nil {
			t.Fatalf("%v %s", e, b)
		}
		return
	}
	hears()
	for _, in := range []obj{{"move": "bite", "round": 1}, {"move": "ultimate", "round": 1}, {"move": "strike", "round": 1, "damage": 9999}} {
		an.raid("turn", in, 400)
	}
	an.raid("turn", obj{"move": "strike", "round": 2}, 409)
	r = an.raid("turn", obj{"move": "strike", "round": 1}, 200)
	hit := r.Fight.Damage
	if r.Fight.Round != 2 || hit < 1 || r.Boss.HP != full-hit {
		t.Fatalf("after one round: %+v %+v", r.Boss, r.Fight)
	}
	if p := hears(); p.Boss.HP != full-hit || p.Boss.MaxHP != full || p.Members[0].Damage != hit || p.Members[1].Damage != 0 {
		t.Fatalf("the friend sees: %+v, want a hit of %d", p, hit)
	}
	// The answer to a round got lost: asking again must not hit twice.
	if again := an.raid("turn", obj{"move": "strike", "round": 1}, 200); again.Fight.Round != 2 || again.Boss.HP != full-hit {
		t.Fatalf("one round counted twice: %+v %+v", again.Boss, again.Fight)
	}
	r = an.fightOn(r)
	if r.Boss.HP != full-r.Fight.Damage || r.FightsLeft != 0 || r.Chest {
		t.Fatalf("after the fight: %+v %+v", r, r.Fight)
	}
	an.raid("start", nil, 409)

	// The last blow falls while a friend is still fighting. Both get the reward, each once.
	sql(`UPDATE raid_fighters SET fights = 0`)
	an.raid("start", nil, 200)
	binh.focus(now)
	binh.raid("start", nil, 200)
	sql(`UPDATE raids SET hp = 1`)
	if r = binh.raid("turn", obj{"move": "strike", "round": 1}, 200); r.Boss.HP != 0 || r.Fight.Result != raid.Won || r.Fight.Damage != 1 || !r.Chest {
		t.Fatalf("the last blow: %+v %+v", r, r.Fight)
	}
	if r = an.raid("turn", obj{"move": "strike", "round": 1}, 200); r.Fight.Result != raid.Won || r.Fight.Damage != 0 || !r.Chest {
		t.Fatalf("a fight that a friend ended: %+v %+v", r, r.Fight)
	}
	sql(`UPDATE raid_fighters SET fights = 0`)
	an.raid("start", nil, 409) // Nothing is left to fight.
	var before, after struct {
		Profile struct {
			Level, MysterySeeds, HubTickets int
			Stats                           map[string]struct{ XP int }
		}
	}
	an.ask("GET", "state", nil, 200, &before)
	if r = an.raid("claim", nil, 200); r.Chest {
		t.Fatal("the chest is still closed")
	}
	an.raid("claim", nil, 404)
	an.ask("GET", "state", nil, 200, &after)
	if a, b := after.Profile, before.Profile; a.MysterySeeds != b.MysterySeeds+1 || a.HubTickets != b.HubTickets+1 || a.Stats["STR"] != b.Stats["STR"] || a.Stats["INT"] != b.Stats["INT"] {
		t.Fatalf("reward: %+v, before %+v", a, b)
	}

	// A week later the wyrm is stronger, and a chest still waits. After another one it is gone.
	past := func(weeks int) {
		week := utcDay(raid.After(raid.Week(now), -weeks))
		sql(`UPDATE raids SET week = ?`, week)
		sql(`UPDATE raid_fighters SET week = ?`, week)
	}
	past(1)
	if r = binh.raid("", nil, 200); r.Boss.Level != 2 || r.Boss.HP != raid.MaxHP(2, 2) || r.Fight != nil || r.FightsLeft != 1 || !r.Chest {
		t.Fatalf("a week after the win: %+v", r)
	}
	past(2)
	if r = binh.raid("", nil, 200); r.Boss.Level != 1 || r.Chest {
		t.Fatalf("two weeks after the win: %+v", r)
	}
	binh.raid("start", nil, 200)
	if last, e := s.LastRaid(t.Context(), code); e != nil || last.Week != raid.Week(now) {
		t.Fatal(last, e)
	}
	if old, e := s.Fighters(t.Context(), code, utcDay(raid.After(raid.Week(now), -2))); e != nil || len(old) != 0 {
		t.Fatalf("the old raid is still there: %+v %v", old, e)
	}
}

func TestRaidHitsAtTheSameMoment(t *testing.T) {
	s, _, register := friends(t)
	var team []person
	var code string
	for n := range 4 {
		p := register()
		team = append(team, p)
		if n == 0 {
			code = p.call("POST", "party/create", obj{"name": "One"}, 200).Code
		} else {
			p.call("POST", "party/join", obj{"code": code, "name": "Another"}, 200)
		}
		p.focus(time.Now())
	}
	var all sync.WaitGroup
	for _, p := range team {
		all.Go(func() {
			r := p.raid("start", nil, 200)
			for r.Fight != nil && r.Fight.Result == "" {
				r = p.raid("turn", obj{"move": "strike", "round": r.Fight.Round}, 200)
			}
		})
	}
	all.Wait()
	boss, e := s.LastRaid(t.Context(), code)
	fought, e2 := s.Fighters(t.Context(), code, raid.Week(time.Now()))
	sum := 0
	for _, f := range fought {
		sum += f.Damage
	}
	if e != nil || e2 != nil || len(fought) != 4 || boss.HP != boss.MaxHP-sum || sum == 0 {
		t.Fatalf("%+v lost something else than %d: %+v %v %v", boss, sum, fought, e, e2)
	}
}
