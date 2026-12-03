// Package realtime runs the party WebSocket hub (GET /ws/v1/party): live Co-op
// Focus presence, Cheers and shared Boss Raid HP, broadcast to everyone in a party.
package realtime

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"sort"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const DefaultBossHP = 1000

var partyID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// Hub is an http.Handler. Auth returns the user ID for the request's session
// (e.g. auth.User) or an error, which rejects the upgrade with 401.
// ponytail: party state lives in memory on one process; parties reset on restart
// and anyone with the party ID can join. Add a party table + membership check
// and a pub/sub (Postgres LISTEN/NOTIFY) when running more than one server.
type Hub struct {
	Auth    func(*http.Request) (string, error)
	mu      sync.Mutex
	parties map[string]*party
}

type party struct {
	clients map[*client]struct{}
	hp      int
}

type client struct {
	user      string
	since     *time.Time // focusing since, nil when idle
	lastCheer time.Time
	send      chan []byte
}

type member struct {
	UserID   string     `json:"userId"`
	Focusing bool       `json:"focusing"`
	Since    *time.Time `json:"since,omitempty"`
}

func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	user, err := h.Auth(r)
	if err != nil || user == "" {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	id := r.URL.Query().Get("party")
	if !partyID.MatchString(id) {
		http.Error(w, "invalid party", http.StatusBadRequest)
		return
	}
	// Accept rejects cross-origin upgrades by default, which blocks cookie-riding pages.
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	defer c.CloseNow()
	c.SetReadLimit(1024)
	cl := &client{user: user, send: make(chan []byte, 16)}
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	go func() {
		for {
			select {
			case m, ok := <-cl.send:
				if !ok { // left, or dropped as too slow
					c.CloseNow()
					return
				}
				wctx, done := context.WithTimeout(ctx, 5*time.Second)
				err := c.Write(wctx, websocket.MessageText, m)
				done()
				if err != nil {
					cancel()
					return
				}
			case <-ctx.Done():
				return
			}
		}
	}()
	h.join(id, cl)
	defer h.leave(id, cl)
	for {
		_, b, err := c.Read(ctx)
		if err != nil {
			return
		}
		var in struct {
			Type   string `json:"type"`
			Active bool   `json:"active"`
			To     string `json:"to"`
		}
		d := json.NewDecoder(bytes.NewReader(b))
		d.DisallowUnknownFields()
		if d.Decode(&in) != nil || d.Decode(new(any)) != io.EOF || !h.handle(id, cl, in.Type, in.Active, in.To) {
			c.Close(websocket.StatusUnsupportedData, "invalid message")
			return
		}
	}
}

// handle applies one client message; false means the message is invalid.
func (h *Hub) handle(id string, cl *client, kind string, active bool, to string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	p := h.parties[id]
	if p == nil {
		return false
	}
	if _, ok := p.clients[cl]; !ok {
		return false // dropped as too slow
	}
	switch kind {
	case "focus":
		if active && cl.since == nil {
			now := time.Now().UTC()
			cl.since = &now
		} else if !active {
			cl.since = nil
		}
		h.broadcastState(id, p)
	case "cheer":
		if to == "" || to == cl.user || len(to) > 64 {
			return false
		}
		if time.Since(cl.lastCheer) < time.Second {
			return true // drop spam silently
		}
		cl.lastCheer = time.Now()
		h.broadcast(id, p, map[string]string{"type": "cheer", "from": cl.user, "to": to})
	default:
		return false
	}
	return true
}

// Damage lowers a party's Boss HP (clamped at 0) and broadcasts the new state.
// Only server code calls it (e.g. after a verified Game Hub run), never clients.
func (h *Hub) Damage(id string, n int) {
	if n <= 0 {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if p := h.parties[id]; p != nil {
		p.hp = max(p.hp-n, 0)
		h.broadcastState(id, p)
	}
}

func (h *Hub) join(id string, cl *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.parties == nil {
		h.parties = map[string]*party{}
	}
	p := h.parties[id]
	if p == nil {
		p = &party{clients: map[*client]struct{}{}, hp: DefaultBossHP}
		h.parties[id] = p
	}
	p.clients[cl] = struct{}{}
	h.broadcastState(id, p)
}

func (h *Hub) leave(id string, cl *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if p := h.parties[id]; p != nil && h.drop(id, p, cl) {
		h.broadcastState(id, p)
	}
}

// drop removes a client once; caller holds h.mu.
func (h *Hub) drop(id string, p *party, cl *client) bool {
	if _, ok := p.clients[cl]; !ok {
		return false
	}
	delete(p.clients, cl)
	close(cl.send)
	if len(p.clients) == 0 {
		delete(h.parties, id)
	}
	return true
}

func (h *Hub) broadcastState(id string, p *party) {
	byUser := map[string]*member{}
	for cl := range p.clients {
		m := byUser[cl.user]
		if m == nil {
			m = &member{UserID: cl.user}
			byUser[cl.user] = m
		}
		if cl.since != nil && (m.Since == nil || cl.since.Before(*m.Since)) {
			m.Focusing, m.Since = true, cl.since
		}
	}
	members := make([]member, 0, len(byUser))
	for _, m := range byUser {
		members = append(members, *m)
	}
	sort.Slice(members, func(i, j int) bool { return members[i].UserID < members[j].UserID })
	h.broadcast(id, p, map[string]any{"type": "state", "party": id, "members": members,
		"boss": map[string]any{"hp": p.hp, "maxHp": DefaultBossHP, "defeated": p.hp == 0}})
}

// broadcast queues v for every client; a client whose queue is full is dropped. Caller holds h.mu.
func (h *Hub) broadcast(id string, p *party, v any) {
	b, _ := json.Marshal(v)
	for cl := range p.clients {
		select {
		case cl.send <- b:
		default:
			h.drop(id, p, cl)
		}
	}
}
