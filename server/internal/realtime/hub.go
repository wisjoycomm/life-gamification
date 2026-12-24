// Package realtime runs the party WebSocket hub (GET /ws/v1/party): who is online and
// in a Focus session, Cheers and shared Boss Raid HP, sent to everyone in a party.
package realtime

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const DefaultBossHP = 1000

// A person never gets near these; they stop a script from filling the memory.
const (
	maxDevices  = 8  // open connections of one player
	maxMessages = 60 // from one connection in a minute
)

// Member is one player as the database knows them. User is the account and is never sent to the others.
type Member struct {
	User  string
	ID    string
	Name  string
	Today bool // finished a Focus session on this UTC day
}

// Roster is a party as the database knows it.
type Roster struct {
	Streak  int // days in a row on which at least two members finished a Focus session
	Members []Member
}

// Hub is an http.Handler. Its owner fills in how to reach the database.
// ponytail: who is connected and the boss live in memory on one process, and one party loads at a time.
// Add a pub/sub (Postgres LISTEN/NOTIFY) when running more than one server.
type Hub struct {
	Auth    func(*http.Request) (user string, err error)                    // an error answers 401
	PartyOf func(ctx context.Context, user string) (code string, err error) // an error answers 404
	Load    func(ctx context.Context, code string) (Roster, error)
	Beat    time.Duration // how often a connection is checked, 30 seconds by default

	loading sync.Mutex // taken before mu, so that states leave in the order of the changes
	mu      sync.Mutex
	parties map[string]*party
}

type party struct {
	clients map[*client]struct{}
	roster  Roster // as last sent
	hp      int
}

type client struct {
	user      string
	since     *time.Time // focusing since, nil when idle
	target    string
	lastCheer time.Time
	send      chan []byte
}

// View is a party as one of its members sees it.
type View struct {
	Type    string    `json:"type"` // "party"
	Code    string    `json:"code"`
	Me      string    `json:"me"`  // the ID of the member it is for
	Now     time.Time `json:"now"` // device clocks differ, so the client measures Since from here
	Streak  int       `json:"streak"`
	Members []person  `json:"members"`
	Boss    boss      `json:"boss"`
}
type person struct {
	ID     string     `json:"id"`
	Name   string     `json:"name"`
	Online bool       `json:"online"`
	Today  bool       `json:"today"`
	Since  *time.Time `json:"since,omitempty"` // in a Focus session since then
	Target string     `json:"target,omitempty"`
}
type boss struct {
	HP       int  `json:"hp"`
	MaxHP    int  `json:"maxHp"`
	Defeated bool `json:"defeated"`
}

// message is what a client may send.
type message struct {
	Type    string `json:"type"`
	Active  bool   `json:"active"`
	Target  string `json:"target"`
	Elapsed int    `json:"elapsed"` // seconds of the session that are already over
	To      string `json:"to"`
}

// browserHost is the host in the address bar. Behind the web server the Host header names this server
// instead. A page on another site cannot set this header, so its Origin still does not match.
func browserHost(r *http.Request) []string {
	host, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Host"), ",")
	if host = strings.TrimSpace(host); host == "" {
		return nil
	}
	return []string{strings.NewReplacer(`\`, `\\`, "[", `\[`, "*", `\*`, "?", `\?`).Replace(host)}
}

func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	user, err := h.Auth(r)
	if err != nil || user == "" {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	code, err := h.PartyOf(r.Context(), user)
	if err != nil {
		http.Error(w, "no party", http.StatusNotFound)
		return
	}
	// Accept rejects upgrades from other sites, which blocks cookie-riding pages.
	c, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: browserHost(r)})
	if err != nil {
		return
	}
	defer c.CloseNow()
	c.SetReadLimit(1024)
	cl := &client{user: user, send: make(chan []byte, 16)}
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	if !h.join(code, cl) {
		c.Close(websocket.StatusTryAgainLater, "too many devices")
		return
	}
	defer h.leave(ctx, code, cl)
	go func() {
		defer cancel()
		h.serve(ctx, c, r, code, cl)
	}()
	h.Publish(ctx, code)
	for minute, n := time.Now(), 1; ; n++ {
		_, b, err := c.Read(ctx)
		if err != nil {
			return
		}
		if time.Since(minute) > time.Minute {
			minute, n = time.Now(), 1
		}
		var in message
		d := json.NewDecoder(bytes.NewReader(b))
		d.DisallowUnknownFields()
		if n > maxMessages || d.Decode(&in) != nil || d.Decode(new(any)) != io.EOF || !h.handle(ctx, code, cl, in) {
			c.Close(websocket.StatusUnsupportedData, "invalid message")
			return
		}
	}
}

// serve writes what is queued for a client until its connection ends.
func (h *Hub) serve(ctx context.Context, c *websocket.Conn, r *http.Request, code string, cl *client) {
	every := h.Beat
	if every == 0 {
		every = 30 * time.Second
	}
	beat := time.NewTicker(every)
	defer beat.Stop()
	day := time.Now().UTC().YearDay()
	for {
		select {
		case m, ok := <-cl.send:
			if !ok { // left the party, or dropped as too slow
				c.CloseNow()
				return
			}
			wait, done := context.WithTimeout(ctx, 5*time.Second)
			err := c.Write(wait, websocket.MessageText, m)
			done()
			if err != nil {
				return
			}
		case <-beat.C:
			if user, err := h.Auth(r); err != nil || user != cl.user {
				c.Close(websocket.StatusPolicyViolation, "signed out")
				return
			}
			// A phone that lost its network does not say goodbye.
			wait, done := context.WithTimeout(ctx, 10*time.Second)
			err := c.Ping(wait)
			done()
			if err != nil {
				return
			}
			if now := time.Now().UTC().YearDay(); now != day { // Today and the streak have changed.
				day = now
				h.Publish(ctx, code)
			}
		case <-ctx.Done():
			return
		}
	}
}

// handle applies one client message; false means the message is invalid.
func (h *Hub) handle(ctx context.Context, code string, cl *client, in message) bool {
	switch in.Type {
	case "focus":
		if in.Active && (in.Target != "INT" && in.Target != "PROF" || in.Elapsed < 0 || in.Elapsed > 90*60) {
			return false
		}
		h.mu.Lock()
		cl.since, cl.target = nil, ""
		if in.Active {
			since := time.Now().UTC().Add(-time.Duration(in.Elapsed) * time.Second)
			cl.since, cl.target = &since, in.Target
		}
		h.mu.Unlock()
		h.Publish(ctx, code)
	case "cheer":
		h.mu.Lock()
		defer h.mu.Unlock()
		if in.To == "" || time.Since(cl.lastCheer) < time.Second {
			return in.To != "" // drop spam silently
		}
		cl.lastCheer = time.Now()
		p := h.parties[code]
		if p == nil {
			return true
		}
		from := slices.IndexFunc(p.roster.Members, func(m Member) bool { return m.User == cl.user })
		to := slices.IndexFunc(p.roster.Members, func(m Member) bool { return m.ID == in.To })
		if from < 0 || to < 0 || from == to { // left in the meantime
			return true
		}
		b, _ := json.Marshal(map[string]string{"type": "cheer", "from": p.roster.Members[from].ID, "name": p.roster.Members[from].Name})
		for other := range p.clients {
			if other.user == p.roster.Members[to].User {
				h.queue(code, p, other, b)
			}
		}
	default:
		return false
	}
	return true
}

// Damage lowers a party's Boss HP (clamped at 0) and sends everyone the new state.
// Only server code calls it (e.g. after a verified Game Hub run), never clients.
func (h *Hub) Damage(ctx context.Context, code string, n int) {
	if n <= 0 {
		return
	}
	h.mu.Lock()
	p := h.parties[code]
	if p != nil {
		p.hp = max(p.hp-n, 0)
	}
	h.mu.Unlock()
	if p != nil {
		h.Publish(ctx, code)
	}
}

// join is false when the player already has too many open connections.
func (h *Hub) join(code string, cl *client) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.parties == nil {
		h.parties = map[string]*party{}
	}
	p := h.parties[code]
	if p == nil {
		p = &party{clients: map[*client]struct{}{}, hp: DefaultBossHP}
		h.parties[code] = p
	}
	devices := 0
	for other := range p.clients {
		if other.user == cl.user {
			devices++
		}
	}
	if devices >= maxDevices {
		return false
	}
	p.clients[cl] = struct{}{}
	return true
}

func (h *Hub) leave(ctx context.Context, code string, cl *client) {
	h.mu.Lock()
	p := h.parties[code]
	watched := p != nil && h.drop(code, p, cl) && len(p.clients) > 0
	h.mu.Unlock()
	if watched {
		h.Publish(ctx, code)
	}
}

// drop removes a client once; caller holds h.mu.
func (h *Hub) drop(code string, p *party, cl *client) bool {
	if _, ok := p.clients[cl]; !ok {
		return false
	}
	delete(p.clients, cl)
	close(cl.send)
	if len(p.clients) == 0 {
		delete(h.parties, code)
	}
	return true
}

// Publish reads a party from the database and sends it to everyone who is connected to it. Whoever is no
// longer a member is cut off. Call it after every change of the members or of what they finished today.
func (h *Hub) Publish(ctx context.Context, code string) {
	h.loading.Lock()
	defer h.loading.Unlock()
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second) // The change is made, whoever asked for it is gone or not.
	defer cancel()
	roster, err := h.Load(ctx, code)
	if err != nil {
		log.Printf("party: %v", err) // The next change sends the state again.
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	p := h.parties[code]
	if p == nil {
		return
	}
	p.roster = roster
	for cl := range p.clients {
		if !slices.ContainsFunc(roster.Members, func(m Member) bool { return m.User == cl.user }) {
			h.drop(code, p, cl)
		}
	}
	for cl := range p.clients {
		b, _ := json.Marshal(h.view(code, roster, cl.user))
		h.queue(code, p, cl, b)
	}
}

// View returns the party as user sees it.
func (h *Hub) View(ctx context.Context, code, user string) (View, error) {
	roster, err := h.Load(ctx, code)
	if err != nil {
		return View{}, err
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.view(code, roster, user), nil
}

// view adds what only memory knows to a roster; caller holds h.mu.
func (h *Hub) view(code string, roster Roster, user string) View {
	v := View{Type: "party", Code: code, Now: time.Now().UTC(), Streak: roster.Streak, Members: []person{}, Boss: boss{DefaultBossHP, DefaultBossHP, false}}
	p := h.parties[code]
	if p != nil {
		v.Boss = boss{p.hp, DefaultBossHP, p.hp == 0}
	}
	for _, m := range roster.Members {
		if m.User == user {
			v.Me = m.ID
		}
		who := person{ID: m.ID, Name: m.Name, Today: m.Today}
		if p != nil {
			for cl := range p.clients {
				if cl.user != m.User {
					continue
				}
				who.Online = true
				if cl.since != nil && (who.Since == nil || cl.since.Before(*who.Since)) {
					who.Since, who.Target = cl.since, cl.target
				}
			}
		}
		v.Members = append(v.Members, who)
	}
	return v
}

// queue hands a message to a client. One whose queue is full is dropped; caller holds h.mu.
func (h *Hub) queue(code string, p *party, cl *client, b []byte) {
	if _, ok := p.clients[cl]; !ok {
		return
	}
	select {
	case cl.send <- b:
	default:
		h.drop(code, p, cl)
	}
}
