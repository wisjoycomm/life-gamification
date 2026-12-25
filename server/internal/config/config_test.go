package config

import "testing"

func TestLoadDefaults(t *testing.T) {
	t.Setenv("LIFEOS_ADDR", "")
	t.Setenv("LIFEOS_DB_PATH", "")
	t.Setenv("LIFEOS_TRUSTED_PROXIES", "")
	t.Setenv("STRAVA_CLIENT_ID", "")
	t.Setenv("STRAVA_CLIENT_SECRET", "")
	t.Setenv("STRAVA_REDIRECT_URL", "")
	t.Setenv("STRAVA_STATE_KEY", "")
	t.Setenv("STEAM_WEB_API_KEY", "")
	c := Load()
	if c.Addr != ":8080" {
		t.Fatalf("Addr = %q, want :8080", c.Addr)
	}
	if c.DBPath != "/data/lifeos.db" {
		t.Fatalf("DBPath = %q, want /data/lifeos.db", c.DBPath)
	}
	if c.TrustedProxies != "" {
		t.Fatalf("no proxy may be trusted by default, got %q", c.TrustedProxies)
	}
	if c.StravaClientID != "" || c.StravaClientSecret != "" || c.StravaRedirectURL != "" || c.StravaStateKey != "" {
		t.Fatalf("expected empty Strava config by default, got %+v", c)
	}
	if c.SteamKey != "" {
		t.Fatalf("Steam must be off by default, got %+v", c)
	}
}

func TestLoadFromEnv(t *testing.T) {
	t.Setenv("LIFEOS_ADDR", ":9000")
	t.Setenv("LIFEOS_DB_PATH", "x.db")
	t.Setenv("LIFEOS_TRUSTED_PROXIES", "10.0.0.0/8")
	t.Setenv("STRAVA_CLIENT_ID", "cid")
	t.Setenv("STRAVA_CLIENT_SECRET", "csec")
	t.Setenv("STRAVA_REDIRECT_URL", "https://life.example/cb")
	t.Setenv("STRAVA_STATE_KEY", "skey")
	t.Setenv("STEAM_WEB_API_KEY", "steam")
	c := Load()
	if c.Addr != ":9000" || c.DBPath != "x.db" || c.TrustedProxies != "10.0.0.0/8" || c.StravaClientID != "cid" || c.StravaClientSecret != "csec" || c.StravaRedirectURL != "https://life.example/cb" || c.StravaStateKey != "skey" || c.SteamKey != "steam" {
		t.Fatalf("got %+v", c)
	}
}
