# Technical Architecture — LifeOS RPG

## 1. Performance & Responsiveness Budgets
- **UI Interaction Latency:** `< 50ms` (optimistic local state mutation in Zustand + async Dexie IndexedDB write; zero spinners on quest/plan ticks).
- **Client Navigation:** `< 16ms` tab switching inside a single **Client App Shell** (`Status`, `Plan`, `Focus`, `Hub`, `Friends`, `SOUL`, `PROF`, `Reports`, `Settings`).
- **Graphics Frame Rate:** `60fps` hardware-accelerated CSS transitions (`transform`/`opacity` only) + PixiJS v8 WebGL2/WebGPU canvas isolated completely outside React's reconciler.

---

## 2. Dual-Engine Parity (`TypeScript` + `Go 1.27`)

To achieve `0ms` client feel **and** strict Server Authority without running Node on the backend:
1. **`web/src/core-engine/` (Pure TypeScript):** Zero DOM, React, or Node imports. Executes optimistic predictions in the browser (`toAction`, `applyAction`, `computeLevel`, `applyDecay`, `deriveCombatStats`, `replay`).
2. **`server/internal/engine/` (Pure Go 1.27):** Authoritative port of the same rules. Every stat-mutating request is recomputed server-side from **action intents** (`questId`, `proofType`, `score`, `durationMinutes`, `occurredAt`) — never from client-submitted XP or stat totals.
3. **Golden Parity Vectors (`spec/core-engine-vectors.json`):** Shared JSON fixture suite testing XP rounding, Progressive Overload, Daily Caps, Anti-Imbalance gates, Rank-Up locks, True Demotion, Comeback Pact, `PROF` Depth+Breadth weighting, and `CombatStats`. Both `vitest` and `go test` must pass 100% of identical vectors. **`spec/intent-vectors.json`** does the same for the step before: how much XP each quest, Focus session and check-in is worth.

---

## 3. Local-First Store & Optimistic Reconciliation

```text
User Taps Action
  ├──► [1] web/src/core-engine (0ms) ──► Zustand Memory Store ──► UI updates (<16ms)
  ├──► [2] pixi-engine EventBus ──────► Layer 1 FX Overlay wakes, animates, auto-sleeps
  ├──► [3] Dexie IndexedDB ───────────► Persists snapshot + pending intent in syncOutbox
  └──► [4] syncWorker (if signed in) ─► POST /api/v1/actions (batches of 64, idempotent clientEventId)
                                              │
                                              ▼
                                     Go Authoritative Engine
                                      ├── confirmed ──► leaves the outbox
                                      └── rejected  ──► leaves the outbox, listed with its reason in Settings → Account
                                              │
                                              ▼
                       new local state = server state + intents still in the outbox (`replay`)
```

**An account is optional.** Without one, steps 1–3 run and nothing is ever sent. The outbox then keeps every intent, so an account made later can take over the character.

**When it syncs** (`web/src/store/syncWorker.ts`): at start, after each action, when the tab is shown again and when the connection returns. A failed attempt changes nothing: the intents stay in the outbox, the next attempt follows after 2, 4, 8... seconds (at most a minute), and the label in the shell shows `Offline`, `Signed out` or `Sync problem` with the number waiting.

**Signing in** (`web/src/store/account.ts`): the device connects at once when nothing would be lost. When both sides have progress, the player chooses: combine both (the account plus this device's unsent intents), use the account's character, or cancel. A character that belongs to another account can only be replaced.

**Opening without a connection** (`web/src/app/sw.ts`): on the first visit the service worker stores the build's files and the start page. Pages come from the network first, so a new version shows on the next load. Without a network any address opens the start page, which holds every screen.

**What an account holds:** stats, XP, level, Mana, the `PROF` portfolio and Hub runs. The weekly plan, focus garden, journal, vault and player name stay on the device. `web/src/store/backup.ts` saves and restores those; restoring a backup disconnects the account. The chosen language also stays on the device, and is not in a backup.

**Limits to know:**
- The server counts intents, never totals. A character whose intents were already sent to one account cannot be moved to a new account or a new server.
- Two devices can deal the same quest. The first to sync is paid; the other shows it under "Not accepted by the server".

---

## 4. PixiJS v8 Dual-Layer Architecture (Isolated From React)

React never owns a PixiJS `Ticker` or sprite tree. Communication uses a typed **`gameEvents` Event Bus**:

### Layer 1 — Global FX Overlay (`web/src/pixi-engine/fx-overlay/`)
- Single transparent `<canvas>` (`pointer-events: none`, `z-index` above UI) mounted once in `AppShell`.
- Renders object-pooled paper confetti, ink sparks, floating `+XP` labels, and Wax Seal level-up stamps.
- **Auto-Sleep Ticker:** Stops `app.ticker` whenever active particle count hits `0` (`0%` idle CPU/battery on mobile PWA).
- **Theme Sync:** Reads active CSS custom properties (`--accent-sage`, `--accent-ochre`, `--ink-primary`) from `document.documentElement` whenever theme switches.

### Layer 2 — Lazy-Loaded Stages & Roblox-Style Game Hub
Loaded via `dynamic import()` only when opening `Status`, `Focus`, or `Hub`:
1. **Status Octagon Stage (`web/src/ui/status/OctagonStage.tsx`, `octagon-renderer.ts`, `web/src/config/octagon-skins.ts`):** PixiJS v8 animated 8-axis radar with SVG fallback, 5 customizable skins (`tier-rpg`, `paper-ink`, `astral-gold`, `cyber-neon`, `sakura-bloom`), selectable radar/line/node styles, and `-1.0..5.0` framing with `5.1–6.0` breakout piercing.
2. **Painterly 2.5D Living Focus Garden (`web/src/ui/focus/`):**
   - Procedural trees (`garden-pcg.ts`): 5 species (`oak`, `blossom`, `fruit`, `willow`, `pine`), 5 biomes (`hills`, `lake`, `zen`, `cliff`, `beach`), 6 rare mutations (`18%` chance: `twin_trunks`, `windswept`, `twisted_spiral`, `lantern_canopy`, `heart_arch`, `ancient_banyan`), and 6 animated tree wonders (`12%` chance: `bird_nest`, `fairy_house`, `fairy_lanterns`, `glow_mushrooms`, `wind_chime`, `owl_hollow`, driven by `wonder-loops.ts`).
   - Painterly 2.5D renderer (`garden-renderer.ts`, `garden-shaders.ts`, `garden-textures.ts`, `grass-shader.ts`): custom WebGL atmospheric sky & tree-lighting shaders, procedural foliage/bark/cloud/grain texture atlas, GPU animated grass field mesh, real-time solar/lunar phase lighting, HiDPI crispness, shake/rustle physics, Zen Mode, procedural Web Audio pink-noise wind (`wind-audio.ts`), Strict Mode `visibilitychange` wilt check (`>25s` away or manual abandon → withered tree + `-0.1 WIS`), Co-op buddy tree indicators, and SVG fallback.
3. **Roblox-Style LifeOS Game Hub (`web/src/game-hub/` + `web/src/games/`):**
   - **Native PixiJS Cartridges (`src/games/<id>/`):** Registered via manifest; receive typed `GameHostContext` and emit `reportRunResult`. First cartridge: **`ink-dungeon`** (`1–2 min` D&D-style room encounters checking all 8 real-life stats).
   - **Sandboxed External Games (`<iframe>`):** `sandbox="allow-scripts"` with strict `postMessage` origin verification. Never receives auth cookies, Vault keys, or PII.
   - **Server `runToken` Flow:** Client calls `POST /api/v1/hub/runs/start` (deducts Mana if applicable, returns signed `runToken`) → game runs locally at 60fps → `POST /api/v1/hub/runs/complete` verifies `runToken` + duration/cap bounds and grants Shards, Garden Seeds, Relics, Boss DMG, or Trial Pass.
4. **Local Dev Sandbox (`web/src/ui/dev/`):** Development-only `CheatPanel` + `dev-clock.ts` (hour/moon/loop-speed overrides, shake trigger, stat presets, tree catalog) toggled in Settings.

---

## 5. External Telemetry Bridges (Health & Steam)

All external integrations normalize into server-side signals so **zero OAuth client secrets or tokens ever reach the browser**:
- **Health Ingestion (`server/internal/health/`):**
  - Unified `HealthSignal` (`steps`, `distanceMeters`, `activeMinutes`, `sleepMinutes`, `workoutType`, `recordedAt`, `source`).
  - Phase 1/1.5: **Strava OAuth**, **Fitbit OAuth** *(not built)*, and **Signed User Webhook for iOS Apple Health Shortcuts** (allows iPhone PWA users to auto-sync Steps/Sleep/Workouts daily without a native App Store build).
  - Phase 2+: Native Capacitor bridge (`HealthKit` / `Google Health Connect`) posting to the exact same endpoint.
- **Steam Bridge (`Phase 2`):** Server-side **Steam OpenID 2.0 + Steam Web API** (`STEAM_WEB_API_KEY` server-only) displaying achievements in Hub and feeding weekly playtime into `WIS` discipline budgets.
