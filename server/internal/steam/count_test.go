package steam

import (
	"reflect"
	"testing"
	"time"
)

func at(s string) time.Time {
	t, err := time.Parse("2006-01-02 15:04", s)
	if err != nil {
		panic(err)
	}
	return t
}

func TestCount(t *testing.T) {
	const w1, w2, w3 = "2026-12-21", "2026-12-28", "2027-01-04"
	c := Count{Week: w1}
	c.Look([]Game{{1, "Portal", 600, 120}}, true, w1, at("2026-12-23 10:00"))
	if c.Minutes() != 0 {
		t.Fatalf("counts what was played before the link: %+v", c)
	}
	c.SetLimit(5, at("2026-12-23 10:01"))
	if c.Limit != 0 || c.Next != 5 {
		t.Fatalf("a limit from the middle of a week counts from next Monday: %+v", c)
	}
	// Half-Life was last played long ago, so it was not in the first list.
	c.Look([]Game{{1, "Portal", 630, 150}, {2, "Half-Life", 9000, 45}}, true, w1, at("2026-12-24 10:00"))
	if want := []Played{{"Half-Life", 45}, {"Portal", 30}}; !reflect.DeepEqual(c.Games, want) {
		t.Fatalf("got %v", c.Games)
	}
	c.Look([]Game{{1, "Portal", 700, 200}, {2, "Half-Life", 9000, 45}}, true, w2, at("2026-12-28 00:03"))
	if c.Last != nil || c.Limit != 5 || c.Week != w2 || c.Minutes() != 0 {
		t.Fatalf("new week: %+v", c)
	}
	c.SetLimit(30, at("2026-12-30 09:00")) // Too late for this week.
	// Portal was not touched for two weeks and is gone from the list.
	c.Look([]Game{{2, "Half-Life", 9300, 345}}, true, w3, at("2027-01-04 00:04"))
	if !reflect.DeepEqual(c.Last, &Result{w2, 300, 5}) || !c.Last.Kept() || c.Limit != 30 {
		t.Fatalf("a kept week: %+v %+v", c, c.Last)
	}
	c.SetLimit(4, at("2027-01-04 08:00"))
	if c.Limit != 4 || c.Next != 4 {
		t.Fatalf("a limit from a Monday counts at once: %+v", c)
	}
	c.Look([]Game{{2, "Half-Life", 9541, 541}}, true, "2027-01-11", at("2027-01-11 00:01"))
	if c.Last == nil || c.Last.Kept() {
		t.Fatalf("one minute too much: %+v", c.Last)
	}
}

func TestCountWithGaps(t *testing.T) {
	const w1, w2, w3 = "2026-12-21", "2026-12-28", "2027-01-04"
	start := func() Count {
		c := Count{Week: w1}
		c.Look([]Game{{1, "Portal", 600, 120}}, true, w1, at("2026-12-21 10:00"))
		c.SetLimit(5, at("2026-12-21 10:00"))
		return c
	}
	c := start()
	if c.Limit != 5 {
		t.Fatalf("linked on a Monday: %+v", c)
	}
	c.Look(nil, false, w1, at("2026-12-23 10:00")) // Hidden for a moment.
	c.Look([]Game{{1, "Portal", 660, 180}}, true, w1, at("2026-12-24 10:00"))
	if c.Minutes() != 60 || c.Limit != 5 {
		t.Fatalf("the count goes on: %+v", c)
	}
	c.Look(nil, false, w2, at("2026-12-28 10:00"))
	if c.Last != nil || c.Limit != 0 || c.Next != 5 || !c.Since.IsZero() || c.Minutes() != 0 {
		t.Fatalf("hidden when the week ended: %+v", c)
	}
	c.Look([]Game{{1, "Portal", 800, 200}}, true, w2, at("2026-12-29 10:00"))
	if c.Limit != 0 || c.Minutes() != 0 || c.Since != at("2026-12-29 10:00") {
		t.Fatalf("visible again: %+v", c)
	}
	c.Look([]Game{{1, "Portal", 800, 200}}, true, w3, at("2027-01-04 10:00"))
	if c.Limit != 5 || c.Last != nil {
		t.Fatalf("the limit is back: %+v", c)
	}

	c = start()
	c.Look([]Game{{1, "Portal", 660, 60}}, true, "2027-01-11", at("2027-01-11 10:00"))
	if c.Last != nil || c.Limit != 5 {
		t.Fatalf("nobody looked for three weeks: %+v", c)
	}
}
