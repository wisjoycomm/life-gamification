# Core engine parity vectors

`core-engine-vectors.json` is the shared input and expected output for the TypeScript and Go engines. Run every row independently. Never generate expected values from either engine.

## Replay

1. Load `initialProfile` and `weeklyPlan` as supplied. Start with empty daily counters and no prior events. Use UTC and the fixture timestamps, never the wall clock.
2. Replay `intents` in array order, even when timestamps tie. Resolve `questId` against this trusted test catalog: `test-25`, `test-100`, `test-125`, `test-200`, `test-399`, and `test-400` award the indicated base XP on the specified axis. Only `test-25` is a micro quest. These are repeatable test quests, not an API convention for parsing rewards from user input. `test-pass` is a server-verified passing STR trial.
3. Optional `context` supplies server-side test data, never client metadata. `postPracticeMasteries` is the resulting portfolio after the practice session (first entry is `test-skill-1`); recompute PROF from it. `evaluateAt` requests one maintenance evaluation at that instant after replay. Without it, do not run a background maintenance tick.
4. Derive combat stats from the final eight axes. Compare every field in `expected` exactly, by name, not object key order. `stats` projects `value`, `xp`, `rankCeiling`, and `rankLocked` on **all eight** entries. `comebackActive` is false for a missing pact. Timestamps, revision, shards and other omitted fields are not assertions.

## Numeric conventions

The XP tiers, promotion gates, rank locks, portfolio weights, maintenance windows and comeback rules come from `.docs/game-design.md` sections 2-6. Domain field names follow `.docs/data-contracts.md` sections 1 and 3. The following choices pin down arithmetic and coefficients those documents leave open:

- Use integer tenths for stat math. Per axis, split **raw** XP at 400 and 600, floor the half-rate slice once per intent, then limit **credited** XP across axes to 1,800. For the daily-bands case the four credits are 399, 50, 50 and 0. Test quests have no separate currency reward on daily overflow.
- Reaching a rank ceiling locks it immediately. For the tested rank conversion, 100 otherwise creditable XP at a locked ceiling yields 1 Mana. A passing trial raises the ceiling by one; it does not raise the stat value.
- One due physical decay tick on an empty XP pool removes one tenth. The evaluated STR was inactive for six full days and its weekly quota was not met. A floor breach demotes immediately and starts the comeback pact without lowering peak level. Level 2 is exempt. An overdue axis with banked XP loses its whole pool first and keeps its value.
- Decay windows: Physical 6 days (7 in Sprint), Mental and Craft 7, Social and Identity 14. A met weekly quota protects its axes; Recovery pauses Physical and Mental/Craft except END. No comeback pact when any axis is more than 1.0 below its rank floor.
- Sort masteries descending, apply the breadth cap before adding the first three weights, then round the final PROF value to the nearest tenth (ties up). For example a single 9 gives 5.95, rounded to 6.0. The portfolio cases start with the relevant ceilings already cleared.
- Combat baseline: `hp = 10 * END`; `physAtk = STR`, `magicAtk = INT`, `critPct = PROF`, `evasionPct = DEX`, `resist = WIS`, `auraPct = CHA`. Percent fields are percentage points. SOUL's ultimate gauge is not a field in the combat contract.

## Fixture smoke check

Run from the repository root. This checks file shape, not engine behavior:

```sh
node -e "const a=require('node:assert/strict'),v=require('./spec/core-engine-vectors.json'); a.ok(v.length); a.equal(new Set(v.map(x=>x.id)).size,v.length); for(const x of v){a.deepEqual(Object.keys(x.expected.stats).sort(),'CHA DEX END INT PROF SOUL STR WIS'.split(' ')); a.equal(Object.keys(x.expected.combatStats).length,7); a.ok(Array.isArray(x.intents))}"
```
