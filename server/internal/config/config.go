// Package config reads server settings from environment variables.
package config

import "os"

// Config holds runtime settings for the API server.
type Config struct {
	// Addr is the listen address, e.g. ":8080".
	Addr string
	// DBPath is the SQLite file path. Self-host default is the mounted volume.
	DBPath string
}

// Load reads LIFEOS_ADDR and LIFEOS_DB_PATH, falling back to defaults when unset.
func Load() Config {
	return Config{
		Addr:   getenv("LIFEOS_ADDR", ":8080"),
		DBPath: getenv("LIFEOS_DB_PATH", "/data/lifeos.db"),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
