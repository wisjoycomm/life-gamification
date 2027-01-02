# Technical Architecture — LifeOS RPG

## 1. Performance & Responsiveness Budgets
- **UI Interaction Latency:** `< 50ms` (optimistic local state mutation in Zustand + async Dexie IndexedDB write; zero spinners on quest/plan ticks).
- **Client Navigation:** `< 16ms` tab switching inside a single **Client App Shell** (`Status`, `Plan`, `Focus`, `Hub`, `Friends`, `SOUL`, `PROF`, `Reports`, `Settings`).
- **Graphics Frame Rate:** `60fps` hardware-accelerated CSS transitions (`transform`/`opacity` only) + PixiJS v8 WebGL2/WebGPU canvas isolated completely outside React's reconciler.

---

## 2. Dual-Engine Parity (`TypeScript` + `Go 1.27`)

To achieve `0ms` client feel **and** strict Server Authority without running Node on the backend:
1. **`web/src/core-engine/` (Pure TypeScript):** Zero DOM, React, or Node imports. Executes optimistic predictions in the browser (`toAction`, `applyAction`, `settle`, `computeLevel`, `deriveCombatStats`, `replay`).
2. **`server/internal/engine/` (Pure Go 1.27):** Authoritative port of the same rules. Every stat-mutating request is recomputed server-side from **action intents** (`questId`, `proofType`, `score`, `durationMinutes`, `occurredAt`) — never from client-submitted XP or stat totals.
3. **Golden Parity Vectors (`spec/core-engine-vectors.json`):** Shared JSON fixture suite testing XP rounding, Progressive Overload, Daily Caps, Anti-Imbalance gates, Rank-Up locks, True Demotion, Comeback Pact, `PROF` Depth+Breadth weighting, and `CombatStats`. Both `vitest` and `go test` must pass 100% of identical vectors. **`spec/intent-vectors.json`** does the same for the step before: how much XP each quest, Focus session and check-in is worth. **`spec/day-vectors.json`** does it for what idle days cost.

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

**Idle days** run on the same path. `settle` closes the days that ended before an intent, so both engines take the same loss in the same place. The screens show the character with the days since then closed as well (`look` in `web/src/store/store.ts`), and nothing of that is saved or sent.

**An account is optional.** Without one, steps 1–3 run and nothing is ever sent. The outbox then keeps every intent, so an account made later can take over the character.

**When it syncs** (`web/src/store/syncWorker.ts`): at start, after each action, when the tab is shown again and when the connection returns. A failed attempt changes nothing: the intents stay in the outbox, the next attempt follows after 2, 4, 8... seconds (at most a minute), and the label in the shell shows `Offline`, `Signed out` or `Sync problem` with the number waiting.

**Signing in** (`web/src/store/account.ts`): the device connects at once when nothing would be lost. When both sides have progress, the player chooses: combine both (the account plus this device's unsent intents), use the account's character, or cancel. A character that belongs to another account can only be replaced.

**Opening without a connection** (`web/src/app/sw.ts`): on the first visit the service worker stores the build's files and the start page. Pages come from the network first, so a new version shows on the next load. Without a network any address opens the start page, which holds every screen.

**What an account holds:** stats, XP, level, Mana, Mystery Card items, tempo, Rest Days, the `PROF` portfolio, Hub runs, the co-op party and the devices that want a reminder. The daily quests, Cheat Day, focus garden, journal, vault and player name stay on the device. `web/src/store/backup.ts` saves and restores those; restoring a backup disconnects the account. The chosen language also stays on the device, and is not in a backup.

**Live party** (`web/src/store/party.ts`, `server/internal/realtime/hub.go`): one WebSocket while the player is signed in and in a party. It carries only who is online, who is focusing and cheers. A finished session still counts through the outbox, so the Co-op streak survives a lost connection.

**Daily reminder** (`web/src/store/reminder.ts`, `server/internal/api/push.go`): the server knows the time and wakes the service worker, the device knows the character and writes the text. So the message can be up to date, and the push service never sees it.

**Limits to know:**
- The server counts intents, never totals. A character whose intents were already sent to one account cannot be moved to a new account or a new server.
- Two devices can deal the same quest. The first to sync is paid; the other shows it under "Not accepted by the server".
- Update `web` and `server` together. An older server refuses fields it does not know, and the actions then wait on the device.

---

## 4. PixiJS v8 Dual-Layer Architecture (Isolated From React)

React never owns a PixiJS `Ticker` or sprite tree. Communication uses a typed **`gameEvents` Event Bus**:

### Layer 1 — Global FX Overlay (`web/src/pixi-engine/fx-overlay/`)
- Single transparent `<canvas>` (`pointer-events: none`, `z-index` above UI) mounted once in `AppShell`.
- Renders object-pooled paper confetti, ink sparks, floating `+XP` labels, and Wax Seal level-up stamps.
- **Auto-Sleep Ticker:** Stops `app.ticker` whenever active particle count hits `0` (`0%` idle CPU/battery on mobile PWA).
- **Colors:** Reads active CSS custom properties (`--accent-sage`, `--accent-ochre`, `--ink-primary`) from `document.documentElement`.

### Layer 2 — Lazy-Loaded Stages & Roblox-Style Game Hub
Loaded via `dynamic import()` only when opening `Status`, `Focus`, or `Hub`:
1. **Status Octagon Stage (`web/src/ui/status/OctagonStage.tsx`, `octagon-renderer.ts`):** PixiJS v8 animated 8-axis radar with SVG fallback, in the colors of the palette, and `-1.0..5.0` framing with `5.1–6.0` breakout piercing.
2. **Painterly 2.5D Living Focus Garden (`web/src/ui/focus/`):**
   - Procedural trees (`garden-pcg.ts`): 12 species (`oak`, `blossom`, `fruit`, `willow`, `pine`, and seven that grow only at home: `palm` in the desert, `coconut` at the beach, `banyan` at the bay, `maple` in the maple hills, `olive` on the island, `acacia` in the savanna and `juniper` in the canyon; `BUILD` says how the trunks of the last four are built, `tree-colors-far.ts` has their colors; `tree-palm.ts` makes both palms: a trunk and long fronds in place of branches), 12 places that stand for real regions (`hills`, `lake`, `zen`, `cliff`, `beach`, `desert`, `maples`, `island`, and `terraces`, `bay`, `savanna`, `canyon` with Premium), 6 rare mutations (`18%` chance: `twin_trunks`, `windswept`, `twisted_spiral`, `lantern_canopy`, `heart_arch`, `ancient_banyan`), and 6 animated tree wonders (`12%` chance: `bird_nest`, `fairy_house`, `fairy_lanterns`, `glow_mushrooms`, `wind_chime`, `owl_hollow`, driven by `wonder-loops.ts`).
   - One way to draw a tree, wherever it is shown. `tree-crown.ts` decides where branches end, where leaves gather and how far each has grown at an age from 0 to 1; `tree-self.ts` decides what makes a tree differ from others of its kind; `leaf-stamps.ts` paints the leaves; `tree-art.ts` draws a tree of any age, also a withered one, into layers. The garden moves these layers (`garden-tree.ts`, `garden-motion.ts`), and `tree-still.ts` makes a still picture of them for the forest behind, the shape of the tree to come, the collection and the dev catalog.
   - Collection (`web/src/ui/trees/`): `kinds.ts` lists the 102 kinds and finds a seed for any mix. `tree-pictures.ts` takes all pictures one after the other with a single hidden renderer, only of trees that are in view, and keeps the last 400; so a forest of any size opens fast. `tree-dialog.tsx` shows one tree alive in a small garden of its own. `cards.ts` turns a grown tree into a card and into a link and back, and `tree-card.tsx` draws it, alive or as a PNG. `web/src/store/cards.ts` gives cards away: the server (`server/internal/api/cards.go`) knows who owns a card that has changed hands, and each device keeps the trees that it has grown.
   - Painterly 2.5D renderer. `garden-renderer.ts` mounts it and runs the frame loop on one shared `Garden` object (`garden-scene.ts`: layers and running values); each part of the picture has its own file: `garden-sky.ts`, `garden-hills.ts` (the mountains and the hills), `garden-biomes.ts` (lake, zen, cliff and beach), `garden-premium-places.ts` (the terraces and the bay), `garden-desert.ts` (the desert from four places: dunes, oasis, village and stones), `garden-views.ts` (the other three sides of the older regions, drawn in `garden-views-north.ts`, `garden-views-east.ts` and `garden-views-karst.ts`, and all four sides of the newer ones in `garden-views-maples.ts`, `garden-views-island.ts`, `garden-views-savanna.ts` and `garden-views-canyon.ts`, with the parts of `garden-view-kit.ts`), `garden-place.ts` (the shape of each land and the side from which it is seen, from its number), `tree-bears.ts` (flowers, fruit and cones), `garden-land.ts` (the shapes they share: woods, water, stones), `garden-camera.ts` (how near the picture is at each age), `garden-wind.ts` (the gusts, one formula for grass, leaves and crown), `garden-ground.ts` (with `garden-flora.ts` for where grass and flowers grow), `garden-visitors.ts` (the birds, with `visits.ts` for who comes and what they do, `bird-flight.ts` for the curve, the speed and the pose of every flight, also of the birds that live on a tree, and `bird-art.ts` for how they look), `garden-forest.ts`, `garden-tree.ts`, `garden-wonders.ts`, `garden-motion.ts` (what moves in every frame), with `garden-palette.ts` (the colors of the hours, and the ground of each region in `paletteOf`), `garden-shapes.ts`, `garden-wonder-shapes.ts`, `garden-shaders.ts`, `garden-textures.ts` and `grass-shader.ts` below them. It has custom WebGL atmospheric sky & tree-lighting shaders, cloud and ground textures, GPU animated grass field mesh, real-time solar/lunar phase lighting, HiDPI crispness, shake/rustle physics, Zen Mode, weather (`weather.ts` says what each brings, `garden-weather.ts` draws clouds, rain, mist, flying sand, hot air, lightning and running water, `garden-showers.ts` draws snow, hail, petals, the rainbow and the northern lights), sounds (`sound-render.ts` calculates them in a worker, `sound-worker.ts`; `garden-audio.ts` plays and mixes them), Strict Mode `visibilitychange` wilt check (`>25s` away or manual abandon → withered tree, no stat lost) with a Screen Wake Lock where the browser has one, Co-op buddy tree indicators, and SVG fallback.
3. **Roblox-Style LifeOS Game Hub (`web/src/game-hub/` + `web/src/games/`):**
   - **Native PixiJS Cartridges (`src/games/<id>/`):** Registered via manifest; receive typed `GameHostContext` and emit `reportRunResult`. First cartridge: **`ink-dungeon`** (`1–2 min` D&D-style room encounters checking all 8 real-life stats).
   - **Sandboxed External Games (`<iframe>`):** `sandbox="allow-scripts"` with strict `postMessage` origin verification. Never receives auth cookies, Vault keys, or PII.
   - **Server `runToken` Flow:** Client calls `POST /api/v1/hub/runs/start` (takes a Hub Ticket, or else 1 Mana, and returns a signed `runToken`) → game runs locally at 60fps → `POST /api/v1/hub/runs/complete` verifies `runToken` + duration/cap bounds and grants Shards. Garden Seeds, Relics and a Trial Pass *(not built)*.
   - **Weekly Boss Raid (`src/games/chronos-wyrm/`):** no `runToken`. The server plays each round itself (`server/internal/raid/`), stores the fight and tells the party (`server/internal/realtime/`). The client only asks (`web/src/store/raid.ts`) and shows the answer.
4. **Local Dev Sandbox (`web/src/ui/dev/`):** Development-only `CheatPanel` + `dev-clock.ts` (hour/moon/loop-speed overrides, shake trigger, stat presets, tree catalog) toggled in Settings.

---

## 5. Outside Services (Health, Steam & AI)

The server talks to every outside service itself, so **no key, OAuth client secret or token ever reaches the browser**:
- **Health Ingestion (`server/internal/health/`):**
  - Unified `HealthSignal` (`steps`, `distanceMeters`, `activeMinutes`, `sleepMinutes`, `workoutType`, `recordedAt`, `source`).
  - Phase 1/1.5: **Strava OAuth**, **Fitbit OAuth** *(not built)*, and **Signed User Webhook for iOS Apple Health Shortcuts** (allows iPhone PWA users to auto-sync Steps/Sleep/Workouts daily without a native App Store build).
  - Phase 2+: Native Capacitor bridge (`HealthKit` / `Google Health Connect`) posting to the exact same endpoint. It comes after the phone app itself: [`mobile-app.md`](./mobile-app.md).
- **Steam Bridge (`server/internal/steam/`):** The player signs in on Steam's own page (**OpenID 2.0**), and the server checks with Steam that it is true. It then asks the **Steam Web API** with its own key (`STEAM_WEB_API_KEY`, server-only) for the name, the playtime and the latest achievements: when the player opens the Hub, at most every 10 minutes. Steam only tells how long a game was played ever and in the last two weeks, so the server keeps the totals from the start of the week and compares. A background loop (`WatchSteam` in `server/internal/api/steam.go`) closes each week within minutes of its end, also when the player is away. Without a key the rest of the app works as before.
- **AI (`server/internal/ai/`):** Claude writes Rank-Up Tests and marks their written answers, through [Anthropic's Go SDK](https://github.com/anthropics/anthropic-sdk-go). The server asks with its own key (`ANTHROPIC_API_KEY`) and the model it was told (`LIFEOS_AI_MODEL`). The reply has to follow a JSON schema, and the server checks the length of each text and the range of the marks before it passes them on. What the player wrote travels as data in the message, never among the instructions. In the app, `resolveHybridTrial` and `evaluateHybridRubric` (`web/src/core-engine/question-engine.ts`) ask through `web/src/store/ai.ts` and take the built-in questions and marks when anything goes wrong. To use another service, replace that one package.
- **What lives on the server alone** (raid, Steam and what is left of the AI limit) reaches the screens through `web/src/store/remote.ts`: one request at a time, late answers are dropped, and a refused change loads the state again.
