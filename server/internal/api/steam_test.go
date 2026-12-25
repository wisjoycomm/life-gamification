package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"life-gamification/server/internal/raid"
	"life-gamification/server/internal/steam"
	"life-gamification/server/internal/store"
)

const steamID = "76561197960287930"

// fakeSteam knows one player who plays one game.
type fakeSteam struct {
	sync.Mutex
	*httptest.Server
	minutes, asked int
	hidden, down   bool
	langs          []string
}

func newFakeSteam(t *testing.T) *fakeSteam {
	f := &fakeSteam{minutes: 600}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.Lock()
		defer f.Unlock()
		_ = r.ParseForm()
		switch path := r.URL.Path; {
		case path == "/openid/login":
			fmt.Fprintf(w, "ns:x\nis_valid:%t\n", r.Form.Get("openid.sig") == "good")
		case f.down:
			http.Error(w, "down", http.StatusServiceUnavailable)
		case r.Form.Get("key") != "key":
			http.Error(w, "key", http.StatusUnauthorized)
		case strings.Contains(path, "GetPlayerSummaries"):
			fmt.Fprint(w, `{"response":{"players":[{"personaname":"Rabscuttle"}]}}`)
		case strings.Contains(path, "GetRecentlyPlayedGames"):
			if f.asked++; f.hidden {
				fmt.Fprint(w, `{"response":{}}`)
				return
			}
			fmt.Fprintf(w, `{"response":{"total_count":2,"games":[
				{"appid":440,"name":"Team Fortress 2","playtime_2weeks":600,"playtime_forever":%d},
				{"appid":570,"name":"Dota 2","playtime_2weeks":5,"playtime_forever":5}]}}`, f.minutes)
		case strings.Contains(path, "GetPlayerAchievements"):
			if r.Form.Get("appid") != "440" {
				http.Error(w, `{"playerstats":{"error":"Requested app has no stats","success":false}}`, http.StatusBadRequest)
				return
			}
			f.langs = append(f.langs, r.Form.Get("l"))
			fmt.Fprint(w, `{"playerstats":{"success":true,"achievements":[{"achieved":1,"unlocktime":1798160000,"name":"Head of the Class"}]}}`)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(f.Close)
	return f
}

func (f *fakeSteam) set(change func()) { f.Lock(); defer f.Unlock(); change() }
func (f *fakeSteam) client() steam.Client {
	return steam.Client{Key: "key", Community: f.URL, API: f.URL}
}

type steamReply struct {
	Available bool
	Account   *struct {
		Name   string
		Hidden bool
	}
	Since       *time.Time
	Minutes     int
	Games       []steam.Played
	Limit, Next int
	Last        *struct {
		Minutes, Limit int
		Kept, Paid     bool
	}
	Achievements []steam.Achievement
	URL          string
}

func (p person) steam(op string, in any, status int) (out steamReply) {
	p.t.Helper()
	if op == "" {
		p.ask("GET", "steam?lang=vi", nil, status, &out)
	} else {
		p.ask("POST", "steam/"+op, in, status, &out)
	}
	return out
}

// signInToSteam goes to Steam and comes back, like a browser does. change can tamper with the way back. It returns where
// the player ends up.
func (p person) signInToSteam(f *fakeSteam, change func(q url.Values, state *http.Cookie)) string {
	p.t.Helper()
	send := func(method, address string, cookies ...*http.Cookie) *http.Response {
		p.t.Helper()
		r, _ := http.NewRequest(method, address, nil)
		for _, c := range cookies {
			r.AddCookie(c)
		}
		res, e := http.DefaultTransport.RoundTrip(r)
		if e != nil {
			p.t.Fatal(e)
		}
		p.t.Cleanup(func() { res.Body.Close() })
		return res
	}
	res := send("POST", p.url+"/api/v1/steam/connect", p.cookie)
	var out steamReply
	if e := json.NewDecoder(res.Body).Decode(&out); e != nil || len(res.Cookies()) != 1 {
		p.t.Fatal(res.Status, e, res.Cookies())
	}
	state := res.Cookies()[0]
	if !state.HttpOnly || !state.Secure || state.SameSite != http.SameSiteLaxMode {
		p.t.Fatalf("the state cookie: %+v", state)
	}
	login, e := url.Parse(out.URL)
	if e != nil || !strings.HasPrefix(out.URL, f.URL+"/openid/login?") {
		p.t.Fatal(out.URL, e)
	}
	back, e := url.Parse(login.Query().Get("openid.return_to"))
	if e != nil || back.Host != "life.example" || back.Path != "/api/v1/steam/callback" {
		p.t.Fatal(back, e)
	}
	q := back.Query()
	for name, value := range map[string]string{
		"ns": "http://specs.openid.net/auth/2.0", "mode": "id_res", "op_endpoint": f.URL + "/openid/login", "return_to": back.String(),
		"claimed_id": "https://steamcommunity.com/openid/id/" + steamID, "identity": "https://steamcommunity.com/openid/id/" + steamID, "sig": "good",
		"signed": "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle", "response_nonce": "2026-12-25T10:00:00Zx", "assoc_handle": "1",
	} {
		q.Set("openid."+name, value)
	}
	if change != nil {
		change(q, state)
	}
	res = send("GET", p.url+back.Path+"?"+q.Encode(), p.cookie, state)
	if res.StatusCode != http.StatusSeeOther {
		p.t.Fatal(res.Status)
	}
	return res.Header.Get("Location")
}

func TestSteamWithoutKey(t *testing.T) {
	_, _, register := friends(t)
	an := register()
	if r := an.steam("", nil, 200); r.Available || r.Account != nil {
		t.Fatalf("%+v", r)
	}
	for _, op := range []string{"connect", "limit", "collect", "unlink"} {
		an.steam(op, obj{"hours": 5}, 503)
	}
}

func TestSteamLinking(t *testing.T) {
	f := newFakeSteam(t)
	_, _, register := friends(t, WithSteam(f.client()))
	an, binh := register(), register()
	for name, change := range map[string]func(url.Values, *http.Cookie){
		"a sign-in that Steam does not know": func(q url.Values, _ *http.Cookie) { q.Set("openid.sig", "bad") },
		"somebody else's way back":           func(_ url.Values, c *http.Cookie) { c.Value = "abc|https://life.example" },
		"a sign-in on another site": func(q url.Values, c *http.Cookie) {
			c.Value = "abc|https://evil.example"
			q.Set("openid.return_to", "https://evil.example/api/v1/steam/callback?state=abc")
		},
		"no cookie": func(_ url.Values, c *http.Cookie) { c.Name = "other" },
	} {
		if to := an.signInToSteam(f, change); to != "/?steam=failed#hub" {
			t.Errorf("%s: ends at %q", name, to)
		}
	}
	if to := an.signInToSteam(f, func(q url.Values, _ *http.Cookie) { q.Set("openid.mode", "cancel") }); to != "/#hub" {
		t.Errorf("cancelled: ends at %q", to)
	}
	signedOut := an
	signedOut.cookie = &http.Cookie{Name: an.cookie.Name, Value: "old"}
	r, _ := http.NewRequest("GET", an.url+"/api/v1/steam/callback", nil)
	if res, e := http.DefaultTransport.RoundTrip(r); e != nil || res.Header.Get("Location") != "/?steam=failed#hub" {
		t.Fatal(res, e)
	}
	if r := an.steam("", nil, 200); !r.Available || r.Account != nil {
		t.Fatalf("linked after all: %+v", r)
	}

	if to := an.signInToSteam(f, nil); to != "/#hub" {
		t.Fatalf("ends at %q", to)
	}
	f.set(func() { f.minutes += 75 })
	got := an.steam("", nil, 200)
	if got.Account == nil || got.Account.Name != "Rabscuttle" || got.Account.Hidden || got.Minutes != 75 || len(got.Games) != 1 || got.Since == nil {
		t.Fatalf("linked: %+v", got)
	}
	if len(got.Achievements) != 1 || got.Achievements[0].Game != "Team Fortress 2" || f.langs[0] != "vietnamese" {
		t.Fatalf("achievements %+v in %v", got.Achievements, f.langs)
	}
	f.set(func() { f.minutes += 100; f.asked = 0 })
	if again := an.steam("", nil, 200); again.Minutes != 75 || f.asked != 0 {
		t.Fatalf("asked Steam again after a moment: %+v", again)
	}
	if to := an.signInToSteam(f, nil); to != "/#hub" || an.steam("", nil, 200).Minutes != 75 {
		t.Fatal("the same account again lost its week")
	}
	if r := binh.steam("", nil, 200); r.Account != nil {
		t.Fatalf("somebody else sees it: %+v", r)
	}
	if r := an.steam("unlink", nil, 200); r.Account != nil {
		t.Fatalf("unlinked: %+v", r)
	}
	an.steam("limit", obj{"hours": 5}, 404)
	an.steam("burn", nil, 404)
}

func TestSteamWeek(t *testing.T) {
	f := newFakeSteam(t)
	s, _, register := friends(t, WithSteam(f.client()))
	an := register()
	an.signInToSteam(f, nil)
	an.steam("limit", obj{"hours": 41}, 400)
	an.steam("limit", obj{"hours": -1}, 400)
	r := an.steam("limit", obj{"hours": 5}, 200)
	if monday := time.Now().UTC().Weekday() == time.Monday; r.Next != 5 || (r.Limit == 5) != monday {
		t.Fatalf("a new limit: %+v", r)
	}
	an.steam("collect", nil, 404)

	// Puts the link back by some weeks, as if it had been made then.
	now := time.Now().UTC()
	week := raid.Week(now)
	back := func(weeks, base int) {
		t.Helper()
		before := utcDay(raid.After(week, -weeks))
		b, _ := json.Marshal(steamNotes{Count: steam.Count{Week: before, Since: raid.After(before, 0), Base: map[int]int{440: base, 570: 5}, Limit: 5, Next: 5}, Name: "Rabscuttle"})
		if e := s.LinkSteam(t.Context(), store.SteamLink{UserID: "player1", SteamID: steamID, Week: before, Data: string(b)}); e != nil {
			t.Fatal(e)
		}
	}
	client := f.client()
	loop := &server{s: s, steam: &client}

	f.set(func() { f.down = true })
	back(1, 300)
	loop.closeSteamWeeks(t.Context(), now)
	an.steam("", nil, 503) // Nobody can say yet how the week went.
	f.set(func() { f.down = false; f.minutes = 600 })
	loop.closeSteamWeeks(t.Context(), now)
	f.set(func() { f.minutes = 660 })
	r = an.steam("", nil, 200)
	if r.Last == nil || r.Last.Minutes != 300 || !r.Last.Kept || r.Last.Paid || r.Minutes != 60 || r.Limit != 5 {
		t.Fatalf("a week of exactly five hours: %+v %+v", r, r.Last)
	}
	type character struct {
		Profile struct {
			Stats map[string]struct{ Value, XP float64 }
		}
		Days map[string]struct{ Credited int }
	}
	credited := func() int {
		var c character
		an.ask("GET", "state", nil, 200, &c)
		if wis := c.Profile.Stats["WIS"]; wis.Value == 1 && wis.XP == 0 && c.Days[week].Credited > 0 {
			t.Fatalf("the XP went elsewhere: %+v", c)
		}
		return c.Days[utcDay(time.Now())].Credited
	}
	for range 2 { // The answer to the first try can get lost.
		if r = an.steam("collect", nil, 200); !r.Last.Paid || credited() != steamXP {
			t.Fatalf("collected: %+v, %d XP", r.Last, credited())
		}
	}
	an.steam("unlink", nil, 200)
	back(1, 600)
	loop.closeSteamWeeks(t.Context(), now)
	if r = an.steam("collect", nil, 200); credited() != steamXP {
		t.Fatal("the same week paid twice after a new link")
	}

	f.set(func() { f.minutes = 961 })
	back(1, 660)
	loop.closeSteamWeeks(t.Context(), now)
	if r = an.steam("", nil, 200); r.Last == nil || r.Last.Kept || r.Last.Minutes != 301 {
		t.Fatalf("a minute too much: %+v", r.Last)
	}
	an.steam("collect", nil, 404)

	f.set(func() { f.hidden = true })
	back(1, 660)
	if r = an.steam("", nil, 200); !r.Account.Hidden || r.Last != nil || r.Limit != 0 || r.Next != 5 || r.Since != nil {
		t.Fatalf("hidden: %+v", r)
	}
}
