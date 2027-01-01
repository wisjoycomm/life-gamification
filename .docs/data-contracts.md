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
  rankCeiling: number;   // e.g. 3; rises by itself when value reaches it, up to 6
  rankLocked: boolean;
  lastActiveAt: string;  // ISO-8601 UTC
  rustState: 'active' | 'warning' | 'rusty';
}

export type TempoMode = 'normal' | 'sprint' | 'recovery';
export type DifficultyMode = 'casual' | 'hardcore';
export type ThemeId = string;  // The app has one look: it sends 'warm-paper'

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
  mysterySeeds: number;  // Each plants one rare tree
  hubTickets: number;    // Each pays for one Hub run
  tempoMode: TempoMode;
  difficulty: DifficultyMode;
  comebackPact: ComebackPact | null;
  activeTitle: string;
  revision: number;      // Monotonic server version
  updatedAt: string;
  maintenanceDay: string; // Last UTC day whose losses are counted, "" before the first action
}

/** What the last seven UTC days, up to today, count for. */
export interface WeeklyPlan {
  tempoMode: TempoMode;
  quotas: Record<'physicalSessions' | 'focusMinutes' | 'friendTouchpoints' | 'restDays', { done: number; target: number }>;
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
  | { kind: 'focus_complete'; statKey: StatKey; durationMinutes: number }   // 10 to 90 in steps of 5
  | { kind: 'soul_step_meta'; score: number } // SOUL check-in, paid once per UTC day
  | { kind: 'rank_up_attempt'; statKey: StatKey; sessionId: string; score: number }
  | { kind: 'focus_abandon' }   // A Focus tree died: -0.1 WIS, once per UTC day. Giving up one session does not send it
  | { kind: 'tempo_change'; tempoMode: TempoMode }
  | { kind: 'rest_day_activate'; day: string } // Today on the player's own calendar, "2026-12-24"
  | { kind: 'seed_plant' }      // Uses up one Mystery Seed
);

export type ProofType = 'self_check' | 'timer_output' | 'quiz_rubric' | 'health_sync' | 'artifact' | 'friend_witness';
```
- **`questId`** is `<day>:<STAT>:<code>:<salt>`, or `<day>:mystery:<STAT>:<index>:<salt>` for a Mystery Card. The codes are in `QUEST_CATALOG` (`web/src/core-engine/quest-generator.ts`) and `catalog` (`rewards.go`). A new quest needs a row in both and in the vectors. A Mystery Card quest that is finished on its own `<day>` also gives the item of the card, at most one a day.
- **`score`** is a whole number from 0 to 100. A quest needs it only when it asks for a written answer and the proof is not `self_check`. The pass mark is 60, and 75 for a Rank-Up Test. Notes and answers stay on the device.
- **Idle days** are no intent. Both engines close the UTC days that ended before an intent, each 36 hours after it began, and take what they cost. The rules: [game design, section 6](./game-design.md#6-decay-true-demotion--busy-player-safeguards--partial).
- **Not built:** `physical_session`, `vow_keep`, `vow_break`, `prof_practice`, `cha_interaction_meta`, `cheat_day_activate`. The server answers `invalid`.

### Reply to `POST /api/v1/actions`
```ts
export interface ActionsReply {
  results: { clientEventId: string; status: 'confirmed' | 'rejected'; reason?: RejectReason }[]; // Same order as the request
  profile: UserProfile;            // After the whole batch
  days: Record<string, DayCounter>; // By UTC day: the day of each action, the one before and the one after
}

/** What one UTC day already paid out and what the player set for it. Both engines need it for the caps and the losses. */
export interface DayCounter {
  credited: number;
  raw: Partial<Record<StatKey, number>>;
  micro: Partial<Record<StatKey, number>>;
  minutes?: number; // Deep work, for the Focus quota
  rest?: boolean;   // A Rest Day: nothing rusts for it
  item?: boolean;   // Its Mystery Card item was given
  lapse?: boolean;  // A dead tree already cost WIS
}
```

| `RejectReason` | Meaning |
|---|---|
| `invalid` | The score is below the pass mark, or the kind, proof, stat or duration does not exist |
| `unknown_quest` | The `questId` is not in the catalog |
| `not_locked` | A Rank-Up Test for a stat that is not locked (the ceiling rises by itself) |
| `already_claimed` | This quest, or this UTC day's SOUL check-in, was already rewarded, for example from another device |
| `daily_limit` | More than 100 quests, 1,440 Focus minutes or 100 other actions in one UTC day |
| `no_effect` | There is nothing to do: the tempo is already set, the day is a Rest Day already or is over, two Rest Days in seven days are used up, no seed is left, or the session cost nothing. The app reports it only when a Rest Day or a seed was lost |

- Send one intent, or an array of up to 64. Each gets its own answer, so a rejected intent does not stop the others.
- The same `clientEventId` sent twice is answered `confirmed` and pays once.
- A request that cannot be read (unknown field, wrong ID format, no `occurredAt`) gets `400` and changes nothing.

### Game Hub SDK Contract (`web/src/game-hub/`)
```ts
export interface GameHostSnapshot {
  playerLevel: number;
  stats: StatBlock8;     // Read-only real-life 8 stats
  combatStats: CombatStats;
  mana: number;
  shards: number;
  themeId: ThemeId;
  runToken: string;      // Signed server token authorizing this run
}

/** What the 8 stats are worth in a fight. At 1.0 each: 100, 100, 100, 10, 10, 10, 1 and 20. */
export interface CombatStats {
  hp: number; physAtk: number; magicAtk: number;           // 100 × END, STR, INT
  critPct: number; evasionPct: number; resist: number;     // 10 × PROF, DEX, WIS
  auraPct: number;       // CHA: extra damage for each friend who fights along
  ultimatePct: number;   // 10 + 10 × SOUL: how much of the Ultimate gauge fills in a round
}

export interface GameRunResult {
  runToken: string;
  gameId: string;
  outcome: 'win' | 'loss' | 'abort';
  score: number;
  durationMs: number;
  statChecksPassed?: StatKey[];
}
```
A game reports how a run went, and the server pays for it. No game can report damage to the raid boss: the raid runs on the server.

### Co-op Party (`/api/v1/party`, `/ws/v1/party`)
A player is in one party at a time. Whoever has its code can join, up to 8 members; the invite link is `/#party-<code>`. The last one to leave ends it.
```ts
export interface Party {
  type: 'party';
  code: string;
  me: string;      // The member this copy is for
  now: string;     // Server time, because device clocks differ
  streak: number;  // UTC days in a row, up to today or yesterday, on which two members finished a Focus session
  members: {
    id: string;    // Of this membership, never the account
    name: string;  // 1 to 40 characters
    online: boolean;
    today: boolean;  // Finished a session on this UTC day
    since?: string;  // In a session since then
    target?: StatKey;
    damage: number;  // To the boss of this week
  }[];
  boss: { level: number; hp: number; maxHp: number; ends: string }; // Of the Boss Raid. Beaten at 0 hp
}
```
- **The server sends** a `Party` after every change, and `{ type: 'cheer', from, name }` to the devices of the member who is cheered on.
- **The app sends** `{ type: 'focus', active: true, target, elapsed }` (seconds already over, at most 5,400), `{ type: 'focus', active: false }` and `{ type: 'cheer', to }` (one a second counts).
- **The connection** answers `401` signed out, `404` no party, `403` another site, `429` more than 30 a minute from one address. It closes with `1003` for a message that cannot be read or more than 60 a minute, `1008` after signing out and `1013` beyond 8 devices. The server checks each one every 30 seconds.
- Who is online lives in the memory of one server process. Members, names, finished days and the raid are in the database.

### Boss Raid (`/api/v1/hub/raid`)
A party fights one wyrm a week, from Monday 00:00 UTC. The server rolls every die (`server/internal/raid/raid.go`), so a device only says what the player does. The rules: [game design, section 11](./game-design.md#11-weekly-co-op-boss-raid--done). Each route answers with a `RaidState`:
```ts
export interface RaidState {
  now: string;
  ends: string;               // The next Monday
  boss: { level: number; hp: number; maxHp: number } | null; // Null without a party
  fightsLeft: number;         // One for each UTC day of this week with credited activity, less those begun
  fight: RaidFight | null;    // The player's last one this week, running or over
  chest: boolean;             // The reward of a win waits
}

export interface RaidFight {
  level: number;              // Of the wyrm
  combat: CombatStats;        // Of the player, as they were at the start
  friends: number;            // Who had hit the wyrm by then
  round: number;              // The one to play now, 1 to 8
  hp: number;                 // Of the player, at first combat.hp
  gauge: number;              // 0 to 100. The Ultimate needs 100
  damage: number;             // Dealt in this fight
  next?: 'claw' | 'breath' | 'scales' | 'ward' | 'open'; // What the wyrm does in this round
  last?: { move: RaidMove; critical: boolean; damage: number; stance: string; dodged: boolean; taken: number };
  result?: 'won' | 'fell' | 'over';
}

export type RaidMove = 'strike' | 'spell' | 'guard' | 'ultimate';
```
- `turn` takes `{ move, round }`. A round that is already played is not played again, so the app can repeat a request whose answer got lost.
- `start` goes on with a running fight. `409`: no fight is left, the wyrm is beaten, or another round is due. `404`: no party, no fight or no chest. `400`: the move does not exist or the gauge is not full.
- After each round everyone in the party gets a new `Party`. A fight that still runs on Monday is lost, and what it did counts.

### Steam (`/api/v1/steam`)
The playtime of a linked account, held against the player's own weekly limit. The rules: [game design, section 12](./game-design.md#12-weekly-limit-for-steam--done). Each route but `connect` answers with a `SteamState`:
```ts
export interface SteamState {
  available: boolean;         // False: this server has no key for Steam
  account: { name: string; hidden: boolean } | null; // hidden: Steam does not show the playtime
  now: string;
  ends: string;               // The next Monday
  xp: number;                 // WIS for a week within the limit
  // Only with an account:
  since?: string | null;      // When the count began: Monday, or later in the week of linking
  looked?: string | null;     // When Steam last told how things stand
  minutes?: number;           // Since then, in all games
  games?: { name: string; minutes: number }[]; // The three longest
  limit?: number;             // Hours for this week. 0: none
  next?: number;              // Hours for each week from next Monday on
  last?: { minutes: number; limit: number; kept: boolean; paid: boolean } | null; // The week before, if it had a limit
  achievements?: { game: string; name: string; at: string }[]; // The latest three
}
```
- `GET` asks Steam when what the server knows is older than 10 minutes, at most 4 times a minute. When Steam does not answer, it shows what it knows. `503`: the week is over and Steam has not told yet how it ended. `lang=vi` gives the names of achievements in Vietnamese where a game has them.
- `connect` answers `{ url }`, the sign-in page of Steam, and sets the cookie `__Host-steam` for 15 minutes. Steam sends the player to `callback`, which ends at `/#hub`, or at `/?steam=failed#hub` when the sign-in does not count.
- `limit` takes `{ hours }`, a whole number from 0 to 40. `collect` pays once per week, so a repeated request does no harm. `404`: no linked account, or nothing to collect.

### AI for the Rank-Up Test (`/api/v1/ai`)
AI writes a test and marks its one written answer. What it gets to see and what it never does: [security](./security-and-vault.md#1-non-negotiable-security-principles). The key, the model and the cost: [self-host guide](./self-host-and-monetization.md#ai).
- `GET` answers `{ available, left, limit }`: whether this server has AI, and how many of today's calls this player has left. A day begins at 00:00 UTC.
- `test` takes `{ stat, level, lang }`, with a `level` from 1 to 6 and `lang` `en` or `vi`. It answers two choices, whose options stand in a random order, and one question to answer in writing:
```ts
{ questions: (
  | { kind: 'mcq'; prompt: string; options: { label: string; score: 1 | 0.5 | 0 }[] }
  | { kind: 'rubric'; prompt: string; hint: string }
)[] }
```
- `marks` takes `{ stat, question, answer, lang }`, at most 600 characters of question and 2,000 of answer. It answers `{ specificity, insight, nextStep, feedback }` on the scale of the app's own marks (40, 30 and 30 at most). `400` for `CHA` and `SOUL`: those answers stay on the device.
- `429`: no call is left today. `503`: this server has no AI, or no usable reply came within 25 seconds. The app then goes on with its own questions and marks. A call that fails counts as well, because it can cost money too.

### Reminders (`/api/v1/push`)
The server only wakes a device up, with an empty [Web Push](https://www.rfc-editor.org/rfc/rfc8030) message signed with its own key ([VAPID](https://www.rfc-editor.org/rfc/rfc8292)). The service worker then writes the text from the character on that device (`web/src/store/reminder-text.ts`).
- `save` takes `{ endpoint, time, zone }`: the address the browser gave, `"HH:MM"` and an IANA time zone. The app saves again each time it opens, so the server knows that the player is still there. `400` for a push service it does not know (allowed: Chrome, Firefox, Safari and Edge), `409` beyond 20 devices.
- A reminder is sent at most once a day and dropped when it is over an hour late. None is sent on a day with an action, on a Rest Day, or after 14 days without a visit or action. A device that has unsubscribed is forgotten.

---

## 2. Go REST & WebSocket API Routes (`/api/v1`)

The browser only talks to the web server. `web/src/proxy.ts` passes `/api/v1/*` and `/ws/v1/*` on to the Go server at `LIFEOS_API_URL`. The web uses `auth`, `state`, `actions`, `skills`, `hub`, `party`, `steam`, `ai` and `push`. No screen calls the other routes yet.

| Method & Path | Purpose | Auth / Notes |
|---|---|---|
| `GET /healthz` | Liveness & DB check | Public |
| `POST /api/v1/auth/register` · `login` · `logout` | Session lifecycle. Takes `{ email, password }`, answers `{ id }` | Sets/clears `HttpOnly`, `Secure`, `SameSite=Lax` cookie, valid for 7 days. A new password needs 12 characters. `401` wrong login, `409` email taken, `429` too many tries |
| `GET /api/v1/state` | `{ profile, days, weeklyPlan, skills, buffs, premium }` | Auth required. `premium` is true or false: whether the account has Premium (`users.premium`). `days` holds every UTC day. No quests: each device deals its own. `buffs` is always empty. The profile is as of the last action: the app closes the idle days since then itself |
| `POST /api/v1/actions` | Submit one `Intent` or a batch of up to 64 | Auth required. Idempotent via `clientEventId`; runs Go `engine`; answers `ActionsReply` |
| `POST /api/v1/focus/start` · `complete` · `abandon` | Server-timestamped Focus Garden sessions | Prevents timer fast-forward cheating |
| `GET / PUT /api/v1/vault/:scope` | Store/fetch encrypted `VaultEnvelope` | Ciphertext only; zero server plaintext access |
| `POST /api/v1/vault/webauthn/...` | Platform biometric challenge & assertion | Unlocks biometric wrapped DEK |
| `GET / POST /api/v1/skills` | Manage unlimited `PROF` portfolio skills | Validates `https://` artifact URLs |
| `POST /api/v1/hub/runs/start` · `complete` | Issue & verify Game Hub `runToken` | Takes a Hub Ticket, or else 1 Mana, and awards Shards |
| `GET /api/v1/hub/raid` · `POST /api/v1/hub/raid/start` · `turn` · `claim` | See this week's Boss Raid, begin a fight, play a round of it with `{ move, round }`, open the chest of a win | Auth required. Answers `RaidState` |
| `GET /api/v1/steam?lang=en\|vi` · `POST /api/v1/steam/limit` · `collect` · `unlink` | See this week on Steam, set the weekly limit, collect the XP for last week, forget the account | Auth required. Answers `SteamState` |
| `POST /api/v1/steam/connect` · `GET /api/v1/steam/callback` | Sign in on Steam's own page and come back (OpenID 2.0) | Auth required. `503` without a key |
| `GET /api/v1/ai` · `POST /api/v1/ai/test` · `marks` | See what AI can do today, have a Rank-Up Test written, have a written answer marked | Auth required. 20 calls a day for each player, and a limit for the whole server |
| `GET /api/v1/health/signals` · `POST /api/v1/health/manual` | List & manually submit `HealthSignal` rows | Auth required; server forces `source: "manual"` |
| `POST /api/v1/health/webhook/secret` · `POST /api/v1/health/webhook/{userId}` | Issue per-user HMAC secret & ingest iOS Shortcut telemetry | HMAC-SHA256 verified (`X-Signature`, `X-User-ID` or `{userId}`) |
| `GET /api/v1/health/strava/connect` · `callback` · `POST /api/v1/health/strava/sync` | Server-side Strava OAuth & deduplicated activity sync | Auth required; OAuth tokens stay server-only |
| `GET /api/v1/reports?period=weekly\|monthly\|yearly` | Aggregated Chronicle data (no Vault data) | Auth required |
| `GET /api/v1/party` | The player's `Party`, or `null` | Auth required |
| `POST /api/v1/party/create` · `join` · `leave` | Start a party with `{ name }`, enter one with `{ code, name }`, or leave it (`204`) | Auth required. Entering leaves the party before. `400` bad name, `404` no such party, `409` full |
| `GET /api/v1/cards` · `POST /api/v1/cards/give` | `{ mine: { id, name, card }[], gone: string[] }`: cards that others gave to the player, and IDs of those given away. Give one with `{ id, card, to }`, where `to` is a member of the party | Auth required. `404` not in the party, `409` the card belongs to someone else |
| `GET /ws/v1/party` | WebSocket: who is focusing now, cheers and the raid | Authenticated cookie upgrade |
| `GET /api/v1/push` | `{ key }`, which a browser needs to subscribe | Auth required |
| `POST /api/v1/push/save` · `remove` | Set the daily reminder of a device, or forget the device | Auth required. Answers `204` |

---

## 3. Golden Test Vectors (`spec/`)
**`core-engine-vectors.json`** tests what XP does to a character. JSON array of `{ id, description, initialProfile, weeklyPlan, intents[], expected: { level, peakLevel, stats, mana, comebackActive, combatStats } }`.

**`intent-vectors.json`** tests what an intent is worth. JSON array of `{ id, value, locked?, intent, expected }`, where `value` and `locked` describe the stat before the intent, and `expected` is `{ statKey, xp, micro, minutes?, item? }`, `{ statKey, passed }` or `{ rejected }`.

**`day-vectors.json`** tests what the days in between cost, and the intents that give no XP. JSON object `{ start, cases[] }`, where each case is `{ id, start?, intents?, until?, expected }`.

Every PR touching `web/src/core-engine/` or `server/internal/engine/` must pass 100% of these files. How to replay them: [`spec/README.md`](../spec/README.md).
