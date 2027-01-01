package api

import (
	"net/http"
	"regexp"

	"life-gamification/server/internal/store"
)

var (
	cardID   = regexp.MustCompile(`^[0-9a-f-]{16,36}$`)
	cardText = regexp.MustCompile(`^card-[A-Za-z0-9_-]{1,1000}$`)
)

// showCards replies with the cards that others gave to the player, and the IDs of those that the player gave away.
func (a *server) showCards(w http.ResponseWriter, r *http.Request, id string) error {
	mine, gone, e := a.s.Cards(r.Context(), id)
	if e != nil {
		return e
	}
	reply(w, map[string]any{"mine": mine, "gone": gone})
	return nil
}

// giveCard hands a card to another member of the party. It keeps its ID and is signed with the name of its new owner.
// ponytail: the server never saw the tree grow, so it takes the giver's word for the picture; grow trees here to change that.
func (a *server) giveCard(w http.ResponseWriter, r *http.Request, id string) error {
	ctx := r.Context()
	var in struct{ ID, Card, To string }
	if e := read(r, &in); e != nil {
		return e
	}
	if !cardID.MatchString(in.ID) || !cardText.MatchString(in.Card) {
		return bad
	}
	code, e := a.s.PartyOf(ctx, id)
	if e != nil {
		return e
	}
	members, e := a.s.PartyMembers(ctx, code)
	if e != nil {
		return e
	}
	for _, m := range members {
		if m.ID != in.To || m.UserID == id {
			continue
		}
		if e := a.s.GiveCard(ctx, id, m.UserID, store.Card{ID: in.ID, Name: m.Name, Card: in.Card}); e != nil {
			return e
		}
		return a.showCards(w, r, id)
	}
	return store.ErrNotFound
}
