package engine

import (
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
)

func TestIntentVectors(t *testing.T) {
	data, err := os.ReadFile("../../../spec/intent-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		ID       string
		Value    float64
		Locked   bool
		Intent   Intent
		Expected struct {
			StatKey       string
			XP, Minutes   int
			Item          string
			Micro, Passed bool
			Rejected      Rejection
		}
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	covered := map[string]bool{}
	for _, c := range cases {
		p := Profile{Stats: map[string]Stat{}}
		for _, k := range axes {
			p.Stats[k] = Stat{Value: c.Value, RankCeiling: int(c.Value) + 1, RankLocked: c.Locked}
		}
		c.Intent.OccurredAt = time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)
		f, err := Resolve(p, nil, c.Intent)
		var rejected Rejection
		if err != nil && !errors.As(err, &rejected) {
			t.Fatalf("%s: %v", c.ID, err)
		}
		e := c.Expected
		if f.StatKey != e.StatKey || f.XP != e.XP || f.Micro != e.Micro || f.Passed != e.Passed || f.Minutes != e.Minutes || f.Item != e.Item || rejected != e.Rejected {
			t.Errorf("%s: got %+v %q, want %+v", c.ID, f, rejected, e)
		}
		if part := strings.Split(c.Intent.QuestID, ":"); e.Rejected == "" && len(part) > 3 {
			code := part[len(part)-2]
			if part[1] == "mystery" {
				code = "mystery:" + code
			}
			covered[code] = true
		}
	}
	for code := range catalog {
		if !covered[code] {
			t.Errorf("spec/intent-vectors.json has no reward row for quest %q", code)
		}
	}
}
