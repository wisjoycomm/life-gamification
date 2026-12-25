package api

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"life-gamification/server/internal/push"
	"life-gamification/server/internal/store"
)

const (
	deviceLimit = 20                  // reminders of one player
	patience    = 14 * 24 * time.Hour // without a sign of life, then reminders stop until the player comes back
	tooLate     = time.Hour           // after the time the player picked, for example because the server was down
	keepFor     = 4 * time.Hour       // while the device is off
)

// newSender loads the server's key for reminders. The first call makes it.
func newSender(ctx context.Context, s *store.Store) (push.Sender, error) {
	fresh, e := push.NewKey()
	if e != nil {
		return push.Sender{}, e
	}
	key, e := s.PushKey(ctx, fresh)
	if e != nil {
		return push.Sender{}, e
	}
	return push.NewSender(key)
}

// pushKey replies with what a browser needs to take messages from this server.
func (a *server) pushKey(w http.ResponseWriter, _ *http.Request, _ string) error {
	reply(w, map[string]string{"key": a.push.Public})
	return nil
}

// reminder saves the daily reminder of a device, or removes it. The app saves it again each time it opens.
func (a *server) reminder(w http.ResponseWriter, r *http.Request, id string) error {
	var in struct{ Endpoint, Time, Zone string }
	if e := read(r, &in); e != nil {
		return e
	}
	switch r.PathValue("op") {
	case "remove":
		if e := a.s.DeletePushDevice(r.Context(), in.Endpoint); e != nil {
			return e
		}
	case "save":
		at, e := time.Parse("15:04", in.Time)
		zone, unknown := time.LoadLocation(in.Zone)
		if e != nil || unknown != nil || in.Zone == "" || in.Zone == "Local" || !push.Known(in.Endpoint) {
			return bad
		}
		site := r.Header.Get("Origin")
		if !strings.HasPrefix(site, "https://") || len(site) > 300 {
			site = "https://localhost" // The app without HTTPS works on this computer only, so there is no address to give.
		}
		now, minute := time.Now(), at.Hour()*60+at.Minute()
		if e := a.s.SavePushDevice(r.Context(), store.PushDevice{Endpoint: in.Endpoint, UserID: id, Minute: minute, Zone: in.Zone, Site: site,
			OpenedAt: now, NextAt: nextReminder(minute, now.In(zone))}, deviceLimit); e != nil {
			return e
		}
	default:
		return store.ErrNotFound
	}
	w.WriteHeader(204)
	return nil
}

// nextReminder is the next time after now at which the clocks of now's zone show that minute of the day.
func nextReminder(minute int, now time.Time) time.Time {
	at := time.Date(now.Year(), now.Month(), now.Day(), 0, minute, 0, 0, now.Location())
	if !at.After(now) {
		at = time.Date(now.Year(), now.Month(), now.Day()+1, 0, minute, 0, 0, now.Location())
	}
	return at
}

// Remind sends the reminders that are due, every minute until ctx ends.
func Remind(ctx context.Context, s *store.Store) {
	sender, e := newSender(ctx, s)
	if e != nil {
		log.Printf("reminders are off: %v", e)
		return
	}
	a := &server{s: s, push: sender}
	tick := time.NewTicker(time.Minute)
	defer tick.Stop()
	for {
		a.remind(ctx, time.Now())
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

func (a *server) remind(ctx context.Context, now time.Time) {
	due, e := a.s.DuePushDevices(ctx, now)
	if e != nil {
		log.Printf("reminders: %v", e)
		return
	}
	var all sync.WaitGroup
	slots := make(chan struct{}, 8)
	for _, d := range due {
		slots <- struct{}{}
		all.Go(func() {
			if e := a.remindDevice(ctx, d, now); e != nil {
				log.Printf("reminder: %v", e)
			}
			<-slots
		})
	}
	all.Wait()
}

func (a *server) remindDevice(ctx context.Context, d store.PushDevice, now time.Time) error {
	zone, e := time.LoadLocation(d.Zone)
	if e != nil {
		return e
	}
	now = now.In(zone)
	// Tomorrow's time comes first. After a crash, or with a second server, nobody gets the same reminder twice.
	mine, e := a.s.MovePushDevice(ctx, d, nextReminder(d.Minute, now))
	if e != nil || !mine || now.Sub(d.NextAt) > tooLate {
		return e
	}
	p, e := a.load(ctx, d.UserID)
	if e != nil || !wantsReminder(p, d.OpenedAt, now) {
		return e
	}
	e = a.push.Send(ctx, d.Endpoint, d.Site, keepFor)
	if errors.Is(e, push.ErrGone) {
		return a.s.DeletePushDevice(ctx, d.Endpoint)
	}
	return e
}

// wantsReminder says whether the player has done nothing on the day of now, did not plan to rest on it and
// still plays: a reminder that is ignored for two weeks only annoys.
func wantsReminder(p player, opened, now time.Time) bool {
	today, last := now.Format(time.DateOnly), opened
	if p.Revision > 0 { // Before that nothing has ever been done.
		for _, s := range p.Stats {
			if s.LastActiveAt.In(now.Location()).Format(time.DateOnly) == today {
				return false
			}
			if s.LastActiveAt.After(last) {
				last = s.LastActiveAt
			}
		}
	}
	day := p.Days[today]
	return (day == nil || !day.Rest) && now.Sub(last) < patience
}
