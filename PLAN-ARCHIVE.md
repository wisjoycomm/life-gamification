| ID | Task | Pri | SP | Status | Agent | Depends | Scope | Verify | Notes | Session | Commit | Archived |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T-02 | Scaffold server Go 1.27 API skeleton, config, healthcheck, Docker Self-Host files | P0 | 2 | DONE | claude:haiku | - | `server/go.mod`, `server/cmd/server/main.go`, `server/internal/config/`, `server/Dockerfile`, `docker-compose.yml` | `cd server && go test ./...` | Go skeleton, /healthz, config+tests; go test ok; docker build not run | sonpd/t-02 | | 651d524 | 2026-12-03 |
