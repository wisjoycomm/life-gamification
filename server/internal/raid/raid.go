// Package raid holds the rules of the weekly Boss Raid against the Chronos Wyrm. The server rolls every die,
// because a device could claim any damage. It reads no clock and no database: the caller stores each fight.
package raid

import (
	"errors"
	"time"
)

const (
	Rounds    = 8 // in one fight
	MaxLevel  = 10
	fullGauge = 100
)

// Move is what the player does in a round.
type Move string

const (
	Strike   Move = "strike"   // hits with STR
	Spell    Move = "spell"    // hits with INT
	Guard    Move = "guard"    // no hit, a quarter of the damage, and the gauge fills twice as fast
	Ultimate Move = "ultimate" // three times the better hit, whatever the wyrm does. Needs a full gauge
)

// Stance is what the wyrm does in a round. The player sees it before choosing a move.
type Stance string

const (
	Claw   Stance = "claw"   // an attack that DEX can dodge
	Breath Stance = "breath" // an attack that WIS weakens
	Scales Stance = "scales" // halves a Strike
	Ward   Stance = "ward"   // halves a Spell
	Open   Stance = "open"   // is hurt half as much again
)

// Attacks come up twice as often as the rest.
var stances = [...]Stance{Claw, Claw, Breath, Breath, Scales, Ward, Open}

// Result is how a fight ended. It is empty while the fight runs.
type Result string

const (
	Won  Result = "won"  // The wyrm has no health left.
	Fell Result = "fell" // The player has no health left.
	Over Result = "over" // All rounds are played.
)

// ErrMove means that this move is not possible now.
var ErrMove = errors.New("raid: move not possible")

// Fight is one player's turn against the wyrm. The stats are in tenths and stay as they were at the start.
type Fight struct {
	Level  int            `json:"level"` // of the wyrm
	Stats  map[string]int `json:"stats"`
	Aura   int            `json:"aura"`  // from friends who have fought this week, in tenths of a percent
	Round  int            `json:"round"` // the one to play now, from 1
	HP     int            `json:"hp"`
	MaxHP  int            `json:"maxHp"`
	Gauge  int            `json:"gauge"`  // of the Ultimate, up to 100
	Damage int            `json:"damage"` // dealt so far
	Next   Stance         `json:"next,omitempty"`
	Last   *Exchange      `json:"last,omitempty"`
	Result Result         `json:"result,omitempty"`
}

// Exchange is what happened in the last round.
type Exchange struct {
	Move     Move   `json:"move"`
	Critical bool   `json:"critical"`
	Damage   int    `json:"damage"`
	Stance   Stance `json:"stance"`
	Dodged   bool   `json:"dodged"`
	Taken    int    `json:"taken"`
}

// Dice returns a number from 1 to n.
type Dice func(n int) int

// Start begins a fight. friends counts the other members who have fought this week.
func Start(stats map[string]int, level, friends int, dice Dice) Fight {
	hp := 10 * stats["END"]
	return Fight{Level: level, Stats: stats, Aura: stats["CHA"] * friends, Round: 1, HP: hp, MaxHP: hp, Next: stances[dice(len(stances))-1]}
}

// Play resolves one round against a wyrm with bossHP left. Last.Damage is what it loses.
func (f Fight) Play(m Move, bossHP int, dice Dice) (Fight, error) {
	if f.Result != "" || m == Ultimate && f.Gauge < fullGauge {
		return f, ErrMove
	}
	last := Exchange{Move: m, Stance: f.Next}
	if m == Guard {
		f.Gauge += 2 * f.fill()
	} else {
		power, percent := f.Stats["STR"], 100
		switch m {
		case Strike:
			if f.Next == Scales {
				percent = 50
			}
		case Spell:
			power = f.Stats["INT"]
			if f.Next == Ward {
				percent = 50
			}
		case Ultimate:
			power, percent = max(power, f.Stats["INT"]), 300
			f.Gauge = -f.fill() // It starts to fill in the next round.
		default:
			return f, ErrMove
		}
		if f.Next == Open {
			percent = percent * 3 / 2
		}
		if last.Critical = dice(20) > 20-f.Stats["PROF"]/5; last.Critical {
			percent *= 2
		}
		last.Damage = power * (10 + dice(20)) * percent * (1000 + f.Aura) / 200_000
		f.Gauge += f.fill()
	}
	f.Gauge = min(f.Gauge, fullGauge)
	last.Damage = min(last.Damage, bossHP)
	f.Damage += last.Damage
	if last.Damage == bossHP {
		f.Last, f.Next, f.Result = &last, "", Won
		return f, nil
	}
	if f.Next == Claw || f.Next == Breath {
		last.Dodged = f.Next == Claw && dice(20) <= f.Stats["DEX"]/5
		if !last.Dodged {
			last.Taken = (20 + 12*f.Level) * (10 + dice(20)) / 20
			if f.Next == Breath {
				last.Taken = last.Taken * (100 - f.Stats["WIS"]) / 100
			}
			if m == Guard {
				last.Taken /= 4
			}
		}
		f.HP = max(0, f.HP-last.Taken)
	}
	f.Last, f.Next = &last, ""
	switch {
	case f.HP == 0:
		f.Result = Fell
	case f.Round == Rounds:
		f.Result = Over
	default:
		f.Round++
		f.Next = stances[dice(len(stances))-1]
	}
	return f, nil
}

// fill is what the gauge gains in a round.
func (f Fight) fill() int { return 10 + f.Stats["SOUL"] }

// Week returns the Monday (UTC) on which the raid of that moment began.
func Week(at time.Time) string {
	at = at.UTC()
	return at.AddDate(0, 0, -(int(at.Weekday())+6)%7).Format(time.DateOnly)
}

// After returns the day so many weeks after that Monday, at midnight (UTC). After(week, 1) is when its raid ends.
func After(week string, weeks int) time.Time {
	start, _ := time.Parse(time.DateOnly, week)
	return start.AddDate(0, 0, 7*weeks)
}

// NextLevel is the wyrm's level some weeks after a raid. A win makes it stronger, and each week without one weaker.
func NextLevel(level int, won bool, weeks int) int {
	if won {
		level, weeks = min(level+1, MaxLevel), weeks-1
	}
	return max(level-weeks, 1)
}

// MaxHP grows more slowly than the party, so a fuller party needs fewer fights from each member.
func MaxHP(level, members int) int { return 135 * level * (9 + level) * (members + 1) }
