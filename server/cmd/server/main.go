package main

import (
	"context"
	"flag"
	"life-gamification/server/internal/api"
	"life-gamification/server/internal/store"
	"log"
	"net/http"
	"time"

	"life-gamification/server/internal/config"
)

func main() {
	cfg := config.Load()

	origin := flag.String("webauthn-origin", "", "trusted HTTPS public origin for biometric vault unlock")
	flag.Parse()
	s, err := store.Open(context.Background(), store.SQLite, cfg.DBPath)
	if err != nil {
		log.Fatal(err)
	}
	defer s.Close()
	h, err := api.New(s, *origin)
	if err != nil {
		log.Fatal(err)
	}

	log.Printf("listening on %s (db %s)", cfg.Addr, cfg.DBPath)
	srv := http.Server{Addr: cfg.Addr, Handler: h, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: time.Minute}
	log.Fatal(srv.ListenAndServe())
}
