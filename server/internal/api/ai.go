package api

import (
	"context"
	"log"
	"math/rand/v2"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"life-gamification/server/internal/ai"
	"life-gamification/server/internal/store"
)

const (
	aiTime = 25 * time.Second // The app and this server both give up on a reply after 30 seconds.
	aiEach = 20               // calls for one player a day
	// The longest texts that can be marked. The app's own questions stay far below.
	aiQuestion, aiAnswer = 600, 2000
)

// Written answers about people and about values stay on the player's device, like the Vault, which holds the same.
var aiNever = []string{"CHA", "SOUL"}

// WithAI lets players ask for new Rank-Up questions and have written answers marked, up to this many times a day for all
// players together. Anybody can sign up, so without that limit a stranger could run up the bill.
func WithAI(c *ai.Client, daily int) Option {
	return func(a *server) { a.ai, a.aiCalls.limit = c, max(0, daily) }
}

// quota counts the calls of one day (UTC).
// ponytail: in memory, so a restart begins the day again. A table when the server runs as more than one process.
type quota struct {
	mu    sync.Mutex
	limit int
	day   string
	total int
	each  map[string]int
}

// left says how many calls a player still has today. With take, one of them is used up.
func (q *quota) left(id string, now time.Time, take bool) int {
	q.mu.Lock()
	defer q.mu.Unlock()
	if day := now.UTC().Format(time.DateOnly); day != q.day {
		q.day, q.total, q.each = day, 0, map[string]int{}
	}
	n := max(0, min(aiEach-q.each[id], q.limit-q.total))
	if take && n > 0 {
		q.total++
		q.each[id]++
	}
	return n
}

func (a *server) showAI(w http.ResponseWriter, _ *http.Request, id string) error {
	reply(w, obj{"available": a.ai != nil, "left": a.aiCalls.left(id, time.Now(), false), "limit": min(aiEach, a.aiCalls.limit)})
	return nil
}

func (a *server) askAI(w http.ResponseWriter, r *http.Request, id string) error {
	if a.ai == nil {
		return unavailable
	}
	op := r.PathValue("op")
	if op != "test" && op != "marks" {
		return store.ErrNotFound
	}
	var in struct {
		Stat, Lang       string
		Level            int
		Question, Answer string
	}
	if e := read(r, &in); e != nil {
		return e
	}
	if !ai.Known(in.Stat, in.Lang) || op == "test" && (in.Level < 1 || in.Level > 6) {
		return bad
	}
	in.Question, in.Answer = strings.TrimSpace(in.Question), strings.TrimSpace(in.Answer)
	if op == "marks" && (slices.Contains(aiNever, in.Stat) || in.Question == "" || in.Answer == "" ||
		utf8.RuneCountInString(in.Question) > aiQuestion || utf8.RuneCountInString(in.Answer) > aiAnswer) {
		return bad
	}
	if a.aiCalls.left(id, time.Now(), true) == 0 {
		http.Error(w, "no AI calls left today", http.StatusTooManyRequests)
		return nil
	}
	ctx, stop := context.WithTimeout(r.Context(), aiTime)
	defer stop()
	var out any
	var e error
	if op == "test" {
		var t ai.Test
		t, e = a.ai.Questions(ctx, in.Stat, in.Level, in.Lang)
		out = obj{"questions": []obj{choice(t.Choice1), choice(t.Choice2), {"kind": "rubric", "prompt": t.Written.Question, "hint": t.Written.Hint}}}
	} else {
		var m ai.Marks
		m, e = a.ai.Mark(ctx, in.Stat, in.Question, in.Answer, in.Lang)
		out = obj{"specificity": m.Specificity, "insight": m.Insight, "nextStep": m.NextStep, "feedback": m.Feedback}
	}
	if e != nil {
		log.Printf("%v", e) // The reason, not what the player wrote. The app goes on with its own questions and marks.
		return unavailable
	}
	reply(w, out)
	return nil
}

// choice puts the answers in a random order: the model always names the best one first.
func choice(c ai.Choice) obj {
	options := []obj{{"label": c.Best, "score": 1}, {"label": c.Fair, "score": 0.5}, {"label": c.Poor, "score": 0}}
	rand.Shuffle(len(options), func(i, j int) { options[i], options[j] = options[j], options[i] })
	return obj{"kind": "mcq", "prompt": c.Question, "options": options}
}
