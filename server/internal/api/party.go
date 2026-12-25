package api

import (
	"context"
	"crypto/rand"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"life-gamification/server/internal/raid"
	"life-gamification/server/internal/realtime"
	"life-gamification/server/internal/store"
)

const (
	partySize = 8
	nameLimit = 40
)

// showParty replies with the player's party, or null without one.
func (a *server) showParty(w http.ResponseWriter, r *http.Request, id string) error {
	code, e := a.s.PartyOf(r.Context(), id)
	if errors.Is(e, store.ErrNotFound) {
		reply(w, nil)
		return nil
	}
	if e != nil {
		return e
	}
	v, e := a.hub.View(r.Context(), code, id)
	if e != nil {
		return e
	}
	reply(w, v)
	return nil
}

// party creates, joins or leaves one. Whoever knows the code can join: it is random and only members see it.
func (a *server) party(w http.ResponseWriter, r *http.Request, id string) error {
	ctx, op := r.Context(), r.PathValue("op")
	if op == "leave" {
		left, e := a.s.LeaveParty(ctx, id)
		if e != nil {
			return e
		}
		a.hub.Publish(ctx, left)
		w.WriteHeader(204)
		return nil
	}
	var in struct{ Code, Name string }
	if e := read(r, &in); e != nil {
		return e
	}
	m := store.PartyMember{UserID: id, ID: uuid.NewString(), JoinedAt: time.Now(), Name: visible(in.Name)}
	if m.Name == "" || utf8.RuneCountInString(m.Name) > nameLimit {
		return bad
	}
	var left string
	var e error
	switch op {
	case "create":
		in.Code = rand.Text()
		left, e = a.s.CreateParty(ctx, in.Code, m)
	case "join":
		left, e = a.s.JoinParty(ctx, in.Code, m, partySize)
	default:
		e = store.ErrNotFound
	}
	if e != nil {
		return e
	}
	if left != "" {
		a.hub.Publish(ctx, left)
	}
	a.hub.Publish(ctx, in.Code)
	return a.showParty(w, r, id)
}

// visible removes what has no form of its own: it could hide a name, or turn the text around it.
func visible(name string) string {
	const joiner = '\u200d' // between the parts of an emoji
	name = strings.Map(func(c rune) rune {
		if unicode.IsPrint(c) || c == joiner {
			return c
		}
		return -1
	}, name)
	return strings.Trim(name, " "+string(joiner))
}

// focused tells the player's party that a session was finished.
func (a *server) focused(ctx context.Context, id string) {
	if code, e := a.s.PartyOf(ctx, id); e == nil {
		a.hub.Publish(ctx, code)
	}
}

// roster reads a party with its raid and notes the days on which two members finished a Focus session. A day counts from
// the one a member joined on. The one before today is looked at again, because a device can report late.
// ponytail: it reads every member's whole profile; keep the last Focus day in party_members when that is slow.
func (a *server) roster(ctx context.Context, code string) (realtime.Roster, error) {
	var out realtime.Roster
	members, e := a.s.PartyMembers(ctx, code)
	if e != nil {
		return out, e
	}
	now := time.Now().UTC()
	boss, e := a.wyrm(ctx, code, len(members), now)
	if e != nil {
		return out, e
	}
	fought, e := a.s.Fighters(ctx, code, boss.Week)
	if e != nil {
		return out, e
	}
	out.Boss = realtime.Boss{Level: boss.Level, HP: boss.HP, MaxHP: boss.MaxHP, Ends: raid.After(boss.Week, 1)}
	today, yesterday := utcDay(now), utcDay(now.AddDate(0, 0, -1))
	focused := map[string]int{}
	for _, m := range members {
		p, e := a.load(ctx, m.UserID)
		if e != nil {
			return out, e
		}
		for _, day := range []string{yesterday, today} {
			if day >= utcDay(m.JoinedAt) && p.History[day].FocusMinutes > 0 {
				focused[day]++
			}
		}
		out.Members = append(out.Members, realtime.Member{User: m.UserID, ID: m.ID, Name: m.Name, Today: p.History[today].FocusMinutes > 0, Damage: fought[m.UserID].Damage})
	}
	for day, count := range focused {
		if count < 2 {
			continue
		}
		if e = a.s.AddPartyDay(ctx, code, day); e != nil {
			return out, e
		}
	}
	days, e := a.s.PartyDays(ctx, code)
	out.Streak = streak(days, now)
	return out, e
}

// streak counts the days in a row up to today, or up to yesterday while today is still open. Newest day first.
func streak(days []string, now time.Time) (n int) {
	if len(days) > 0 && days[0] != utcDay(now) {
		now = now.AddDate(0, 0, -1)
	}
	for n < len(days) && days[n] == utcDay(now.AddDate(0, 0, -n)) {
		n++
	}
	return n
}
