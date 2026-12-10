import { expect, test } from "vitest";
import {
  evalBirdNestCycle,
  evalFairyHouseCycle,
  evalFairyLanternCycle,
  evalGlowMushroomsCycle,
  evalOwlHollowCycle,
  evalWindChimeCycle,
  WONDER_LOOP_SECONDS,
} from "./wonder-loops";

test("bird_nest progresses through incubate -> hatch -> feed -> fledge -> empty -> return and loops cleanly", () => {
  const period = WONDER_LOOP_SECONDS.bird_nest;
  const seenStages = new Set<string>();
  let sawFlyingChicks = false;
  let sawEmptyNest = false;
  let sawFreshEggsAtEnd = false;

  for (let sec = 0; sec <= period; sec += 1) {
    const st = evalBirdNestCycle(sec, 0);
    seenStages.add(st.stage);
    if (st.chicks.some((c) => c.visible && !c.inNest)) sawFlyingChicks = true;
    if (st.stage === "empty" && st.mother.alpha === 0 && !st.eggs[0].visible) sawEmptyNest = true;
    if (st.stage === "return" && st.eggs[0].visible) sawFreshEggsAtEnd = true;
  }

  expect([...seenStages].sort()).toEqual(["empty", "feed", "fledge", "hatch", "incubate", "return"]);
  expect(sawFlyingChicks).toBe(true);
  expect(sawEmptyNest).toBe(true);
  expect(sawFreshEggsAtEnd).toBe(true);

  const start = evalBirdNestCycle(0, 0);
  const looped = evalBirdNestCycle(period, 0);
  expect(looped.stage).toBe(start.stage);
  expect(looped.phase).toBeCloseTo(start.phase, 5);
});

test("fairy_house opens door, launches dancing fairy with trail, and shuts cleanly", () => {
  const period = WONDER_LOOP_SECONDS.fairy_house;
  let maxDoorOpen = 0;
  let sawClosedDoor = false;
  let sawDancingFairy = false;

  for (let sec = 0; sec <= period; sec += 1) {
    const st = evalFairyHouseCycle(sec, 0);
    maxDoorOpen = Math.max(maxDoorOpen, st.doorOpen);
    if (st.doorOpen === 0) sawClosedDoor = true;
    if (st.fairy.visible && st.fairy.trail.length === 3 && Math.hypot(st.fairy.dx, st.fairy.dy) > 8) {
      sawDancingFairy = true;
    }
  }

  expect(maxDoorOpen).toBeCloseTo(1, 5);
  expect(sawClosedDoor).toBe(true);
  expect(sawDancingFairy).toBe(true);
});

test("owl_hollow blinks, emits hoot rings, swoops out around tree, and returns", () => {
  const period = WONDER_LOOP_SECONDS.owl_hollow;
  const stages = new Set<string>();
  let sawBlink = false;
  let sawHoot = false;
  let sawFlight = false;
  let sawInHollow = false;

  for (let sec = 0; sec <= period; sec += 0.5) {
    const st = evalOwlHollowCycle(sec, 0);
    stages.add(st.stage);
    if (st.eyeOpen < 0.4) sawBlink = true;
    if (st.hootRing > 0.2) sawHoot = true;
    if (!st.inHollow && st.flyingOwl.visible && st.flyingOwl.alpha > 0.2) sawFlight = true;
    if (st.inHollow) sawInHollow = true;
  }

  expect([...stages].sort()).toEqual(["glide", "hoot", "peek", "settle"]);
  expect(sawBlink).toBe(true);
  expect(sawHoot).toBe(true);
  expect(sawFlight).toBe(true);
  expect(sawInHollow).toBe(true);
});

test("glow_mushrooms, wind_chime, and fairy_lanterns produce bounded continuous animations", () => {
  for (let sec = 0; sec <= 60; sec += 2) {
    const mush = evalGlowMushroomsCycle(sec, 1);
    expect(mush.glowPulse).toBeGreaterThanOrEqual(0.6);
    expect(mush.glowPulse).toBeLessThanOrEqual(1);
    expect(mush.spores).toHaveLength(6);

    const chime = evalWindChimeCycle(sec, 0.04, 0.2, 1);
    expect(Number.isFinite(chime.bellAngle)).toBe(true);
    expect(Number.isFinite(chime.slipAngle)).toBe(true);
    expect(chime.ringPulse).toBeGreaterThanOrEqual(0);
    expect(chime.ringPulse).toBeLessThanOrEqual(1);

    const lantern = evalFairyLanternCycle(sec, 0.04, 0.1, 1);
    expect(Number.isFinite(lantern.swingAngle)).toBe(true);
    expect(lantern.flameFlicker).toBeGreaterThan(0);
    expect(Number.isFinite(lantern.orb.dx)).toBe(true);
  }
});
