# LifeOS RPG — Documentation Index

LifeOS RPG is a **Local-First Real-Life RPG & Habit Tracking PWA** built for `<50ms` UI responsiveness, `60fps` PixiJS visuals, strict Server Authority, and Zero-Knowledge privacy for sensitive personal reflections.

## Design Reference
- Visual layout & screen reference: [`design/lifeos-rpg-screens.figcraft`](../design/lifeos-rpg-screens.figcraft) (drawn from the running app: the states and every case of a Focus session, the flow of all phone screens with arrows, desktop `D1–D3`, the frozen screens, Octalysis map & system flow).

## Documentation Map (Read Only What Your Task Needs)

| Document | Contents | Primary Audience |
|---|---|---|
| [`game-design.md`](./game-design.md) | 8 Primary Stats, Stat-XP & Progressive Overload, Daily Caps, Anti-Imbalance, Rank Ceiling & Rank-Up Tests, True Demotion + Comeback Pact, Weekly Quota, Tempo Modes, Cheat/Rest Day, Octalysis CD7 Mystery Card, Reports, **`DONE`/`PARTIAL`/`MISSING` Audit vs Code**, & **Off-Plan Features** (Quests, Skins, Living Focus Garden PCG) | Core Engine (`TS` & `Go`), UI (`Plan`, `Status`, `Focus`, `Reports`, `RankUp`, `SOUL`) |
| [`focus-garden-flow.md`](./focus-garden-flow.md) | Vườn tập trung: luồng, luật, thời tiết và săn cảnh hiếm, thẻ, vùng đất; mỗi bước chỉ tới màn trong Figcraft, code và trang trong sheet | Mọi người, bắt đầu từ đây |
| [`research-keywords.md`](./research-keywords.md) | Từ khóa nghiên cứu: game design, tâm lý động lực & thói quen, văn hóa Gen Z/game thủ, phản biện gamification, sản phẩm tham khảo, lộ trình đọc | Product / định vị |
| [`architecture.md`](./architecture.md) | Monorepo layout (`web/`, `server/`, `spec/`), `<50ms` Local-First optimistic UI + Go reconciliation, Dual-Engine parity vectors, PixiJS v8 Dual-Layer FX & Living Focus Garden, Roblox-style Game Hub SDK, outside services (Health, Steam & AI) | Full-stack workers, PixiJS, Store, Game Hub |
| [`security-and-vault.md`](./security-and-vault.md) | Server Authority rules, `HttpOnly` Cookie auth, Rate Limiting, CSP, URL sanitization, Session-locked Personal Vault (`WebAuthn` + `AES-256-GCM` RAM-only key) for `CHA` Friends Diary & `SOUL` Chronicle | Auth, Go API, Personal Vault, Friends, SOUL, Reports |
| [`data-contracts.md`](./data-contracts.md) | Shared TypeScript interfaces, Go structs, API endpoints (`/api/v1/...`), WebSocket events, Golden Vector JSON schemas | Backend Go, TS Engine, Store, Hub SDK |
| [`ui-design.md`](./ui-design.md) | Warm Paper & Ink CSS tokens, typography, languages and how to add a text, synced component specs for `S1–S10`, desktop, `Settings` & `Dev` tools, 60fps & accessibility rules | UI / PixiJS / Theme workers |
| [`design-layout/README.md`](./design-layout/README.md) | Extracted FigCraft frame trees & design tokens for `S0–S14` and `D1–D3` | UI / CSS workers |
| [`mobile-app.md`](./mobile-app.md) | App Android và iPhone: cách dựng và cài thử, kế hoạch, báo thức, widget, nhận app khác, các chặng và chỗ khó | Mobile |
| [`self-host-and-monetization.md`](./self-host-and-monetization.md) | Why Go 1.27 over Rust, Dual-DB (`SQLite` Self-Host + `PostgreSQL` Cloud), AGPLv3 Open-Core vs Cloud Subscription boundary, Community PR rules, how to run `web` and `server` yourself (Docker, variables, HTTPS, backup) | Backend, Store/Migrations, DevOps, Maintainers |

## Target Monorepo Layout

```text
life-gamification/
├── .github/workflows/            # ci.yml: checks on every push. android.yml: APK of the phone app
├── .docs/                        # Product, architecture, security, audit & layout specs
│   └── design-layout/            # Generated FigCraft frame trees (S0–S14, D1–D3)
├── design/                       # FigCraft UI design screens
├── spec/                         # Shared golden test vectors (TS & Go engine parity)
├── web/                          # Next.js App Router Client Shell PWA (TypeScript + PixiJS v8)
│   └── src/
│       ├── core-engine/          # Pure TS RPG math, scoring, quest-generator, question-engine, soul-guide
│       ├── vault/                # WebAuthn + AES-256-GCM Personal Vault (RAM-only key)
│       ├── platform/             # The one way from web code to the phone app. Does nothing on the web
│       ├── store/                # Zustand + Dexie IndexedDB + syncOutbox, sign-in & sync, backup, focus, plan, party & reminder stores
│       ├── pixi-engine/          # Event Bus + Layer 1 Auto-Sleep FX Overlay
│       ├── game-hub/             # Roblox-style Game Hub SDK & sandboxed iframe bridge
│       ├── games/                # Native PixiJS game cartridges (e.g., ink-dungeon)
│       ├── config/themes/        # The one palette of the app and its fonts
│       ├── config/language.ts    # English or Vietnamese: which one is on, and the switch
│       └── ui/                   # AppShell, S1–S10, Focus Garden PCG/shaders, tree collection & Dev sandbox
├── mobile/                       # Phone app: Capacitor around the static build of web/ (android/)
├── server/                       # Go 1.27 API + WebSocket Realtime + Dual DB (SQLite/Postgres)
│   ├── cmd/server/
│   ├── internal/
│   │   ├── config/
│   │   ├── engine/               # Authoritative Go port of core-engine (vector-tested)
│   │   ├── store/                # SQLite & PostgreSQL repositories
│   │   ├── auth/                 # HttpOnly cookie sessions & rate limiter
│   │   ├── api/                  # REST handlers (/api/v1/...)
│   │   ├── health/               # HealthSignal ingestion (Strava, iOS Shortcut webhook)
│   │   ├── push/                 # Web Push messages for the daily reminder
│   │   ├── raid/                 # Rules of the weekly Boss Raid
│   │   ├── steam/                # Sign-in with Steam and its Web API
│   │   ├── ai/                   # Claude: writes Rank-Up Tests and marks written answers
│   │   └── realtime/             # WebSocket hub of the co-op party (who is focusing, cheers)
│   └── migrations/
├── docker-compose.yml            # 1-command Self-Host stack (`web` + `server`)
├── README.md · LICENSE           # Start here · AGPLv3
└── .env.example                  # Variable names only (no secrets)
```
