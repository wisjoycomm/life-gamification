# Backend Choice, Self-Host Architecture & Monetization Strategy

## 1. Backend Language Decision: Go 1.27 (Recommended over Rust)

| Criterion | Go 1.27 *(Selected)* | Rust |
|---|---|---|
| **Self-Host Distribution** | Single static binary (`~15MB`) + tiny Alpine/Scratch Docker image (`~20MB`). | Single binary (`~15MB`), slightly less RAM idle. |
| **Community Contributions** | Clean syntax, minimal boilerplate; any web/game dev can submit a PR in 1 day. | Steep borrow-checker learning curve slows community PRs. |
| **Compile & Iteration Speed** | `< 1s` incremental builds; fast CI for community plugins. | `15–60s+` compile times. |
| **Engine Math & Concurrency** | Exact decimal/integer `Stat-XP` logic + trivial goroutine WebSocket hub for Co-op Boss Raid & Focus Presence. | Great concurrency, overkill for CRUD + turn/tick RPG math. |
| **Local Environment** | **`go1.27.1` already installed** on this machine. | Not installed. |

---

## 2. Dual-Database Strategy (One Repository Interface)

- **Self-Host Default — SQLite (`modernc.org/sqlite` or `mattn/go-sqlite3` with WAL mode):**
  - Zero external database setup; user runs 1 binary or `docker compose up` with a mounted `/data/lifeos.db` volume.
- **Cloud Subscription SaaS — PostgreSQL (`pgx`):**
  - Multi-tenant scale, connection pooling, automated point-in-time backups, and horizontal WebSocket scaling via Redis/NATS later.

---

## 3. Two-Tier Business & Open-Core Model

### Option 1: Open-Source Self-Host (Community + Donate)
- **Recommended License:** **AGPLv3** *(or Apache-2.0 core + commercial cloud extras)* — **AGPLv3 is strongly recommended** so third parties cannot take your codebase, host a competing paid SaaS, and close the source, while personal self-hosters enjoy 100% freedom.
- **Included Free Forever:**
  - Complete Core App (8 Stats, Weekly Plan, Focus Garden, Personal Vault, Reports, Paper Card).
  - Single-command Docker Self-Host (`web` + `server` + `SQLite`).
  - **Game Hub SDK:** Community developers can write and PR new PixiJS mini-games, CSS theme skins, or telemetry adapters (`Strava`, `WakaTime`, etc.).
  - GitHub Sponsors / Ko-fi / Donate link for appreciative self-hosters.

### Option 2: Managed Cloud Subscription (Direct Revenue)
Users pay a monthly/yearly subscription **not to fight the open-source license, but to eliminate friction and unlock managed cloud services**:
1. **Zero-Setup Hosting & Encrypted Backups:** Instant sign-up, cross-device realtime sync, automated encrypted Vault blob backups.
2. **Managed OAuth Bridges:** One-click connect to **Strava, Fitbit, Steam, GitHub, WakaTime** using your verified production OAuth apps (self-hosters otherwise must register their own developer API keys).
3. **Global Social & Co-op Servers:** Hosted high-availability WebSocket rooms for **Co-op Focus Garden**, **Friends Witness**, and **Weekly Boss Raids** across devices without port forwarding or domain setup.
4. **Cloud Premium Polish (Phase 2):** AI Game Master, Multimodal Food/Skill Analyzer (Gemini 2.5 Flash API costs covered by subscription), AI Scenario Tests for `PROF`, and high-res Yearly Chronicle PDF/poster packs.

### Key Guardrails for Long-Term Health
- **Strict Boundary:** Never cripple core RPG mechanics (`8 stats`, `Vault`, `local-first`) in Self-Host — trust comes from an honest, complete Self-Host edition. Monetize **convenience, managed OAuth/realtime infrastructure, and AI compute**.
- **Community PR Governance:** Community cartridges for Game Hub run either as reviewed native PixiJS modules (`src/games/`) or strictly sandboxed `<iframe>` manifests, never touching auth, Vault crypto, or core engine caps.

---

## 4. Connect `web` and `server`

The browser only talks to the web server, which passes `/api/v1/*` on to the Go server (`web/src/proxy.ts`). Accounts are optional: without `LIFEOS_API_URL` the production app works on each device alone.

| Variable | Set it for | Meaning |
|---|---|---|
| `LIFEOS_API_URL` | `web` | Address of the Go server as the web server reaches it, for example `http://127.0.0.1:8080`. It is read when a request arrives, so a change needs a restart but no new build. `next dev` uses this address by default; `next start` has no default. |
| `LIFEOS_TRUSTED_PROXIES` | `server` | Addresses or CIDR ranges, separated by commas, whose `X-Forwarded-For` header is believed. Name the web server here, as the Go server sees it. Default: none. |
| `LIFEOS_ADDR` · `LIFEOS_DB_PATH` | `server` | Listen address (`:8080`) and database file (`/data/lifeos.db`). |

1. **Use HTTPS.** The session cookie is `Secure`, so signing in works only at an `https://` address or on `localhost`. Put an HTTPS proxy in front of the web server.
2. **Fill in `LIFEOS_TRUSTED_PROXIES`.** Without it all players share one limit of 10 sign-ins a minute.
3. **Let the HTTPS proxy set or append `X-Forwarded-For`.** The web server passes on the header it gets and adds one only when it is missing. With no proxy in front, a player can write any address there and get past the limit per address. The limit per email still holds.
4. **Keep the Go port private.** Only the web server needs it, but `docker-compose.yml` publishes `8080` on every network interface.
5. **Back up the server database.** Devices send what the player did, not totals, and forget it once the server has it. They cannot refill an empty database.
