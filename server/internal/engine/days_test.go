package engine

import (
	"encoding/json"
	"errors"
	"maps"
	"os"
	"reflect"
	"slices"
	"testing"
	"time"
)

func TestDayVectors(t *testing.T) {
	data, err := os.ReadFile("../../../spec/day-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	type start struct {
		Profile
		Each  json.RawMessage
		Stats map[string]json.RawMessage `json:"stats"` // the tag lets it hide the field of Profile
		Days  map[string]*Day
	}
	var file struct {
		Start json.RawMessage
		Cases []struct {
			ID      string
			Start   json.RawMessage
			Intents []struct {
				Intent
				Refused Rejection
			}
			Until    time.Time
			Expected json.RawMessage
		}
	}
	must := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	must(json.Unmarshal(data, &file))
	if len(file.Cases) == 0 {
		t.Fatal("no day vectors")
	}
	for _, c := range file.Cases {
		t.Run(c.ID, func(t *testing.T) {
			var usual struct{ Each Stat }
			var s start
			must(json.Unmarshal(file.Start, &usual))
			must(json.Unmarshal(file.Start, &s))
			if c.Start != nil {
				s.Each = nil
				must(json.Unmarshal(c.Start, &s))
				if s.Each != nil {
					must(json.Unmarshal(s.Each, &usual.Each))
				}
			}
			p, days := s.Profile, map[string]*Day{}
			p.PeakLevel, p.Stats = p.Level, map[string]Stat{}
			for _, k := range axes {
				stat := usual.Each
				if s.Stats[k] != nil {
					must(json.Unmarshal(s.Stats[k], &stat))
				}
				p.Stats[k] = stat
			}
			for date, d := range s.Days {
				*on(days, date) = Day{Raw: d.Raw, Micro: map[string]int{}, Minutes: d.Minutes}
			}
			first := p
			for n, i := range c.Intents {
				i.ClientEventID = string(rune('a' + n))
				before := p.Stats["WIS"]
				settled := Settle(p, days, i.OccurredAt)
				f, err := Resolve(settled, days, i.Intent)
				var refused Rejection
				if err != nil && !errors.As(err, &refused) {
					t.Fatal(err)
				}
				if refused != i.Refused {
					t.Fatalf("intent %d: refused %q, want %q", n, refused, i.Refused)
				}
				if err == nil {
					if settled, err = Apply(settled, days, i.Intent, f); err != nil {
						t.Fatal(err)
					}
				}
				if p.Stats["WIS"] != before {
					t.Fatalf("intent %d changed the profile it was given", n)
				}
				if refused == "" {
					p = settled
				}
			}
			if !c.Until.IsZero() {
				early := Settle(p, days, c.Until.Add(-oneDay))
				p = Settle(p, days, c.Until)
				if early = Settle(early, days, c.Until); !reflect.DeepEqual(early, p) {
					t.Errorf("closing the days in two steps gives %+v, not %+v", early, p)
				}
			}
			want := struct {
				Profile
				Stats        map[string]json.RawMessage `json:"stats"`
				RestDays     []string
				ComebackPact *struct {
					TargetLevel int
					ExpiresAt   time.Time
					Waiting     bool
				} `json:"comebackPact"`
			}{Profile: first}
			must(json.Unmarshal(c.Expected, &want))
			for _, k := range axes {
				stat := first.Stats[k]
				if want.Stats[k] != nil {
					must(json.Unmarshal(want.Stats[k], &stat))
				}
				got := p.Stats[k]
				stat.LastActiveAt = got.LastActiveAt
				if got != stat {
					t.Errorf("%s: got %+v, want %+v", k, got, stat)
				}
			}
			type facts struct {
				Level, Peak, Mana, Seeds, Tickets int
				Tempo, Day                        string
			}
			of := func(p Profile) facts {
				return facts{p.Level, p.PeakLevel, p.Mana, p.MysterySeeds, p.HubTickets, p.TempoMode, p.MaintenanceDay}
			}
			if got := of(p); got != of(want.Profile) {
				t.Errorf("got %+v, want %+v", got, of(want.Profile))
			}
			pact, expected := p.ComebackPact, want.ComebackPact
			if active := pact != nil && pact.Active; active != (expected != nil) {
				t.Errorf("Comeback Pact %+v, want %+v", pact, expected)
			} else if active && (pact.TargetLevel != expected.TargetLevel || !pact.ExpiresAt.Equal(expected.ExpiresAt) || p.PactWaits() != expected.Waiting) {
				t.Errorf("Comeback Pact %+v (waits: %v), want %+v", pact, p.PactWaits(), expected)
			}
			maps.DeleteFunc(days, func(_ string, d *Day) bool { return !d.Rest })
			if rests := slices.Sorted(maps.Keys(days)); !slices.Equal(rests, want.RestDays) {
				t.Errorf("Rest Days %v, want %v", rests, want.RestDays)
			}
		})
	}
}
