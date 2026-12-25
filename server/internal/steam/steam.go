// Package steam links a player's Steam account and reads what they played. Only the server talks to Steam, so its
// key and the player's account ID never reach another site.
package steam

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Where Steam is. A test build can put a stand-in there: go build -ldflags "-X <this package>.webAPI=http://127.0.0.1:9000".
var (
	community = "https://steamcommunity.com"
	webAPI    = "https://api.steampowered.com"
)

const (
	namespace = "http://specs.openid.net/auth/2.0"
	anyone    = namespace + "/identifier_select" // Steam finds out who it is.
	// What Steam vouches for. Anything else in its answer can come from somebody else.
	signed = "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle"
)

var (
	claimed = regexp.MustCompile(`^https?://steamcommunity\.com/openid/id/(7656119\d{10})$`)
	// ErrSignIn means that Steam does not confirm the sign-in.
	ErrSignIn = errors.New("steam does not confirm this sign-in")
)

// Client talks to Steam. The zero value of everything but Key is ready to use.
type Client struct {
	Key            string
	HTTP           *http.Client
	Community, API string // for tests
}

func (c Client) endpoint() string { return orDefault(c.Community, community) + "/openid/login" }

func orDefault(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

var direct = &http.Client{
	Timeout: 10 * time.Second,
	// A redirect would carry the address with the key in it to another site.
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

func (c Client) do(r *http.Request) ([]byte, int, error) {
	client := c.HTTP
	if client == nil {
		client = direct
	}
	res, err := client.Do(r)
	if err != nil {
		// The text of this error holds the address, and that holds the key.
		if hidden := (*url.Error)(nil); errors.As(err, &hidden) {
			err = hidden.Err
		}
		return nil, 0, fmt.Errorf("steam: %w", err)
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	return b, res.StatusCode, err
}

// LoginURL is where the player signs in to Steam (OpenID 2.0). Steam then sends them to returnTo on our own site.
func (c Client) LoginURL(returnTo string) string {
	realm := returnTo
	if u, err := url.Parse(returnTo); err == nil {
		realm = u.Scheme + "://" + u.Host
	}
	return c.endpoint() + "?" + url.Values{
		"openid.ns": {namespace}, "openid.mode": {"checkid_setup"}, "openid.return_to": {returnTo}, "openid.realm": {realm},
		"openid.identity": {anyone}, "openid.claimed_id": {anyone},
	}.Encode()
}

// Verify reads what the player came back with, asks Steam whether it is true and returns the ID of the Steam account.
// returnTo must be the address that LoginURL got: a sign-in on any other site does not count here.
func (c Client) Verify(ctx context.Context, got url.Values, returnTo string) (string, error) {
	ask := url.Values{}
	for name, all := range got {
		if strings.HasPrefix(name, "openid.") {
			if len(all) != 1 {
				return "", ErrSignIn
			}
			ask.Set(name, all[0])
		}
	}
	id := claimed.FindStringSubmatch(ask.Get("openid.claimed_id"))
	if id == nil || ask.Get("openid.identity") != id[0] || ask.Get("openid.ns") != namespace || ask.Get("openid.mode") != "id_res" ||
		ask.Get("openid.op_endpoint") != c.endpoint() || ask.Get("openid.return_to") != returnTo || ask.Get("openid.signed") != signed {
		return "", ErrSignIn
	}
	ask.Set("openid.mode", "check_authentication")
	r, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint(), strings.NewReader(ask.Encode()))
	if err != nil {
		return "", err
	}
	r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	b, status, err := c.do(r)
	if err != nil {
		return "", err
	}
	// Steam says yes only once for the same sign-in.
	if status != http.StatusOK || !strings.Contains("\n"+string(b)+"\n", "\nis_valid:true\n") {
		return "", ErrSignIn
	}
	return id[1], nil
}

// get asks one method of Steam's Web API.
func (c Client) get(ctx context.Context, method string, q url.Values, out any) error {
	q.Set("key", c.Key)
	r, err := http.NewRequestWithContext(ctx, http.MethodGet, orDefault(c.API, webAPI)+"/"+method+"/?"+q.Encode(), nil)
	if err != nil {
		return errors.New("steam: bad address")
	}
	b, status, err := c.do(r)
	switch {
	case err != nil:
		return err
	case status != http.StatusOK: // 401 and 403: Steam does not accept the key.
		return fmt.Errorf("steam: %s answers %d", method, status)
	case json.Unmarshal(b, out) != nil:
		return fmt.Errorf("steam: cannot read the answer of %s", method)
	}
	return nil
}

// Name returns the name that a player shows on Steam.
func (c Client) Name(ctx context.Context, id string) (string, error) {
	var out struct {
		Response struct {
			Players []struct{ PersonaName string }
		}
	}
	if err := c.get(ctx, "ISteamUser/GetPlayerSummaries/v2", url.Values{"steamids": {id}}, &out); err != nil || len(out.Response.Players) == 0 {
		return "", err
	}
	return out.Response.Players[0].PersonaName, nil
}

// Game is one that the player started in the last two weeks. The times are in minutes.
type Game struct {
	ID     int    `json:"appid"`
	Name   string `json:"name"`
	Ever   int    `json:"playtime_forever"`
	Lately int    `json:"playtime_2weeks"`
}

// Recent lists what was played in the last two weeks. visible is false while the player's privacy settings hide it.
func (c Client) Recent(ctx context.Context, id string) (games []Game, visible bool, err error) {
	var out struct {
		Response struct {
			Total *int `json:"total_count"`
			Games []Game
		}
	}
	err = c.get(ctx, "IPlayerService/GetRecentlyPlayedGames/v1", url.Values{"steamid": {id}, "count": {"0"}}, &out)
	if err != nil || out.Response.Total == nil {
		return nil, false, err
	}
	shown := 0
	for _, g := range out.Response.Games {
		shown += g.Lately
	}
	// Players can show their games and still hide how long they played.
	return out.Response.Games, len(out.Response.Games) == 0 || shown > 0, nil
}

// Achievement is one that the player has unlocked.
type Achievement struct {
	Game string    `json:"game"`
	Name string    `json:"name"`
	At   time.Time `json:"at"`
}

// Achievements lists what the player unlocked in one game, in their language where the game has it. A game without any is
// an error to Steam.
func (c Client) Achievements(ctx context.Context, id string, game Game, lang string) ([]Achievement, error) {
	var out struct {
		PlayerStats struct {
			Achievements []struct {
				Achieved   int
				UnlockTime int64
				Name       string
			}
		}
	}
	name := map[string]string{"vi": "vietnamese"}[lang]
	if err := c.get(ctx, "ISteamUserStats/GetPlayerAchievements/v1",
		url.Values{"steamid": {id}, "appid": {strconv.Itoa(game.ID)}, "l": {orDefault(name, "english")}}, &out); err != nil {
		return nil, err
	}
	var all []Achievement
	for _, a := range out.PlayerStats.Achievements {
		if a.Achieved == 1 && a.Name != "" && a.UnlockTime > 0 {
			all = append(all, Achievement{game.Name, a.Name, time.Unix(a.UnlockTime, 0).UTC()})
		}
	}
	return all, nil
}
