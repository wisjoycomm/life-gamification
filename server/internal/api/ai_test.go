package api

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/anthropics/anthropic-sdk-go/v2/option"

	"life-gamification/server/internal/ai"
)

// fakeAI answers like the Claude API: with a test, or with marks when the message holds an answer.
type fakeAI struct {
	sync.Mutex
	*httptest.Server
	asked []string // the whole requests
	down  bool
}

func newFakeAI(t *testing.T) *fakeAI {
	f := &fakeAI{}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		f.Lock()
		defer f.Unlock()
		f.asked = append(f.asked, string(b))
		w.Header().Set("Content-Type", "application/json")
		if f.down {
			w.WriteHeader(http.StatusBadRequest) // The SDK tries again after a 500, and that takes seconds.
			_, _ = io.WriteString(w, `{"type":"error","error":{"type":"invalid_request_error","message":"no"}}`)
			return
		}
		text := `{"choice_1":{"question":"One?","best":"b","fair":"f","poor":"p"},"choice_2":{"question":"Two?","best":"b","fair":"f","poor":"p"},"written":{"question":"Three?","hint":"h"}}`
		if strings.Contains(string(b), `\"answer\"`) {
			text = `{"feedback":"Clear.","specificity":40,"insight":10,"next_step":30}`
		}
		_ = json.NewEncoder(w).Encode(obj{"id": "m", "type": "message", "role": "assistant", "model": "m", "stop_reason": "end_turn",
			"content": []obj{{"type": "text", "text": text}}, "usage": obj{"input_tokens": 1, "output_tokens": 1}})
	}))
	t.Cleanup(f.Close)
	return f
}

func (f *fakeAI) option(daily int) Option {
	return WithAI(ai.New("key", "model", option.WithBaseURL(f.URL)), daily)
}
func (f *fakeAI) requests() []string { f.Lock(); defer f.Unlock(); return slices.Clone(f.asked) }

type aiReply struct {
	Available   bool
	Left, Limit int
	Questions   []struct {
		Kind, Prompt, Hint string
		Options            []struct {
			Label string
			Score float64
		}
	}
	Specificity, Insight, NextStep int
	Feedback                       string
}

func (p person) ai(op string, in any, status int) (out aiReply) {
	p.t.Helper()
	if op == "" {
		p.ask("GET", "ai", nil, status, &out)
	} else {
		p.ask("POST", "ai/"+op, in, status, &out)
	}
	return out
}

func TestAIOff(t *testing.T) {
	_, url, register := friends(t)
	ana := register()
	if got := ana.ai("", nil, 200); got.Available || got.Left != 0 || got.Limit != 0 {
		t.Errorf("got %+v", got)
	}
	ana.ai("test", obj{"stat": "INT", "level": 2, "lang": "en"}, 503)
	res, e := http.Get(url + "/api/v1/ai")
	if e != nil || res.StatusCode != 401 {
		t.Errorf("signed out: %v %v", res, e)
	}
}

func TestAIWritesATest(t *testing.T) {
	f := newFakeAI(t)
	_, _, register := friends(t, f.option(100))
	ana := register()
	if got := ana.ai("", nil, 200); !got.Available || got.Left != aiEach || got.Limit != aiEach {
		t.Errorf("got %+v", got)
	}
	for _, level := range []int{0, 7} {
		ana.ai("test", obj{"stat": "INT", "level": level, "lang": "vi"}, 400)
	}
	places := map[int]bool{}
	for range 12 {
		q := ana.ai("test", obj{"stat": "SOUL", "level": 2, "lang": "vi"}, 200).Questions
		if len(q) != 3 || q[0].Kind != "mcq" || q[1].Prompt != "Two?" || q[2].Kind != "rubric" || q[2].Prompt != "Three?" || q[2].Hint != "h" || len(q[0].Options) != 3 {
			t.Fatalf("got %+v", q)
		}
		for i, o := range q[0].Options {
			if want := map[string]float64{"b": 1, "f": 0.5, "p": 0}[o.Label]; o.Score != want {
				t.Fatalf("%q is worth %v", o.Label, o.Score)
			}
			if o.Score == 1 {
				places[i] = true
			}
		}
	}
	if len(places) < 2 {
		t.Error("the best answer always stands in the same place")
	}
	if got := ana.ai("", nil, 200); got.Left != aiEach-12 {
		t.Errorf("%d calls left", got.Left)
	}
}

func TestAIMarksAnAnswer(t *testing.T) {
	f := newFakeAI(t)
	_, _, register := friends(t, f.option(100))
	ana := register()
	in := func(change obj) obj {
		out := obj{"stat": "INT", "lang": "en", "question": " What did you learn? ", "answer": "How to mark. "}
		for k, v := range change {
			out[k] = v
		}
		return out
	}
	got := ana.ai("marks", in(nil), 200)
	if got.Specificity != 40 || got.Insight != 10 || got.NextStep != 30 || got.Feedback != "Clear." {
		t.Errorf("got %+v", got)
	}
	asked := f.requests()
	if len(asked) != 1 || !strings.Contains(asked[0], `\"question\":\"What did you learn?\",\"answer\":\"How to mark.\"`) {
		t.Errorf("asked %q", asked)
	}
	if strings.Contains(asked[0], "player1") {
		t.Error("the request says who the player is")
	}
	for name, change := range map[string]obj{
		"about people": {"stat": "CHA"}, "about values": {"stat": "SOUL"}, "no such stat": {"stat": "LUCK"}, "no such language": {"lang": "fr"},
		"no answer": {"answer": "  "}, "no question": {"question": ""}, "unknown field": {"email": "x"},
		"long answer": {"answer": strings.Repeat("ạ", aiAnswer+1)}, "long question": {"question": strings.Repeat("ạ", aiQuestion+1)},
	} {
		ana.ai("marks", in(change), 400)
		if len(f.requests()) != 1 {
			t.Fatalf("%s: it was sent all the same", name)
		}
	}
	ana.ai("marks", in(obj{"answer": strings.Repeat("ạ", aiAnswer)}), 200)
	ana.ai("poem", in(nil), 404)
	if got := ana.ai("", nil, 200); got.Left != aiEach-2 { // What was refused costs nothing.
		t.Errorf("%d calls left", got.Left)
	}
	f.Lock()
	f.down = true
	f.Unlock()
	ana.ai("marks", in(nil), 503)
}

func TestAILimits(t *testing.T) {
	f := newFakeAI(t)
	_, _, register := friends(t, f.option(aiEach+3))
	ana, ben, in := register(), register(), obj{"stat": "INT", "level": 2, "lang": "en"}
	for range aiEach {
		ana.ai("test", in, 200)
	}
	ana.ai("test", in, 429)
	if got := ben.ai("", nil, 200); got.Left != 3 || got.Limit != aiEach { // The rest for everybody.
		t.Errorf("got %+v", got)
	}
	for range 3 {
		ben.ai("test", in, 200)
	}
	ben.ai("test", in, 429)
	if n := len(f.requests()); n != aiEach+3 {
		t.Errorf("%d calls", n)
	}
	day := time.Date(2027, 2, 10, 23, 59, 0, 0, time.UTC)
	q := quota{limit: 1}
	if q.left("a", day, true) != 1 || q.left("b", day, true) != 0 || q.left("b", day.Add(time.Minute), true) != 1 {
		t.Error("a new day does not begin with new calls")
	}
}
