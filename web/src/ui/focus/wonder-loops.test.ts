import { expect, test } from "vitest";
import {
  evalAdornmentLifecycle,
  evalBirdNestCycle,
  evalFairyHouseCycle,
  evalFairyLanternCycle,
  evalGlowMushroomsCycle,
  evalLeafTurnover,
  evalOwlHollowCycle,
  evalShakeDropChance,
  evalWindChimeCycle,
  FALLING_BODY_PHYSICS,
  stepFallingBody,
  type FallingBody,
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

test("post-100% adornment lifecycle cycles through bud -> ripe -> drop -> decay -> rest", () => {
  const stages = new Set<string>();
  let sawBounce = false;
  let sawDecayFade = false;
  let fruitDropSteps = 0;
  let flowerDropSteps = 0;

  for (let sec = 0; sec <= WONDER_LOOP_SECONDS.adornment; sec += 0.25) {
    const fruitSt = evalAdornmentLifecycle(sec, 3, 4242, "fruit");
    const flowerSt = evalAdornmentLifecycle(sec, 3, 4242, "flower");
    stages.add(fruitSt.stage);
    if (fruitSt.stage === "drop") {
      fruitDropSteps += 1;
      if (fruitSt.bounceY > 0.2) sawBounce = true;
    }
    if (flowerSt.stage === "drop") flowerDropSteps += 1;
    if (fruitSt.stage === "decay" && fruitSt.decayMix > 0.5 && fruitSt.alpha < 0.8) sawDecayFade = true;
  }

  expect([...stages].sort()).toEqual(["bud", "decay", "drop", "rest", "ripe"]);
  expect(sawBounce).toBe(true);
  expect(sawDecayFade).toBe(true);
  expect(fruitDropSteps).toBeLessThan(flowerDropSteps);
});

test("falling bodies fall faster and bounce when heavier (fruit > flower > leaf)", () => {
  expect(FALLING_BODY_PHYSICS.fruit.mass).toBeGreaterThan(FALLING_BODY_PHYSICS.flower.mass);
  expect(FALLING_BODY_PHYSICS.flower.mass).toBeGreaterThan(FALLING_BODY_PHYSICS.leaf.mass);

  const makeBody = (kind: FallingBody["kind"]): FallingBody => ({
    kind,
    x: 0,
    y: -60,
    vx: 0,
    vy: 0,
    rot: 0,
    vrot: 1.5,
    groundY: 4,
    size: 4,
    primary: 0xff0000,
    secondary: 0xffaaaa,
    center: 0xffffff,
    phase: 0.7,
    age: 0,
    settled: false,
    bounces: 0,
    decay: 0,
  });

  const timeToGround = (kind: FallingBody["kind"]) => {
    const body = makeBody(kind);
    let maxBounces = 0;
    let firstTouchSec = Infinity;
    for (let i = 1; i <= 200; i += 1) {
      stepFallingBody(body, 0.05, 0.4, 1);
      if (body.bounces > maxBounces) maxBounces = body.bounces;
      if ((body.bounces > 0 || body.settled) && firstTouchSec === Infinity) {
        firstTouchSec = i * 0.05;
      }
      if (body.settled) return { firstTouchSec, maxBounces, finalDecay: body.decay };
    }
    return { firstTouchSec, maxBounces, finalDecay: body.decay };
  };

  const fruitRes = timeToGround("fruit");
  const flowerRes = timeToGround("flower");
  const leafRes = timeToGround("leaf");

  expect(fruitRes.firstTouchSec).toBeLessThan(flowerRes.firstTouchSec);
  expect(flowerRes.firstTouchSec).toBeLessThan(leafRes.firstTouchSec);
  expect(fruitRes.maxBounces).toBeGreaterThanOrEqual(1);

  const settledFruit = makeBody("fruit");
  settledFruit.settled = true;
  settledFruit.y = settledFruit.groundY;
  let alive = true;
  for (let i = 0; i < 200; i += 1) {
    alive = stepFallingBody(settledFruit, 0.05, 0, 1);
    if (!alive) break;
  }
  expect(alive).toBe(false);
  expect(settledFruit.decay).toBe(1);
});

test("shake drop probability decreases with distance and rises with shakeStress", () => {
  for (const kind of ["leaf", "flower", "fruit"] as const) {
    const near = evalShakeDropChance(0, 0.5, kind);
    const mid = evalShakeDropChance(35, 0.5, kind);
    const far = evalShakeDropChance(80, 0.5, kind);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);

    const harder = evalShakeDropChance(20, 1.4, kind);
    const softer = evalShakeDropChance(20, 0.4, kind);
    expect(harder).toBeGreaterThan(softer);
  }
});

test("post-100% leaf turnover cycles through lush -> autumn -> shed -> sprout smoothly", () => {
  const stages = new Set<string>();
  let sawAmber = false;
  let sawSprout = false;

  for (let sec = 0; sec <= WONDER_LOOP_SECONDS.leaf_turnover; sec += 1) {
    const st = evalLeafTurnover(sec, 5, 4242);
    stages.add(st.stage);
    if (st.autumnMix > 0.6) sawAmber = true;
    if (st.sproutMix > 0.5 && st.scale < 0.8) sawSprout = true;
  }

  expect([...stages].sort()).toEqual(["autumn", "lush", "shed", "sprout"]);
  expect(sawAmber).toBe(true);
  expect(sawSprout).toBe(true);
});
