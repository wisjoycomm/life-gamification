# Game Design Specification — LifeOS RPG

## 1. The 8 Primary Stats (Octagon System)

Every character begins at **Level 1** with all 8 primary stats at **`1.0`** (`Total = 8.0`).
All stat values and deltas use **tenths precision (`0.1`)** internally alongside an integer `Stat-XP` pool so floating-point drift never breaks threshold checks.
Each stat caps at **`6.0`** (max reachable character level **`Lv.5`**): the Status octagon frames **`-1.0` (center) to `5.0` (outer ring)** so `0.0` vs `0.5` stay visually distinct, while **`5.1 – 6.0`** (genius breakout tier) pierces past the outer ring.

| Key | Pillar | Real-Life Meaning | Primary Proof / Tracking | Derived Arena Role |
|---|---|---|---|---|
| `STR` | Physical | Resistance training, calisthenics, core, explosive power | Workout log + Timer + Health telemetry + PR Trial | Physical ATK |
| `END` | Physical | Cardio stamina, sleep recovery, hydration, clean nutrition | Health Sync (`Steps`, `km`, `HR`, `Sleep`) + Trial | Max HP & Regen |
| `DEX` | Physical | Mobility, stretching, yoga, agility/reflex sports, fine motor | Session timer + Health telemetry + Mobility/Reflex Trial | Evasion & Attack Speed |
| `INT` | Mental | Deep work, reading, learning, logic, problem solving | Living Focus Garden (`Focus` timer + 1-line output), ProofSource plugins, Cognitive Trials | Magic ATK & Mana Gain |
| `WIS` | Mental | Self-control, composure under stress, reflection, sticking to commitments | Strict Focus completion rate, Promise Integrity (`1–3` Must-Do vows), Hold-60s urge surfing, Decision Log | Resist & Anti-Debuff |
| `PROF` | Craft | Deliberate practice across an **unlimited Skill Portfolio** | Practice sessions, shipped artifacts, certificates, Scenario Tests | Crit % & Skill Power |
| `CHA` | Social | Real-world relationship presence & conflict resolution (`Friends` Contact Ledger) | Logged interactions with contacts (private vault), Co-op Focus hosting, Party coordination | Party Aura & Combo |
| `SOUL` | Identity | Self-designed Way of Life, Life Goals, Bucket List & Living Avatar | Progress on personal Way of Life / Life Goals, crossing off Bucket List dreams (with memory entry) | Ultimate Gauge & Signature Aura |

---

## 2. Stat-XP, Progressive Overload & Anti-Spam Caps

### 2.1 Stat-XP Thresholds
One-tap ticks never grant instant unbounded stat jumps. Every action awards **integer `Stat-XP`** (`Stat` advances `+0.1` when the pool hits the current tier threshold):

| Current Stat Band | XP Required per `+0.1` | Design Intent |
|---|---|---|
| `1.0 – 1.9` | `100 XP` | Fast early momentum in Week 1 |
| `2.0 – 2.9` | `125 XP` | Steady daily habit reinforcement |
| `3.0 – 4.9` | `150 XP` | Intermediate effort required |
| `5.0 – 6.0` | `200 XP` | Progressive overload &amp; genius breakout tier (hard cap `6.0`) |

### 2.2 Daily Caps & Overtraining (Diminishing Returns)
- **Soft Cap per stat/day:** `400 XP` at `100%` rate.
- **Fatigued Band (`401 – 600 XP`):** `50%` XP rate (for Physical `STR`/`DEX` second workout in same day, automatically enters Fatigued).
- **Hard Cap per stat/day:** `600 XP` (`0%` Stat-XP beyond cap; extra effort still logs history and grants capped Mana/Shards).
- **Daily Global Cap:** `1,800 Stat-XP` across all 8 axes per day.
- **Micro-action Slot Cap:** Self-checked micro habits (`20–50 XP`) allow max **3 rewarded completions per stat/day**.

---

## 3. Anti-Imbalance Level Formula

To advance to **Level `L`** ($L \ge 2$), the user must satisfy **both** gates:
1. **Total Sum Gate:** $\sum_{i=1}^{8} \text{Stat}_i \ge 18.0 + (L - 2) \times 8.0$
   - `Lv.2 >= 18.0`, `Lv.3 >= 26.0`, `Lv.4 >= 34.0`, `Lv.5 >= 42.0` *(max reachable level with hard cap `6.0` per stat)*
2. **Minimum Floor Gate:** $\min(\text{8 Primary Stats}) \ge L$
   - `Lv.2` requires every stat `>= 2.0`; `Lv.3` requires every stat `>= 3.0`.

---

## 4. Rank Ceiling & Rank-Up Test (Breakthrough)

Daily XP raises a stat up to the next integer ceiling (**`2.0`, `3.0`, `4.0`...**). At an integer ceiling (`rankLocked = true`), daily XP stops raising that stat (excess converts to Mana/Shards) until the user passes that stat's **Rank-Up Test**:

- **Physical (`STR / END / DEX`):** Real benchmark trials (e.g., `END 3.0`: `5km` run or `7d` sleep streak verified via Health Sync/timer; `STR 3.0`: push-up/pull-up/plank PR; `DEX 3.0`: mobility + agility test). Physical tests accept Health telemetry or Timer + optional Party Witness.
- **Mental (`INT`):** Proof of Work (book/course summary, shipped project/article link, or procedural Cognitive/Logic Trial in Game Hub) or verified certificate.
- **Mental (`WIS`):** Clean Trial (`7–14` day vow streak + strict focus completion rate + decision reflection).
- **Craft (`PROF`):** Portfolio artifact / verified certificate / Scenario Test pass.
- **Social (`CHA`):** Real interaction milestone (reconnecting a cooling contact, resolving a `Friction` contact, or hosting Co-op sessions).
- **Identity (`SOUL`):** **Cross off 1 Bucket List item or major Life Goal milestone** and attach a private Memory Entry.

---

## 5. Unlimited `PROF` Skill Portfolio

Users can add **unlimited skills** (`Unity/C#`, `English`, `Guitar`, `Muay Thai`, etc.), each with individual `mastery` (`0.0 – 10.0`), `practiceMinutes`, `artifacts`, `certificates`, and independent `lastPracticedAt` decay.

To stay fair to both **Specialists** (1 deep skill) and **Generalists / Polymaths** (many skills), `PROF` computes from skills sorted descending ($s_1 \ge s_2 \ge \dots \ge s_n$):
- `PROF = clamp(1.0, 6.0, 1.0 + weightedSkillSum)` where:
  - $s_1 \times 0.55 + s_2 \times 0.25 + s_3 \times 0.12 + \min(0.8, \sum_{k=4}^{n} s_k \times 0.03)$ *(calibrated so 1 deep Lv.9 skill still reaches high `PROF`, while Lv.1 spam hits the `0.8` breadth cap)*.
- Shape label: **`Specialist`** ($s_1 - s_2 \ge 2.5$), **`T-Shaped`** ($s_1 \ge 3.0$ and $n \ge 3$), or **`Polymath`** ($n \ge 4$ with balanced spread).

---

## 6. Decay, True Demotion & Busy-Player Safeguards

Stats can go **both up and down** so the character always reflects current life form:

1. **Onboarding Grace (`Lv.1 – Lv.2`):** Decay penalties and True Demotion are **disabled** during `Lv.1–2` while the user builds daily momentum.
2. **Maintenance & Decay (`Lv.3+`):**
   - **Physical (`STR`/`DEX`):** Maintenance window `4 days` without session → Warning on Day 5 → XP/stat decay starts Day 6. `END` checks daily sleep/steps + `4-day` cardio window.
   - **Mental (`INT`/`WIS`) & Craft (`PROF`):** `5–7 days` inactivity triggers decay; abandoning Strict Focus or breaking a Must-Do vow deducts `WIS-XP` immediately.
   - **Social (`CHA`) & Identity (`SOUL`):** `7–14 days` without meaningful contact interactions (`CHA`) or Goal/Bucket progress (`SOUL`) triggers *Cooling / Drifting* decay.
3. **True Demotion (`Lv.3+`):** If any primary stat drops below the current Level's floor (`Stat < currentLevel`), the user **demotes immediately** (`Lv.3 → Lv.2`), while `peakLevel` is preserved.
4. **Comeback Pact (Octalysis CD8 → CD2):** Upon demotion or dipping below a previously passed Rank ceiling, **`1.5x` Muscle Memory Recovery XP** activates for `3 days` (unless dropped more than `1.0` full rank, which requires a Re-qualification Test).
5. **Busy-Player Safeguards (`Lv.3+`):**
   - **Weekly Quota Evaluation:** At `Lv.3+`, maintenance checks weekly totals (`e.g. 3 workouts, 6h Focus, 2 friend touchpoints`) rather than punishing single busy workdays.
   - **Tempo Modes:** `Normal` (all 8 stats), `Sprint` (reduces Physical floor frequency during crunch weeks to favor `INT`/`PROF`), `Recovery` (freezes work/training decay during illness/vacation; requires `END` sleep/rest).
   - **Rest Day (`1–2/week`) & Cheat Day (`1/week`):** Scheduled guilt-free rest/cheat days freeze decay and clear `Fatigued` without hurting `WIS`.

---

## 7. Octalysis Retention Hooks & Chronicle Reports

- **CD7 (Daily Mystery Card):** 1 sealed wildcard envelope per day revealing a light surprise quest (e.g., *"Message a cooling friend"*, *"Walk 10m without headphones"*). Rewards **Mystery Seeds** or **Free Hub Tickets** (never raw Stat-XP inflation).
- **Random Discovery (`15–25%`):** Completed Focus trees and Health syncs can drop rare Garden decorations or Camp relics.
- **Chronicle Reports (`Weekly`, `Monthly`, `Yearly`):** Auto-generated Paper summaries highlighting trees grown, `km` moved, top `PROF` skill, crossed-off `SOUL` dreams, and `Peak Level`.
- **Shareable Paper Card:** Client-rendered SVG/PNG export of the Character or Period Report. **Never reads or exposes Personal Vault (`CHA` / `SOUL`) data.**

---

## 8. Proof-Weighted Scoring, Daily Quest Generator & Hybrid Trials

- **Proof-Weighted XP Formula (`scoring.ts`):**
  - `rawXp = round(BaseXP(tier) * ProofMultiplier * BandMultiplier * StreakFactor * QualityFactor)`
  - Tiers: `micro = 30`, `standard = 90`, `deep = 150`, `milestone = 240`.
  - Proof multipliers: `self_check = 0.65×`, `timer_output = 1.0×`, `quiz_rubric = 1.05×`, `health_sync = 1.15×`, `artifact = 1.2×`, `friend_witness = 1.25×`.
- **Rubric Evaluation & Anti-Spam:** Open reflections require minimum length, lexical variety, and are scored out of `100` across Specificity (`40`), Insight (`30`), and Next Step (`30`) with passing threshold `>= 60` (`>= 75%` for Rank-Up Trials).
- **Daily Execution Score (`0–100`):** Weighted `40%` Must-Do completion + `30%` Weekly Quota progress + `20%` 8-Stat Balance + `10%` Vow integrity (`S >= 90`, `A >= 78`, `B >= 65`, `C >= 50`, `D < 50`).
- **8-Axis Daily Quest Generator (`quest-generator.ts`):** Ranks all 8 axes daily by bottleneck gap from mean, lowest-stat floor, rust/warning state, rank ceiling lock, weekly quota deficits, and Tempo mode (`Normal` / `Sprint` / `Recovery`), producing 3 Must-Do tasks, all 8 category quests, and 1 CD7 Mystery Card.
- **Hybrid Trial Engine (`question-engine.ts`):** Deterministic offline bank across all 8 axes (2 MCQs + 1 Rubric prompt per Rank-Up Trial, plus 8-axis Calibration Quiz) with optional AI provider fallback.

---

## 9. Psychology & Game-Studies Foundations

- **Self-Determination Theory (Deci & Ryan):**
  - *Autonomy*: `Tempo` switching, optional `Cheat Day`, user-selected `ACT` core values, and choice of daily quests/proofs.
  - *Competence*: Stat-band calibrated difficulty, `Rank-Up Breakthrough` trials at integer ceilings, and `Flow` channel pacing (`Csikszentmihalyi`).
  - *Relatedness*: Co-op Focus Presence, Boss Raids, and private `CHA` relationship ledger.
- **Overjustification Effect Guard (`Deci et al.`):**
  - `SOUL` Check-ins grant XP at most once per calendar day (`micro: false`) and reject shallow spam via 3-criteria Rubric feedback so intrinsic reflection is not corrupted into empty XP grinding.
- **Fogg Behavior Model (`B = MAP`):**
  - Low-friction triggers: `<5m` tiny first steps in `BUCKET_STARTER_PACK` and scaled `12–15m` onboarding tasks at low stat bands.
- **WOOP & Implementation Intentions (`Oettingen & Gollwitzer`):**
  - `Life Goals` combine Desired Outcome, Inner Obstacle contrast, and concrete `If [trigger] -> Then [tiny action]` scripts.
- **ACT Values & Schwartz Value Theory (`Hayes / Schwartz`):**
  - `VALUE_CARDS` (`12` domains) + Socratic prompts convert blank-page paralysis into personal principles before writing action steps.
- **Octalysis CD7 + Compassionate Loss Aversion:**
  - Sealed daily Mystery Card (`CD7` curiosity/variable reward) and `Comeback Pact` (`1.5x` recovery after demotion) sustain retention without punishing burnout.
