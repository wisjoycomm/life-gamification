package raid

import (
	"errors"
	"math/rand/v2"
	"reflect"
	"testing"
	"time"

	"life-gamification/server/internal/engine"
)

// hero has every stat at one value, except for the changes.
func hero(value float64, changes map[string]float64) map[string]float64 {
	p := engine.Profile{Stats: map[string]engine.Stat{}}
	for _, k := range []string{"STR", "END", "DEX", "INT", "WIS", "PROF", "CHA", "SOUL"} {
		p.Stats[k] = engine.Stat{Value: value}
	}
	for k, v := range changes {
		p.Stats[k] = engine.Stat{Value: v}
	}
	return p.CombatStats()
}

// rigged dice show these numbers in turn, and then always the last one.
func rigged(numbers ...int) Dice {
	return func(int) int {
		n := numbers[0]
		if len(numbers) > 1 {
			numbers = numbers[1:]
		}
		return n
	}
}

func TestEachStatCounts(t *testing.T) {
	type stats = map[string]float64
	// Dice in the order of a round: critical hit, strength of the hit, dodge (claw only), strength of an attack that lands, next stance.
	for name, c := range map[string]struct {
		change  stats
		friends int
		stance  Stance
		gauge   int
		move    Move
		dice    []int
		damage  int
		taken   int
	}{
		"strike":            {stats{"STR": 2}, 0, Claw, 0, Strike, []int{99, 10, 99, 10, 1}, 200, 32},
		"weak hit":          {nil, 0, Claw, 0, Strike, []int{99, 1, 99, 1, 1}, 55, 18},
		"spell":             {stats{"INT": 3}, 0, Claw, 0, Spell, []int{99, 10, 99, 10, 1}, 300, 32},
		"PROF is critical":  {stats{"PROF": 5.6}, 0, Claw, 0, Strike, []int{56, 10, 99, 10, 1}, 200, 32},
		"PROF is too low":   {stats{"PROF": 5.6}, 0, Claw, 0, Strike, []int{57, 10, 99, 10, 1}, 100, 32},
		"DEX dodges a claw": {stats{"DEX": 5.6}, 0, Claw, 0, Strike, []int{99, 10, 56, 1}, 100, 0},
		"DEX is too low":    {stats{"DEX": 5.6}, 0, Claw, 0, Strike, []int{99, 10, 57, 10, 1}, 100, 32},
		"WIS weakens":       {stats{"WIS": 5}, 0, Breath, 0, Strike, []int{99, 10, 10, 1}, 100, 16},
		"CHA needs friends": {stats{"CHA": 5}, 0, Claw, 0, Strike, []int{99, 10, 99, 10, 1}, 100, 32},
		"CHA with friends":  {stats{"CHA": 5}, 4, Claw, 0, Strike, []int{99, 10, 99, 10, 1}, 120, 32},
		"guard":             {nil, 0, Claw, 0, Guard, []int{99, 10, 1}, 0, 8},
		"scales":            {nil, 0, Scales, 0, Strike, []int{99, 10, 1}, 50, 0},
		"scales and spell":  {nil, 0, Scales, 0, Spell, []int{99, 10, 1}, 100, 0},
		"ward":              {nil, 0, Ward, 0, Spell, []int{99, 10, 1}, 50, 0},
		"ward and strike":   {nil, 0, Ward, 0, Strike, []int{99, 10, 1}, 100, 0},
		"open":              {nil, 0, Open, 0, Strike, []int{99, 10, 1}, 150, 0},
		"ultimate":          {stats{"INT": 2}, 0, Ward, 100, Ultimate, []int{99, 10, 1}, 600, 0},
	} {
		f := Start(hero(1, c.change), 1, c.friends, rigged(1))
		f.Next, f.Gauge = c.stance, c.gauge
		got, err := f.Play(c.move, 1000, rigged(c.dice...))
		if err != nil || got.Last.Damage != c.damage || got.Last.Taken != c.taken || got.HP != 100-c.taken || got.Damage != c.damage {
			t.Errorf("%s: %+v (last %+v), %v; want damage %d, taken %d", name, got, got.Last, err, c.damage, c.taken)
		}
	}
}

func TestGaugeFillsWithSoul(t *testing.T) {
	f := Start(hero(1, map[string]float64{"SOUL": 2}), 1, 0, rigged(5)) // Scales in every round: nothing hurts.
	for i, want := range []struct {
		move  Move
		gauge int
	}{{Strike, 30}, {Guard, 90}, {Spell, 100}, {Ultimate, 0}, {Strike, 30}} {
		var err error
		if f, err = f.Play(want.move, 1<<30, rigged(5)); err != nil || f.Gauge != want.gauge {
			t.Fatalf("round %d, %s: gauge %d, %v; want %d", i+1, want.move, f.Gauge, err, want.gauge)
		}
	}
	for _, move := range []Move{Ultimate, "", "bite"} {
		if got, err := f.Play(move, 1<<30, rigged(5)); !errors.Is(err, ErrMove) || !reflect.DeepEqual(got, f) {
			t.Fatalf("%q changed the fight: %+v, %v", move, got, err)
		}
	}
}

func TestFightEnds(t *testing.T) {
	f := Start(hero(1, nil), 1, 0, rigged(5))
	won, _ := f.Play(Strike, 40, rigged(99, 10)) // The hit is worth 50, but no more than 40 are left.
	if won.Result != Won || won.Last.Damage != 40 || won.Damage != 40 || won.Next != "" {
		t.Fatalf("the last blow: %+v", won)
	}
	last := f
	for range Rounds {
		last, _ = last.Play(Strike, 1<<30, rigged(5))
	}
	if last.Result != Over || last.Round != Rounds {
		t.Fatalf("after all rounds: %+v", last)
	}
	f.Next, f.HP = Claw, 10
	fell, _ := f.Play(Strike, 1<<30, rigged(99, 1, 99, 1))
	if fell.Result != Fell || fell.HP != 0 {
		t.Fatalf("without health: %+v", fell)
	}
	for _, f := range []Fight{won, last, fell} {
		if _, err := f.Play(Strike, 1<<30, rigged(5)); !errors.Is(err, ErrMove) {
			t.Fatalf("a fight goes on after its end: %+v", f)
		}
	}
}

// Who plays well needs about three fights for the first wyrm with starting stats, and choosing pays off.
func TestBalance(t *testing.T) {
	r := rand.New(rand.NewPCG(1, 2))
	dice := func(n int) int { return r.IntN(n) + 1 }
	hasty := func(Fight) Move { return Strike }
	clever := func(f Fight) Move {
		switch {
		case f.Gauge == fullGauge:
			return Ultimate
		case (f.Next == Claw || f.Next == Breath) && f.HP <= 26+16*f.Level:
			return Guard
		case f.Next == Scales:
			return Spell
		}
		return Strike
	}
	fights := func(stats float64, level, members int, choose func(Fight) Move) float64 {
		sum := 0
		for range 2000 {
			f := Start(hero(stats, nil), level, members-1, dice)
			for f.Result == "" {
				f, _ = f.Play(choose(f), 1<<30, dice)
			}
			sum += f.Damage
		}
		return float64(MaxHP(level, members)) * 2000 / float64(sum*members)
	}
	for name, c := range map[string]struct{ got, low, high float64 }{
		"alone at the start":         {fights(1, 1, 1, clever), 2.4, 3.2},
		"four friends at the start":  {fights(1, 1, 4, clever), 1.4, 2},
		"alone, always striking":     {fights(1, 1, 1, hasty), 3.4, 4.2},
		"alone with 3.0, level 6":    {fights(3, 6, 1, clever), 4.5, 6},
		"eight with 3.0, level 10":   {fights(3, 10, 8, clever), 5, 7},
		"alone with 1.0 at the peak": {fights(1, 10, 1, clever), 50, 150},
	} {
		if c.got < c.low || c.got > c.high {
			t.Errorf("%s: %.1f fights each, want %.1f to %.1f", name, c.got, c.low, c.high)
		}
	}
}

func TestWeekStartsOnMonday(t *testing.T) {
	for at, want := range map[string]string{
		"2026-12-20T23:59:59Z":      "2026-12-14",
		"2026-12-21T00:00:00Z":      "2026-12-21",
		"2026-12-21T01:00:00+07:00": "2026-12-14", // still Sunday in UTC
		"2026-12-27T23:59:59Z":      "2026-12-21",
		"2027-01-01T12:00:00Z":      "2026-12-28",
	} {
		moment, _ := time.Parse(time.RFC3339, at)
		if got := Week(moment); got != want {
			t.Errorf("Week(%s) = %s, want %s", at, got, want)
		}
		if end := After(want, 1); !end.After(moment) || end.Sub(moment) > 7*24*time.Hour || end.Weekday() != time.Monday {
			t.Errorf("the raid of %s ends at %s", at, end)
		}
	}
}

func TestNextLevel(t *testing.T) {
	for _, c := range []struct {
		level int
		won   bool
		weeks int
		want  int
	}{{1, true, 1, 2}, {1, false, 1, 1}, {5, false, 1, 4}, {5, true, 2, 5}, {5, true, 4, 3}, {5, false, 9, 1}, {MaxLevel, true, 1, MaxLevel}, {MaxLevel, true, 2, 9}} {
		if got := NextLevel(c.level, c.won, c.weeks); got != c.want {
			t.Errorf("%+v: got %d", c, got)
		}
	}
}
