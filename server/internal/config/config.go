// Package config reads server settings from environment variables.
package config

import "os"

// Config holds runtime settings for the API server.
type Config struct {
	// Addr is the listen address, e.g. ":8080".
	Addr string
	// DBPath is the SQLite file path. Self-host default is the mounted volume.
	DBPath string
	// TrustedProxies lists the reverse proxies whose X-Forwarded-For header is believed, as
	// comma-separated addresses or CIDR ranges. Empty trusts none.
	TrustedProxies string
	// Optional Strava OAuth credentials (server-only).
	StravaClientID     string
	StravaClientSecret string
	StravaRedirectURL  string
	StravaStateKey     string
	// Optional key for Steam's Web API (server-only). Without it nobody can link a Steam account.
	SteamKey string
	// Optional key for the Claude API (server-only) and the ID of the model to ask. Without both there is no AI.
	AIKey, AIModel string
	// AIDailyCalls is how often all players together may ask the model in one day (UTC).
	AIDailyCalls string
}

// Load reads server settings from environment variables, falling back to defaults when unset.
func Load() Config {
	return Config{
		Addr:               getenv("LIFEOS_ADDR", ":8080"),
		DBPath:             getenv("LIFEOS_DB_PATH", "/data/lifeos.db"),
		TrustedProxies:     os.Getenv("LIFEOS_TRUSTED_PROXIES"),
		StravaClientID:     os.Getenv("STRAVA_CLIENT_ID"),
		StravaClientSecret: os.Getenv("STRAVA_CLIENT_SECRET"),
		StravaRedirectURL:  os.Getenv("STRAVA_REDIRECT_URL"),
		StravaStateKey:     os.Getenv("STRAVA_STATE_KEY"),
		SteamKey:           os.Getenv("STEAM_WEB_API_KEY"),
		AIKey:              os.Getenv("ANTHROPIC_API_KEY"),
		AIModel:            os.Getenv("LIFEOS_AI_MODEL"),
		AIDailyCalls:       getenv("LIFEOS_AI_DAILY_CALLS", "200"),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
