package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"life-gamification/server/internal/ai"
	"life-gamification/server/internal/api"
	"life-gamification/server/internal/health"
	"life-gamification/server/internal/steam"
	"life-gamification/server/internal/store"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	_ "time/tzdata" // for reminders: the Docker image has no time zones

	"life-gamification/server/internal/config"
)

func main() {
	origin := flag.String("webauthn-origin", "", "public https address of the app, for signing in to Steam and for biometric vault unlock")
	flag.Parse()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	context.AfterFunc(ctx, stop) // A second signal ends the process at once.
	if flag.Arg(0) == "premium" {
		if err := premium(ctx, config.Load(), flag.Args()[1:]); err != nil {
			log.Fatal(err)
		}
		return
	}
	if err := run(ctx, config.Load(), *origin); err != nil {
		log.Fatal(err)
	}
}

// premium is the command `server premium <email> on|off`. It can run while the server does.
func premium(ctx context.Context, cfg config.Config, args []string) error {
	if len(args) != 2 || (args[1] != "on" && args[1] != "off") {
		return errors.New("usage: server premium <email> on|off")
	}
	s, err := store.Open(ctx, store.SQLite, cfg.DBPath)
	if err != nil {
		return err
	}
	defer s.Close()
	email := strings.ToLower(strings.TrimSpace(args[0]))
	if err := s.SetPremium(ctx, email, args[1] == "on"); errors.Is(err, store.ErrNotFound) {
		return fmt.Errorf("no account has the email %s", email)
	} else if err != nil {
		return err
	}
	fmt.Printf("premium is %s for %s\n", args[1], email)
	return nil
}

// run serves until ctx ends, then lets open requests finish and closes the database. Closing moves SQLite's
// write-ahead log into the database file; without it, a copy of that file alone misses the latest changes.
func run(ctx context.Context, cfg config.Config, origin string) error {
	s, err := store.Open(ctx, store.SQLite, cfg.DBPath)
	if err != nil {
		return err
	}
	defer s.Close()
	proxies, err := api.ParseProxies(cfg.TrustedProxies)
	if err != nil {
		return fmt.Errorf("LIFEOS_TRUSTED_PROXIES: %w", err)
	}
	opts := []api.Option{api.WithTrustedProxies(proxies)}
	if cfg.StravaClientID != "" && cfg.StravaClientSecret != "" && cfg.StravaRedirectURL != "" && cfg.StravaStateKey != "" {
		opts = append(opts, api.WithStrava(health.Strava{
			ClientID:     cfg.StravaClientID,
			ClientSecret: cfg.StravaClientSecret,
			RedirectURL:  cfg.StravaRedirectURL,
			StateKey:     []byte(cfg.StravaStateKey),
		}))
	}
	players := steam.Client{Key: cfg.SteamKey}
	if players.Key != "" {
		opts = append(opts, api.WithSteam(players))
	}
	if cfg.AIKey != "" && cfg.AIModel != "" {
		calls, err := strconv.Atoi(cfg.AIDailyCalls)
		if err != nil {
			return fmt.Errorf("LIFEOS_AI_DAILY_CALLS: %w", err)
		}
		opts = append(opts, api.WithAI(ai.New(cfg.AIKey, cfg.AIModel), calls))
	} else if cfg.AIModel != "" {
		log.Print("LIFEOS_AI_MODEL is set, but ANTHROPIC_API_KEY is not: there is no AI")
	}
	h, err := api.New(s, origin, opts...)
	if err != nil {
		return err
	}

	ctx, stop := context.WithCancel(ctx)
	var background sync.WaitGroup
	background.Go(func() { api.Remind(ctx, s) })
	if players.Key != "" {
		background.Go(func() { api.WatchSteam(ctx, s, players) })
	}
	defer func() { stop(); background.Wait() }() // before the database closes

	log.Printf("listening on %s (db %s)", cfg.Addr, cfg.DBPath)
	srv := http.Server{Addr: cfg.Addr, Handler: h, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: time.Minute}
	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	wait, cancel := context.WithTimeout(context.Background(), 8*time.Second) // Docker kills after 10 seconds.
	defer cancel()
	return srv.Shutdown(wait)
}
