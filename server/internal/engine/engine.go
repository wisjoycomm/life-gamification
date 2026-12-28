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
	ID          string          `json:"id"`
	DisplayName string          `json:"displayName"`
	Profession  string          `json:"profession"`
	Level       int             `json:"level"`
	PeakLevel   int             `json:"peakLevel"`
	Stats       map[string]Stat `json:"stats"`
	Mana        int             `json:"mana"`
	Shards      int             `json:"shards"`
	// What Mystery Cards held. A seed plants a rare tree, a ticket pays for one Hub run.
	MysterySeeds int       `json:"mysterySeeds"`
	HubTickets   int       `json:"hubTickets"`
	TempoMode    string    `json:"tempoMode"`
	Difficulty   string    `json:"difficulty"`
	ComebackPact *Pact     `json:"comebackPact"`
	ActiveTitle  string    `json:"activeTitle"`
	Revision     int       `json:"revision"`
	UpdatedAt    time.Time `json:"updatedAt"`
	// The last UTC day that Settle closed.
	MaintenanceDay string `json:"maintenanceDay"`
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
	TempoMode       string    `json:"tempoMode"`
	Day             string    `json:"day"`
	OccurredAt      time.Time `json:"occurredAt"`
}

// Facts come from server-side quest definitions, verified trials or the skill store.
// Never decode Facts from the client request. StatKey binds the award to its axis.
type Facts struct {
	StatKey       string
	XP            int
	Micro, Passed bool
	Minutes       int    // of deep work, for the Focus quota
	Item          string // what a Mystery Card holds
	Masteries     []float64
}

// Day says what one UTC day already paid out and what the player set for it, in the same shape as Day in
// web/src/core-engine/index.ts.
type Day struct {
	Credited int            `json:"credited"`
	Raw      map[string]int `json:"raw"`
	Micro    map[string]int `json:"micro"`
	Minutes  int            `json:"minutes,omitempty"` // of deep work; 0 on days saved before they were counted
	Rest     bool           `json:"rest,omitempty"`    // a Rest Day: nothing rusts
	Item     bool           `json:"item,omitempty"`    // its Mystery Card item was given
	Lapse    bool           `json:"lapse,omitempty"`   // an abandoned Focus session already cost WIS
}

const (
	oneDay = 24 * time.Hour
	// A day closes when it is over everywhere on Earth. Until then the player can still make it a Rest Day.
	closesAfter = 36 * time.Hour
	pactLength  = 3 * oneDay
	// Decay exists since this day. An account that gets an older history must not take anything for the time before.
	decaySince = "2026-12-24"
)

func dateOf(t time.Time) string { return t.UTC().Format(time.DateOnly) }
func on(days map[string]*Day, date string) *Day {
	if days[date] == nil {
		days[date] = &Day{Raw: map[string]int{}, Micro: map[string]int{}}
	}
	return days[date]
}

// isToday says whether a player somewhere on Earth can call day today at that moment.
func isToday(day string, at time.Time) bool {
	start, err := time.Parse(time.DateOnly, day)
	since := at.Sub(start)
	return err == nil && since >= -14*time.Hour && since < closesAfter
}
func (d *Day) deepMinutes() int {
	if d.Minutes > 0 {
		return d.Minutes
	}
	return (d.Raw["INT"] + d.Raw["PROF"]) / 4
}

// WeekQuotas counts what the player did in the seven UTC days up to date. A goal that is met keeps its stats from rusting.
func WeekQuotas(days map[string]*Day, date string) map[string]Quota {
	sessions, minutes, contacts, rests := 0, 0, 0, 0
	end, _ := time.Parse(time.DateOnly, date)
	for back := range 7 {
		d := days[dateOf(end.AddDate(0, 0, -back))]
		if d == nil {
			continue
		}
		for _, k := range [...]string{"STR", "END", "DEX"} {
			if d.Raw[k] > 0 {
				sessions++
			}
		}
		minutes += d.deepMinutes()
		if d.Raw["CHA"] > 0 {
			contacts++
		}
		if d.Rest {
			rests++
		}
	}
	return map[string]Quota{"physicalSessions": {sessions, 3}, "focusMinutes": {minutes, 480}, "friendTouchpoints": {contacts, 3}, "restDays": {rests, 2}}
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

// levels only promotes. Demotion happens in rust, as in the TypeScript engine.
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

// boosted says whether the Comeback Pact had been made at that moment.
func (p *Profile) boosted(at time.Time) bool {
	c := p.ComebackPact
	return c != nil && c.Active && !at.Before(c.ExpiresAt.Add(-pactLength))
}

// PactWaits says whether the player has done nothing since the Comeback Pact was made.
// Its three days start with the first activity.
func (p *Profile) PactWaits() bool {
	for _, s := range p.Stats {
		if p.boosted(s.LastActiveAt) {
			return false
		}
	}
	return p.ComebackPact != nil && p.ComebackPact.Active
}
func (p *Profile) expirePact(at time.Time) {
	if p.boosted(at) && !at.Before(p.ComebackPact.ExpiresAt) && !p.PactWaits() {
		p.ComebackPact = nil
	}
}
func (p *Profile) startPact(at time.Time) {
	if p.boosted(at) && p.PactWaits() {
		started := *p.ComebackPact
		started.ExpiresAt = at.Add(pactLength)
		p.ComebackPact = &started
	}
	p.expirePact(at)
}

// Apply credits one resolved intent. It adds to the UTC days in days, so keep them between calls:
// they enforce the daily caps. Call Settle first. On an error nothing has changed.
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
	p.Stats = maps.Clone(p.Stats)
	switch i.Kind { // These are no activity: no stat gets fresh and no pact starts.
	case "tempo_change":
		p.TempoMode = i.TempoMode
	case "rest_day_activate":
		on(days, i.Day).Rest = true
	case "seed_plant":
		p.MysterySeeds--
	case "focus_abandon":
		s := p.Stats["WIS"]
		s.Value = float64(tenths(s.Value)-1) / 10
		s.RankLocked = false
		p.Stats["WIS"] = s
		on(days, dateOf(i.OccurredAt)).Lapse = true
	default:
		if err := p.act(days, i, f); err != nil {
			return Profile{}, err
		}
	}
	p.Revision++
	p.UpdatedAt = i.OccurredAt
	return p, nil
}

// openRank raises the ceiling when the value reaches it. Only the top of the scale locks.
func (s *Stat) openRank() {
	v := tenths(s.Value)
	s.RankCeiling = max(s.RankCeiling, min(MaxStat, v/10+1))
	s.RankLocked = v >= MaxStat*10
}
func (p *Profile) act(days map[string]*Day, i Intent, f Facts) error {
	s, ok := p.Stats[f.StatKey]
	if !ok || (i.StatKey != "" && i.StatKey != f.StatKey) {
		return errors.New("invalid reward axis")
	}
	p.startPact(i.OccurredAt)
	switch i.Kind {
	case "quest_complete", "focus_complete", "soul_step_meta":
		if f.XP <= 0 {
			return errors.New("invalid reward")
		}
		d := on(days, dateOf(i.OccurredAt))
		if f.Minutes > 0 {
			d.Minutes = d.deepMinutes() + f.Minutes
		}
		if f.Item != "" {
			on(days, questDay(i)).Item = true
			if f.Item == "hubTickets" {
				p.HubTickets++
			} else {
				p.MysterySeeds++
			}
		}
		s.XP += d.credit(f.StatKey, f, p.boosted(i.OccurredAt))
		v := tenths(s.Value)
		for v < MaxStat*10 && s.XP >= threshold(v) {
			s.XP -= threshold(v)
			v++
		}
		s.Value = float64(v) / 10
		s.openRank()
		if s.RankLocked {
			p.Mana += s.XP / 100
			s.XP = 0
		}
	case "rank_up_attempt":
		if i.SessionID == "" {
			return errors.New("missing trial")
		}
		if f.Passed && s.RankLocked && s.RankCeiling < MaxStat {
			s.RankCeiling++
			s.RankLocked = false
		}
	case "prof_practice":
		if i.SkillID == "" || f.StatKey != "PROF" || len(f.Masteries) == 0 {
			return errors.New("invalid practice")
		}
		v, err := portfolio(f.Masteries)
		if err != nil {
			return err
		}
		s.Value = float64(v) / 10
		s.openRank()
	default:
		return fmt.Errorf("unsupported intent %q", i.Kind)
	}
	if i.OccurredAt.After(s.LastActiveAt) {
		s.LastActiveAt = i.OccurredAt
	}
	s.RustState = "active"
	p.Stats[f.StatKey] = s
	p.levels()
	return nil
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
		p.rust(plan, evaluateAt, evaluateAt)
	}
	return p, nil
}

// Settle closes every day that is over at that moment. Each one can cost stats that were idle too long.
// Keep it in step with settle in web/src/core-engine/index.ts. spec/day-vectors.json tests both.
func Settle(p Profile, days map[string]*Day, at time.Time) Profile {
	last := dateOf(at.Add(-closesAfter))
	if last <= p.MaintenanceDay {
		return p
	}
	from := p.MaintenanceDay
	p.MaintenanceDay = last
	if from == "" { // The count starts here.
		return p
	}
	day, _ := time.Parse(time.DateOnly, max(from, decaySince))
	p.Stats = maps.Clone(p.Stats)
	for day = day.Add(oneDay); dateOf(day) <= last && p.Level > 2; day = day.Add(oneDay) {
		if d := days[dateOf(day)]; d == nil || !d.Rest {
			p.rust(WeeklyPlan{p.TempoMode, WeekQuotas(days, dateOf(day))}, day.Add(oneDay), day.Add(closesAfter))
		}
	}
	return p
}

// rust applies one day's loss. Idle time counts up to end; a Comeback Pact can start at closed.
// Keep it in step with rust in web/src/core-engine/index.ts.
func (p *Profile) rust(plan WeeklyPlan, end, closed time.Time) {
	p.expirePact(closed)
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
		idle := int(end.Sub(s.LastActiveAt) / oneDay)
		switch {
		case hasQuota && q.Done >= q.Target || paused:
			s.RustState = "active"
		case idle == due-1:
			s.RustState = "warning"
		case idle >= due:
			s.RustState = "rusty"
			if s.XP > 0 {
				s.XP = 0
			} else {
				s.Value = float64(max(10, old-1)) / 10
			}
			s.RankLocked = tenths(s.Value) >= MaxStat*10
		}
		p.Stats[k] = s
		value, rankFloor := tenths(s.Value), (s.RankCeiling-1)*10
		crossedRank = crossedRank || (old >= rankFloor && value < rankFloor)
		eligible = eligible && rankFloor-value <= 10
		low = min(low, value)
	}
	level := max(2, min(p.Level, low/10))
	if crossedRank || level < p.Level {
		target := p.Level
		if c := p.ComebackPact; c != nil && c.Active {
			target = max(target, c.TargetLevel)
		}
		p.ComebackPact = nil
		if eligible {
			p.ComebackPact = &Pact{true, target, 1.5, closed.Add(pactLength)}
		}
		p.Level = level
	}
}

// CombatStats is what the stats are worth in a fight. "ultimatePct" is how much of the Ultimate gauge fills in a round.
// Keep it in step with deriveCombatStats in web/src/core-engine/index.ts.
func (p Profile) CombatStats() map[string]float64 {
	of := func(key string) float64 { return float64(tenths(p.Stats[key].Value)) }
	return map[string]float64{"hp": 10 * of("END"), "physAtk": 10 * of("STR"), "magicAtk": 10 * of("INT"), "critPct": of("PROF"),
		"evasionPct": of("DEX"), "resist": of("WIS"), "auraPct": of("CHA") / 10, "ultimatePct": 10 + of("SOUL")}
}
