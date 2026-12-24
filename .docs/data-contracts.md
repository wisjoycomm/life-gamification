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
The client **never** sends XP or stat values. It sends what the player did. `toAction` (`web/src/core-engine/intents.ts`) and `Resolve` (`server/internal/engine/rewards.go`) each work out the reward from the stat at that moment. `spec/intent-vectors.json` holds both to the same answers.
```ts
export type Intent = {
  clientEventId: string; // Lower-case UUIDv4, the idempotency key
  occurredAt: string;    // ISO-8601. A time in the future or before 2020 counts as now
} & (
  | { kind: 'quest_complete'; questId: string; proofType: ProofType; score?: number }
  | { kind: 'focus_complete'; statKey: 'INT' | 'PROF'; durationMinutes: 25 | 50 | 90 }
  | { kind: 'soul_step_meta'; score: number } // SOUL check-in, paid once per UTC day
  | { kind: 'rank_up_attempt'; statKey: StatKey; sessionId: string; score: number }
);

export type ProofType = 'self_check' | 'timer_output' | 'quiz_rubric' | 'health_sync' | 'artifact' | 'friend_witness';
```
- **`questId`** is `<day>:<STAT>:<code>:<salt>`, or `<day>:mystery:<STAT>:<index>:<salt>` for a Mystery Card. The codes are in `QUEST_CATALOG` (`web/src/core-engine/quest-generator.ts`) and `catalog` (`rewards.go`). A new quest needs a row in both and in the vectors.
- **`score`** is a whole number from 0 to 100. A quest needs it only when it asks for a written answer and the proof is not `self_check`. The pass mark is 60, and 75 for a Rank-Up Test. Notes and answers stay on the device.
- **Not built:** `focus_abandon`, `physical_session`, `vow_keep`, `vow_break`, `prof_practice`, `cha_interaction_meta`, `mystery_card_claim`, `cheat_day_activate`, `rest_day_activate`. The server answers `invalid`.

### Reply to `POST /api/v1/actions`
```ts
export interface ActionsReply {
  results: { clientEventId: string; status: 'confirmed' | 'rejected'; reason?: RejectReason }[]; // Same order as the request
  profile: UserProfile;            // After the whole batch
  days: Record<string, DayCounter>; // By UTC day, only the days this batch touched
}

/** What one UTC day already paid out. Both engines need it for the daily caps. */
export interface DayCounter {
  credited: number;
  raw: Partial<Record<StatKey, number>>;
  micro: Partial<Record<StatKey, number>>;
}
```

| `RejectReason` | Meaning |
|---|---|
| `invalid` | The score is below the pass mark, or the kind, proof, stat or duration does not exist |
| `unknown_quest` | The `questId` is not in the catalog |
| `not_locked` | A Rank-Up Test for a stat that is not at its ceiling |
| `already_claimed` | This quest, or this UTC day's SOUL check-in, was already rewarded, for example from another device |
| `daily_limit` | More than 100 quests or 1,440 Focus minutes in one UTC day |

- Send one intent, or an array of up to 64. Each gets its own answer, so a rejected intent does not stop the others.
- The same `clientEventId` sent twice is answered `confirmed` and pays once.
- A request that cannot be read (unknown field, wrong ID format, no `occurredAt`) gets `400` and changes nothing.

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

The browser only talks to the web server. `web/src/proxy.ts` passes `/api/v1/*` on to the Go server at `LIFEOS_API_URL`; `/ws/v1/party` is not passed on yet. The web uses `auth`, `state`, `actions`, `skills` and `hub/runs`. No screen calls the other routes yet.

| Method & Path | Purpose | Auth / Notes |
|---|---|---|
| `GET /healthz` | Liveness & DB check | Public |
| `POST /api/v1/auth/register` · `login` · `logout` | Session lifecycle. Takes `{ email, password }`, answers `{ id }` | Sets/clears `HttpOnly`, `Secure`, `SameSite=Lax` cookie, valid for 7 days. A new password needs 12 characters. `401` wrong login, `409` email taken, `429` too many tries |
| `GET /api/v1/state` | `{ profile, days, weeklyPlan, skills, buffs }` | Auth required. `days` holds every UTC day. No quests: each device deals its own. `buffs` is always empty, and `weeklyPlan` counts only Focus minutes |
| `POST /api/v1/actions` | Submit one `Intent` or a batch of up to 64 | Auth required. Idempotent via `clientEventId`; runs Go `engine`; answers `ActionsReply` |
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

## 3. Golden Test Vectors (`spec/`)
**`core-engine-vectors.json`** tests what XP does to a character. JSON array of `{ id, description, initialProfile, weeklyPlan, intents[], expected: { level, peakLevel, stats, mana, comebackActive, combatStats } }`.

**`intent-vectors.json`** tests what an intent is worth. JSON array of `{ id, value, locked?, intent, expected }`, where `value` and `locked` describe the stat before the intent, and `expected` is `{ statKey, xp, micro }`, `{ statKey, passed }` or `{ rejected }`.

Every PR touching `web/src/core-engine/` or `server/internal/engine/` must pass 100% of both files. How to replay them: [`spec/README.md`](../spec/README.md).
