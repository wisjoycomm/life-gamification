package config

import "testing"

func TestLoadDefaults(t *testing.T) {
	t.Setenv("LIFEOS_ADDR", "")
	t.Setenv("LIFEOS_DB_PATH", "")
	c := Load()
	if c.Addr != ":8080" {
		t.Fatalf("Addr = %q, want :8080", c.Addr)
	}
	if c.DBPath != "/data/lifeos.db" {
		t.Fatalf("DBPath = %q, want /data/lifeos.db", c.DBPath)
	}
}

func TestLoadFromEnv(t *testing.T) {
	t.Setenv("LIFEOS_ADDR", ":9000")
	t.Setenv("LIFEOS_DB_PATH", "x.db")
	c := Load()
	if c.Addr != ":9000" || c.DBPath != "x.db" {
		t.Fatalf("got %+v, want Addr :9000 DBPath x.db", c)
	}
}
