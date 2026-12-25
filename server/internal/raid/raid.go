// Package raid holds the rules of the weekly Boss Raid against the Chronos Wyrm. The server rolls every die,
// because a device could claim any damage. It reads no clock and no database: the caller stores each fight.
package raid

import (
	"errors"
	"math"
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

// Fight is one player's turn against the wyrm.
type Fight struct {
	Level   int                `json:"level"`   // of the wyrm
	Combat  map[string]float64 `json:"combat"`  // engine.CombatStats of the player when the fight began
	Friends int                `json:"friends"` // who had hit the wyrm by then
	Round   int                `json:"round"`   // the one to play now, from 1
	HP      int                `json:"hp"`
	Gauge   int                `json:"gauge"`  // of the Ultimate, up to 100
	Damage  int                `json:"damage"` // dealt so far
	Next    Stance             `json:"next,omitempty"`
	Last    *Exchange          `json:"last,omitempty"`
	Result  Result             `json:"result,omitempty"`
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

// Start begins a fight.
func Start(combat map[string]float64, level, friends int, dice Dice) Fight {
	return Fight{Level: level, Combat: combat, Friends: friends, Round: 1, HP: int(combat["hp"]), Next: stances[dice(len(stances))-1]}
}

// Play resolves one round against a wyrm with bossHP left. Last.Damage is what it loses.
func (f Fight) Play(m Move, bossHP int, dice Dice) (Fight, error) {
	if f.Result != "" || m == Ultimate && f.Gauge < fullGauge {
		return f, ErrMove
	}
	last := Exchange{Move: m, Stance: f.Next}
	lucky := func(percent string) bool { return float64(dice(100)) <= f.Combat[percent] }
	power, fill := f.Combat["physAtk"], int(f.Combat["ultimatePct"])
	switch m {
	case Strike:
		if f.Next == Scales {
			power /= 2
		}
	case Spell:
		power = f.Combat["magicAtk"]
		if f.Next == Ward {
			power /= 2
		}
	case Guard:
		power, fill = 0, 2*fill
	case Ultimate:
		power, fill = 3*max(power, f.Combat["magicAtk"]), 0
		f.Gauge = 0
	default:
		return f, ErrMove
	}
	f.Gauge = min(f.Gauge+fill, fullGauge)
	if power > 0 {
		if f.Next == Open {
			power *= 1.5
		}
		if last.Critical = lucky("critPct"); last.Critical {
			power *= 2
		}
		power *= 1 + f.Combat["auraPct"]*float64(f.Friends)/100
		last.Damage = vary(power, dice)
	}
	last.Damage = min(last.Damage, bossHP)
	f.Damage += last.Damage
	if last.Damage == bossHP {
		f.Last, f.Next, f.Result = &last, "", Won
		return f, nil
	}
	if f.Next == Claw || f.Next == Breath {
		last.Dodged = f.Next == Claw && lucky("evasionPct")
		if !last.Dodged {
			power := float64(20 + 12*f.Level)
			if f.Next == Breath {
				power *= 1 - f.Combat["resist"]/100
			}
			if m == Guard {
				power /= 4
			}
			last.Taken = vary(power, dice)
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

// vary turns power into a hit between half and one and a half times as strong.
func vary(power float64, dice Dice) int { return int(math.Round(power * float64(10+dice(20)) / 20)) }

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
