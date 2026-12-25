package steam

import (
	"cmp"
	"slices"
	"time"
)

// Count is one week of a player on Steam. Steam only tells how long each game was played ever and in the last two
// weeks, so the totals from the start of the week are kept and compared.
type Count struct {
	Week  string      `json:"week"`            // its Monday (UTC), like "2026-12-21"
	Since time.Time   `json:"since,omitzero"`  // when Base was read; zero while Steam hides the playtime
	Base  map[int]int `json:"base,omitempty"`  // minutes ever, of each game played in the two weeks before
	Games []Played    `json:"games,omitempty"` // since then, the longest first
	Limit int         `json:"limit,omitempty"` // hours that the player allows for this week; 0 is no limit
	Next  int         `json:"next,omitempty"`  // hours a week from next Monday on
	Last  *Result     `json:"last,omitempty"`  // the week before, when it had a limit
}

// Played is how long a game was played in a week.
type Played struct {
	Name    string `json:"name"`
	Minutes int    `json:"minutes"`
}

// Result is a week with a limit that is over.
type Result struct {
	Week    string `json:"week"`
	Minutes int    `json:"minutes"`
	Limit   int    `json:"limit"`
}

// Kept says whether the player stayed within the limit.
func (r Result) Kept() bool { return r.Minutes <= 60*r.Limit }

// Minutes is how long the player played this week.
func (c Count) Minutes() (sum int) {
	for _, g := range c.Games {
		sum += g.Minutes
	}
	return sum
}

// Look brings the count up to date with what Steam says now. The first look in a new week closes the old one.
//
// ponytail: when that look comes late because the server was off, the time until then still counts for the old week.
func (c *Count) Look(games []Game, visible bool, week string, now time.Time) {
	if visible && !c.Since.IsZero() {
		c.Games = played(c.Base, games)
	}
	if c.Week != week {
		c.Last = nil
		// Steam looks back two weeks, so an older count has gaps.
		if visible && !c.Since.IsZero() && c.Limit > 0 && now.Sub(c.Since) < 14*24*time.Hour {
			c.Last = &Result{c.Week, c.Minutes(), c.Limit}
		}
		c.Week, c.Limit = week, c.Next
		c.Since, c.Base, c.Games = time.Time{}, nil, nil
		if !visible {
			c.Limit = 0 // Nobody can tell what is played until the player shows it again.
		}
	}
	if visible && c.Since.IsZero() {
		c.Since, c.Base = now, map[int]int{}
		for _, g := range games {
			c.Base[g.ID] = g.Ever
		}
	}
}

func played(base map[int]int, games []Game) []Played {
	var out []Played
	for _, g := range games {
		minutes := g.Lately // A game that is not in base was not played in the two weeks before, so this is all since then.
		if before, known := base[g.ID]; known {
			minutes = g.Ever - before
		}
		if minutes > 0 {
			out = append(out, Played{g.Name, minutes})
		}
	}
	slices.SortStableFunc(out, func(a, b Played) int { return cmp.Compare(b.Minutes, a.Minutes) })
	return out
}

// SetLimit takes a new weekly limit in hours, or 0 for none. It counts from next Monday, so nobody can move it once
// they know how the week goes. On a Monday it counts at once.
func (c *Count) SetLimit(hours int, now time.Time) {
	c.Next = hours
	if !c.Since.IsZero() && now.UTC().Format(time.DateOnly) == c.Week {
		c.Limit = hours
	}
}
