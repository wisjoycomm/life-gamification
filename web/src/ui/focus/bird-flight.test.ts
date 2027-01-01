import { expect, test } from "vitest";
import { flightPose, planFlight, planFlightOf } from "./bird-flight";
import { mulberry32 } from "./garden-pcg";
import { isFlight, isOwl, moveFlyer, newFlyer, planVisit, scare, STORIES, type Spot } from "./visits";
import { evalBirdNestCycle, evalOwlHollowCycle, WONDER_LOOP_SECONDS } from "./wonder-loops";

const half = 95, top = 190, FRAME = 1 / 60;
const place = (spot: Spot) => spot.at === "sky" ? { x: spot.side * half * spot.wide, y: -top - 24 } : spot.at === "out" ? { x: spot.side * (half + 26), y: -top * (0.2 + spot.high * 0.65) }
  : spot.at === "air" ? { x: 0, y: -top * (0.24 + spot.high * 0.65) } : spot.at === "ground" ? { x: (spot.x < 0 ? -1 : 1) * (30 + Math.abs(spot.x) * 34), y: 9 + Math.abs(spot.x) * 5 } : { x: 32, y: 11 };

test("no visitor ever jumps, changes its speed at once, flies backwards or goes under the grass", () => {
  for (const story of STORIES) for (const guest of ["robin", "owl"] as const) {
    const cruise = isOwl(guest) ? 50 : 70, worst = { speed: 0, change: 0, backwards: 0, low: -Infinity };
    for (let seed = 1; seed <= 12; seed++) {
      const rng = mulberry32(seed * 77);
      for (const legs of planVisit({ guest, story }, rng).birds) {
        const bird = newFlyer(legs, place);
        let { at, flight, leg } = bird, before: { x: number; y: number } | null = null, frames = 0;
        while (moveFlyer(bird, FRAME, cruise, place)) {
          // Something scares some of them, wherever they are.
          if (seed % 3 === 0 && ++frames === 60 * seed) scare(bird, rng);
          const way = { x: (bird.at.x - at.x) / FRAME, y: (bird.at.y - at.y) / FRAME };
          worst.speed = Math.max(worst.speed, Math.hypot(way.x, way.y));
          worst.low = Math.max(worst.low, bird.at.y);
          if (bird.flight) {
            if (Math.abs(way.x) > 2 && Math.sign(way.x) !== bird.facing) worst.backwards++;
            if (before && flight === bird.flight && leg === bird.leg) worst.change = Math.max(worst.change, Math.hypot(way.x - before.x, way.y - before.y));
          }
          // The first frame of a flight is partly the step before it.
          before = flight === bird.flight && leg === bird.leg ? way : null;
          ({ at, flight, leg } = bird);
        }
      }
    }
    expect(worst.speed, story).toBeLessThan(cruise * 2);
    expect(worst.change, story).toBeLessThan(12);
    expect(worst.backwards, story).toBe(0);
    expect(worst.low, story).toBeLessThan(18);
  }
});

test("a bird that stands has turned round before it leaves", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const bird = newFlyer(planVisit({ guest: "robin", story: "nest" }, mulberry32(seed)).birds[0], place);
    let { facing } = bird;
    while (moveFlyer(bird, FRAME, 70, place)) {
      if (bird.flight?.leaves && bird.t < FRAME * 1.5) expect(bird.facing).toBe(facing);
      if (!isFlight(bird.legs[bird.leg])) facing = bird.facing;
    }
  }
});

test("a flight begins and ends in the pose of a bird that stands, and nothing about it jumps in between", () => {
  const way = { leaves: true, lands: true };
  for (const owl of [false, true]) for (const flight of [planFlight([{ x: 0, y: 0 }, { x: 90, y: -50 }, { x: 180, y: 0 }], { ...way, cruise: 60 }), planFlightOf(5, [{ x: 5, y: 0 }, { x: 40, y: -30 }, { x: -30, y: -25 }, { x: 5, y: 0 }], way)]) {
    const pose = (t: number) => flightPose(flight, t, { rate: 3.3, seed: 2, owl });
    for (const t of [0, flight.seconds]) {
      expect(pose(t).raised).toBeCloseTo(1);
      expect(pose(t).brake).toBeCloseTo(1);
      expect(pose(t).pitch).toBeCloseTo(owl ? -0.86 : -0.56);
    }
    let last = pose(0);
    for (let t = FRAME; t <= flight.seconds; t += FRAME) {
      const now = pose(t);
      expect(Math.abs(now.pitch - last.pitch)).toBeLessThan(0.08);
      expect(now.beat - last.beat).toBeGreaterThan(0);
      expect(now.beat - last.beat).toBeLessThan(0.08);
      for (const key of ["glide", "brake", "raised"] as const) expect(Math.abs(now[key] - last[key]), key).toBeLessThan(0.2);
      last = now;
    }
  }
  expect(planFlightOf(5, [{ x: 5, y: 0 }, { x: 40, y: -30 }, { x: 5, y: 0 }], way).seconds).toBeCloseTo(5, 1);
});

test("a fright in the air turns a bird away without a corner, and it is gone soon", () => {
  for (let frame = 30; frame < 260; frame += 7) {
    const bird = newFlyer(planVisit({ guest: "owl", story: "hunt" }, mulberry32(frame)).birds[0], place);
    for (let i = 0; i < frame; i++) moveFlyer(bird, FRAME, 50, place);
    let { at } = bird, seconds = 0;
    moveFlyer(bird, FRAME, 50, place);
    let way = { x: bird.at.x - at.x, y: bird.at.y - at.y };
    scare(bird, mulberry32(frame));
    ({ at } = bird);
    while (moveFlyer(bird, FRAME, 50, place)) {
      const next = { x: bird.at.x - at.x, y: bird.at.y - at.y };
      expect(Math.hypot(next.x - way.x, next.y - way.y) / FRAME).toBeLessThan(14);
      ({ at } = bird);
      way = next;
      seconds += FRAME;
    }
    expect(seconds).toBeLessThan(6);
  }
});

test("the birds that live on a tree go round without a jump and never backwards", () => {
  type Seen = { dx: number; dy: number; flight: { width: number } | null; shown: boolean };
  const check = (period: number, birds: (t: number) => Seen[]) => {
    let last = birds(0);
    for (let t = FRAME; t <= period + 2; t += FRAME) {
      const now = birds(t);
      now.forEach((bird, i) => {
        const old = last[i], vx = (bird.dx - old.dx) / FRAME;
        if (!bird.shown || !old.shown) return;
        expect(Math.hypot(bird.dx - old.dx, bird.dy - old.dy), `${i} at ${t}`).toBeLessThan(1.5);
        if (bird.flight && old.flight && Math.abs(vx) > 6) expect(Math.sign(vx), `${i} at ${t}`).toBe(Math.sign(bird.flight.width));
      });
      last = now;
    }
  };
  check(WONDER_LOOP_SECONDS.bird_nest, (t) => { const { mother, chicks } = evalBirdNestCycle(t); return [{ ...mother, shown: mother.alpha > 0.02 }, ...chicks.map((chick) => ({ ...chick, shown: chick.visible && chick.alpha > 0.02 }))]; });
  check(WONDER_LOOP_SECONDS.owl_hollow, (t) => { const { flyingOwl } = evalOwlHollowCycle(t); return [{ ...flyingOwl, shown: flyingOwl.visible && flyingOwl.alpha > 0.02 }]; });
});
