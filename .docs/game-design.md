# Game Design Specification — LifeOS RPG

> **Source audit at `4b4bc6e`, kept up to date since.** `DONE` means implemented in the named layer, `PARTIAL` means incomplete or disconnected, and `MISSING` means no implementation found at the cited integration point. `.tools/keep-docs-in-step-with-code/` moves the line numbers along with the code. The tracking and arena columns below are design targets, not live capabilities.

## 1. The 8 Primary Stats (Octagon System)

- **Core Stat Model (`PARTIAL`):** Every character begins at **Level 1** with all 8 primary stats at **`1.0`** (`Total = 8.0`) on the server (`server/internal/api/player.go:53-57`), uses **tenths precision (`0.1`)** + integer `Stat-XP` (`web/src/core-engine/index.ts:1-6,36`, `server/internal/engine/engine.go:13-24,166`), and caps at **`6.0`** (`Lv.5`). A new local character starts with the same numbers (`newProfile` in `web/src/core-engine/index.ts`).
- **Octagon Framing `-1.0` to `5.0` + `5.1–6.0` Breakout (`DONE`):** `web/src/ui/status/status-data.ts:4-14` (`RADAR_MIN = -1`, `RADAR_RING_MAX = 5`, `RADAR_MAX = 6`), `web/src/ui/status/OctagonStage.tsx:90,210-213,235-236`, `web/src/ui/status/octagon-renderer.ts:6-28`.
- **Derived Combat Stats (`PARTIAL`):** `deriveCombatStats` / `CombatStats()` say what each of the 8 stats is worth in a fight (`web/src/core-engine/index.ts:73-79`, `server/internal/engine/engine.go:469-475`). The Boss Raid uses these numbers (section 11), the Status screen and the Hub show them, and every game gets them from the SDK. Regeneration, attack speed, mana gain, skill power and combos are **`MISSING`**.

| Key | Pillar | Real-Life Meaning | Primary Proof / Tracking | Derived Arena Role | Status & Code Evidence |
|---|---|---|---|---|---|
| `STR` | Physical | Resistance training, calisthenics, core, explosive power | Workout log + Timer + Health telemetry + PR Trial | Physical ATK | **`PARTIAL`** — Quests (`web/src/core-engine/quest-generator.ts:75-119`), Trial (`web/src/core-engine/question-engine.ts:63-115`), Combat (`web/src/core-engine/index.ts:76`); dedicated workout set/rep timer & Health-to-XP sync missing (`server/internal/api/health.go:25-50`). |
| `END` | Physical | Cardio stamina, sleep recovery, hydration, clean nutrition | Health Sync (`Steps`, `km`, `HR`, `Sleep`) + Trial | Max HP & Regen | **`PARTIAL`** — Strava/Shortcut/manual `Signal` (`server/internal/health/health.go:33-41`), Quests (`web/src/core-engine/quest-generator.ts:120-149`), Trial (`web/src/core-engine/question-engine.ts:116-171`); `HR` field & automatic Health-to-`END-XP` award missing (`server/internal/api/health.go:25-50`). |
| `DEX` | Physical | Mobility, stretching, yoga, agility/reflex sports, fine motor | Session timer + Health telemetry + Mobility/Reflex Trial | Evasion & Attack Speed | **`PARTIAL`** — Quests (`web/src/core-engine/quest-generator.ts:150-175`), Trial (`web/src/core-engine/question-engine.ts:172-224`), Combat (`web/src/core-engine/index.ts:77`); a Focus session can feed it through the `Train the body` activity (`web/src/core-engine/activities.ts`); dedicated mobility timer UI missing. |
| `INT` | Mental | Deep work, reading, learning, logic, problem solving | Living Focus Garden (`Focus` timer + optional 1-line note), ProofSource plugins, Cognitive Trials | Magic ATK & Mana Gain | **`PARTIAL`** — The local timer and trial work, and a finished session awards XP to a stat of the chosen activity and fills the weekly Focus quota (`web/src/store/focus.ts`). It does not call the separate server timer (`server/internal/api/session.go:30-62`). ProofSource plugins & interactive Hub Logic Trial (`web/src/ui/hub/index.tsx:44,201`) **`MISSING`**. |
| `WIS` | Mental | Self-control, composure under stress, reflection, sticking to commitments | Strict Focus completion rate, Promise Integrity (`1–3` Must-Do vows), Hold-60s urge surfing, Decision Log, weekly Steam limit | Resist & Anti-Debuff | **`PARTIAL`** — A week of Steam within the player's own limit gives `WIS` XP (section 12). Giving up a Focus session, or leaving a Strict one for `25s`, only withers the tree. When the tree dies of it, `focus_abandon` takes `-0.1 WIS` (`bury` in `web/src/store/focus.ts`; `web/src/core-engine/intents.ts:72-77`, `server/internal/engine/rewards.go:154-157`), at most once a UTC day and never a level or a rank. Vow/Decision/60s-stop exist as quests (`web/src/core-engine/quest-generator.ts:224-254,382-397`); Hold-60s timer and standalone Decision Log **`MISSING`**. |
| `PROF` | Craft | Deliberate practice across an **unlimited Skill Portfolio** | Practice sessions, shipped artifacts, certificates, Scenario Tests | Crit % & Skill Power | **`PARTIAL`** — Portfolio UI (`web/src/ui/prof/index.tsx:66-183`), `/api/v1/skills` `GET/POST` (`server/internal/api/docs.go:54-98`), Focus sessions of the `Deep work` and `Create` activities (`web/src/core-engine/activities.ts`); practice/proof/scenario endpoints & `AppShell` callbacks (`web/src/ui/shell/app-shell.tsx:149`) **`MISSING`**. |
| `CHA` | Social | Real-world relationship presence & conflict resolution (`Friends` Contact Ledger) | Logged interactions with contacts (private vault), Co-op Focus hosting, Party coordination | Party Aura & Combo | **`PARTIAL`** — Optional encrypted Contact Ledger (`web/src/ui/friends/index.tsx:96-175`, `web/src/vault/crypto.ts:9-19`) and the co-op party **`DONE`**: up to 8 friends join by an invite link, see who is focusing, cheer each other on and keep a Co-op streak (`web/src/store/party.ts`, `web/src/ui/friends/party-panel.tsx`, `server/internal/api/party.go`, `server/internal/realtime/hub.go`). A streak day needs two members with a finished Focus session. The party gives no XP; an award for hosting is **`MISSING`**. |
| `SOUL` | Identity | Self-designed Way of Life, Life Goals, Bucket List & Living Avatar | Progress on personal Way of Life / Life Goals, crossing off Bucket List dreams (with memory entry) | Ultimate Gauge & Signature Aura | **`PARTIAL`** — Optionally encrypted Way of Life, WOOP Goals, Bucket List + Memory & Check-ins (`web/src/ui/soul/index.tsx:107-764`) and the Ultimate Gauge of the Boss Raid (`web/src/core-engine/index.ts:77`) **`DONE`**; `onBucketCrossed` in `AppShell` (`web/src/ui/shell/app-shell.tsx:148`) and evolving Living Avatar (`web/src/ui/soul/index.tsx:311-334` initials only) **`MISSING`**. |

---

## 2. Stat-XP, Progressive Overload & Anti-Spam Caps

### 2.1 Stat-XP Thresholds — **`DONE`**
One-tap ticks never grant instant unbounded stat jumps. Rewarded actions use **integer `Stat-XP`** (`Stat` advances `+0.1` when the pool hits the current tier threshold):
- Verified in `web/src/core-engine/index.ts:57,139-144`, `server/internal/engine/engine.go:153-165,320-326`, and `web/src/ui/status/status-data.ts:54-57`.

| Current Stat Band | XP Required per `+0.1` | Design Intent |
|---|---|---|
| `1.0 – 1.9` | `100 XP` | Fast early momentum in Week 1 |
| `2.0 – 2.9` | `125 XP` | Steady daily habit reinforcement |
| `3.0 – 4.9` | `150 XP` | Intermediate effort required |
| `5.0 – 6.0` | `200 XP` | Progressive overload &amp; genius breakout tier (hard cap `6.0`) |

### 2.2 Daily Caps & Overtraining (Diminishing Returns) — **`PARTIAL`**
- **Soft Cap per stat/day (engine) (`400 XP` @ `100%`) (`DONE`):** `web/src/core-engine/index.ts:129-131`, `server/internal/engine/engine.go:173-175`.
- **Fatigued Band (`401 – 600 XP` @ `50%`) (`PARTIAL`):** `50%` XP math is **`DONE`** (`web/src/core-engine/index.ts:130-131`, `server/internal/engine/engine.go:175`); automatic named `Fatigued` state on a 2nd same-day `STR`/`DEX` workout is **`MISSING`**.
- **Hard Cap per stat/day (`600 XP`, `0%` beyond cap) (`PARTIAL`):** `600 XP` cap is **`DONE`** (`web/src/core-engine/index.ts:129`, `server/internal/engine/engine.go:173`); overflow Mana/Shards beyond `600 XP` is **`MISSING`** (Mana only converts on `rankLocked` overflow at `web/src/core-engine/index.ts:145` / `server/internal/engine/engine.go:327-330`, and Shards come only from `Ink Dungeon` runs at `server/internal/api/session.go:106-108`).
- **Daily Global Cap (engine) (`1,800 Stat-XP`) (`DONE`):** `web/src/core-engine/index.ts:132`, `server/internal/engine/engine.go:179`.
- **Micro-action Slot Cap (engine) (max `3` rewarded/stat/day) (`DONE`):** `web/src/core-engine/index.ts:126-127,134`, `server/internal/engine/engine.go:169-171,181-183`.
- **Server enforcement (`DONE`):** `POST /api/v1/actions` takes every quest the web can deal, Focus sessions, the SOUL check-in, Rank-Up Tests, Tempo, Rest Days and Mystery Seeds, and works out the result itself (`server/internal/engine/rewards.go:103-173`). The day counters are saved with the character, so the caps hold across requests and devices. A quest pays once, the SOUL check-in once per UTC day, and one UTC day takes at most 100 quests, 1,440 Focus minutes and 100 other actions (`server/internal/api/player.go:198-241`). Whether the player really did it is self-reported: the server cannot check.

---

## 3. Anti-Imbalance Level Formula — **`DONE`**

To advance to **Level `L`** ($L \ge 2$), the user must satisfy **both** gates (`web/src/core-engine/index.ts:62-66`, `server/internal/engine/engine.go:209-220`, `web/src/ui/status/status.tsx:96-106`):
1. **Total Sum Gate:** $\sum_{i=1}^{8} \text{Stat}_i \ge 18.0 + (L - 2) \times 8.0$
   - `Lv.2 >= 18.0`, `Lv.3 >= 26.0`, `Lv.4 >= 34.0`, `Lv.5 >= 42.0` *(max reachable level with hard cap `6.0` per stat)*
2. **Minimum Floor Gate:** $\min(\text{8 Primary Stats}) \ge L$
   - `Lv.2` requires every stat `>= 2.0`; `Lv.3` requires every stat `>= 3.0`.

---

## 4. Rank Ceiling & Rank-Up Test (Breakthrough) — **`FROZEN`**

A stat has an integer ceiling (**`2.0`, `3.0`, `4.0`...**) that rises by itself the moment the value reaches it, so daily XP keeps raising the stat (`web/src/core-engine/index.ts:92-96,139-145`, `server/internal/engine/engine.go:290-296,320-330`). Only the top, `6.0`, locks (`rankLocked = true`); XP there turns into **Mana** at `100 XP -> 1 Mana`, not Shards. The ceiling still sets how far idle days can pull a stat down (section 5).

The **Rank-Up Test** is frozen: nothing on screen leads to it (`#rankup` still opens it). Only a stat that an older version locked below `6.0` can still pass one, and such a stat also opens with its next award.
- *Cross-cutting gap:* A passed test is sent to the server as `rank_up_attempt` (`web/src/ui/rankup/rankup.tsx:160-170`). The server raises the ceiling only when the stat is locked and the score is at least 75 (`server/internal/engine/rewards.go:145-153`). The score comes from the browser, so the server cannot check the answers.
- **Help from AI (`DONE`, off until the player turns it on in Settings):** On a server that has AI, a signed-in player can have a new test written for a stat at its level (`web/src/ui/rankup/rankup.tsx:125-135`), and AI marks the written answer on the same scale as the app (`40/30/30`) instead of the cue words (`web/src/ui/rankup/rankup.tsx:137-151`). A pass still needs 75. Without a reply, the questions stay and the app marks by its own rules. Written answers in `CHA` and `SOUL` tests are always marked on the device, because they are about people and values. A player has 20 calls a day, and the whole server has a limit too (`server/internal/api/ai.go:18-44`).

- **Physical (`STR / END / DEX`) (`PARTIAL`):** Deterministic 3-question `2 MCQ + 1 Rubric` trials exist (`web/src/core-engine/question-engine.ts:63-224`, `web/src/ui/rankup/rankup.tsx:223-299`); verified STR personal records, END 5 km or seven-night sleep benchmarks, DEX mobility timers and Party Witness verification are **`MISSING`**.
- **Mental (`INT`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:225-277`); proof-of-work and certificate checks are absent; the procedural Cognitive/Logic Trial card in Game Hub is a static placeholder (`web/src/ui/hub/index.tsx:44,201`).
- **Mental (`WIS`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:278-333`); `7–14` day vow streak gate with strict completion and decision reflection is **`MISSING`**.
- **Craft (`PROF`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:334-389`); Scenario Test callback (`onScenarioTest`) & certificate verification are not wired in `AppShell` (`web/src/ui/prof/index.tsx:66-69,161`, `web/src/ui/shell/app-shell.tsx:149`).
- **Social (`CHA`) (`PARTIAL`):** Rubric/MCQ Trial works (`web/src/core-engine/question-engine.ts:390-445`); automated milestone check from `Friends` diary / Co-op hosting is **`MISSING`**.
- **Identity (`SOUL`) (`PARTIAL`):** Rubric/MCQ Trial (`web/src/core-engine/question-engine.ts:446-501`) and Bucket List cross-off UI (`web/src/ui/soul/index.tsx:155-177,597-670`) exist; neither a memory nor a major goal milestone is required by the quiz (`web/src/ui/rankup/rankup.tsx:137-167`). `AppShell` does not pass `onBucketCrossed` (`web/src/ui/shell/app-shell.tsx:148`).

---

## 5. Unlimited `PROF` Skill Portfolio — **`PARTIAL`**

Design: users can add **unlimited skills** (`Unity/C#`, `English`, `Guitar`, `Muay Thai`, etc.), each with individual `mastery` (`0.0 – 10.0`), `practiceMinutes`, `artifacts`, `certificates`, and independent `lastPracticedAt` decay.

- **Weighted `PROF` Formula & Shape Labels (`DONE`):**
  - `PROF = clamp(1.0, 6.0, 1.0 + weightedSkillSum)` (`s1*0.55 + s2*0.25 + s3*0.12 + min(0.8, sum(s_k*0.03))`) implemented identically in `web/src/core-engine/index.ts:67-72` (`computeProf`) and `server/internal/engine/engine.go:186-206` (`portfolio`).
  - Shape rules, in order: `Specialist` (top gap ≥ 2.5), `T-Shaped` (top ≥ 3 and ≥ 3 skills), `Polymath` (≥ 4 skills, no explicit spread test), otherwise `Shape developing`. See `web/src/ui/prof/index.tsx:94-97,134-136`.
- **Skill Storage, Practice Logging & Per-Skill Decay (`PARTIAL`):**
  - `GET`/`POST /api/v1/skills` creates and lists unlimited skills (`server/internal/api/docs.go:54-98`), and `PortfolioScreen` flags `Rusty / >=7d unpracticed` (`web/src/ui/prof/index.tsx:154-159`).
  - Endpoints and `AppShell` wiring for `onPractice`, `onAddProof`, `onScenarioTest` (`web/src/ui/prof/index.tsx:66-69`, `web/src/ui/shell/app-shell.tsx:149`), a server rule for `prof_practice` in `/api/v1/actions` (`server/internal/engine/rewards.go:103-173`), and automatic per-skill mastery decay are **`MISSING`**.

---

## 6. Decay, True Demotion & Busy-Player Safeguards — **`PARTIAL`**

Stats can go **both up and down** so the character always reflects current life form. Both engines follow the same rules, held together by `spec/day-vectors.json` and the `decay-*` rows of `spec/core-engine-vectors.json`:

1. **Onboarding Grace (`Lv.1 – Lv.2`) (`DONE`):** Nothing rusts and nobody is demoted at `Lv.1–2` (`web/src/core-engine/index.ts:193,204`, `server/internal/engine/engine.go:401,413-415`).
2. **Maintenance & Decay (`Lv.3+`) (`PARTIAL`):**
   - **When (`DONE`):** Each UTC day closes 36 hours after it starts, when it is over everywhere on Earth. `settle` (`web/src/core-engine/index.ts:187-200`) and `Settle` (`server/internal/engine/engine.go:389-407`) close the days that ended before each action. The app also closes them on screen when it opens and while it is open (`web/src/store/store.ts:28,60-64`), so idle days cost the same whether the app runs or not. Only an action saves the loss, so a wrong device clock costs nothing.
   - **What (`DONE`):** A stat rusts after `6` idle days (Physical, `7` in Sprint), `7` (Mental & Craft) or `14` (Social & Identity), and shows a warning one day before. Each such day takes its banked XP, or `0.1` when there is none, never below `1.0` (`rust` in `web/src/core-engine/index.ts:202-234` and `server/internal/engine/engine.go:411-467`). Status lists what was lost and what rusts soon (`web/src/ui/status/rust-report.tsx`).
   - **Since:** Days up to `2026-12-24` cost nothing, because decay did not exist before. A character from before the update starts to count with its first action after it.
   - Separate daily END sleep/step checks and broken-vow penalties are **`MISSING`**.
3. **True Demotion (`Lv.3+`) (`DONE`):** The level drops to the floor of the lowest stat, never below `Lv.2`, and `peakLevel` stays (`web/src/core-engine/index.ts:225-232`, `server/internal/engine/engine.go:455-466`, UI in `web/src/ui/rankup/rankup.tsx:333-352`).
4. **Comeback Pact (Octalysis CD8 → CD2) (`PARTIAL`):**
   - `1.5x` Muscle Memory Recovery XP for `3 days` (`72h`) is **`DONE`**. The three days start with the first activity after the demotion, so they cannot run out while the player is still away (`web/src/core-engine/index.ts:80-88,132`, `server/internal/engine/engine.go:222-250`, `web/src/ui/rankup/rankup.tsx:77-78,333-352`).
   - `<= 1.0` drop eligibility guard is **`DONE`** in both engines; interactive Re-qualification Test flow is **`MISSING`**.
5. **Busy-Player Safeguards (`Lv.3+`) (`PARTIAL`):**
   - **Weekly Quotas (`DONE`):** A goal that was met in the last seven UTC days keeps its stats from rusting: 3 physical sessions, 480 Focus minutes, 3 friend contacts. Both engines count them from the day counters (`web/src/core-engine/index.ts:160-175`, `server/internal/engine/engine.go:129-151`): a day with XP in `STR`, `END` or `DEX` is one session each, a day with XP in `CHA` one contact, and Focus sessions and deep-work quests give the minutes. Plan shows them (`web/src/ui/plan/index.tsx:391-411`).
   - **Tempo Modes (`DONE`):** `Normal / Sprint / Recovery` belongs to the character, so all devices share it (`web/src/ui/plan/index.tsx:362-371`). Sprint gives Physical stats one more day; Recovery keeps Physical and Mental & Craft stats except `END` from rusting. It also biases quest priority (`web/src/core-engine/quest-generator.ts:495-509`).
   - **Rest Day (`2` in 7 days) (`DONE`):** A button on Plan makes today a Rest Day: no stat loses anything for that day (`web/src/ui/plan/index.tsx:391-411`, `web/src/core-engine/intents.ts:83-89`). Idle time still counts on, and it cannot be undone.
   - **Cheat Day (`1/week`) (`PARTIAL`):** Kept on the device only. It is a note for the player, not a protection from decay (`web/src/store/plan.ts:52-54,140-141`, `web/src/ui/plan/index.tsx:350-359`). A Fatigued-clearing action is **`MISSING`**.

---

## 7. Octalysis Retention Hooks & Chronicle Reports — **`PARTIAL`**

- **CD7 (Daily Mystery Card) (`DONE`):** One surprise quest per calendar day, the same on Plan and Status (`web/src/core-engine/quest-generator.ts:353-416,600-623`, `web/src/ui/plan/index.tsx:464-480`, `web/src/ui/status/mystery-card.tsx:28-52`). Finishing it that day gives its Stat-XP and one item, at most one a day (`web/src/core-engine/intents.ts:49-51`, `server/internal/engine/rewards.go:129-132`). A **Mystery Seed** goes into the tree that is growing: the tree keeps its minutes and gets an Epic or Mythic shape and colors no other tree has (`web/src/store/focus.ts:365-372`, `web/src/ui/focus/garden-pcg.ts:663-666,722-736,830-836`). A **Hub Ticket** pays for one Ink Dungeon run before Mana does (`server/internal/api/session.go:71-78`).
- **Random Discovery (`15–25%`) (`PARTIAL`):** PCG trees roll mutations (`MUTATION_CHANCE = 0.18`, `web/src/ui/focus/garden-pcg.ts:123`) and rare wonders (`RARE_WONDER_CHANCE = 0.12`, `web/src/ui/focus/garden-pcg.ts:124`), but seeds from Focus sessions or Health sync and Camp Garden relics are **`MISSING`**.
- **Daily Reminder (`DONE`):** One notification a day at a time the player picks in Settings, also while the app is closed (`web/src/store/reminder.ts`, `server/internal/api/push.go`). It comes only on days without an action, never on a Rest Day, and stops after two weeks without the player. It names the stats that rust, or a waiting Comeback Pact (`web/src/store/reminder-text.ts`). It needs an account; without one, Settings offers a calendar file with a daily alarm.
- **Chronicle Reports (`Weekly`, `Monthly`, `Yearly`) (`PARTIAL`):** `buildChronicle` (`web/src/ui/reports/chronicle.ts:33-82`), `ChronicleReportsScreen` (`web/src/ui/reports/index.tsx:35-98`), and `GET /api/v1/reports` (`server/internal/api/player.go:243-270`). The screen uses current public stats and period activity, not the separate API totals. `AppShell` supplies neither highlights nor an invite URL (`web/src/ui/shell/app-shell.tsx:150`), so trees, distance and top skill show `No feed`. Private dream and peak-level summaries are missing; they must stay off the public card.
- **Shareable Paper Card (`DONE`):** Client-rendered SVG + PNG export (`web/src/ui/reports/paper-card.tsx:24-88`) strictly excludes `CHA` / `SOUL` / `Level` / `Peak Level` (`web/src/ui/reports/chronicle.ts:14,67`, `web/src/ui/reports/paper-card.tsx:14,19`).

---

## 8. Proof-Weighted Scoring, Daily Quest Generator & Hybrid Trials — **`PARTIAL`**

- **Proof-Weighted XP Formula (`DONE` in engine, `PARTIAL` in Plan):** `BASE_XP_BY_TIER` (`micro: 30`, `standard: 90`, `deep: 150`, `milestone: 240`), `PROOF_MULTIPLIER` (`0.65×`–`1.25×`), `statBandMultiplier`, `streakFactor`, and `qualityFactor` implemented (`web/src/core-engine/scoring.ts:6-92`) and wired into `WeeklyPlan` & `PlanStore` (`web/src/store/plan.ts:196-201`, `web/src/ui/plan/index.tsx:208-213`). Plan offers self-check, timer, rubric, health and artifact, but not friend witness; selecting a proof is not verification (`web/src/ui/plan/index.tsx:32-38`, `web/src/store/plan.ts:181-201`).
- **Rubric Evaluation & Anti-Spam (`DONE`):** `evaluateRubricAnswer` (100-pt Specificity `40` / Insight `30` / Next Step `30`, `>= 60` pass; its cue words are in English and Vietnamese, and an answer in either language counts whatever the app is set to) & `evaluateQuizAttempt` (`>= 75%` pass) (`web/src/core-engine/scoring.ts:174-313`, `web/src/ui/plan/index.tsx:205-207`, `web/src/ui/rankup/rankup.tsx:157`). AI can give the marks of a Rank-Up answer instead (section 4).
- **Daily Execution Score (`0–100`) (`DONE`):** `computeDailyScore` (`40%` Must-Do + `30%` Quota + `20%` Balance + `10%` Vow, grades `S ≥ 90 / A ≥ 78 / B ≥ 65 / C ≥ 50 / D < 50`) (`web/src/core-engine/scoring.ts:338-363`, `web/src/ui/plan/index.tsx:144-151,373-389`).
- **8-Axis Daily Quest Generator (`quest-generator.ts`) (`DONE`):** `rankStatPriorities` & `generateDailyDeck` produce 3 Must-Do, 8 axis quests, and 1 CD7 Mystery Card (`web/src/core-engine/quest-generator.ts:441-632`, `web/src/ui/plan/index.tsx:115,460-480`); a finished quest is sent as `quest_complete` with its ID, and the server looks up what it is worth in its own copy of the catalog (`server/internal/engine/rewards.go:38-64`).
- **Hybrid Trial Engine (`question-engine.ts`) (`DONE`):** Deterministic 8-axis bank (`2 MCQ + 1 Rubric` via `generateRankUpTrial`, plus `generateCalibrationQuiz`) wired into `RankUp` (`web/src/core-engine/question-engine.ts:62-580`, `web/src/ui/rankup/rankup.tsx:85-311`). The options of a question stand in an order that depends on its ID, so the best answer can be anywhere. With AI on, `resolveHybridTrial` / `evaluateHybridRubric` ask the server first and fall back to the bank and the cue words (`web/src/core-engine/question-engine.ts:606-653`).

---

## 9. Psychology & Game-Studies Foundations — **`DONE` / `PARTIAL`**

- **Self-Determination Theory (`PARTIAL`):** *Autonomy* (`Tempo`, `Cheat Day`, `VALUE_CARDS`, proof/quest choices) and *Competence* (band-calibrated quests, Rank-Up trials) are **`DONE`** (`web/src/core-engine/quest-generator.ts:519-553`, `web/src/core-engine/question-engine.ts:62-545`); *Relatedness* is the Friends Vault, the co-op party (`web/src/store/party.ts`) and the weekly Boss Raid (section 11), all **`DONE`**.
- **Overjustification Effect Guard (`DONE`):** `SOUL` Check-ins award XP at most once per UTC day (`micro: false`) and gate on Rubric quality (`web/src/core-engine/soul-guide.ts:437-476`, `web/src/ui/soul/index.tsx:253-299`).
- **Fogg Behavior Model (`B = MAP`) (`DONE`):** `12` `<5m` tiny first steps in `BUCKET_STARTER_PACK` (`web/src/core-engine/soul-guide.ts:279-418`, `web/src/ui/soul/index.tsx:238-251,554-577`) and band-gated `12–15m` starter quests (`web/src/core-engine/quest-generator.ts:75-351`).
- **WOOP & Implementation Intentions (`DONE`):** `WOOP_TEMPLATES` (`4` presets) + `Outcome` / `Obstacle` / `If-Then` goal form (`web/src/core-engine/soul-guide.ts:186-262`, `web/src/ui/soul/index.tsx:216-233,441-539`).
- **ACT Values & Schwartz Value Theory (`DONE`):** `12` `VALUE_CARDS` + Socratic questions + principle drafter (`web/src/core-engine/soul-guide.ts:13-184`, `web/src/ui/soul/index.tsx:182-214,336-393`).
- **Octalysis CD7 + Compassionate Loss Aversion (`DONE`):** Mystery Card items, decay with warnings and safeguards, and the Comeback Pact (sections 6 and 7).

---

## 10. Off-Plan Work Implemented in Codebase

Features built beyond the original core GDD sections (all **`DONE`** locally unless noted):

### 10.1 Quests, Trials & SOUL Guide Enhancements
- **Daily Quest Deck Controls (`web/src/ui/plan/index.tsx:32-38,81,202-337,424-458`, `web/src/store/plan.ts:168-171`):** Axis filter bar (`Priority` / `All 8` / individual `StatKey` chips), deterministic deck reroll (`rerollDailyDeck`), interactive Proof-Type dropdown (`timer_output`, `quiz_rubric`, `health_sync`, `artifact`, `self_check`) with live XP + Rubric preview, and `targetHash` deep links (`#focus`, `#soul`, `#friends`, `#prof`, `#hub`, `#reports`).
- **8-Axis Calibration Quiz (`web/src/core-engine/question-engine.ts:548-580`, `web/src/ui/rankup/rankup.tsx:121,197-199,299-309`):** 8-question self-audit in the Rank-Up screen, with overall readiness % and the three weakest axes. These become `focusAxes`, which raise those axes in the daily deck. The quiz never grants stats.
- **First day (`web/src/ui/onboarding/index.tsx`):** The app makes a character at `1.0` in every stat without asking anything and opens the garden. What the game is about comes after the first finished session: a short film of the tree, and one goal for SOUL.
- **Practice-Mode Rank-Up Trials (`web/src/ui/rankup/rankup.tsx:204-221,228`):** Any of the 8 axes can be challenged in practice mode even when `rankLocked === false`.
- **Auto-Opening SOUL Values Compass & Starter Pack (`web/src/ui/soul/index.tsx:180,554-577`):** Values Compass expands automatically when `principles` and `values` are empty; 12 categorized `<5m` starter dreams can be adopted into the Bucket List in one click.

### 10.2 One Look & Paper FX
- **One palette, no themes or skins (`web/src/config/themes/themes.css`, `web/src/ui/focus/garden-palette.ts`, `web/src/ui/status/octagon-renderer.ts`).** The six app themes, the five octagon skins and their customizer were removed.
- **PixiJS Layer 1 Paper FX Overlay (`web/src/pixi-engine/fx-overlay/index.ts:1-194`, `web/src/pixi-engine/game-events.ts:1-19`, `web/src/ui/shell/use-paper-fx.ts:7-31`):** Auto-sleeping pooled particle overlay (`confetti`, `spark`, `xp`, `seal`) subscribing to Zustand quest/focus/level events, respecting `prefers-reduced-motion`.

### 10.3 Living Focus Garden PCG Ecosystem, Shaders & Audio
- **Session Reward (`focusXp` in `web/src/core-engine/intents.ts`, `server/internal/engine/rewards.go`):** the app offers `15`, `30`, `45`, `60` and `90` minutes, starting at `30` (`focusChoices`; the engines still take every step of 5 from `10` to `90`, for saved data). No best length is known to be proven. `30` is a judgement: search results say that attention falls most in the first 15 to 30 minutes, and that a 90-minute rhythm while awake is disputed. The papers themselves were not read. A session gives `4` XP for each (`15m → 60`, `30m → 120`, `90m → 360`) to one stat of the chosen activity, before daily caps. The player picks an activity, not a stat (`web/src/core-engine/activities.ts`): of its stats, the weakest. No Mana or seeds.
- **A Tree Grows Over Several Sessions (`web/src/store/focus.ts:33-52,427-456`, `web/src/ui/focus/garden-pcg.ts:191-207`):** Each finished session gives the tree its minutes until it is grown: `Blossom 210m`, `Fruit 270m`, `Willow 300m`, `Pine 330m`, `Oak 390m`. What a grown tree does not need goes to the next seed, but never a whole tree. A tree remembers its sessions, with the one-line note where the player wrote one.
- **Free and Premium (`web/src/store/premium.ts`, `web/src/ui/premium/index.tsx`, `#premium`):** two editions in one app. Premium is only for looks: no XP, no stats, no easier sessions. It belongs to the account, and the server says who has it.

  | | Free | Premium |
  |---|---|---|
  | Seed | by chance | the player picks the species, and can plant Mystery Seeds |
  | Trees | 5 species in 26 colors, always plain | also 10 colors of its own, rare forms, wonders and the Mystery colors |
  | Places | 5 kinds, opened by grown trees | also `terraces` and `bay`, open from the start |
  | Weather & sounds | by chance; sound on or off | the panel to choose them |

  A tree that is already in the ground or grown stays as it is in both editions. When Premium ends, its places, the chosen species, the chosen weather and the Mystery Seeds wait until it is back. The rule is in the app, not on the server, because the garden lives only on the device: someone who changes the app's storage can get around it.
- **A Seed Is Not Rolled Again (`web/src/store/focus.ts:134-135,339-347`):** Before its first session a seed can still change species (Premium). After it the tree keeps its species, and a choice counts for the next seed. Color, form and wonders come with the seed and show only as the tree grows, so a rare tree cannot be fished for.
- **The garden answers (`web/src/ui/focus/garden-mood.ts`), with no notice and no number:** lantern fireflies when `INT` and `PROF` are `2.0` on average, a thicker meadow with taller grass when `STR` and `END` are, and a light fog after `3` days with nothing done, which the next activity lifts. A finished session makes the garden glow for a moment (`web/src/ui/focus/garden-reactions.ts`). A tree's form and rarity still come from its seed alone.
- **A layered picture (`web/src/ui/focus/garden-hills.ts`, `web/src/ui/focus/garden-flora.ts`, `web/src/ui/focus/garden-forest.ts`):** three mountain ranges with a side in the sun, a far wood, woods on both sides of the middle hill, the grown trees in a light haze, then the tree of the session, which stays the sharpest. The meadow is generated from the seed: grass in patches of shade and sun, short and sunlit around the tree, tall and dark at the sides, and flowers in drifts of one color.
- **SOUL on the mountains (`web/src/ui/focus/garden-hills.ts`):** every goal and Bucket List dream is a small cairn with a pennant on the near range, at most 7; a reached one glows. The garden reads only the two counts, and only while the vault is open or off.
- **Small life:** after dark the motes are fireflies (`web/src/ui/focus/garden-motion.ts`). **Birds (`web/src/ui/focus/visits.ts` chooses and plans, `web/src/ui/focus/garden-visitors.ts` moves, `web/src/ui/focus/bird-art.ts` paints):** five song birds by day and two owls at night come down from the sky in a long glide that brakes above the grass, do something and climb away again; none of them appears or fades, and none sits in the tree, where a bird looks like a giant. They are small, and painted like the tree: soft layers of feathers in the colors of the real species, no outlines. In flight a bird is seen from the side, with wings that beat from the shoulder and a hand that follows, and it opens its tail and puts its legs down to land. A flight is one curve without a corner whose speed never jumps (`web/src/ui/focus/bird-flight.ts`); it begins and ends in the pose of a bird that stands, a bird turns round with a small hop before it leaves, and it never flies backwards. On the ground some blades stand in front of its feet. A song bird can build a nest in the grass beside the roots in four trips with twigs, rest in it and leave; the nest stays some minutes, its bird can come back to it, and then the wind takes it apart. Others stand and sing, hop about for food, come as a pair or only fly by, and an owl turns in the air and goes down for something. The same bird or the same story never comes twice in a row. A tap on a bird, a shaken tree, rain and a withering tree scare them away. Whoever wants less motion gets a guest that fades in, sits and fades out.
- **Withering (`web/src/store/focus.ts:155-169,336-346`):** Giving up, or more than `25s` away, withers the tree. Its minutes stay. The next session brings it back little by little (`wiltAt`): in its first five minutes, or its first half when it is shorter than ten. Giving up again withers it from where it is. **Giving up:** there is no pause. `Give up` stops the clock and lets the tree wither for `15s` (`holdLimitMs`, all moments like this in one session together). Until then the player can go on with the session, plant another tree and start at once, which kills this one, or press `Give up` again to end it now. Without an answer the session is given up. In the first `10s` of a session (`cancelMs`) the button is `Cancel` and takes the session back as if it had never been, and once the time is over nothing can be given up any more. **Death:** the third time a session of the same tree is given up (`witherLimit`), it dies. Three finished sessions with no withering between them (`healSessions`) take one withering back. A seed that no session has fed yet is only replaced: no WIS, no place in the collection, and a Mystery Seed makes room for another one. A dead tree is lost with its minutes, costs `-0.1 WIS`, and stays withered in the collection (`dead`); it opens no place and earns no dew. In the picture nothing dies or recovers in one moment: a tree that withers keeps the size it had (`stood`), withering takes about eight seconds, a dead tree then dries up, bends and shrinks for about nine more (`husk`) and stands there until the next session, and what grows again is green while the old leaves are still dry.
- **6 Growth Stages (`web/src/ui/focus/garden-pcg.ts:718-731,843-845`, `web/src/ui/focus/index.tsx:318-333`):** `Seed`, `Sprout` from `4%`, `Sapling` from `16%` (the color shows), `Branching` from `36%` (the rare form shows), `Lush` from `64%` (the wonders show), `Mature` at `100%`. The stages flow into each other: leaves open one by one in fresh green and take the tree's own color in their own time, the stem turns to wood, and the camera steps back slowly (`web/src/ui/focus/tree-art.ts`, `web/src/ui/focus/garden-camera.ts`). The screen says which stage comes next and in how many minutes, or what a session of the chosen length will reach.
- **5 Species × 26 Color Variants (`web/src/ui/focus/garden-pcg.ts:191-666,730-736`):** 6 Oak, 6 Blossom, 6 Fruit, 4 Willow, and 4 Pine variants, one more color per species for Mystery Seeds, two more per species for Premium (`PREMIUM_VARIANTS`: one in four of the seeds that Premium plants has one, and the seed decides which), and 5 bark styles (`furrowed`, `lenticel`, `orchard`, `gnarled`, `scaly`).
- **No two trees alike (`web/src/ui/focus/tree-self.ts`, `web/src/ui/focus/garden-pcg.ts:665-685`):** A seed has two parts. The lower 32 bits are its **kind**: branches, color name, rare form and wonders, which is what the collection counts. The part above them is the **self** of this one tree: how its leaves, bark, flowers and fruit differ from the color of the kind, a second leaf color and where it comes into the crown, how many flowers or fruit there are and how large, the lights of its lanterns, mushrooms and wind chime, and for a rare tree what floats around it. All of these are ranges, not lists, and they end before the kind is hard to recognize. Every new seed has a self, in Free too, where it still has no rare form or wonder. Trees from before this have none and look as they always did. The page of a grown tree shows its code, such as `OAK-01-Z-10`: species, color, kind, self. The album shows each kind without a self first, and **Another one like this** shows more with one.
- **Collection (`web/src/ui/trees/`, `#trees`):** Every grown tree is kept, however many there are. **Your trees** shows them all, by species, rare finds and age; each one opens with its life from seed to grown tree, its date and its sessions (`web/src/ui/trees/index.tsx:76-128`). **Album** shows all 53 kinds, grown or not: the 41 colors, 6 forms and 6 wonders (`web/src/ui/trees/kinds.ts:86-98`). There any mix of species, color, form and wonder can be seen at every age, and with Premium a species can be taken for the next tree. In Free, kinds that only Premium grows say so. The garden shows the newest `36` trees behind the growing one (`MAX_FOREST_TREES`, `web/src/ui/focus/garden-pcg.ts:1733,1866-1963`). While a session runs the garden does not lead there, because leaving the screen withers the tree.
- **6 Rare Mutations & 6 Animated Tree Wonders (`web/src/ui/focus/garden-pcg.ts:77-153,741-832`, `web/src/ui/focus/wonder-loops.ts:3-770`):**
  - Mutations (`MUTATION_CHANCE = 0.18`): `twin_trunks` (Rare), `windswept` (Rare), `twisted_spiral` (Epic), `lantern_canopy` (Epic), `heart_arch` (Epic), `ancient_banyan` (Mythic).
  - Animated Wonders (`RARE_WONDER_CHANCE = 0.12`): `bird_nest` (`90s` incubate/hatch/feed/fledge loop), `fairy_house` (`75s`), `owl_hollow` (`68s`), `glow_mushrooms` (`60s`), `fairy_lanterns` (`54s`), `wind_chime` (`42s`); the birds of the nest and the owl are the same as the visitors, and every light fades to its edge (`softGlow` in `web/src/ui/focus/garden-shapes.ts`); plus post-maturity adornment (`84s`) & leaf turnover (`110s`) loops and tap/shake falling-body physics (`web/src/ui/focus/wonder-loops.ts:444-577`).
- **Places (`web/src/store/places.ts`, `web/src/ui/focus/garden-place.ts`, `web/src/ui/focus/place-panel.tsx`):** 5 kinds of landscape: `hills`, `lake`, `zen`, `cliff`, `beach`, and two of Premium: `terraces` (rice steps: ripe, under water or young, by land) and `bay` (limestone towers in the sea, junks, a floating village). Every place has a land number that decides its mountains, shores, landmarks, woods and flowers, so no two players have the same. The button in the garden opens **Your places**.
  - **Open a kind:** grown trees do it: Hills 0, Lake 1, Zen 3, Beach 5, Cliff 8. Those of Premium need no trees. The first place of each kind is free and comes from the player's own number (`home`). A scene chosen before this rule stays open.
  - **Find new land:** another random land of a kind that is open. Looking is free, and the garden shows the land at once. Keeping it costs **dew**: `200`, then `100` more for each one bought, at most `800`.
  - **Dew:** one drop for every minute that a tree has grown, also for trees from before. It is not Mana and buys nothing else.
- **What a tree bears (`web/src/ui/focus/tree-bears.ts`):** each color variant has its own flowers, fruit or cones: acorns, maple keys, ginkgo nuts, figs, apples, mandarins, lemons, peaches, plums, pears, wisteria clusters, catkins, four kinds of cones and more. The five Mystery colors bear something that no other tree has, except the oak, which shares its star flowers with the Twilight Indigo.
- **Celestial Sky, Moon Phase, Custom GLSL Shaders (`web/src/ui/focus/garden-pcg.ts:1670-1731`, `web/src/ui/focus/garden-shaders.ts:1-383`, `web/src/ui/focus/grass-shader.ts:1-340`, `web/src/ui/focus/leaf-stamps.ts`, `web/src/ui/focus/garden-textures.ts`):** Real-time solar/lunar arc (`computeCelestial`) + synodic moon phase (`computeMoonPhase`), custom WebGL atmospheric sky mesh & tree rim-lighting filter (`garden-shaders.ts`), swaying ribbon grass shader mesh (`grass-shader.ts`), painted leaves of eight shapes (`leaf-stamps.ts`), and cloud and ground textures (`garden-textures.ts`).
- **Weather & Sounds (`web/src/ui/focus/weather.ts`):** fourteen weathers. Without a choice every place has its own, and each hour rolls the dice again. Of a hundred hours: `clear` 18, `snow` 13, `wind` 9, `rain` 9, `cloud` 8, `mist` 7, `drizzle` 7, `storm` 6, `blizzard` 5, `hail` 4, and 14 for the rare ones: `rainbow` and `petals` by day, `aurora` and `meteors` from 20:00 to 5:00. Snow lies on the land and the trees little by little (about 40 seconds) and melts as slowly. Only Premium chooses it, in the panel for weather and sounds (`air-panel.tsx`); `aurora` and `meteors` then bring the night along. Six sounds, all calculated, no files: rain, brook, falls, waves, wind and thunder. By default one hears what the picture shows (the brook of some hills, the water of the terraces, the shore of the lake, the bay and the beach, the falls of the cliff, and the weather); everyone can turn the sound on and off, and a mix of their own belongs to the same panel. Lightning lights the sky up twice at most and only softly, and with reduced motion there is just a slow glow.

### 10.4 Backup, Vault Opt-Out, Ink Dungeon Contract & Dev Sandbox
- **Backup & Restore (`web/src/store/backup.ts`, `web/src/ui/settings/backup-panel.tsx`):** `Settings → Backup` downloads all local data as one JSON file. Restore checks the whole file first, then replaces everything on the device; a failed restore puts the old data back.
- **Optional Vault Password & Migration (`web/src/ui/vault/index.tsx:90-112,225-240,284-289`, `web/src/ui/settings/privacy-panel.tsx`):** Off until the player turns it on. The Settings toggle encrypts/decrypts existing local `CHA` & `SOUL` documents during migration.
- **Ink Dungeon Live Rules (`web/src/games/ink-dungeon/rules.ts:4-39`, `web/src/games/ink-dungeon/index.tsx:74-130`, `server/internal/api/session.go:63-110`):** 8-room `d20 + floor(stat)` PixiJS dungeon crawl costing one Hub Ticket, or else **`1 Mana`** (replacing the `30 Mana` design placeholder), `60s` minimum for a win or loss, `>= 5` checks to win, one Shard for each of the first three non-aborted runs per day.
- **Dev Sandbox & Tree Catalog (`web/src/ui/dev/cheat-panel.tsx:99-520`, `web/src/ui/dev/dev-clock.ts:4-69`, `web/src/ui/dev/tree-catalog.tsx:25-267`):** `NODE_ENV === "development"` floating `DEV` panel (profile presets, 8-axis sliders, tree growth scrubber, loop speed/time override, sky hour/moon phase override, wonder spawner) and `#dev-trees` catalog showcasing all 26 color variants and 6 mutations.

---

## 11. Weekly Co-op Boss Raid — **`DONE`**

A party of 1 to 8 fights the **Chronos Wyrm** together: one raid a week, from Monday 00:00 UTC. The server rolls the dice and keeps the health (`server/internal/raid/raid.go`, `server/internal/api/raid.go`), so nobody can report a hit that never happened.

- **A day in real life is a fight.** Each UTC day of the week with credited activity gives one, so at most seven. The first design asked for `20 Mana`, but a new player has 3 and earns few more, and the raid is there to reward what happens outside the app.
- **A fight has up to 8 rounds.** The wyrm shows what it does next, then the player chooses. All 8 stats count, as they were when the fight began:

| Stat | In a fight |
|---|---|
| `STR`, `INT` | A Strike hits for about `100 × STR`, a Spell for about `100 × INT`. A `d20` takes away or adds up to half |
| `END` | Health: `100 × END` |
| `PROF` | `10% × PROF` chance of a critical hit, which counts double |
| `DEX` | `10% × DEX` chance to dodge a claw |
| `WIS` | Takes `10% × WIS` off the wyrm's breath |
| `CHA` | `+1% × CHA` damage for each friend who has hit the wyrm this week |
| `SOUL` | Fills the Ultimate gauge by `10 + 10 × SOUL` of 100 in each round |

- **Moves:** Strike; Spell; Guard (no hit, a quarter of the damage, and the gauge fills twice as fast); Ultimate (needs a full gauge, three times the better of Strike and Spell, and nothing halves it).
- **The wyrm:** an attack with its claw or breath takes about `20 + 12 × level` health. Its scales halve a Strike and its ward halves a Spell. When it is open, every hit counts half as much again.
- **Level 1 to 10.** A win makes the next wyrm one level stronger, each week without one a level weaker. Its health is `135 × level × (9 + level) × (members + 1)`, set by the first fight of the week. A new player alone needs about three fights for the first wyrm, four new players between one and two each (`TestBalance` in `server/internal/raid/raid_test.go`).
- **On screen:** the card in the Hub (`web/src/ui/hub/raid-card.tsx`) shows the wyrm's health right now and what the player can do. A fight (`web/src/games/chronos-wyrm/`) shows what each move is worth, and friends' hits as they happen. It can be left at any time and goes on later, on any device.
- **Reward:** everyone who hit a beaten wyrm opens a chest with one Mystery Seed and one Hub Ticket, until the end of the week after. No XP: that comes only from real life.

---

## 12. Weekly Limit for Steam — **`DONE`**

A player can link a Steam account and set a limit for their own playtime. Keeping it trains `WIS`. Code: `server/internal/steam/`, `server/internal/api/steam.go`.

- **The limit** is the player's own, from 1 to 40 hours a week or none. A week begins on Monday 00:00 UTC, like the Boss Raid. A new limit counts from the next Monday, and on a Monday at once, so nobody can move it when they see how the week goes.
- **Within the limit:** 200 `WIS` XP, as much as a Focus session of 50 minutes. The player collects them in the Hub until the end of the week after. Each week pays once, and the daily caps hold.
- **Over the limit:** nothing happens. No XP is lost, and the next Monday is a new try.
- **Not judged:** a week at whose end Steam hides the playtime, or that began while it did.
- **What counts** is what Steam reports for all its games. Time in other launchers does not.
