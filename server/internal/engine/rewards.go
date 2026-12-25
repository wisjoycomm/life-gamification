package engine

import (
	"strconv"
	"strings"
	"time"
)

// Rejection says why a readable intent earns nothing. The texts are part of the API (.docs/data-contracts.md).
type Rejection string

func (r Rejection) Error() string { return string(r) }

const (
	Invalid      Rejection = "invalid"
	UnknownQuest Rejection = "unknown_quest"
	NotLocked    Rejection = "not_locked"
	NoEffect     Rejection = "no_effect"
)

const (
	micro, standard, deep, milestone = 30, 90, 150, 240 // base XP
	answerPass, trialPass            = 60, 75           // lowest passing scores out of 100
)

type quest struct {
	stat   string
	base   int
	prompt bool // asks for a written answer, so it needs a score unless it is ticked by hand
}

// Minutes of deep work, which fill the Focus quota.
var deepWork = map[string]int{"int-focus": 25, "int-deep": 50, "int-synth": 90, "prof-drill": 30, "prof-ship": 60}

// What each Mystery Card holds.
var items = map[string]string{"mystery:0": "mysterySeeds", "mystery:1": "hubTickets", "mystery:2": "hubTickets", "mystery:3": "mysterySeeds"}

// Every quest the web can deal. Keep it equal to web/src/core-engine/quest-generator.ts:
// spec/intent-vectors.json has a row for each code, and both test suites check that none is missing.
var catalog = map[string]quest{
	"str-start":   {"STR", standard, false},
	"str-pr":      {"STR", deep, true},
	"str-hi":      {"STR", milestone, true},
	"end-walk":    {"END", standard, false},
	"end-cardio":  {"END", deep, false},
	"end-recover": {"END", micro, false},
	"dex-mob":     {"DEX", standard, false},
	"dex-agility": {"DEX", deep, true},
	"int-focus":   {"INT", standard, false},
	"int-deep":    {"INT", deep, true},
	"int-synth":   {"INT", milestone, true},
	"wis-vow":     {"WIS", standard, true},
	"wis-decide":  {"WIS", deep, true},
	"prof-drill":  {"PROF", standard, false},
	"prof-ship":   {"PROF", deep, true},
	"cha-reach":   {"CHA", standard, true},
	"cha-coop":    {"CHA", deep, false},
	"soul-step":   {"SOUL", standard, true},
	"soul-mirror": {"SOUL", deep, true},
	"mystery:0":   {"CHA", standard, true},
	"mystery:1":   {"END", micro, false},
	"mystery:2":   {"WIS", standard, true},
	"mystery:3":   {"SOUL", standard, true},
}

// Proof strength in percent.
var proofs = map[string]int{"self_check": 65, "timer_output": 100, "quiz_rubric": 105, "health_sync": 115, "artifact": 120, "friend_witness": 125}

// findQuest reads "<day>:<STAT>:<code>:<salt>" and "<day>:mystery:<STAT>:<index>:<salt>", and returns the quest and its code.
func findQuest(id string) (quest, string, bool) {
	part := strings.Split(id, ":")
	if len(part) == 5 && part[1] == "mystery" {
		part = []string{part[0], part[2], "mystery:" + part[3], part[4]}
	}
	if len(part) != 4 {
		return quest{}, "", false
	}
	_, badDay := time.Parse(time.DateOnly, part[0])
	_, badSalt := strconv.ParseUint(part[3], 10, 32)
	q, ok := catalog[part[2]]
	return q, part[2], ok && q.stat == part[1] && badDay == nil && badSalt == nil
}

func questDay(i Intent) string { return i.QuestID[:len(time.DateOnly)] }

// questXP uses whole numbers only, so a half rounds up here and in the TypeScript engine alike.
func questXP(base, proof int, stat float64, score int) int {
	band := 115
	switch v := tenths(stat); {
	case v < 20:
		band = 100
	case v < 30:
		band = 105
	case v < 50:
		band = 110
	}
	return (base*proof*band*(600+4*score) + 5_000_000) / 10_000_000
}

// Resolve turns what the player reports into a reward, or returns a Rejection. The XP depends on the
// stat at that moment, so resolve each intent just before applying it, on a settled profile.
// Keep in step with toAction in web/src/core-engine/intents.ts.
func Resolve(p Profile, days map[string]*Day, i Intent) (Facts, error) {
	passes := func(mark int) bool { return i.Score >= mark && i.Score <= 100 }
	unless := func(idle bool) (Facts, error) {
		if idle {
			return Facts{}, NoEffect
		}
		return Facts{}, nil
	}
	switch i.Kind {
	case "quest_complete":
		q, code, known := findQuest(i.QuestID)
		if !known {
			return Facts{}, UnknownQuest
		}
		proof, known := proofs[i.ProofType]
		byHand, score := i.ProofType == "self_check", 100
		if q.prompt && !byHand {
			if !passes(answerPass) {
				return Facts{}, Invalid
			}
			score = i.Score
		}
		if !known {
			return Facts{}, Invalid
		}
		f := Facts{StatKey: q.stat, XP: questXP(q.base, proof, p.Stats[q.stat].Value, score), Micro: q.base == micro || byHand, Minutes: deepWork[code]}
		// One item a day on the player's own calendar, which the quest carries in its ID.
		if day := questDay(i); isToday(day, i.OccurredAt) && (days[day] == nil || !days[day].Item) {
			f.Item = items[code]
		}
		return f, nil
	case "focus_complete":
		xp := map[int]int{25: 100, 50: 200, 90: 360}[i.DurationMinutes]
		if xp == 0 || (i.StatKey != "INT" && i.StatKey != "PROF") {
			return Facts{}, Invalid
		}
		return Facts{StatKey: i.StatKey, XP: xp, Minutes: i.DurationMinutes}, nil
	case "soul_step_meta":
		if !passes(answerPass) {
			return Facts{}, Invalid
		}
		return Facts{StatKey: "SOUL", XP: questXP(standard, proofs["quiz_rubric"], p.Stats["SOUL"].Value, i.Score)}, nil
	case "rank_up_attempt":
		s, known := p.Stats[i.StatKey]
		if !known || i.SessionID == "" || !passes(trialPass) {
			return Facts{}, Invalid
		}
		if !s.RankLocked || s.RankCeiling >= MaxStat {
			return Facts{}, NotLocked
		}
		return Facts{StatKey: i.StatKey, Passed: true}, nil
	case "focus_abandon":
		wis, today := p.Stats["WIS"], days[dateOf(i.OccurredAt)]
		// It never costs a level or a rank, and a bad day costs only once.
		return unless(tenths(wis.Value) <= 10*max(p.Level, wis.RankCeiling-1) || today != nil && today.Lapse)
	case "tempo_change":
		if i.TempoMode != "normal" && i.TempoMode != "sprint" && i.TempoMode != "recovery" {
			return Facts{}, Invalid
		}
		return unless(i.TempoMode == p.TempoMode)
	case "rest_day_activate":
		if !isToday(i.Day, i.OccurredAt) {
			return Facts{}, Invalid
		}
		rests := WeekQuotas(days, i.Day)["restDays"]
		return unless(i.Day <= p.MaintenanceDay || days[i.Day] != nil && days[i.Day].Rest || rests.Done >= rests.Target)
	case "seed_plant":
		return unless(p.MysterySeeds < 1)
	}
	return Facts{}, Invalid
}
