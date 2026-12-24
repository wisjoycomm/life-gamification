// Package engine replays a player's ordered activities without reading the clock.
package engine

import (
	"errors"
	"fmt"
	"maps"
	"math"
	"slices"
	"time"
)

const MaxStat = 6

var axes = [...]string{"STR", "END", "DEX", "INT", "WIS", "PROF", "CHA", "SOUL"}

type Stat struct {
	Value        float64   `json:"value"`
	XP           int       `json:"xp"`
	RankCeiling  int       `json:"rankCeiling"`
	RankLocked   bool      `json:"rankLocked"`
	LastActiveAt time.Time `json:"lastActiveAt"`
	RustState    string    `json:"rustState"`
}
type Pact struct {
	Active      bool      `json:"active"`
	TargetLevel int       `json:"targetLevel"`
	Multiplier  float64   `json:"multiplier"`
	ExpiresAt   time.Time `json:"expiresAt"`
}
type Profile struct {
	ID           string          `json:"id"`
	DisplayName  string          `json:"displayName"`
	Profession   string          `json:"profession"`
	Level        int             `json:"level"`
	PeakLevel    int             `json:"peakLevel"`
	Stats        map[string]Stat `json:"stats"`
	Mana         int             `json:"mana"`
	Shards       int             `json:"shards"`
	TempoMode    string          `json:"tempoMode"`
	Difficulty   string          `json:"difficulty"`
	ComebackPact *Pact           `json:"comebackPact"`
	ActiveTitle  string          `json:"activeTitle"`
	Revision     int             `json:"revision"`
	UpdatedAt    time.Time       `json:"updatedAt"`
}
type Quota struct {
	Done   int `json:"done"`
	Target int `json:"target"`
}
type WeeklyPlan struct {
	TempoMode string           `json:"tempoMode"`
	Quotas    map[string]Quota `json:"quotas"`
}
type Intent struct {
	ClientEventID   string    `json:"clientEventId"`
	Kind            string    `json:"kind"`
	StatKey         string    `json:"statKey"`
	QuestID         string    `json:"questId"`
	SessionID       string    `json:"sessionId"`
	SkillID         string    `json:"skillId"`
	ProofType       string    `json:"proofType"`
	Score           int       `json:"score"`
	DurationMinutes int       `json:"durationMinutes"`
	OccurredAt      time.Time `json:"occurredAt"`
}

// Facts come from server-side quest definitions, verified trials or the skill store.
// Never decode Facts from the client request. StatKey binds the award to its axis.
type Facts struct {
	StatKey       string
	XP            int
	Micro, Passed bool
	Masteries     []float64
}

// Day counts what one UTC day already paid out, in the same shape as Day in web/src/core-engine/index.ts.
type Day struct {
	Credited int            `json:"credited"`
	Raw      map[string]int `json:"raw"`
	Micro    map[string]int `json:"micro"`
}

func threshold(v int) int {
	switch {
	case v < 20:
		return 100
	case v < 30:
		return 125
	case v < 50:
		return 150
	case v < 80:
		return 200
	}
	return 250
}
func tenths(v float64) int { return int(math.Round(v * 10)) }

func (d *Day) credit(key string, f Facts, recovering bool) int {
	if f.Micro && d.Micro[key] >= 3 {
		return 0
	}
	raw := d.Raw[key]
	end := min(600, raw+min(600, f.XP))
	d.Raw[key] = end
	credit := min(400, end) - min(400, raw) + (max(400, end)-max(400, raw))/2
	if recovering {
		credit = credit * 3 / 2
	}
	credit = min(credit, 1800-d.Credited)
	d.Credited += credit
	if f.Micro && credit > 0 {
		d.Micro[key]++
	}
	return credit
}
func portfolio(masteries []float64) (int, error) {
	values := make([]int, 0, len(masteries))
	for _, v := range masteries {
		if !(v >= 0 && v <= 10) {
			return 0, errors.New("invalid mastery")
		}
		values = append(values, tenths(v))
	}
	slices.Sort(values)
	slices.Reverse(values)
	weights := [...]int{55, 25, 12}
	total, breadth := 1000, 0
	for i, v := range values {
		if i < len(weights) {
			total += v * weights[i]
		} else {
			breadth = min(800, breadth+3*v)
		}
	}
	return min(MaxStat*10, (total+breadth+50)/100), nil
}

// levels only promotes. Demotion happens in maintain, as in the TypeScript engine.
func (p *Profile) levels() {
	sum, low := 0, 100
	for _, k := range axes {
		v := tenths(p.Stats[k].Value)
		sum += v
		low = min(low, v)
	}
	for next := p.Level + 1; low >= next*10 && sum >= 180+(next-2)*80; next++ {
		p.Level = next
	}
	p.PeakLevel = max(p.PeakLevel, p.Level)
}
func (p *Profile) expire(at time.Time) {
	if c := p.ComebackPact; c != nil && c.Active && !at.Before(c.ExpiresAt) {
		copy := *c
		copy.Active = false
		p.ComebackPact = &copy
	}
}

// Apply credits one resolved intent. It adds to the UTC-day counters in days, so keep them between calls:
// they enforce the daily caps. On an error nothing has changed.
func Apply(p Profile, days map[string]*Day, i Intent, f Facts) (Profile, error) {
	if i.ClientEventID == "" || i.OccurredAt.IsZero() {
		return Profile{}, errors.New("missing event identity or timestamp")
	}
	if len(p.Stats) != len(axes) {
		return Profile{}, errors.New("expected eight stats")
	}
	for _, k := range axes {
		if _, ok := p.Stats[k]; !ok {
			return Profile{}, fmt.Errorf("missing stat %s", k)
		}
	}
	s, ok := p.Stats[f.StatKey]
	if !ok || (i.StatKey != "" && i.StatKey != f.StatKey) {
		return Profile{}, errors.New("invalid reward axis")
	}
	p.Stats = maps.Clone(p.Stats)
	p.expire(i.OccurredAt)
	switch i.Kind {
	case "quest_complete", "focus_complete", "soul_step_meta":
		if f.XP <= 0 {
			return Profile{}, errors.New("invalid reward")
		}
		date := i.OccurredAt.UTC().Format(time.DateOnly)
		d := days[date]
		if d == nil {
			d = &Day{Raw: map[string]int{}, Micro: map[string]int{}}
			days[date] = d
		}
		s.XP += d.credit(f.StatKey, f, p.ComebackPact != nil && p.ComebackPact.Active)
		cap := min(s.RankCeiling, MaxStat) * 10
		v := tenths(s.Value)
		for !s.RankLocked && v < cap && s.XP >= threshold(v) {
			s.XP -= threshold(v)
			v++
		}
		s.Value = float64(v) / 10
		s.RankLocked = v >= cap
		if s.RankLocked {
			p.Mana += s.XP / 100
			s.XP = 0
		}
	case "rank_up_attempt":
		if i.SessionID == "" {
			return Profile{}, errors.New("missing trial")
		}
		if f.Passed && s.RankLocked && s.RankCeiling < MaxStat {
			s.RankCeiling++
			s.RankLocked = false
		}
	case "prof_practice":
		if i.SkillID == "" || f.StatKey != "PROF" || len(f.Masteries) == 0 {
			return Profile{}, errors.New("invalid practice")
		}
		v, err := portfolio(f.Masteries)
		if err != nil {
			return Profile{}, err
		}
		cap := min(s.RankCeiling, MaxStat) * 10
		s.Value = float64(min(v, cap)) / 10
		s.RankLocked = v >= cap
	default:
		return Profile{}, fmt.Errorf("unsupported intent %q", i.Kind)
	}
	if i.OccurredAt.After(s.LastActiveAt) {
		s.LastActiveAt = i.OccurredAt
	}
	s.RustState = "active"
	p.Stats[f.StatKey] = s
	p.levels()
	p.Revision++
	p.UpdatedAt = i.OccurredAt
	return p, nil
}

// Replay starts with empty UTC daily counters. Supply the entire event sequence
// since the snapshot (including the start of the first day for cap accounting).
// A nonzero evaluateAt requests one maintenance tick after the last intent.
func Replay(p Profile, plan WeeklyPlan, intents []Intent, resolve func(Intent) (Facts, error), evaluateAt time.Time) (Profile, error) {
	days := map[string]*Day{}
	seen := map[string]bool{}
	for _, i := range intents {
		if seen[i.ClientEventID] {
			continue
		}
		seen[i.ClientEventID] = true
		f, err := resolve(i)
		if err != nil {
			return Profile{}, err
		}
		if p, err = Apply(p, days, i, f); err != nil {
			return Profile{}, err
		}
	}
	if !evaluateAt.IsZero() {
		p.Stats = maps.Clone(p.Stats)
		p.expire(evaluateAt)
		p.maintain(plan, evaluateAt)
	}
	return p, nil
}

// maintain applies one decay tick. Keep it in step with applyDecay in web/src/core-engine.
func (p *Profile) maintain(plan WeeklyPlan, at time.Time) {
	if p.Level <= 2 {
		return
	}
	crossedRank, eligible, low := false, true, 100
	for _, k := range axes {
		s := p.Stats[k]
		old := tenths(s.Value)
		quota, due := "", 14
		switch k {
		case "STR", "END", "DEX":
			quota, due = "physicalSessions", 6
			if plan.TempoMode == "sprint" {
				due = 7
			}
		case "INT", "WIS", "PROF":
			quota, due = "focusMinutes", 7
		case "CHA":
			quota = "friendTouchpoints"
		}
		q, hasQuota := plan.Quotas[quota]
		paused := plan.TempoMode == "recovery" && k != "END" && k != "CHA" && k != "SOUL"
		days := int(at.Sub(s.LastActiveAt) / (24 * time.Hour))
		if !(hasQuota && q.Done >= q.Target) && !paused && days >= due-1 {
			s.RustState = "warning"
			if days >= due {
				s.RustState = "rusty"
				if s.XP > 0 {
					s.XP = 0
				} else {
					s.Value = float64(max(10, old-1)) / 10
				}
				s.RankLocked = tenths(s.Value) == s.RankCeiling*10
			}
			p.Stats[k] = s
		}
		value, rankFloor := tenths(s.Value), (s.RankCeiling-1)*10
		crossedRank = crossedRank || (old >= rankFloor && value < rankFloor)
		eligible = eligible && rankFloor-value <= 10
		low = min(low, value)
	}
	level := max(2, min(p.Level, low/10))
	if crossedRank || level < p.Level {
		p.ComebackPact = nil
		if eligible {
			p.ComebackPact = &Pact{true, p.Level, 1.5, at.Add(72 * time.Hour)}
		}
		p.Level = level
	}
}
func (p Profile) CombatStats() map[string]float64 {
	return map[string]float64{"hp": float64(tenths(p.Stats["END"].Value)), "physAtk": p.Stats["STR"].Value, "magicAtk": p.Stats["INT"].Value, "critPct": p.Stats["PROF"].Value, "evasionPct": p.Stats["DEX"].Value, "resist": p.Stats["WIS"].Value, "auraPct": p.Stats["CHA"].Value}
}
