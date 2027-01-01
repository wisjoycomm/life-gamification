package api

import (
	"strings"
	"testing"

	"life-gamification/server/internal/store"
)

type cardsReply struct {
	Mine []store.Card
	Gone []string
}

func (p person) cards(method, path string, in any, status int) (out cardsReply) {
	p.t.Helper()
	p.ask(method, path, in, status, &out)
	return out
}

func TestCardsChangeHands(t *testing.T) {
	_, _, register := friends(t)
	an, binh, chi, stranger := register(), register(), register(), register()
	code := an.call("POST", "party/create", obj{"name": "An"}, 200).Code
	binh.call("POST", "party/join", obj{"code": code, "name": "Bình"}, 200)
	party := chi.call("POST", "party/join", obj{"code": code, "name": "Chi"}, 200)
	stranger.call("POST", "party/create", obj{"name": "Dũng"}, 200)
	id := map[string]string{}
	for _, m := range party.Members {
		id[m.Name] = m.ID
	}
	const card = "3f9a21c7-0000-4000-8000-000000000000"
	gift := func(to string) obj { return obj{"id": card, "card": "card-WzFd", "to": to} }

	if c := an.cards("GET", "cards", nil, 200); len(c.Mine)+len(c.Gone) != 0 {
		t.Fatalf("a new player has cards: %+v", c)
	}
	// The ID stays, and the signature is the one of the new owner.
	if c := an.cards("POST", "cards/give", gift(id["Bình"]), 200); len(c.Mine) != 0 || len(c.Gone) != 1 || c.Gone[0] != card {
		t.Fatalf("the giver sees: %+v", c)
	}
	if c := binh.cards("GET", "cards", nil, 200); len(c.Mine) != 1 || c.Mine[0] != (store.Card{ID: card, Name: "Bình", Card: "card-WzFd"}) || len(c.Gone) != 0 {
		t.Fatalf("the new owner sees: %+v", c)
	}
	// Nobody can give it twice, or give what belongs to someone else.
	an.cards("POST", "cards/give", gift(id["Chi"]), 409)
	chi.cards("POST", "cards/give", gift(id["An"]), 409)
	binh.cards("POST", "cards/give", gift(id["Chi"]), 200)
	if c := chi.cards("POST", "cards/give", gift(id["An"]), 200); len(c.Mine) != 0 {
		t.Fatalf("it is still there: %+v", c)
	}
	// It is back with the player who grew it.
	if c := an.cards("GET", "cards", nil, 200); len(c.Gone) != 0 || len(c.Mine) != 1 || c.Mine[0].Name != "An" {
		t.Fatalf("back again: %+v", c)
	}

	an.cards("POST", "cards/give", gift(id["An"]), 404)
	an.cards("POST", "cards/give", gift("nobody"), 404)
	stranger.cards("POST", "cards/give", gift(id["An"]), 404)
	for _, wrong := range []obj{{"id": "x", "card": "card-WzFd"}, {"id": card, "card": "<b>"}, {"id": card, "card": "card-" + strings.Repeat("a", 1001)}} {
		wrong["to"] = id["Bình"]
		an.cards("POST", "cards/give", wrong, 400)
	}
}
