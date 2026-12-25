package api

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"math"
	"math/rand/v2"
	"net/http"
	"time"

	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/raid"
	"life-gamification/server/internal/store"
)

func dice(n int) int { return 1 + rand.IntN(n) }

// wyrm returns a party's boss of this week. It is not stored before somebody fights it.
func (a *server) wyrm(ctx context.Context, code string, members int, now time.Time) (store.Raid, error) {
	last, e := a.s.LastRaid(ctx, code)
	this, level := raid.Week(now), 1
	switch {
	case e == nil && last.Week == this:
		return last, nil
	case e == nil:
		level = raid.NextLevel(last.Level, last.HP == 0, int(raid.After(this, 0).Sub(raid.After(last.Week, 0)).Hours()/24/7))
	case !errors.Is(e, store.ErrNotFound):
		return last, e
	}
	hp := raid.MaxHP(level, members)
	return store.Raid{Party: code, Week: this, Level: level, MaxHP: hp, HP: hp}, nil
}

// standing is where a player is in this week's raid.
type standing struct {
	player player
	boss   *store.Raid              // nil without a party
	fought map[string]store.Fighter // everyone who fought it, by account
	fight  *raid.Fight              // the player's last one with this party
	left   int                      // fights the player can still begin
	chest  string                   // the week of a win whose reward is still to be taken
}

func (a *server) standing(ctx context.Context, id string, now time.Time) (s standing, e error) {
	if s.player, e = a.load(ctx, id); e != nil {
		return s, e
	}
	// One fight for each day of this week on which the player did something in real life.
	week := raid.Week(now)
	for day, d := range s.player.Days {
		if d != nil && day >= week && d.Credited > 0 {
			s.left++
		}
	}
	begun, e := a.s.RaidFights(ctx, id, week)
	if e != nil {
		return s, e
	}
	s.left = max(0, s.left-begun)
	// A chest waits until the end of the week after the win.
	if s.chest, e = a.s.WonRaid(ctx, id, max(s.player.Claimed["raid"], utcDay(raid.After(week, -2)))); e != nil {
		return s, e
	}
	code, e := a.s.PartyOf(ctx, id)
	if errors.Is(e, store.ErrNotFound) {
		return s, nil
	}
	if e != nil {
		return s, e
	}
	members, e := a.s.PartyMembers(ctx, code)
	if e != nil {
		return s, e
	}
	boss, e := a.wyrm(ctx, code, len(members), now)
	if e != nil {
		return s, e
	}
	s.boss = &boss
	if s.fought, e = a.s.Fighters(ctx, code, week); e != nil {
		return s, e
	}
	if mine := s.fought[id]; mine.Fight != "" {
		s.fight = new(raid.Fight)
		if e = json.Unmarshal([]byte(mine.Fight), s.fight); e != nil {
			return s, e
		}
		if boss.HP == 0 && s.fight.Result == "" { // A friend was faster.
			s.fight.Result, s.fight.Next = raid.Won, ""
		}
	}
	return s, nil
}

// view is what the player gets to see.
func (s standing) view(now time.Time) obj {
	out := obj{"now": now, "ends": raid.After(raid.Week(now), 1), "fightsLeft": s.left, "fight": s.fight, "chest": s.chest != "", "boss": nil}
	if s.boss != nil {
		out["boss"] = obj{"level": s.boss.Level, "hp": s.boss.HP, "maxHp": s.boss.MaxHP}
	}
	return out
}

func (a *server) showRaid(w http.ResponseWriter, r *http.Request, id string) error {
	now := time.Now().UTC()
	s, e := a.standing(r.Context(), id, now)
	if e != nil {
		return e
	}
	reply(w, s.view(now))
	return nil
}

// raid begins a fight, plays one round of it or opens the chest of a win. It replies like showRaid.
func (a *server) raid(w http.ResponseWriter, r *http.Request, id string) error {
	ctx, op, now := r.Context(), r.PathValue("op"), time.Now().UTC()
	var in struct {
		Move  raid.Move
		Round int
	}
	if op == "turn" {
		if e := read(r, &in); e != nil {
			return e
		}
	}
	var s standing
	e := store.ErrConflict
	for range 5 { // Friends hit the same wyrm between our read and our write.
		if s, e = a.standing(ctx, id, now); e != nil {
			return e
		}
		switch op {
		case "start":
			e = a.beginFight(ctx, &s, now)
		case "turn":
			e = a.playRound(ctx, &s, in.Move, in.Round)
		case "claim":
			e = a.openChest(ctx, &s, now)
		default:
			e = store.ErrNotFound
		}
		if !errors.Is(e, store.ErrConflict) {
			break
		}
	}
	if e != nil {
		return e
	}
	if op == "turn" {
		a.hub.Publish(ctx, s.boss.Party)
	}
	if s, e = a.standing(ctx, id, now); e != nil {
		return e
	}
	reply(w, s.view(now))
	return nil
}

// beginFight does nothing while the last fight still runs, because another device can have begun it.
func (a *server) beginFight(ctx context.Context, s *standing, now time.Time) error {
	if s.boss == nil {
		return store.ErrNotFound
	}
	if s.fight != nil && s.fight.Result == "" {
		return nil
	}
	if s.boss.HP == 0 || s.left == 0 {
		return store.ErrConflict
	}
	friends, stats := 0, map[string]int{}
	for id, f := range s.fought {
		if id != s.player.ID && f.Damage > 0 {
			friends++
		}
	}
	for k, v := range engine.Settle(s.player.Profile, s.player.Days, now).Stats { // as rusty as the screens show
		stats[k] = int(math.Round(v.Value * 10))
	}
	mine := s.fought[s.player.ID]
	mine.Fights++
	e := a.saveFight(ctx, s, mine, raid.Start(stats, s.boss.Level, friends, dice), 0)
	if e == nil && len(s.fought) == 0 { // The first fight of a week tidies up.
		e = a.s.ForgetRaids(ctx, s.boss.Party, utcDay(raid.After(s.boss.Week, -1)))
	}
	return e
}

// playRound does nothing when that round is already played: its answer got lost on the way and the player asks again.
func (a *server) playRound(ctx context.Context, s *standing, move raid.Move, round int) error {
	if s.fight == nil {
		return store.ErrNotFound
	}
	if round == s.fight.Round-1 || round == s.fight.Round && s.fight.Result != "" {
		return nil
	}
	if round != s.fight.Round {
		return store.ErrConflict
	}
	next, e := s.fight.Play(move, s.boss.HP, dice)
	if e != nil {
		return bad
	}
	mine := s.fought[s.player.ID]
	mine.Damage += next.Last.Damage
	return a.saveFight(ctx, s, mine, next, next.Last.Damage)
}

func (a *server) saveFight(ctx context.Context, s *standing, mine store.Fighter, f raid.Fight, hit int) error {
	b, e := json.Marshal(f)
	if e != nil {
		return e
	}
	mine.Fight = string(b)
	return a.s.SaveFight(ctx, *s.boss, s.player.ID, s.fought[s.player.ID].Fight, mine, hit)
}

// openChest pays for a win once a week: the items a Mystery Card can hold, and no XP, which only real life gives.
func (a *server) openChest(ctx context.Context, s *standing, now time.Time) error {
	if s.chest == "" {
		return store.ErrNotFound
	}
	p := s.player
	p.Claimed = maps.Clone(p.Claimed)
	p.Claimed["raid"] = s.chest
	p.MysterySeeds++
	p.HubTickets++
	return a.save(ctx, &p, nil, s.player.Revision, now)
}
