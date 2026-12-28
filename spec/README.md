# Core engine parity vectors

Three files hold the TypeScript and Go engines to the same rules: `core-engine-vectors.json` (what XP does to a character), `intent-vectors.json` (what one intent is worth, [below](#intent-rewards)) and `day-vectors.json` (what idle days cost, [below](#idle-days)).

`core-engine-vectors.json` is the shared input and expected output for the TypeScript and Go engines. Run every row independently. Never generate expected values from either engine.

## Replay

1. Load `initialProfile` and `weeklyPlan` as supplied. Start with empty daily counters and no prior events. Use UTC and the fixture timestamps, never the wall clock.
2. Replay `intents` in array order, even when timestamps tie. Resolve `questId` against this trusted test catalog: `test-25`, `test-100`, `test-125`, `test-200`, `test-399`, and `test-400` award the indicated base XP on the specified axis. Only `test-25` is a micro quest. These are repeatable test quests, not an API convention for parsing rewards from user input. `test-pass` is a server-verified passing STR trial.
3. Optional `context` supplies server-side test data, never client metadata. `postPracticeMasteries` is the resulting portfolio after the practice session (first entry is `test-skill-1`); recompute PROF from it. `evaluateAt` requests one maintenance evaluation at that instant after replay. Without it, do not run a background maintenance tick.
4. Derive combat stats from the final eight axes. Compare every field in `expected` exactly, by name, not object key order. `stats` projects `value`, `xp`, `rankCeiling`, and `rankLocked` on **all eight** entries. `comebackActive` is false for a missing pact. Timestamps, revision, shards and other omitted fields are not assertions.

## Numeric conventions

The XP tiers, promotion gates, rank locks, portfolio weights, maintenance windows and comeback rules come from `.docs/game-design.md` sections 2-6. Domain field names follow `.docs/data-contracts.md` sections 1 and 3. The following choices pin down arithmetic and coefficients those documents leave open:

- Use integer tenths for stat math. Per axis, split **raw** XP at 400 and 600, floor the half-rate slice once per intent, then limit **credited** XP across axes to 1,800. For the daily-bands case the four credits are 399, 50, 50 and 0. Test quests have no separate currency reward on daily overflow.
- Reaching a rank ceiling raises it by one at once, up to 6.0. Only 6.0 locks, and there 100 otherwise creditable XP yields 1 Mana. A stat that an older version locked opens with its next award. A passing trial still raises the ceiling of a locked stat by one; it does not raise the stat value.
- One due physical decay tick on an empty XP pool removes one tenth. The evaluated STR was inactive for six full days and its weekly quota was not met. A floor breach demotes immediately and starts the comeback pact without lowering peak level. Level 2 is exempt. An overdue axis with banked XP loses its whole pool first and keeps its value.
- Decay windows: Physical 6 days (7 in Sprint), Mental and Craft 7, Social and Identity 14. A met weekly quota protects its axes; Recovery pauses Physical and Mental/Craft except END. No comeback pact when any axis is more than 1.0 below its rank floor.
- Sort masteries descending, apply the breadth cap before adding the first three weights, then round the final PROF value to the nearest tenth (ties up). For example a single 9 gives 5.95, rounded to 6.0. The portfolio cases start with the relevant ceilings already cleared.
- Combat baseline: `hp = 10 * END`; `physAtk = STR`, `magicAtk = INT`, `critPct = PROF`, `evasionPct = DEX`, `resist = WIS`, `auraPct = CHA`. Percent fields are percentage points. SOUL's ultimate gauge is not a field in the combat contract.

## Intent rewards

Each row of `intent-vectors.json` tests `toAction` (`web/src/core-engine/intents.ts`) and `Resolve` (`server/internal/engine/rewards.go`). As above, never generate expected values from either engine.

1. Build a profile whose eight stats all have `value`, a rank ceiling one above its whole part, and `rankLocked` set to `locked` (false when missing).
2. Fill in any `clientEventId`, and `2026-12-24T12:00:00Z` as `occurredAt`. That is the day in the quest IDs, and a Mystery Card gives its item only on its own day.
3. Compare with `expected`: `{ statKey, xp, micro }` for a reward (before the daily caps), `{ statKey, passed }` for a passed trial, `{ rejected }` for an intent that earns nothing. A reward can also have `minutes` (deep work for the Focus quota) and `item` (what a Mystery Card holds).

`xp = base * proof * band * (0.6 + 0.4 * score / 100)`, rounded to a whole number, halves up. Compute it in whole numbers, because floating point rounds some halves down.

- Base: micro 30, standard 90, deep 150, milestone 240.
- Proof: `self_check` 0.65, `timer_output` 1.00, `quiz_rubric` 1.05, `health_sync` 1.15, `artifact` 1.20, `friend_witness` 1.25.
- Band, by the stat before the intent: 1.00 below 2.0, 1.05 below 3.0, 1.10 below 5.0, then 1.15.
- Score: 100 when the quest asks for no answer or is ticked by hand (`self_check`).

Every quest code and every Mystery Card index needs a row with a reward. Both test suites fail when one is missing.

## Idle days

Each case of `day-vectors.json` tests `settle` (`web/src/core-engine/index.ts`) and `Settle` (`server/internal/engine/engine.go`), together with the intents that give no XP. As above, never generate expected values from either engine.

1. Build a profile from the `start` of the file, where `each` describes all eight stats. The case can change it with a `start` of its own: other fields, `each`, single `stats`, and `days` (day counters by UTC day). The peak level is the level.
2. Replay `intents` in array order. Close the days that ended before each one first. An intent with `refused` must be turned down for that reason and change nothing.
3. Close the days that ended before `until`, if the case has one.
4. Compare with `expected`. What it does not name is as at the start, `comebackPact` is null and `restDays` (the days marked as Rest Days) is empty.

## Fixture smoke check

Run from the repository root. This checks file shape, not engine behavior:

```sh
node -e "const a=require('node:assert/strict'),v=require('./spec/core-engine-vectors.json'); a.ok(v.length); a.equal(new Set(v.map(x=>x.id)).size,v.length); for(const x of v){a.deepEqual(Object.keys(x.expected.stats).sort(),'CHA DEX END INT PROF SOUL STR WIS'.split(' ')); a.equal(Object.keys(x.expected.combatStats).length,8); a.ok(Array.isArray(x.intents))}"
```
