import { expect, test } from "vitest";
import { mulberry32 } from "./garden-pcg";
import { chooseVisit, GUESTS, isFlight, isOwl, moveFlyer, NEST_TRIPS, newFlyer, planVisit, scare, STORIES, type Around, type Spot } from "./visits";

const place = (spot: Spot) => spot.at === "sky" ? { x: spot.side * spot.wide * 90, y: -200 } : spot.at === "out" ? { x: spot.side * 120, y: -60 }
  : spot.at === "ground" ? { x: spot.x * 50, y: 2 } : spot.at === "nest" ? { x: 32, y: 6 } : { x: 0, y: -110 };
const day: Around = { night: false, nest: null, mayNest: true, still: false };

test("every visit comes from outside, goes back there, never jumps on the way and never goes under the grass", () => {
  for (const story of STORIES) for (let seed = 1; seed <= 12; seed++) {
    for (const legs of planVisit({ guest: "robin", story }, mulberry32(seed)).birds) {
      const bird = newFlyer(legs, place), isOutside = () => bird.at.y === -200 || Math.abs(bird.at.x) === 120;
      expect(isOutside()).toBe(true);
      let { at } = bird, seconds = 0, furthest = 0;
      while (moveFlyer(bird, 1 / 30, 60, place)) {
        furthest = Math.max(furthest, Math.hypot(bird.at.x - at.x, bird.at.y - at.y));
        at = bird.at;
        expect(at.y).toBeLessThanOrEqual(6.01);
        seconds += 1 / 30;
        expect(seconds).toBeLessThan(120);
      }
      expect(isOutside()).toBe(true);
      expect(furthest, story).toBeLessThan(9);
    }
  }
});

test("a bird comes down fast and brakes before it stands", () => {
  const bird = newFlyer(planVisit({ guest: "robin", story: "ground" }, mulberry32(4)).birds[0], place), speeds: number[] = [];
  let { at } = bird;
  while (moveFlyer(bird, 1 / 30, 60, place) && bird.leg < 2) {
    speeds.push(Math.hypot(bird.at.x - at.x, bird.at.y - at.y));
    at = bird.at;
  }
  expect(speeds.at(-2)).toBeLessThan(speeds[2] / 4);
  expect(at.y).toBeCloseTo(2, 0);
});

test("a nest takes several trips, and only then does the bird rest", () => {
  const [legs] = planVisit({ guest: "bulbul", story: "nest" }, mulberry32(3)).birds;
  expect(legs.filter((leg) => isFlight(leg) && leg.twig)).toHaveLength(NEST_TRIPS);
  expect(legs.findLastIndex((leg) => !isFlight(leg) && leg.does === "build")).toBeLessThan(legs.findIndex((leg) => !isFlight(leg) && leg.does === "rest"));
});

test("each visit differs from the one before, and fits the hour and the tree", () => {
  const rng = mulberry32(9), stories = new Set<string>(), guests = new Set<string>();
  let last: ReturnType<typeof chooseVisit> | null = null;
  for (let i = 0; i < 300; i++) {
    const around = { ...day, nest: i % 3 ? "robin" as const : null, night: i >= 200 };
    const next = chooseVisit(around, last, rng);
    expect(next.story).not.toBe(last?.story);
    if (next.story !== "home") expect(next.guest).not.toBe(last?.guest);
    expect(isOwl(next.guest)).toBe(around.night);
    if (next.story === "home") expect(next.guest).toBe("robin");
    stories.add(next.story);
    guests.add(next.guest);
    last = next;
  }
  expect([stories.size, guests.size]).toEqual([STORIES.length, GUESTS.length]);
});

test("a bird that is scared leaves at once and from where it is", () => {
  const bird = newFlyer(planVisit({ guest: "owl", story: "sit" }, mulberry32(5)).birds[0], place);
  for (let i = 0; i < 150; i++) moveFlyer(bird, 1 / 30, 60, place);
  const before = bird.at;
  scare(bird, mulberry32(1));
  moveFlyer(bird, 1 / 30, 60, place);
  expect(Math.hypot(bird.at.x - before.x, bird.at.y - before.y)).toBeLessThan(6);
  let seconds = 0;
  while (moveFlyer(bird, 1 / 30, 60, place)) seconds += 1 / 30;
  expect(seconds).toBeLessThan(3);
});
