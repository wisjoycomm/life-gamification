# Next.js native languages (Go) — should `web/` move?

Source: https://nextjs.org/blog/native-languages-in-nextjs (Next.js 16.5, 2 Dec 2026). Checked 2026-12-17.

## Verdict

**No. Do not move `web/` to Go routes now.** Re-check when `route.go` is stable and the Adapter API for native runtimes is final.

Reason in one line: the feature moves *backend route handlers* into Go, and this repo has none left in `web/`. All backend logic already lives in the separate Go service `server/`.

## What the article ships

| Feature | What it does | Status |
|---|---|---|
| `route.go` | A Go `net/http` handler file inside `app/`, same rules as `route.ts` (`GET`, `POST`, ...). | Experimental, flag `experimental.goRoutes: true` |
| `proxy.go` | Go code that runs before routing (like `proxy.ts`). Needs a `go.mod`. | Experimental |
| `next start --experimental-new-server` | Go front server. Sends Go routes straight to Go, forwards React pages and TS routes to Node. | Experimental, first phase |

Limits listed in the article:
- Go 1.24+ on `PATH` for `next dev` and `next build` (not needed at runtime).
- **Turbopack only; Webpack is unsupported.**
- Go routes are always dynamic: no ISR, no `generateStaticParams`, no `output: 'export'`.
- React rendering, Server Actions and TS routes still run on Node.
- `proxy.go` cannot be combined with `proxy.ts`.
- Pages served by Node get an **extra proxy hop** under the new Go server for now.
- Adapter API for native runtimes is not decided yet.

Claimed gains (article's own benchmarks, not ours): 81% less CPU for a `route.go` vs `route.ts` workload; 5,956 → 25,818 req/s when Go invokes `route.go` directly instead of through Node.

## What this repo has (checked)

- `web/` is a client-side app shell: Next 16.5 (`web/package.json`), Zustand, Dexie, PixiJS, Serwist PWA.
- `web/src/` has **no `route.ts`** and no Server Actions. The only server-side code is `web/src/proxy.ts`, which sets one CSP header and passes `/api/v1/*` on to `server/`.
- `web/` calls the backend with same-origin `fetch("/api/v1/...")` (`web/src/store/syncWorker.ts:48`, `web/src/game-hub/index.ts:96`, `web/src/vault/biometric.ts:8`).
- `server/` is already Go 1.27 (`server/go.mod`): `net/http` mux with auth, actions, hub, health webhook, WebSocket party hub (`server/internal/api/api.go:84-134`), SQLite/Postgres store, authoritative engine. Ships as a static binary in Docker (`server/Dockerfile`, `docker-compose.yml`).
- `web` build uses **Webpack**: `"build": "next build --webpack"` (`web/package.json`). Likely because `@serwist/next` hooks into Webpack (not checked in Serwist docs).
- How `/api/v1/*` reaches `server/`: `web/src/proxy.ts` passes it on to `LIFEOS_API_URL` (added after this check, 2026-12-24). `/ws/*` is not passed on.

## Gains for us

| Option | Gain |
|---|---|
| Move `server/` handlers into `web/app/**/route.go` | ~None. They are already Go. We'd only change where the binary is built. |
| Port `web/src/proxy.ts` to `proxy.go` | Small. It sets one header and passes API requests on. The cost per request is not measured. |
| Use `--experimental-new-server` | Negative today: no Go routes to fast-path, and every page gets an extra hop. |
| One deploy unit (web + API in one `next start`) | One process less to run. One port and same-origin already work through `web/src/proxy.ts`. |

## Cost and risks

1. **Webpack → Turbopack** is required. Serwist PWA build must work on Turbopack first. Risk of losing the service worker (offline/local-first is core, see `.docs/architecture.md` §3).
2. **WebSocket hub** (`GET /ws/v1/party`, `server/internal/realtime`): the article does not say `route.go` supports long-lived WebSocket upgrades. Not sure. If not, `server/` must stay anyway.
3. **Background work / process state**: `server/` holds a DB pool, rate limiters, realtime hub. `route.go` compiles each route dir as its own package into one shared binary; shared startup state across routes is not described. Not sure it fits.
4. **Self-host story** (`.docs/self-host-and-monetization.md`): today self-host = one Go binary + SQLite. Folding API into Next makes self-host need Node too. That is a regression for the "single static binary" goal.
5. **Experimental API**: flag names, SDK (`nextjs.org/go/proxy`) and adapter contract may change before stable.
6. **Go version**: we're on Go 1.27, above the 1.24 floor, so no issue. CGO disabled for builds — `modernc.org/sqlite` is pure Go, so fine; `server/Dockerfile` already uses `CGO_ENABLED=0`.

## If we do it later: step plan

Do these only after `route.go` is stable and WebSocket support is confirmed.

1. **Turbopack build first** (independent win): switch `build` to Turbopack, make Serwist work or replace it; verify the service worker and offline flow. Stop if Serwist can't run.
2. **Spike one route**: add `web/src/app/api/v1/health-check/route.go` calling into a shared Go package; set `experimental.goRoutes: true`; confirm `next dev`, `next build`, `output: 'standalone'`.
3. **Share code, don't copy**: make `server/internal/*` importable from `web/` (one `go.mod` or a Go workspace), so `route.go` files are thin wrappers over existing handlers.
4. **Prove the hard parts**: WebSocket party hub, DB pool shared across routes, rate limiter state, webhook routes. If any fails, keep `server/` as is and stop.
5. **Move routes in groups**: auth → actions → hub → health → vault. Keep `server/wiring_test.go` style tests running against both paths until cut-over.
6. **Try `next start --experimental-new-server`** and benchmark page latency (watch the extra hop) and API throughput vs today.
7. **Keep the standalone Go binary** build of `server/` for self-host, or accept Node as a self-host dependency (product decision).
8. **Optional**: port `proxy.ts` (CSP) to `proxy.go`. Low value.

## Cheaper alternative now

Keep `web/` (Next/Node) and `server/` (Go) separate. `web/src/proxy.ts` already gives the browser one address for `/api/v1/*`. For `/ws/*`, put both behind one reverse proxy. No experimental features needed.
