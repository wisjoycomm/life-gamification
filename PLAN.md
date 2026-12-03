| ID | Task | Pri | SP | Status | Agent | Depends | Scope | Verify | Notes | Session |
|---|---|---|---|---|---|---|---|---|---|---|
| T-19 | Implement Go WebSocket hub for Co-op Focus Presence, Cheer, and Boss Raid sync | P2 | 5 | TODO | claude:opus | T-08, T-10 | `server/internal/realtime/` | `cd server && go test ./internal/realtime/...` | Authenticated WS upgrade; broadcast Boss/Focus state | - |
| T-20 | Implement Go HealthSignal ingestion (Strava OAuth, iOS Shortcut webhook, manual) | P2 | 3 | TODO | claude:sonnet | T-10 | `server/internal/health/` | `cd server && go test ./internal/health/...` | Feeds END/STR/DEX + Rank-Up verification | - |
| T-21 | Browser E2E visual, <50ms UI responsiveness, offline PWA, and Vault lock verify | P1 | 2 | TODO | agy | T-13, T-14, T-15, T-16, T-17, T-18 | `-` | `-` | Verify Paper UI, 60fps PixiJS, Vault RAM wipe | - |
