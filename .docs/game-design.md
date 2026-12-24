# Game Design Specification — LifeOS RPG

> **Source audit at `4b4bc6e`.** `DONE` means implemented in the named layer, `PARTIAL` means incomplete or disconnected, and `MISSING` means no implementation found at the cited integration point. Line numbers refer to that commit; statuses changed since then cite the file only. The tracking and arena columns below are design targets, not live capabilities.

## 1. The 8 Primary Stats (Octagon System)

- **Core Stat Model (`PARTIAL`):** Every character begins at **Level 1** with all 8 primary stats at **`1.0`** (`Total = 8.0`) on the server (`server/internal/api/player.go:51-55`), uses **tenths precision (`0.1`)** + integer `Stat-XP` (`web/src/core-engine/index.ts:1-6,25`, `server/internal/engine/engine.go:13-24,97`), and caps at **`6.0`** (`Lv.5`). A new local character starts with the same numbers (`newProfile` in `web/src/core-engine/index.ts`).
- **Octagon Framing `-1.0` to `5.0` + `5.1–6.0` Breakout (`DONE`):** `web/src/ui/status/status-data.ts:4-14` (`RADAR_MIN = -1`, `RADAR_RING_MAX = 5`, `RADAR_MAX = 6`), `web/src/ui/status/OctagonStage.tsx:96,219-222,244-245`, `web/src/ui/status/octagon-renderer.ts:13-35`.
- **Derived Combat Stats (`PARTIAL`):** `deriveCombatStats` / `CombatStats()` derive 7 arena stats (`STR`, `END`, `DEX`, `INT`, `WIS`, `PROF`, `CHA`) (`web/src/core-engine/index.ts:53-56`, `server/internal/engine/engine.go:315-317`), but do not provide regeneration, attack speed, mana gain, skill power or combos. The `SOUL` Ultimate Gauge is label-only (`web/src/ui/status/status-data.ts:147`, `web/src/ui/hub/index.tsx:196` shows `SOUL ULT —`; `Ink Dungeon` room 8 rolls `SOUL` at `web/src/games/ink-dungeon/rules.ts:30-32`).

| Key | Pillar | Real-Life Meaning | Primary Proof / Tracking | Derived Arena Role | Status & Code Evidence |
|---|---|---|---|---|---|
| `STR` | Physical | Resistance training, calisthenics, core, explosive power | Workout log + Timer + Health telemetry + PR Trial | Physical ATK | **`PARTIAL`** — Quests (`web/src/core-engine/quest-generator.ts:70-114`), Trial (`web/src/core-engine/question-engine.ts:59-111`), Combat (`web/src/core-engine/index.ts:54`); dedicated workout set/rep timer & Health-to-XP sync missing (`server/internal/api/health.go:25-50`). |
| `END` | Physical | Cardio stamina, sleep recovery, hydration, clean nutrition | Health Sync (`Steps`, `km`, `HR`, `Sleep`) + Trial | Max HP & Regen | **`PARTIAL`** — Strava/Shortcut/manual `Signal` (`server/internal/health/health.go:33-41`), Quests (`web/src/core-engine/quest-generator.ts:115-144`), Trial (`web/src/core-engine/question-engine.ts:112-167`); `HR` field & automatic Health-to-`END-XP` award missing (`server/internal/api/health.go:25-50`). |
| `DEX` | Physical | Mobility, stretching, yoga, agility/reflex sports, fine motor | Session timer + Health telemetry + Mobility/Reflex Trial | Evasion & Attack Speed | **`PARTIAL`** — Quests (`web/src/core-engine/quest-generator.ts:145-170`), Trial (`web/src/core-engine/question-engine.ts:168-220`), Combat (`web/src/core-engine/index.ts:55`); dedicated mobility timer UI missing (`web/src/store/focus.ts:11` only targets `INT`/`PROF`). |
| `INT` | Mental | Deep work, reading, learning, logic, problem solving | Living Focus Garden (`Focus` timer + 1-line output), ProofSource plugins, Cognitive Trials | Magic ATK & Mana Gain | **`PARTIAL`** — The local timer and trial work, and a finished session awards INT/PROF XP and fills the weekly Focus quota (`web/src/store/focus.ts`). It does not call the separate server timer (`server/internal/api/session.go:33-65`). ProofSource plugins & interactive Hub Logic Trial (`web/src/ui/hub/index.tsx:45,216-217`) **`MISSING`**. |
| `WIS` | Mental | Self-control, composure under stress, reflection, sticking to commitments | Strict Focus completion rate, Promise Integrity (`1–3` Must-Do vows), Hold-60s urge surfing, Decision Log | Resist & Anti-Debuff | **`PARTIAL`** — Strict Focus `25s` away-withering records `-0.1 WIS` locally (`web/src/store/focus.ts:12,99-100`); Vow/Decision/60s-stop exist as quests (`web/src/core-engine/quest-generator.ts:219-249,373-387`); server `abandon` WIS penalty (`server/internal/api/session.go:43-65`), Hold-60s timer, and standalone Decision Log **`MISSING`**. |
| `PROF` | Craft | Deliberate practice across an **unlimited Skill Portfolio** | Practice sessions, shipped artifacts, certificates, Scenario Tests | Crit % & Skill Power | **`PARTIAL`** — Portfolio UI (`web/src/ui/prof/index.tsx:66-183`), `/api/v1/skills` `GET/POST` (`server/internal/api/docs.go:54-98`), Focus `PROF` target (`web/src/store/focus.ts:11`); practice/proof/scenario endpoints & `AppShell` callbacks (`web/src/ui/shell/app-shell.tsx:144`) **`MISSING`**. |
| `CHA` | Social | Real-world relationship presence & conflict resolution (`Friends` Contact Ledger) | Logged interactions with contacts (private vault), Co-op Focus hosting, Party coordination | Party Aura & Combo | **`PARTIAL`** — Optional encrypted Contact Ledger (`web/src/ui/friends/index.tsx:91-170`, `web/src/vault/crypto.ts:9-19`) & `/ws/v1/party` hub (`server/internal/realtime/hub.go:52-230`) **`DONE`**; client WebSocket wiring to `FocusGarden`/`Friends` (`web/src/ui/focus/index.tsx:77-78`) **`MISSING`**. |
| `SOUL` | Identity | Self-designed Way of Life, Life Goals, Bucket List & Living Avatar | Progress on personal Way of Life / Life Goals, crossing off Bucket List dreams (with memory entry) | Ultimate Gauge & Signature Aura | **`PARTIAL`** — Optionally encrypted Way of Life, WOOP Goals, Bucket List + Memory & Check-ins **`DONE`** (`web/src/ui/soul/index.tsx:124-786`); `onBucketCrossed` in `AppShell` (`web/src/ui/shell/app-shell.tsx:143`), `SOUL` Ultimate Gauge math (`web/src/core-engine/index.ts:53-56`), and evolving Living Avatar (`web/src/ui/soul/index.tsx:328-356` initials only) **`MISSING`**. |

---

## 2. Stat-XP, Progressive Overload & Anti-Spam Caps

### 2.1 Stat-XP Thresholds — **`DONE`**
One-tap ticks never grant instant unbounded stat jumps. Rewarded actions use **integer `Stat-XP`** (`Stat` advances `+0.1` when the pool hits the current tier threshold):
- Verified in `web/src/core-engine/index.ts:37,88-93`, `server/internal/engine/engine.go:84-96,194-199`, and `web/src/ui/status/status-data.ts:53-56`.

| Current Stat Band | XP Required per `+0.1` | Design Intent |
|---|---|---|
| `1.0 – 1.9` | `100 XP` | Fast early momentum in Week 1 |
| `2.0 – 2.9` | `125 XP` | Steady daily habit reinforcement |
| `3.0 – 4.9` | `150 XP` | Intermediate effort required |
| `5.0 – 6.0` | `200 XP` | Progressive overload &amp; genius breakout tier (hard cap `6.0`) |

### 2.2 Daily Caps & Overtraining (Diminishing Returns) — **`PARTIAL`**
- **Soft Cap per stat/day (engine) (`400 XP` @ `100%`) (`DONE`):** `web/src/core-engine/index.ts:82-84`, `server/internal/engine/engine.go:104-106`.
- **Fatigued Band (`401 – 600 XP` @ `50%`) (`PARTIAL`):** `50%` XP math is **`DONE`** (`web/src/core-engine/index.ts:83-84`, `server/internal/engine/engine.go:106`); automatic named `Fatigued` state on a 2nd same-day `STR`/`DEX` workout is **`MISSING`**.
- **Hard Cap per stat/day (`600 XP`, `0%` beyond cap) (`PARTIAL`):** `600 XP` cap is **`DONE`** (`web/src/core-engine/index.ts:82`, `server/internal/engine/engine.go:104`); overflow Mana/Shards beyond `600 XP` is **`MISSING`** (Mana only converts on `rankLocked` overflow at `web/src/core-engine/index.ts:94` / `server/internal/engine/engine.go:200-203`, and Shards come only from `Ink Dungeon` runs at `server/internal/api/session.go:101-103`).
- **Daily Global Cap (engine) (`1,800 Stat-XP`) (`DONE`):** `web/src/core-engine/index.ts:85`, `server/internal/engine/engine.go:110`.
- **Micro-action Slot Cap (engine) (max `3` rewarded/stat/day) (`DONE`):** `web/src/core-engine/index.ts:79-80,87`, `server/internal/engine/engine.go:100-102,112-114`.
- **Server enforcement (`DONE`):** `POST /api/v1/actions` takes every quest the web can deal, Focus sessions, the SOUL check-in and Rank-Up Tests, and works out the XP itself (`server/internal/engine/rewards.go:94-136`). The day counters are saved with the character, so the caps hold across requests and devices. A quest pays once, the SOUL check-in once per UTC day, and one UTC day takes at most 100 quests and 1,440 Focus minutes (`server/internal/api/player.go:189-230`). Whether the player really did it is self-reported: the server cannot check.

---

## 3. Anti-Imbalance Level Formula — **`DONE`**

To advance to **Level `L`** ($L \ge 2$), the user must satisfy **both** gates (`web/src/core-engine/index.ts:42-46`, `server/internal/engine/engine.go:139-151`, `web/src/ui/status/status.tsx:88-98`):
1. **Total Sum Gate:** $\sum_{i=1}^{8} \text{Stat}_i \ge 18.0 + (L - 2) \times 8.0$
   - `Lv.2 >= 18.0`, `Lv.3 >= 26.0`, `Lv.4 >= 34.0`, `Lv.5 >= 42.0` *(max reachable level with hard cap `6.0` per stat)*
2. **Minimum Floor Gate:** $\min(\text{8 Primary Stats}) \ge L$
   - `Lv.2` requires every stat `>= 2.0`; `Lv.3` requires every stat `>= 3.0`.

---

## 4. Rank Ceiling & Rank-Up Test (Breakthrough) — **`PARTIAL`**

Daily XP raises a stat up to the next integer ceiling (**`2.0`, `3.0`, `4.0`...**). At an integer ceiling (`rankLocked = true`), daily XP stops raising that stat (excess converts to **Mana** at `100 XP -> 1 Mana`, not Shards) until the user passes that stat's **Rank-Up Test** (`web/src/core-engine/index.ts:70-71,89-94`, `server/internal/engine/engine.go:192-211`, `web/src/ui/rankup/rankup.tsx:102-141`):
- *Cross-cutting gap:* A passed test is sent to the server as `rank_up_attempt` (`web/src/ui/rankup/rankup.tsx:112-122`). The server raises the ceiling only when the stat is locked and the score is at least 75 (`server/internal/engine/rewards.go:125-133`). The score comes from the browser, so the server cannot check the answers.

- **Physical (`STR / END / DEX`) (`PARTIAL`):** Deterministic 3-question `2 MCQ + 1 Rubric` trials exist (`web/src/core-engine/question-engine.ts:59-220`, `web/src/ui/rankup/rankup.tsx:175-238`); verified STR personal records, END 5 km or seven-night sleep benchmarks, DEX mobility timers and Party Witness verification are **`MISSING`**.
- **Mental (`INT`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:221-273`); proof-of-work and certificate checks are absent; the procedural Cognitive/Logic Trial card in Game Hub is a static placeholder (`web/src/ui/hub/index.tsx:45,216-217`).
- **Mental (`WIS`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:274-329`); `7–14` day vow streak gate with strict completion and decision reflection is **`MISSING`**.
- **Craft (`PROF`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:330-385`); Scenario Test callback (`onScenarioTest`) & certificate verification are not wired in `AppShell` (`web/src/ui/prof/index.tsx:66-69,161`, `web/src/ui/shell/app-shell.tsx:144`).
- **Social (`CHA`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:386-441`); automated milestone check from `Friends` diary / Co-op hosting is **`MISSING`**.
- **Identity (`SOUL`) (`PARTIAL`):** Rubric/MCQ Trial (`web/src/core-engine/question-engine.ts:442-497`) and Bucket List cross-off UI (`web/src/ui/soul/index.tsx:172-194,619-692`) exist; neither a memory nor a major goal milestone is required by the quiz (`web/src/ui/rankup/rankup.tsx:102-119`). `AppShell` does not pass `onBucketCrossed` (`web/src/ui/shell/app-shell.tsx:143`).

---

## 5. Unlimited `PROF` Skill Portfolio — **`PARTIAL`**

Design: users can add **unlimited skills** (`Unity/C#`, `English`, `Guitar`, `Muay Thai`, etc.), each with individual `mastery` (`0.0 – 10.0`), `practiceMinutes`, `artifacts`, `certificates`, and independent `lastPracticedAt` decay.

- **Weighted `PROF` Formula & Shape Labels (`DONE`):**
  - `PROF = clamp(1.0, 6.0, 1.0 + weightedSkillSum)` (`s1*0.55 + s2*0.25 + s3*0.12 + min(0.8, sum(s_k*0.03))`) implemented identically in `web/src/core-engine/index.ts:47-52` (`computeProf`) and `server/internal/engine/engine.go:117-137` (`portfolio`).
  - Shape rules, in order: `Specialist` (top gap ≥ 2.5), `T-Shaped` (top ≥ 3 and ≥ 3 skills), `Polymath` (≥ 4 skills, no explicit spread test), otherwise `Shape developing`. See `web/src/ui/prof/index.tsx:94-97,134-136`.
- **Skill Storage, Practice Logging & Per-Skill Decay (`PARTIAL`):**
  - `GET`/`POST /api/v1/skills` creates and lists unlimited skills (`server/internal/api/docs.go:54-98`), and `PortfolioScreen` flags `Rusty / >=7d unpracticed` (`web/src/ui/prof/index.tsx:154-159`).
  - Endpoints and `AppShell` wiring for `onPractice`, `onAddProof`, `onScenarioTest` (`web/src/ui/prof/index.tsx:66-69`, `web/src/ui/shell/app-shell.tsx:144`), a server rule for `prof_practice` in `/api/v1/actions` (`server/internal/engine/rewards.go:94-136`), and automatic per-skill mastery decay are **`MISSING`**.

---

## 6. Decay, True Demotion & Busy-Player Safeguards — **`PARTIAL`**

Stats can go **both up and down** so the character always reflects current life form:

1. **Onboarding Grace (`Lv.1 – Lv.2`) (`DONE`):** Decay penalties and True Demotion are disabled during `Lv.1–2` (`web/src/core-engine/index.ts:112`, `server/internal/engine/engine.go:266-268`).
2. **Maintenance & Decay (`Lv.3+`) (`PARTIAL`):**
   - TS `applyDecay` (`web/src/core-engine/index.ts:107-139`) covers all 8 axes (`6d` Physical / `7d` in Sprint, `7d` Mental & Craft, `14d` Social & Identity; `warning` at `due - 1`, `rusty` at `due`, clearing banked XP first or subtracting `0.1` if empty).
   - Go `maintain` (`server/internal/engine/engine.go`) follows the same rules on all 8 axes, checked by the shared `decay-*` vectors. It has no `restDay` input yet.
   - Go calls `maintain` only on evaluated replay (`server/internal/engine/engine.go:256-260`). Automatic decay, separate daily END sleep/step checks and broken-vow penalties are **`MISSING`** from the regular award paths (`server/internal/api/player.go:95-103`, `web/src/core-engine/index.ts:70-100,114-127`); abandoning Strict Focus only records `{ status: "withered", wisDelta: -0.1 }` locally (`web/src/store/focus.ts:100,257`), not in server `abandon` (`server/internal/api/session.go:43-65`).
3. **True Demotion (`Lv.3+`) (`PARTIAL`):** Engine math drops `level` when any stat falls below floor while preserving `peakLevel` (`web/src/core-engine/index.ts:130-137`, `server/internal/engine/engine.go:306-313`) + UI (`web/src/ui/rankup/rankup.tsx:272-291`).
4. **Comeback Pact (Octalysis CD8 → CD2) (`PARTIAL`):**
   - Engine multiplier: `1.5x` Muscle Memory Recovery XP for `3 days` (`72h`) is **`DONE`** (`web/src/core-engine/index.ts:85,132-136`, `server/internal/engine/engine.go:107-109,308-311`, `web/src/ui/rankup/rankup.tsx:59-60,272-291`).
   - `<= 1.0` drop eligibility guard is **`DONE`** in both engines; interactive Re-qualification Test flow is **`MISSING`**.
5. **Busy-Player Safeguards (`Lv.3+`) (`PARTIAL`):**
   - **Weekly Quota Evaluation (`PARTIAL`):** Computed in `PlanStore` & `WeeklyPlan` (`web/src/store/plan.ts:65-94`, `web/src/ui/plan/index.tsx:384-392`) and checked in engine decay (`web/src/core-engine/index.ts:103-118`, `server/internal/engine/engine.go:51-54,285-288`), while `/api/v1/state` returns partial/static quota targets (`server/internal/api/player.go:86`): 360 Focus minutes versus 480 locally (`web/src/store/plan.ts:90`).
   - **Tempo Modes (`PARTIAL`):** `Normal / Sprint / Recovery` switch locally (`web/src/store/plan.ts:151`, `web/src/ui/plan/index.tsx:355-364`) and bias quest priority (`web/src/core-engine/quest-generator.ts:476-490`); Go `maintain` handles `sprint` and `recovery`, but no server endpoint updates Tempo.
   - **Rest Day (`1–2/week`) & Cheat Day (`1/week`) (`PARTIAL`):** `Cheat Day` records local usage, not a decay exemption (`web/src/store/plan.ts:61-63,171-172`, `web/src/ui/plan/index.tsx:341-352`); `Rest Day` has `restDay` param in `applyDecay` (`web/src/core-engine/index.ts:107,112`) and display counter (`web/src/store/plan.ts:92`, `web/src/ui/plan/index.tsx:390`), but user-facing Rest Day toggle and Fatigued-clearing action are **`MISSING`**.

---

## 7. Octalysis Retention Hooks & Chronicle Reports — **`PARTIAL`**

- **CD7 (Daily Mystery Card) (`PARTIAL`):** Two partial paths exist—`WeeklyPlan` renders `deck.mysteryCard` with Stat-XP completion (`web/src/core-engine/quest-generator.ts:348-405,585-608`, `web/src/ui/plan/index.tsx:445-461`), and `Status` renders `MysteryCard` (`web/src/ui/status/mystery-card.tsx:7-68`) with local `localStorage` reveal and reward labels `"Mystery Seed"` / `"Hub Ticket"`. Neither grants actual inventory Mystery Seeds or Free Hub Tickets (`web/src/ui/status/mystery-card.tsx:62`).
- **Random Discovery (`15–25%`) (`PARTIAL`):** PCG trees roll mutations (`MUTATION_CHANCE = 0.18`, `web/src/ui/focus/garden-pcg.ts:125`) and rare wonders (`RARE_WONDER_CHANCE = 0.12`, `web/src/ui/focus/garden-pcg.ts:126`), but Focus/Health sync Mystery Seed drops and Camp Garden relics are **`MISSING`**.
- **Chronicle Reports (`Weekly`, `Monthly`, `Yearly`) (`PARTIAL`):** `buildChronicle` (`web/src/ui/reports/chronicle.ts:33-82`), `ChronicleReportsScreen` (`web/src/ui/reports/index.tsx:34-97`), and `GET /api/v1/reports` (`server/internal/api/player.go:232-259`). The screen uses current public stats and period activity, not the separate API totals. `AppShell` supplies neither highlights nor an invite URL (`web/src/ui/shell/app-shell.tsx:145`), so trees, distance and top skill show `No feed`. Private dream and peak-level summaries are missing; they must stay off the public card.
- **Shareable Paper Card (`DONE`):** Client-rendered SVG + PNG export (`web/src/ui/reports/paper-card.tsx:23-95`) strictly excludes `CHA` / `SOUL` / `Level` / `Peak Level` (`web/src/ui/reports/chronicle.ts:14,67`, `web/src/ui/reports/paper-card.tsx:13,18`).

---

## 8. Proof-Weighted Scoring, Daily Quest Generator & Hybrid Trials — **`PARTIAL`**

- **Proof-Weighted XP Formula (`DONE` in engine, `PARTIAL` in Plan):** `BASE_XP_BY_TIER` (`micro: 30`, `standard: 90`, `deep: 150`, `milestone: 240`), `PROOF_MULTIPLIER` (`0.65×`–`1.25×`), `statBandMultiplier`, `streakFactor`, and `qualityFactor` implemented (`web/src/core-engine/scoring.ts:6-92`) and wired into `WeeklyPlan` & `PlanStore` (`web/src/store/plan.ts:231-236`, `web/src/ui/plan/index.tsx:201-206`). Plan offers self-check, timer, rubric, health and artifact, but not friend witness; selecting a proof is not verification (`web/src/ui/plan/index.tsx:30-36`, `web/src/store/plan.ts:216-236`).
- **Rubric Evaluation & Anti-Spam (`DONE`):** `evaluateRubricAnswer` (100-pt Specificity `40` / Insight `30` / Next Step `30`, `>= 60` pass; its cue words are in English and Vietnamese, and an answer in either language counts whatever the app is set to) & `evaluateQuizAttempt` (`>= 75%` pass) (`web/src/core-engine/scoring.ts:164-301`, `web/src/ui/plan/index.tsx:198-200`, `web/src/ui/rankup/rankup.tsx:109`).
- **Daily Execution Score (`0–100`) (`DONE`):** `computeDailyScore` (`40%` Must-Do + `30%` Quota + `20%` Balance + `10%` Vow, grades `S ≥ 90 / A ≥ 78 / B ≥ 65 / C ≥ 50 / D < 50`) (`web/src/core-engine/scoring.ts:326-351`, `web/src/ui/plan/index.tsx:139-146,366-382`).
- **8-Axis Daily Quest Generator (`quest-generator.ts`) (`DONE`):** `rankStatPriorities` & `generateDailyDeck` produce 3 Must-Do, 8 axis quests, and 1 CD7 Mystery Card (`web/src/core-engine/quest-generator.ts:430-617`, `web/src/ui/plan/index.tsx:112,442-461`); a finished quest is sent as `quest_complete` with its ID, and the server looks up what it is worth in its own copy of the catalog (`server/internal/engine/rewards.go:31-57`).
- **Hybrid Trial Engine (`question-engine.ts`) (`DONE` offline / `PARTIAL` AI):** Deterministic 8-axis bank (`2 MCQ + 1 Rubric` via `generateRankUpTrial`, plus `generateCalibrationQuiz`) wired into `RankUp` (`web/src/core-engine/question-engine.ts:58-579`, `web/src/ui/rankup/rankup.tsx:66-250`). Optional `resolveHybridTrial` / `evaluateHybridRubric` AI provider hooks exist (`web/src/core-engine/question-engine.ts:613-657`) without a live AI config UI/endpoint yet.

---

## 9. Psychology & Game-Studies Foundations — **`DONE` / `PARTIAL`**

- **Self-Determination Theory (`PARTIAL`):** *Autonomy* (`Tempo`, `Cheat Day`, `VALUE_CARDS`, proof/quest choices) and *Competence* (band-calibrated quests, Rank-Up trials) are **`DONE`** (`web/src/core-engine/quest-generator.ts:508-540`, `web/src/core-engine/question-engine.ts:58-544`); *Relatedness* (Friends Vault + WS party hub) is **`PARTIAL`** until WS UI transport is wired (`web/src/ui/focus/index.tsx:77-78`).
- **Overjustification Effect Guard (`DONE`):** `SOUL` Check-ins award XP at most once per UTC day (`micro: false`) and gate on Rubric quality (`web/src/core-engine/soul-guide.ts:437-476`, `web/src/ui/soul/index.tsx:270-316`).
- **Fogg Behavior Model (`B = MAP`) (`DONE`):** `12` `<5m` tiny first steps in `BUCKET_STARTER_PACK` (`web/src/core-engine/soul-guide.ts:279-418`, `web/src/ui/soul/index.tsx:255-268,576-599`) and band-gated `12–15m` starter quests (`web/src/core-engine/quest-generator.ts:70-346`).
- **WOOP & Implementation Intentions (`DONE`):** `WOOP_TEMPLATES` (`4` presets) + `Outcome` / `Obstacle` / `If-Then` goal form (`web/src/core-engine/soul-guide.ts:186-262`, `web/src/ui/soul/index.tsx:233-250,463-561`).
- **ACT Values & Schwartz Value Theory (`DONE`):** `12` `VALUE_CARDS` + Socratic questions + principle drafter (`web/src/core-engine/soul-guide.ts:13-184`, `web/src/ui/soul/index.tsx:199-231,358-415`).
- **Octalysis CD7 + Compassionate Loss Aversion (`PARTIAL`):** Mystery Card & Comeback Pact math/UI exist (`web/src/ui/status/mystery-card.tsx:33-68`, `web/src/ui/plan/index.tsx:445-461`, `web/src/ui/rankup/rankup.tsx:272-291`); real inventory rewards & automated decay scheduling are **`MISSING`**.

---

## 10. Off-Plan Work Implemented in Codebase

Features built beyond the original core GDD sections (all **`DONE`** locally unless noted):

### 10.1 Quests, Trials & SOUL Guide Enhancements
- **Daily Quest Deck Controls (`web/src/ui/plan/index.tsx:30-36,75,196-329,405-439`, `web/src/store/plan.ts:203-206`):** Axis filter bar (`Priority` / `All 8` / individual `StatKey` chips), deterministic deck reroll (`rerollDailyDeck`), interactive Proof-Type dropdown (`timer_output`, `quiz_rubric`, `health_sync`, `artifact`, `self_check`) with live XP + Rubric preview, and `targetHash` deep links (`#focus`, `#soul`, `#friends`, `#prof`, `#hub`, `#reports`).
- **8-Axis Calibration Quiz (`web/src/core-engine/question-engine.ts:547-579`, `web/src/ui/rankup/rankup.tsx:90-100,151-153,240-250`):** 8-question onboarding/self-audit quiz returning overall readiness % and top 3 recommended focus axes.
- **Onboarding (`web/src/ui/onboarding/index.tsx`):** First visit asks for an optional name and offers the Calibration Quiz. The three weakest axes become `focusAxes`, which raise those axes in the daily deck. The quiz never grants stats: everyone starts at `1.0`.
- **Practice-Mode Rank-Up Trials (`web/src/ui/rankup/rankup.tsx:156-173,180`):** Any of the 8 axes can be challenged in practice mode even when `rankLocked === false`.
- **Auto-Opening SOUL Values Compass & Starter Pack (`web/src/ui/soul/index.tsx:197,576-599`):** Values Compass expands automatically when `principles` and `values` are empty; 12 categorized `<5m` starter dreams can be adopted into the Bucket List in one click.

### 10.2 Switchable App Themes, Octagon Skins & Paper FX
- **6 CSS-Variable App Skins (`web/src/config/themes/index.ts:3-104`, `web/src/config/themes/themes.css:32-160`):** `warm-paper` (default), `minimal-white`, `sakura-parchment`, `forest-moss`, `tarot-arcana`, `solo-dark` with `<html data-theme>` switching and `localStorage` persistence (`lifeos:theme`).
- **5 Octagon Skins & Geometry Customizer (`web/src/config/octagon-skins.ts:3-315`, `web/src/ui/settings/index.tsx:240-352`, `web/src/ui/status/OctagonStage.tsx:123-322`, `web/src/ui/status/octagon-renderer.ts:13-75`):** `tier-rpg` (6-band `VALUE_TIERS` `0.0–6.0` color grading), `paper-ink`, `astral-gold`, `cyber-neon`, `sakura-bloom`; independent presets for Radar (`octagon`, `circle`, `arcane`, `minimal`), Line (`sharp`, `smooth`, `double`, `glow`), and Node (`orb`, `diamond`, `star`, `ring`); interactive axis inspector + PixiJS pulse ripples & motes.
- **PixiJS Layer 1 Paper FX Overlay (`web/src/pixi-engine/fx-overlay/index.ts:1-200`, `web/src/pixi-engine/game-events.ts:1-19`, `web/src/ui/shell/use-paper-fx.ts:7-31`):** Auto-sleeping pooled particle overlay (`confetti`, `spark`, `xp`, `seal`) subscribing to Zustand quest/focus/level events, respecting `prefers-reduced-motion`.

### 10.3 Living Focus Garden PCG Ecosystem, Shaders & Audio
- **Session Reward (`focusXp` in `web/src/store/focus.ts`):** `25m → 100`, `50m → 200`, `90m → 360` XP to the chosen stat, before daily caps. No Mana or seeds.
- **Multi-Session Persistent Forest (`web/src/store/focus.ts:15-30,151-296`, `web/src/ui/focus/garden-pcg.ts:190-206,1827,1960-2051`):** Trees accumulate `grownMinutes` across multiple `25/50/90m` Focus sessions until maturity (`Blossom 210m`, `Fruit 270m`, `Willow 300m`, `Pine 330m`, `Oak 390m`), then persist in `forest` (up to `MAX_FOREST_TREES = 36` near/far woodland slots).
- **5 Species × 26 Color Variants & 6 Growth Stages (`web/src/ui/focus/garden-pcg.ts:190-501`):** 6 Oak, 6 Blossom, 6 Fruit, 4 Willow, and 4 Pine variants with 5 bark styles (`furrowed`, `lenticel`, `orchard`, `gnarled`, `scaly`) and 6 stages (`Seed`, `Sprout`, `Sapling`, `Branching`, `Lush`, `Mature`).
- **6 Rare Mutations & 6 Animated Tree Wonders (`web/src/ui/focus/garden-pcg.ts:79-155,514-603`, `web/src/ui/focus/wonder-loops.ts:1-856`):**
  - Mutations (`MUTATION_CHANCE = 0.18`): `twin_trunks` (Rare), `windswept` (Rare), `twisted_spiral` (Epic), `lantern_canopy` (Epic), `heart_arch` (Epic), `ancient_banyan` (Mythic).
  - Animated Wonders (`RARE_WONDER_CHANCE = 0.12`): `bird_nest` (`90s` incubate/hatch/feed/fledge loop), `fairy_house` (`75s`), `owl_hollow` (`68s`), `glow_mushrooms` (`60s`), `fairy_lanterns` (`54s`), `wind_chime` (`42s`), plus post-maturity adornment (`84s`) & leaf turnover (`110s`) loops and tap/shake falling-body physics (`web/src/ui/focus/wonder-loops.ts:530-663`).
- **5 Garden Biomes (`web/src/ui/focus/garden-pcg.ts:5-13`, `web/src/ui/focus/index.tsx:101,116-121,345-353`):** `hills`, `lake`, `zen`, `cliff`, `beach` (`localStorage` key `lifeos-garden-biome`).
- **Celestial Sky, Moon Phase, Custom GLSL Shaders & Wind Audio (`web/src/ui/focus/garden-pcg.ts:1764-1825`, `web/src/ui/focus/garden-shaders.ts:1-326`, `web/src/ui/focus/grass-shader.ts:1-337`, `web/src/ui/focus/garden-textures.ts:1-332`, `web/src/ui/focus/wind-audio.ts:1-125`):** Real-time solar/lunar arc (`computeCelestial`) + synodic moon phase (`computeMoonPhase`), custom WebGL atmospheric sky mesh & tree rim-lighting filter (`garden-shaders.ts`), swaying ribbon grass shader mesh (`grass-shader.ts`), procedural foliage texture atlas (`garden-textures.ts`), and Zen Mode Web Audio pink-noise breeze synthesizer (`createGentleWindAudio`).

### 10.4 Backup, Vault Opt-Out, Ink Dungeon Contract & Dev Sandbox
- **Backup & Restore (`web/src/store/backup.ts`, `web/src/ui/settings/data-panel.tsx`):** `Settings → Data` downloads all local data as one JSON file. Restore checks the whole file first, then replaces everything on the device; a failed restore puts the old data back.
- **Optional Vault Opt-Out & Migration (`web/src/ui/vault/index.tsx:89-111,224-239,283-288`, `web/src/ui/settings/index.tsx:355-425`):** First-run `"Skip Vault"` option and Settings toggle that encrypts/decrypts existing local `CHA` & `SOUL` documents during migration.
- **Ink Dungeon Live Rules (`web/src/games/ink-dungeon/rules.ts:4-39`, `web/src/games/ink-dungeon/index.tsx:74-130`, `server/internal/api/session.go:66-116`):** 8-room `d20 + floor(stat)` PixiJS dungeon crawl costing **`1 Mana`** (replacing the `30 Mana` design placeholder), `60s` minimum for a win or loss, `>= 5` checks to win, one Shard for each of the first three non-aborted runs per day.
- **Dev Sandbox & Tree Catalog (`web/src/ui/dev/cheat-panel.tsx:123-511`, `web/src/ui/dev/dev-clock.ts:1-66`, `web/src/ui/dev/tree-catalog.tsx:440-701`):** `NODE_ENV === "development"` floating `DEV` panel (profile presets, 8-axis sliders, tree growth scrubber, loop speed/time override, sky hour/moon phase override, wonder spawner) and `#dev-trees` catalog showcasing all 26 color variants and 6 mutations.
