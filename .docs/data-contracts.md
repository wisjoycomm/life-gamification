# Shared Data Contracts & API Spec

## 1. Core Domain Types (TypeScript & Go Parity)

All Go structs use `camelCase` JSON tags matching these TypeScript interfaces field-for-field.

```ts
export const STAT_KEYS = [
  'STR', 'END', 'DEX', 'INT', 'WIS', 'PROF', 'CHA', 'SOUL',
] as const;

export type StatKey = (typeof STAT_KEYS)[number];
export type StatBlock8 = Record<StatKey, number>; // 1.0 .. 6.0 (0.1 step; hard cap MAX_STAT = 6)

export interface StatEntry {
  value: number;         // e.g. 2.5 (tenths precision)
  xp: number;            // Integer Stat-XP toward next +0.1
  rankCeiling: number;   // e.g. 3 (locked at 3.0 until Rank-Up Test passes)
  rankLocked: boolean;
  lastActiveAt: string;  // ISO-8601 UTC
  rustState: 'active' | 'warning' | 'rusty';
}

export type TempoMode = 'normal' | 'sprint' | 'recovery';
export type DifficultyMode = 'casual' | 'hardcore';
export type ThemeId = 'warm-paper' | 'minimal-white' | 'sakura-parchment' | 'forest-moss' | 'tarot-arcana' | 'solo-dark';

export interface ComebackPact {
  active: boolean;
  targetLevel: number;
  multiplier: number;    // 1.5
  expiresAt: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
  profession: string;
  level: number;         // Computed by Anti-Imbalance 8-stat formula
  peakLevel: number;
  stats: Record<StatKey, StatEntry>;
  mana: number;
  shards: number;
  tempoMode: TempoMode;
  difficulty: DifficultyMode;
  comebackPact: ComebackPact | null;
  activeTitle: string;
  revision: number;      // Monotonic server version
  updatedAt: string;
}

export interface WeeklyPlan {
  weekKey: string;       // e.g. "2026-W49"
  tempoMode: TempoMode;
  restDaysUsed: number;
  restDaysMax: number;   // 2
  cheatDayUsed: boolean;
  quotas: {
    physicalSessions: { done: number; target: number };
    focusMinutes: { done: number; target: number };
    friendTouchpoints: { done: number; target: number };
  };
}

export interface SkillPortfolioItem {
  id: string;
  name: string;          // Unlimited user-defined skills
  mastery: number;       // 0.0 .. 10.0
  xp: number;
  practiceMinutes: number;
  artifactUrls: string[];
  certificateIds: string[];
  lastPracticedAt: string;
}

export interface VaultEnvelope {
  version: 1;
  scope: 'cha_contacts' | 'soul_chronicle';
  ivB64: string;
  ciphertextB64: string; // Encrypted client-side with AES-256-GCM
  updatedAt: string;
}
```

### Action Intents (Client → Server)
Client **never** sends stat values. It sends an intent processed identically by `core-engine` (TS) and `engine` (Go):
```ts
export type ActionKind =
  | 'quest_complete'
  | 'focus_complete'
  | 'focus_abandon'
  | 'physical_session'
  | 'vow_keep'
  | 'vow_break'
  | 'prof_practice'
  | 'cha_interaction_meta'
  | 'soul_step_meta'
  | 'rank_up_attempt'
  | 'mystery_card_claim'
  | 'cheat_day_activate'
  | 'rest_day_activate';

export interface ActivityIntent {
  clientEventId: string; // UUIDv4 idempotency key
  kind: ActionKind;
  statKey?: StatKey;
  questId?: string;
  sessionId?: string;
  skillId?: string;
  durationMinutes?: number;
  tier?: 'micro' | 'standard' | 'milestone';
  metadata?: Record<string, string | number | boolean>;
  occurredAt: string;
}
```

### Game Hub SDK Contract (`web/src/game-hub/`)
```ts
export interface GameHostSnapshot {
  playerLevel: number;
  stats: StatBlock8;     // Read-only real-life 8 stats
  combatStats: { hp: number; physAtk: number; magicAtk: number; critPct: number; evasionPct: number; resist: number; auraPct: number };
  mana: number;
  shards: number;
  themeId: ThemeId;
  runToken: string;      // Signed server token authorizing this run
}

export interface GameRunResult {
  runToken: string;
  gameId: string;
  outcome: 'win' | 'loss' | 'abort';
  score: number;
  durationMs: number;
  bossDamageDealt?: number;
  statChecksPassed?: StatKey[];
}
```

---

## 2. Go REST & WebSocket API Routes (`/api/v1`)

| Method & Path | Purpose | Auth / Notes |
|---|---|---|
| `GET /healthz` | Liveness & DB check | Public |
| `POST /api/v1/auth/register` · `login` · `logout` | Session lifecycle | Sets/clears `HttpOnly`, `Secure`, `SameSite=Lax` cookie |
| `GET /api/v1/state` | Full profile, weekly plan, quests, skills, buffs | Auth required |
| `POST /api/v1/actions` | Submit batch/single `ActivityIntent` | Idempotent via `clientEventId`; runs Go `engine` |
| `POST /api/v1/focus/start` · `complete` · `abandon` | Server-timestamped Focus Garden sessions | Prevents timer fast-forward cheating |
| `GET / PUT /api/v1/vault/:scope` | Store/fetch encrypted `VaultEnvelope` | Ciphertext only; zero server plaintext access |
| `POST /api/v1/vault/webauthn/...` | Platform biometric challenge & assertion | Unlocks biometric wrapped DEK |
| `GET / POST /api/v1/skills` | Manage unlimited `PROF` portfolio skills | Validates `https://` artifact URLs |
| `POST /api/v1/hub/runs/start` · `complete` | Issue & verify Game Hub `runToken` | Deducts Mana & awards Shards/Seeds/Boss DMG |
| `GET /api/v1/health/signals` · `POST /api/v1/health/manual` | List & manually submit `HealthSignal` rows | Auth required; server forces `source: "manual"` |
| `POST /api/v1/health/webhook/secret` · `POST /api/v1/health/webhook/{userId}` | Issue per-user HMAC secret & ingest iOS Shortcut telemetry | HMAC-SHA256 verified (`X-Signature`, `X-User-ID` or `{userId}`) |
| `GET /api/v1/health/strava/connect` · `callback` · `POST /api/v1/health/strava/sync` | Server-side Strava OAuth & deduplicated activity sync | Auth required; OAuth tokens stay server-only |
| `GET /api/v1/reports?period=weekly\|monthly\|yearly` | Aggregated Chronicle data (no Vault data) | Auth required |
| `GET /ws/v1/party` | WebSocket: Live Focus Garden, Cheer, Boss Raid | Authenticated cookie upgrade |

---

## 3. Golden Test Vectors (`spec/core-engine-vectors.json`)
JSON array of `{ id, description, initialProfile, weeklyPlan, intents[], expected: { level, peakLevel, stats, mana, comebackActive, combatStats } }`. Every PR touching `web/src/core-engine/` or `server/internal/engine/` must pass 100% of vectors.
