package engine

import (
	"encoding/json"
	"fmt"
	"os"
	"reflect"
	"testing"
	"time"
)

func TestSharedVectors(t *testing.T) {
	data, err := os.ReadFile("../../../spec/core-engine-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		ID             string
		InitialProfile Profile
		WeeklyPlan     WeeklyPlan
		Intents        []Intent
		Context        struct {
			EvaluateAt            time.Time
			PostPracticeMasteries []float64
		}
		Expected map[string]any
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) == 0 {
		t.Fatal("no shared vectors")
	}
	for _, c := range cases {
		t.Run(c.ID, func(t *testing.T) {
			resolve := func(i Intent) (Facts, error) {
				switch i.Kind {
				case "quest_complete":
					xp, ok := map[string]int{"test-25": 25, "test-100": 100, "test-125": 125, "test-200": 200, "test-399": 399, "test-400": 400}[i.QuestID]
					if ok {
						return Facts{StatKey: i.StatKey, XP: xp, Micro: i.QuestID == "test-25"}, nil
					}
				case "rank_up_attempt":
					if i.SessionID == "test-pass" {
						return Facts{StatKey: "STR", Passed: true}, nil
					}
				case "prof_practice":
					if i.SkillID == "test-skill-1" {
						return Facts{StatKey: "PROF", Masteries: c.Context.PostPracticeMasteries}, nil
					}
				}
				return Facts{}, fmt.Errorf("unknown fixture action: %+v", i)
			}
			p, err := Replay(c.InitialProfile, c.WeeklyPlan, c.Intents, resolve, c.Context.EvaluateAt)
			if err != nil {
				t.Fatal(err)
			}
			stats := map[string]any{}
			for k, s := range p.Stats {
				stats[k] = map[string]any{"value": s.Value, "xp": float64(s.XP), "rankCeiling": float64(s.RankCeiling), "rankLocked": s.RankLocked}
			}
			combat := map[string]any{}
			for k, v := range p.CombatStats() {
				combat[k] = v
			}
			got := map[string]any{"level": float64(p.Level), "peakLevel": float64(p.PeakLevel), "stats": stats, "mana": float64(p.Mana), "comebackActive": p.ComebackPact != nil && p.ComebackPact.Active, "combatStats": combat}
			if !reflect.DeepEqual(got, c.Expected) {
				t.Errorf("got %v; want %v", got, c.Expected)
			}
		})
	}
}
