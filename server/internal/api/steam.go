package api

import (
	"cmp"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"life-gamification/server/internal/auth"
	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/raid"
	"life-gamification/server/internal/steam"
	"life-gamification/server/internal/store"
)

const (
	steamFresh  = 10 * time.Minute // how old the news may get before the next look at the Hub asks Steam again
	steamTime   = 8 * time.Second  // for everything that one look asks
	steamLimit  = 40               // the highest weekly limit in hours
	steamXP     = 200              // WIS for a week within the limit, like a Focus session of 50 minutes
	steamCookie = "__Host-steam"
)

// steamNotes is what the server keeps of a linked account.
type steamNotes struct {
	steam.Count
	Name         string              `json:"name"`
	Hidden       bool                `json:"hidden,omitempty"` // Steam did not show the playtime
	Achievements []steam.Achievement `json:"achievements,omitempty"`
	Lang         string              `json:"lang,omitempty"` // of the achievements
	Looked       time.Time           `json:"looked,omitzero"`
}

// WithSteam lets players link their Steam account. Start WatchSteam as well.
func WithSteam(c steam.Client) Option {
	return func(a *server) { a.steam = &c }
}

func (a *server) steamNotes(ctx context.Context, id string) (l store.SteamLink, n steamNotes, e error) {
	if a.steam == nil {
		return l, n, unavailable
	}
	if l, e = a.s.SteamLink(ctx, id); e == nil {
		e = json.Unmarshal([]byte(l.Data), &n)
	}
	return l, n, e
}

func (a *server) saveSteam(ctx context.Context, l store.SteamLink, n steamNotes) error {
	b, e := json.Marshal(n)
	if e != nil {
		return e
	}
	before := l.Data
	l.Week, l.Data = n.Week, string(b)
	return a.s.SaveSteam(ctx, l, before)
}

// lookAtSteam asks Steam for news of a player and stores them. With a language it also asks for what the card in the
// Hub shows besides the time.
func (a *server) lookAtSteam(ctx context.Context, l store.SteamLink, n steamNotes, lang string, now time.Time) error {
	ask, stop := context.WithTimeout(ctx, steamTime)
	defer stop()
	games, visible, e := a.steam.Recent(ask, l.SteamID)
	if e != nil {
		return e
	}
	n.Look(games, visible, raid.Week(now), now)
	n.Hidden = !visible
	if lang != "" {
		if name, e := a.steam.Name(ask, l.SteamID); e == nil && name != "" {
			n.Name = name
		}
		n.Achievements, n.Lang, n.Looked = a.latest(ask, l.SteamID, games, lang), lang, now
	}
	return a.saveSteam(ctx, l, n)
}

// latest finds the last achievements in the games that the player started lately. A game that does not answer is left out.
func (a *server) latest(ctx context.Context, steamID string, games []steam.Game, lang string) []steam.Achievement {
	games = slices.Clone(games)
	slices.SortFunc(games, func(a, b steam.Game) int { return cmp.Compare(b.Lately, a.Lately) })
	found := make([][]steam.Achievement, min(5, len(games)))
	var all sync.WaitGroup
	for i := range found {
		all.Go(func() { found[i], _ = a.steam.Achievements(ctx, steamID, games[i], lang) })
	}
	all.Wait()
	out := slices.Concat(found...)
	slices.SortFunc(out, func(a, b steam.Achievement) int { return b.At.Compare(a.At) })
	return out[:min(3, len(out))]
}

// showSteam replies with the player's week on Steam, and asks Steam first when that is old.
func (a *server) showSteam(w http.ResponseWriter, r *http.Request, id string) error {
	ctx, now := r.Context(), time.Now().UTC()
	lang := "en"
	if r.URL.Query().Get("lang") == "vi" {
		lang = "vi"
	}
	l, n, e := a.steamNotes(ctx, id)
	if e == nil && (now.Sub(n.Looked) > steamFresh || n.Week != raid.Week(now) || n.Lang != lang || n.Hidden) && a.limits.allow("steam-look:"+id, 4, now) {
		if e := a.lookAtSteam(ctx, l, n, lang, now); e != nil && !errors.Is(e, store.ErrConflict) {
			log.Printf("%v", e) // What is stored is still worth showing.
		}
	}
	return a.replySteam(w, r, id, now)
}

func (a *server) replySteam(w http.ResponseWriter, r *http.Request, id string, now time.Time) error {
	l, n, e := a.steamNotes(r.Context(), id)
	out := obj{"available": a.steam != nil, "account": nil, "now": now, "ends": raid.After(raid.Week(now), 1), "xp": steamXP}
	switch {
	case errors.Is(e, unavailable), errors.Is(e, store.ErrNotFound):
		reply(w, out)
		return nil
	case e != nil:
		return e
	case l.Week != raid.Week(now):
		return unavailable // Steam has not answered since the week began.
	}
	at := func(t time.Time) any { // null for never
		if t.IsZero() {
			return nil
		}
		return t
	}
	out["account"], out["since"], out["looked"] = obj{"name": n.Name, "hidden": n.Hidden}, at(n.Since), at(n.Looked)
	out["minutes"], out["games"] = n.Minutes(), append([]steam.Played{}, n.Games[:min(3, len(n.Games))]...)
	out["limit"], out["next"], out["last"] = n.Limit, n.Next, nil
	out["achievements"] = append([]steam.Achievement{}, n.Achievements...)
	if n.Last != nil {
		paid, e := a.s.IntentProcessed(r.Context(), id, steamKey(*n.Last))
		if e != nil {
			return e
		}
		out["last"] = obj{"minutes": n.Last.Minutes, "limit": n.Last.Limit, "kept": n.Last.Kept(), "paid": paid}
	}
	reply(w, out)
	return nil
}

func (a *server) changeSteam(w http.ResponseWriter, r *http.Request, id string) error {
	ctx, now := r.Context(), time.Now().UTC()
	if a.steam == nil {
		return unavailable
	}
	var e error
	switch r.PathValue("op") {
	case "connect":
		return a.connectSteam(w, r)
	case "limit":
		var in struct{ Hours int }
		if e = read(r, &in); e != nil {
			return e
		}
		if in.Hours < 0 || in.Hours > steamLimit {
			return bad
		}
		for range 3 { // The week can be closed between our read and our write.
			l, n, failed := a.steamNotes(ctx, id)
			if failed != nil {
				return failed
			}
			n.SetLimit(in.Hours, now)
			if e = a.saveSteam(ctx, l, n); !errors.Is(e, store.ErrConflict) {
				break
			}
		}
	case "collect":
		e = a.collectSteam(ctx, id, now)
	case "unlink":
		e = a.s.UnlinkSteam(ctx, id)
	default:
		e = store.ErrNotFound
	}
	if e != nil {
		return e
	}
	return a.replySteam(w, r, id, now)
}

// steamKey stands for the reward of a week, which is paid only once, also when the player links Steam again.
func steamKey(last steam.Result) string { return "steam:" + last.Week }

// collectSteam pays WIS for a week within the limit.
func (a *server) collectSteam(ctx context.Context, id string, now time.Time) error {
	_, n, e := a.steamNotes(ctx, id)
	if e != nil {
		return e
	}
	if n.Last == nil || !n.Last.Kept() {
		return store.ErrNotFound
	}
	key := steamKey(*n.Last)
	for range 3 { // another device can save between our read and our write
		if done, failed := a.s.IntentProcessed(ctx, id, key); done || failed != nil {
			return failed
		}
		p, failed := a.load(ctx, id)
		if failed != nil {
			return failed
		}
		rev := p.Revision
		// To the engine it is a quest that the server itself has checked.
		if e = award(&p, engine.Intent{ClientEventID: key, Kind: "quest_complete", OccurredAt: now}, engine.Facts{StatKey: "WIS", XP: steamXP}); e != nil {
			return e
		}
		if e = a.save(ctx, &p, []string{key}, rev, now); !errors.Is(e, store.ErrConflict) && !errors.Is(e, store.ErrDuplicate) {
			break
		}
	}
	return e
}

func steamReturn(site, state string) string { return site + "/api/v1/steam/callback?state=" + state }

func steamState(value string, age int) *http.Cookie {
	return &http.Cookie{Name: steamCookie, Value: value, Path: "/", Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: age}
}

// connectSteam replies with the address where the player signs in to Steam. The cookie ties the way back to this browser,
// so nobody can make a player link somebody else's account.
func (a *server) connectSteam(w http.ResponseWriter, r *http.Request) error {
	site := a.origin
	if site == "" { // The server does not know its public address, but the browser does.
		site = r.Header.Get("Origin")
	}
	if u, e := url.Parse(site); e != nil || u.Scheme != "https" && u.Scheme != "http" || site != u.Scheme+"://"+u.Host || u.Host == "" || len(site) > 300 {
		return bad
	}
	state := rand.Text()
	http.SetCookie(w, steamState(state+"|"+site, 900))
	reply(w, obj{"url": a.steam.LoginURL(steamReturn(site, state))})
	return nil
}

// steamCallback is where Steam sends the player after signing in. It always ends in the Hub.
func (a *server) steamCallback(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	http.SetCookie(w, steamState("", -1))
	to := "/#hub"
	if r.URL.Query().Get("openid.mode") != "cancel" {
		if e := a.linkSteam(r); e != nil {
			log.Printf("linking steam: %v", e)
			to = "/?steam=failed#hub"
		}
	}
	http.Redirect(w, r, to, http.StatusSeeOther)
}

func (a *server) linkSteam(r *http.Request) error {
	ctx, now := r.Context(), time.Now().UTC()
	if a.steam == nil {
		return unavailable
	}
	if !a.limits.allow("steam-link:"+a.clientIP(r), 20, now) {
		return errors.New("rate limited")
	}
	id, e := auth.User(a.s, r)
	if e != nil {
		return e
	}
	c, e := r.Cookie(steamCookie)
	if e != nil {
		return e
	}
	state, site, _ := strings.Cut(c.Value, "|")
	if a.origin != "" {
		site = a.origin // A player can change the cookie, to pass off a sign-in that somebody made on another site.
	}
	ask, stop := context.WithTimeout(ctx, steamTime)
	defer stop()
	account, e := a.steam.Verify(ask, r.URL.Query(), steamReturn(site, state))
	if e != nil {
		return e
	}
	// The same account again keeps its week.
	if l, e := a.s.SteamLink(ctx, id); e == nil && l.SteamID == account {
		return nil
	}
	n := steamNotes{Count: steam.Count{Week: raid.Week(now)}}
	b, e := json.Marshal(n)
	if e != nil {
		return e
	}
	l := store.SteamLink{UserID: id, SteamID: account, Week: n.Week, Data: string(b)}
	if e = a.s.LinkSteam(ctx, l); e != nil {
		return e
	}
	// The count begins now. If Steam does not answer, it begins with the next look at the Hub.
	if e := a.lookAtSteam(ctx, l, n, "", now); e != nil {
		log.Printf("%v", e)
	}
	return nil
}

// WatchSteam closes every player's week soon after it ends, so that nothing they play later counts for it. It runs
// until ctx ends.
func WatchSteam(ctx context.Context, s *store.Store, c steam.Client) {
	a := &server{s: s, steam: &c}
	tick := time.NewTicker(5 * time.Minute)
	defer tick.Stop()
	for {
		a.closeSteamWeeks(ctx, time.Now().UTC())
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

func (a *server) closeSteamWeeks(ctx context.Context, now time.Time) {
	links, e := a.s.OldSteamLinks(ctx, raid.Week(now))
	if e != nil {
		log.Printf("steam: %v", e)
		return
	}
	failed := 0
	for _, l := range links {
		var n steamNotes
		if e := json.Unmarshal([]byte(l.Data), &n); e != nil {
			log.Printf("steam: %v", e)
			continue
		}
		if e := a.lookAtSteam(ctx, l, n, "", now); e != nil && !errors.Is(e, store.ErrConflict) {
			log.Printf("%v", e)
			if failed++; failed == 3 {
				return // Steam is down. The next round tries again.
			}
		}
	}
}
