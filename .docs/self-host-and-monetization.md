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
- **License:** **AGPLv3** ([`LICENSE`](../LICENSE)), so third parties cannot take your codebase, host a competing paid SaaS, and close the source, while personal self-hosters enjoy 100% freedom.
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
4. **Cloud Premium Polish (Phase 2):** AI Game Master, Multimodal Food/Skill Analyzer (Gemini 2.5 Flash API costs covered by subscription), AI Scenario Tests for `PROF`, high-res Yearly Chronicle PDF/poster packs.
5. **Premium Garden (built, not on sale):** picking the seed, the weather and the sounds, rare trees, ten tree colors and two places of its own. Only looks, no strength. What is in it: `game-design.md`. How it is paid for is not decided.

### Key Guardrails for Long-Term Health
- **Strict Boundary:** Never cripple core RPG mechanics (`8 stats`, `Vault`, `local-first`) in Self-Host — trust comes from an honest, complete Self-Host edition. Monetize **convenience, managed OAuth/realtime infrastructure, and AI compute**.
- **Community PR Governance:** Community cartridges for Game Hub run either as reviewed native PixiJS modules (`src/games/`) or strictly sandboxed `<iframe>` manifests, never touching auth, Vault crypto, or core engine caps.

---

## 4. Run `web` and `server` yourself

```bash
docker compose up -d --build
```

Then open <http://localhost:3000>. To update, run `git pull` and the same command again. The data stays in the Docker volume `lifeos-data`.

The browser only talks to the web server, which passes `/api/v1/*` and `/ws/v1/*` on to the Go server (`web/src/proxy.ts`). Accounts are optional: without `LIFEOS_API_URL` the production app works on each device alone.

| Variable | Set it for | Meaning |
|---|---|---|
| `LIFEOS_PORT` | `docker compose` | Port on this computer. Default: `3000`. |
| `LIFEOS_CHEATS` | `docker compose` | `1` builds the web app with the `DEV` button: tools that change the character and the garden, for testing only. It needs a new build. Default: off. |
| `LIFEOS_API_URL` | `web` | Address of the Go server as the web server reaches it. It is read when a request arrives, so a change needs a restart but no new build. `next dev` uses `http://127.0.0.1:8080` by default; `next start` has no default. |
| `LIFEOS_TRUSTED_PROXIES` | `server` | Addresses or CIDR ranges, separated by commas, whose `X-Forwarded-For` header is believed. Name the web server here, as the Go server sees it. Default: none; `docker-compose.yml` names Docker's own address ranges. |
| `LIFEOS_ADDR` · `LIFEOS_DB_PATH` | `server` | Listen address (`:8080`) and database file (`/data/lifeos.db`). |
| `STEAM_WEB_API_KEY` | `server` | Key for Steam, see [below](#steam). Default: none, then nobody can link a Steam account. |
| `ANTHROPIC_API_KEY` · `LIFEOS_AI_MODEL` | `server` | Key for the Claude API and the ID of the model to ask, see [below](#ai). Default: none, then the Rank-Up Test works without AI. |
| `LIFEOS_AI_DAILY_CALLS` | `server` | How often all players together may ask AI in one day (UTC). Default: `200`. |

### Use it from other devices
Browsers allow signing in, installing and offline use only at an `https://` address or on `localhost`. So `docker-compose.yml` opens its port for this computer only, and other devices come in through an HTTPS proxy. With [Caddy](https://caddyserver.com/docs/quick-starts/https) on the same computer and a domain that points to it:

```bash
caddy reverse-proxy --from life.example.com --to localhost:3000
```

With another proxy, make sure that it keeps the `Host` header, passes WebSocket connections on (the co-op party needs both), and sets or appends `X-Forwarded-For`. The web server passes on the header it gets and adds one only when it is missing. If a player's own header comes through, that player gets past the limit of 10 sign-ins a minute per address. The limit per email still holds.

### Reminders
There is nothing to set up: the server makes its own key and keeps it in the database. It must be allowed to reach the push services of the browsers over HTTPS: `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com` and `*.notify.windows.com`. As the contact for these services it names the address of the app, never an email address.

### Steam
Players can link Steam once the server has a key. Get one at <https://steamcommunity.com/dev/apikey>, keep it secret, and start the app again with the variable `STEAM_WEB_API_KEY`; `docker-compose.yml` passes it on. The server must be allowed to reach `steamcommunity.com` and `api.steampowered.com` over HTTPS. One look asks Steam up to 7 times, and [Steam's terms](https://steamcommunity.com/dev/apiterms) allow 100,000 calls a day.

Better start the server with its public address too, `-webauthn-origin https://life.example.com`. Then a sign-in counts only when it was made for this address. In `docker-compose.yml` that is `command: ["-webauthn-origin", "https://life.example.com"]` under `server`.

### AI
Claude can write new Rank-Up Tests and mark written answers. It is off until the server has a key **and** a model, and then until a player turns it on in Settings. [What is sent and what never is](./security-and-vault.md#1-non-negotiable-security-principles).

1. Create a key at <https://platform.claude.com/keys/api-keys> and keep it secret. Look at the [spend limit](https://platform.claude.com/spending/spend-limits) of your account there too: you pay for every call.
2. Choose a model from [Anthropic's list](https://platform.claude.com/docs/en/about-claude/models/overview), which also shows the prices. It must support [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) and [effort](https://platform.claude.com/docs/en/build-with-claude/effort). Some models are only for accounts that let Anthropic keep the texts for 30 days ([which](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements)).
3. Start the app again with `ANTHROPIC_API_KEY` and `LIFEOS_AI_MODEL`; `docker-compose.yml` passes them on. The server must be allowed to reach `api.anthropic.com` over HTTPS.

Each player can ask 20 times a day, and all together as often as `LIFEOS_AI_DAILY_CALLS` says. Anybody who can reach the app can make an account, so this second limit is what keeps the bill down. Both are counted in memory: a restart begins the day again. When AI does not work, the server's log says why, for example `401` for a wrong key or `404` for a model that your account cannot use.

### Give an account Premium
Every account starts as Free. The owner of the server switches Premium on or off, also while the server runs:

```bash
docker compose exec server server premium player@example.com on
```

`off` takes it back. The app sees it the next time it syncs, at the latest when it is opened again. Without Docker it is the same command of the server binary, with the same `LIFEOS_DB_PATH`.

### Back up
Back up the server database. Devices send what the player did, not totals, and forget it once the server has it, so they cannot refill an empty database. Stop the server first: while it runs, the latest changes are in a second file, `lifeos.db-wal`.

```bash
docker compose stop server
docker compose cp server:/data/lifeos.db ./lifeos-backup.db
docker compose up -d
```

To restore, also on a new computer:

```bash
docker compose stop server
docker compose run --rm -T --entrypoint sh server -c 'cat > /data/lifeos.db' < lifeos-backup.db
docker compose up -d
```

### Without Docker
Set `LIFEOS_API_URL` and `LIFEOS_TRUSTED_PROXIES` yourself. Without the second one all players share one limit of 10 sign-ins a minute. Keep the Go port private: only the web server needs it.
