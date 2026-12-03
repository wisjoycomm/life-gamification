package api

import (
	"slices"
	"sync"
	"time"
)

// ponytail: one server process; move windows to a shared store before horizontal scaling.
type windows struct {
	mu    sync.Mutex
	hits  map[string][]time.Time
	sweep time.Time
}

func (l *windows) allow(key string, n int, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	cut := now.Add(-time.Minute)
	if !now.Before(l.sweep) {
		for k, v := range l.hits {
			if !v[len(v)-1].After(cut) {
				delete(l.hits, k)
			}
		}
		l.sweep = now.Add(time.Minute)
	}
	v := l.hits[key]
	if len(v) == 0 && len(l.hits) >= 32768 {
		return false
	}
	i := slices.IndexFunc(v, func(t time.Time) bool { return t.After(cut) })
	if i < 0 {
		v = nil
	} else {
		v = v[i:]
	}
	if len(v) >= n {
		return false
	}
	l.hits[key] = append(v, now)
	return true
}
