package steam

import (
	"context"
	"errors"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"strings"
	"testing"
	"time"
)

const (
	me       = "76561197960287930"
	returnTo = "https://life.example/api/v1/steam/callback?state=abc"
)

// fake answers like Steam: answers holds a body for each method, or a status in front of it.
func fake(t *testing.T, answers map[string]string) (Client, *[]url.Values) {
	t.Helper()
	var asked []url.Values
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		asked = append(asked, r.Form)
		body, known := answers[strings.Trim(r.URL.Path, "/")]
		if !known {
			http.NotFound(w, r)
			return
		}
		if status, rest, ok := strings.Cut(body, "|"); ok {
			w.Header().Set("Location", "https://elsewhere.example/")
			w.WriteHeader(map[string]int{"302": 302, "400": 400, "403": 403, "429": 429, "500": 500}[status])
			body = rest
		}
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(s.Close)
	return Client{Key: "secret-key", Community: s.URL, API: s.URL}, &asked
}

func signIn(c Client) url.Values {
	return url.Values{
		"state": {"abc"}, "openid.ns": {namespace}, "openid.mode": {"id_res"}, "openid.op_endpoint": {c.endpoint()},
		"openid.claimed_id": {"https://steamcommunity.com/openid/id/" + me}, "openid.identity": {"https://steamcommunity.com/openid/id/" + me},
		"openid.return_to": {returnTo}, "openid.response_nonce": {"2026-12-25T10:00:00Zxyz"}, "openid.assoc_handle": {"1234567890"},
		"openid.signed": {signed}, "openid.sig": {"c2ln"},
	}
}

func TestLoginURL(t *testing.T) {
	u, err := url.Parse(Client{}.LoginURL(returnTo))
	if err != nil || u.Host != "steamcommunity.com" || u.Path != "/openid/login" {
		t.Fatalf("%v %v", u, err)
	}
	if q := u.Query(); q.Get("openid.return_to") != returnTo || q.Get("openid.realm") != "https://life.example" || q.Get("openid.mode") != "checkid_setup" {
		t.Fatal(q)
	}
}

func TestVerify(t *testing.T) {
	c, asked := fake(t, map[string]string{"openid/login": "ns:" + namespace + "\nis_valid:true\n"})
	id, err := c.Verify(context.Background(), signIn(c), returnTo)
	if id != me || err != nil {
		t.Fatalf("got %q %v", id, err)
	}
	want := signIn(c)
	want.Set("openid.mode", "check_authentication")
	want.Del("state") // is no business of Steam
	if !reflect.DeepEqual((*asked)[0], want) {
		t.Fatalf("Steam was asked %v", (*asked)[0])
	}

	*asked = nil
	for name, change := range map[string]func(url.Values){
		"another site's sign-in": func(q url.Values) { q.Set("openid.return_to", "https://evil.example/api/v1/steam/callback?state=abc") },
		"another state":          func(q url.Values) { q.Set("openid.return_to", strings.Replace(returnTo, "abc", "xyz", 1)) },
		"another provider":       func(q url.Values) { q.Set("openid.op_endpoint", "https://evil.example/openid/login") },
		"another kind of ID": func(q url.Values) {
			q.Set("openid.claimed_id", "https://evil.example/steamcommunity.com/openid/id/"+me)
		},
		"two IDs": func(q url.Values) { q.Set("openid.identity", "https://steamcommunity.com/openid/id/76561197960287931") },
		"a field that comes twice": func(q url.Values) {
			q.Add("openid.claimed_id", "https://steamcommunity.com/openid/id/76561197960287931")
		},
		"an unsigned ID":      func(q url.Values) { q.Set("openid.signed", strings.Replace(signed, "claimed_id,", "", 1)) },
		"a cancelled sign-in": func(q url.Values) { q.Set("openid.mode", "cancel") },
		"nothing":             func(q url.Values) { clear(q) },
	} {
		q := maps.Clone(signIn(c))
		change(q)
		if id, err := c.Verify(context.Background(), q, returnTo); id != "" || !errors.Is(err, ErrSignIn) {
			t.Errorf("%s: got %q %v", name, id, err)
		}
	}
	if len(*asked) != 0 {
		t.Errorf("Steam was asked about %v", *asked)
	}
	for _, answer := range []string{"ns:x\nis_valid:false\n", "", "nis_valid:true", "302|", "500|is_valid:true"} {
		c, _ := fake(t, map[string]string{"openid/login": answer})
		if id, err := c.Verify(context.Background(), signIn(c), returnTo); id != "" || !errors.Is(err, ErrSignIn) {
			t.Errorf("answer %q: got %q %v", answer, id, err)
		}
	}
}

func TestRead(t *testing.T) {
	const recent, stats = "IPlayerService/GetRecentlyPlayedGames/v1", "ISteamUserStats/GetPlayerAchievements/v1"
	ctx := context.Background()
	c, asked := fake(t, map[string]string{
		"ISteamUser/GetPlayerSummaries/v2": `{"response":{"players":[{"steamid":"` + me + `","personaname":"Rabscuttle","communityvisibilitystate":3}]}}`,
		recent:                             `{"response":{"total_count":1,"games":[{"appid":440,"name":"Team Fortress 2","playtime_2weeks":90,"playtime_forever":1200}]}}`,
		stats: `{"playerstats":{"steamID":"` + me + `","gameName":"ValveTestApp440","success":true,"achievements":[
			{"apiname":"A","achieved":1,"unlocktime":1798160000,"name":"Head of the Class","description":""},
			{"apiname":"B","achieved":0,"unlocktime":0,"name":"World Traveler"}, {"apiname":"C","achieved":1,"unlocktime":0,"name":"Old"}]}}`,
	})
	if name, err := c.Name(ctx, me); name != "Rabscuttle" || err != nil {
		t.Errorf("name %q %v", name, err)
	}
	if games, visible, err := c.Recent(ctx, me); !visible || err != nil || !reflect.DeepEqual(games, []Game{{440, "Team Fortress 2", 1200, 90}}) {
		t.Errorf("recent %v %v %v", games, visible, err)
	}
	got, err := c.Achievements(ctx, me, Game{ID: 440, Name: "Team Fortress 2"}, "vi")
	if err != nil || !reflect.DeepEqual(got, []Achievement{{"Team Fortress 2", "Head of the Class", time.Unix(1798160000, 0).UTC()}}) {
		t.Errorf("achievements %v %v", got, err)
	}
	if last := (*asked)[2]; last.Get("l") != "vietnamese" || last.Get("appid") != "440" || last.Get("key") != "secret-key" {
		t.Errorf("asked %v", last)
	}

	for answer, visible := range map[string]bool{
		`{"response":{}}`:                false,
		`{"response":{"total_count":0}}`: true,
		`{"response":{"total_count":1,"games":[{"appid":440,"playtime_2weeks":0,"playtime_forever":0}]}}`: false,
	} {
		c, _ := fake(t, map[string]string{recent: answer})
		if _, got, err := c.Recent(ctx, me); got != visible || err != nil {
			t.Errorf("%s: visible %v %v", answer, got, err)
		}
	}
	// Also when Steam does not accept the key: that says nothing about the player.
	for _, answer := range []string{"403|<html>Access is denied.</html>", "429|", "500|", "<html>"} {
		c, _ := fake(t, map[string]string{recent: answer})
		if _, _, err := c.Recent(ctx, me); err == nil || strings.Contains(err.Error(), "secret-key") {
			t.Errorf("%s: %v", answer, err)
		}
	}
	// The address holds the key, so no error may show it.
	if _, err := (Client{Key: "secret-key", API: "http://127.0.0.1:1"}).Name(ctx, me); err == nil || strings.Contains(err.Error(), "secret-key") {
		t.Errorf("no connection: %v", err)
	}
}
