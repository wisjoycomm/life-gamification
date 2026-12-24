package api

import (
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"life-gamification/server/internal/engine"
	"life-gamification/server/internal/store"
)

const device = "https://fcm.googleapis.com/fcm/send/"

type serviceFunc func(*http.Request) (*http.Response, error)

func (f serviceFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestReminderRoutes(t *testing.T) {
	s, _, register := friends(t)
	an, lan := register(), register()
	an.call("GET", "push", nil, 200)
	save := func(p person, endpoint, at, zone string, status int) {
		t.Helper()
		p.call("POST", "push/save", obj{"endpoint": endpoint, "time": at, "zone": zone}, status)
	}
	for _, wrong := range [][3]string{
		{"https://example.com/hook", "20:00", "UTC"}, {"", "20:00", "UTC"}, {device + "a", "24:00", "UTC"}, {device + "a", "", "UTC"},
		{device + "a", "20:00", ""}, {device + "a", "20:00", "Local"}, {device + "a", "20:00", "Mars/Base"}, {device + "a", "20:00", "../../etc/passwd"},
	} {
		save(an, wrong[0], wrong[1], wrong[2], 400)
	}
	an.call("POST", "push/other", obj{}, 404)
	signedOut := lan
	signedOut.cookie = &http.Cookie{Name: "none", Value: "none"}
	signedOut.call("GET", "push", nil, 401)
	save(signedOut, device+"a", "20:00", "UTC", 401)

	devices := func() (out string) {
		t.Helper()
		all, e := s.DuePushDevices(t.Context(), time.Now().AddDate(0, 0, 2))
		if e != nil {
			t.Fatal(e)
		}
		for _, d := range all {
			if wait := time.Until(d.NextAt); wait <= 0 || wait > 25*time.Hour || time.Since(d.OpenedAt) > time.Minute {
				t.Errorf("next %v, opened %v", d.NextAt, d.OpenedAt)
			}
			at, _ := time.LoadLocation(d.Zone)
			out += fmt.Sprintln(d.UserID, strings.TrimPrefix(d.Endpoint, device), d.Minute, d.NextAt.In(at).Format("15:04"), d.Site)
		}
		return out
	}
	save(an, device+"a", "20:05", "Asia/Ho_Chi_Minh", 204)
	if got := devices(); got != "player1 a 1205 20:05 https://localhost\n" {
		t.Fatal(got)
	}
	save(an, device+"a", "07:00", "UTC", 204)  // another time
	save(lan, device+"a", "08:00", "UTC", 204) // the same browser, another player
	if got := devices(); got != "player2 a 480 08:00 https://localhost\n" {
		t.Fatal(got)
	}
	lan.call("POST", "push/remove", obj{"endpoint": device + "a"}, 204)
	lan.call("POST", "push/remove", obj{"endpoint": device + "a"}, 204)
	if got := devices(); got != "" {
		t.Fatal(got)
	}
	for n := range deviceLimit {
		save(an, fmt.Sprint(device, n), "20:00", "UTC", 204)
	}
	save(an, device+"one-more", "20:00", "UTC", 409)
	save(an, device+"3", "21:00", "UTC", 204)
	save(lan, device+"one-more", "20:00", "UTC", 204)
}

func TestReminders(t *testing.T) {
	s, _, register := friends(t)
	register()
	sender, e := newSender(t.Context(), s)
	if e != nil {
		t.Fatal(e)
	}
	sent, status := 0, 201
	sender.Client.Transport = serviceFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != device+"a" {
			t.Errorf("sent to %s", r.URL)
		}
		sent++
		return &http.Response{StatusCode: status, Status: fmt.Sprint(status), Body: io.NopCloser(strings.NewReader(""))}, nil
	})
	a := &server{s: s, push: sender}
	hanoi, _ := time.LoadLocation("Asia/Ho_Chi_Minh")
	start := time.Now().In(hanoi)
	at := func(day, hour, minute int) time.Time {
		return time.Date(start.Year(), start.Month(), start.Day()+day, hour, minute, 0, 0, hanoi)
	}
	opens := func(now time.Time) {
		t.Helper()
		if e := s.SavePushDevice(t.Context(), store.PushDevice{Endpoint: device + "a", UserID: "player1", Minute: 20 * 60, Zone: "Asia/Ho_Chi_Minh",
			Site: "https://life.example", OpenedAt: now, NextAt: nextReminder(20*60, now)}, deviceLimit); e != nil {
			t.Fatal(e)
		}
	}
	expect := func(what string, now time.Time, want int) {
		t.Helper()
		sent = 0
		a.remind(t.Context(), now)
		if sent != want {
			t.Fatalf("%s: sent %d, want %d", what, sent, want)
		}
	}

	opens(at(0, 9, 0))
	expect("before the time", at(0, 19, 59), 0)
	expect("a new player who has done nothing yet", at(0, 20, 0), 1)
	expect("a minute later", at(0, 20, 1), 0)
	expect("the next day", at(1, 20, 0), 1)
	expect("the server was down for a while", at(2, 20, 59), 1)
	expect("the server was down for too long", at(3, 21, 1), 0)
	status = 500
	expect("the push service has a problem", at(4, 20, 0), 1)
	status = 201
	expect("it works again", at(5, 20, 0), 1)

	// Midnight in Hanoi is 17:00 UTC, so this session is on the same day only on the player's clock.
	p, e := a.load(t.Context(), "player1")
	if e != nil {
		t.Fatal(e)
	}
	stat := p.Stats["INT"]
	stat.LastActiveAt = at(6, 0, 30)
	p.Stats["INT"] = stat
	p.Days[at(7, 0, 0).Format(time.DateOnly)] = &engine.Day{Rest: true}
	for k, v := range p.Stats {
		if k != "INT" {
			v.LastActiveAt = at(-1, 0, 0)
			p.Stats[k] = v
		}
	}
	if e = a.save(t.Context(), &p, nil, 0, time.Now()); e != nil {
		t.Fatal(e)
	}
	expect("something done today", at(6, 20, 0), 0)
	expect("a Rest Day", at(7, 20, 0), 0)
	expect("the day after", at(8, 20, 0), 1)
	for day := 9; day < 20; day++ {
		expect("less than two weeks", at(day, 20, 0), 1)
	}
	expect("two weeks", at(20, 20, 0), 0)
	opens(at(30, 12, 0))
	expect("back again", at(30, 20, 0), 1)

	status = 410
	expect("the device has unsubscribed", at(31, 20, 0), 1)
	status = 201
	expect("it is forgotten", at(32, 20, 0), 0)
}

func TestNextReminder(t *testing.T) {
	york, e := time.LoadLocation("America/New_York")
	if e != nil {
		t.Fatal(e)
	}
	for _, c := range [][3]string{
		{"2027-02-10T08:00:00-05:00", "20:00", "2027-02-10T20:00:00-05:00"},
		{"2027-02-10T20:00:00-05:00", "20:00", "2027-02-11T20:00:00-05:00"},
		{"2027-02-28T23:59:59-05:00", "00:00", "2027-03-01T00:00:00-05:00"},
		{"2027-03-13T20:00:00-05:00", "20:00", "2027-03-14T20:00:00-04:00"}, // 23 hours: summer time starts
		{"2027-11-06T20:00:00-04:00", "20:00", "2027-11-07T20:00:00-05:00"}, // 25 hours
	} {
		now, _ := time.Parse(time.RFC3339, c[0])
		at, _ := time.Parse("15:04", c[1])
		if got := nextReminder(at.Hour()*60+at.Minute(), now.In(york)).Format(time.RFC3339); got != c[2] {
			t.Errorf("%s after %s: %s, want %s", c[1], c[0], got, c[2])
		}
	}
	// On that night 02:30 does not exist. Any time close to it will do, as long as it moves on.
	now, _ := time.Parse(time.RFC3339, "2027-03-14T00:00:00-05:00")
	if first := nextReminder(150, now.In(york)); first.Sub(now) > 4*time.Hour || !nextReminder(150, first).After(first) {
		t.Errorf("02:30: %v", first)
	}
}
