/** Who visits the garden and what they do there. Nothing here draws, see garden-visitors.ts. */

/** Song birds come by day and owls in the night. */
export const GUESTS = [
  { id: "sparrow", night: false }, { id: "bulbul", night: false }, { id: "magpie", night: false },
  { id: "kingfisher", night: false }, { id: "robin", night: false }, { id: "owl", night: true }, { id: "barnOwl", night: true },
] as const;
export type Guest = (typeof GUESTS)[number]["id"];
export const isOwl = (guest: Guest) => guest === "owl" || guest === "barnOwl";

/**
 * `nest`: brings twigs until the nest is ready, rests in it and leaves. `home`: comes back to that nest.
 * `sit`: from one place in the crown to another. `ground`: looks for food in the grass. `hunt`: an owl that goes down for something.
 * `pair`: two of a kind. `pass`: flies by.
 */
export const STORIES = ["nest", "home", "sit", "ground", "hunt", "pair", "pass"] as const;
export type Story = (typeof STORIES)[number];

/** `pick` and `x` run from 0 to 1 and from -1 to 1. The side is where the bird comes from or goes to. */
export type Spot = { at: "out"; side: -1 | 1; high: number } | { at: "crown"; pick: number } | { at: "ground"; x: number } | { at: "nest" } | { at: "air"; high: number };
export type Act = "look" | "sing" | "peck" | "build" | "rest";
export type Leg = { to: Spot; twig?: boolean } | { stay: number; does: Act };
export type Plan = { guest: Guest; story: Story; birds: Leg[][] };
export type Point = { x: number; y: number };
export type Flyer = {
  legs: Leg[]; leg: number; t: number; seconds: number; from: Point; at: Point; angle: number; facing: -1 | 1; scared: boolean;
};

/** How many times a bird brings twigs for one nest. */
export const NEST_TRIPS = 4;

type Rng = () => number;
const pickOf = <T,>(list: readonly T[], rng: Rng) => list[Math.floor(rng() * list.length)];

export type Around = { night: boolean; /** The crown is big enough to sit in. */ crown: boolean; /** Whose nest is ready. */ nest: Guest | null; mayNest: boolean; still: boolean };

/** The next visit: never the same bird or the same story twice in a row. */
export function chooseVisit(around: Around, last: Pick<Plan, "guest" | "story"> | null, rng: Rng): Pick<Plan, "guest" | "story"> {
  const { night, crown, nest, mayNest } = around;
  if (around.still) return { guest: pickOf(GUESTS.filter((g) => g.night === night && g.id !== last?.guest), rng).id, story: crown ? "sit" : "ground" };
  const stories: Story[] = night
    ? [...(crown ? ["sit", "hunt"] as const : ["ground"] as const), "pass"]
    : [...(crown ? ["sit", "pair"] as const : []), "ground", "pass", ...(crown && nest ? ["home"] as const : [])];
  // A nest is the best thing to watch, so the first one comes soon.
  if (!night && crown && !nest && mayNest && last?.story !== "nest" && rng() < 0.55) return { guest: pickOf(GUESTS.filter((g) => !g.night && g.id !== last?.guest), rng).id, story: "nest" };
  const story = pickOf(stories.filter((s) => s !== last?.story), rng);
  if (story === "home" && nest) return { guest: nest, story };
  return { guest: pickOf(GUESTS.filter((g) => g.night === night && g.id !== last?.guest), rng).id, story };
}

/** The whole visit, step by step, from the edge of the picture back to an edge of it. */
export function planVisit({ guest, story }: Pick<Plan, "guest" | "story">, rng: Rng, still = false): Plan {
  const side = () => (rng() < 0.5 ? -1 : 1) as -1 | 1, between = (a: number, b: number) => a + (b - a) * rng();
  const from = side(), out = (s: -1 | 1): Leg => ({ to: { at: "out", side: s, high: between(0.35, 0.9) } });
  const crown = (pick = rng()): Leg => ({ to: { at: "crown", pick } }), ground = (x = between(-1, 1)): Leg => ({ to: { at: "ground", x } });
  const stay = (does: Act, a: number, b: number): Leg => ({ stay: between(a, b), does });
  const start: Leg = out(from), away = (): Leg => out(side());
  // Whoever wants less motion gets a guest that only comes, sits and goes.
  if (still) return { guest, story, birds: [[start, story === "ground" ? ground() : crown(), stay("look", 14, 22), away()]] };
  const visits: Record<Story, () => Leg[][]> = {
    nest: () => [[
      start, { to: { at: "nest" } }, stay("look", 1.6, 2.6),
      ...Array.from({ length: NEST_TRIPS }, () => {
        const way = side();
        return [out(way), stay("look", 0.8, 2.2), { to: { at: "nest" }, twig: true }, stay("build", 2.4, 3.4)] satisfies Leg[];
      }).flat(),
      stay("rest", 8, 13), stay("sing", 2, 3), away(),
    ]],
    home: () => [[start, { to: { at: "nest" } }, stay("look", 1.4, 2.4), stay("rest", 10, 18), away()]],
    sit: () => {
      const one = rng() * 0.45, two = 0.55 + rng() * 0.45, calm = isOwl(guest) ? 2 : 1;
      return [[start, crown(one), stay("look", 3 * calm, 6 * calm), stay("sing", 2, 3.4), crown(two), stay("look", 3 * calm, 6 * calm), away()]];
    },
    ground: () => {
      const x = between(-1, 1), hop = x > 0 ? -0.3 : 0.3;
      return [[start, ground(x), stay("peck", 2, 3.4), ground(x + hop), stay("look", 1, 2), stay("peck", 1.6, 3), ground(x + hop * 2), stay("peck", 1.4, 2.4), away()]];
    },
    hunt: () => [[start, crown(rng() * 0.4), stay("look", 6, 10), ground(), stay("peck", 1, 1.8), crown(0.6 + rng() * 0.4), stay("look", 6, 9), away()]],
    pair: () => {
      const pick = 0.1 + rng() * 0.6, go = side(), last = out(go), wait = between(5, 8);
      return [
        [start, crown(pick), stay("look", 2.5, 2.5), stay("sing", 2.4, 2.4), { stay: wait, does: "look" }, last],
        [start, { stay: 1.3, does: "look" }, crown(pick + 0.2), stay("look", 3, 3), stay("sing", 2.4, 2.4), { stay: wait - 0.9, does: "look" }, last],
      ];
    },
    pass: () => {
      const flock = isOwl(guest) ? 1 : 1 + Math.floor(rng() * 2), high = between(0.02, 0.42);
      return Array.from({ length: flock }, (_, i): Leg[] => [
        start, ...(i ? [{ stay: 0.7, does: "look" } satisfies Leg] : []), { to: { at: "air", high: high + i * 0.12 } }, { to: { at: "out", side: -from as -1 | 1, high: high + i * 0.12 } },
      ]);
    },
  };
  return { guest, story, birds: visits[story]() };
}

export const isFlight = (leg: Leg): leg is Extract<Leg, { to: Spot }> => "to" in leg;
const isLanding = (spot: Spot) => spot.at !== "out" && spot.at !== "air";

/** The first step puts the bird outside the picture, without a flight. */
export function newFlyer(legs: Leg[], place: (spot: Spot) => Point): Flyer {
  const first = legs[0], at = isFlight(first) ? place(first.to) : { x: 0, y: 0 };
  return { legs, leg: 0, t: 0, seconds: 0, from: at, at, angle: 0, facing: 1, scared: false };
}

/** Where the way bends: a bird drops a little when it leaves, and comes up to its place from below. */
export function wayPoint(from: Point, to: Point, t: number, leaves: boolean, lands: boolean): Point {
  const dx = to.x - from.x, far = Math.min(1, Math.hypot(dx, to.y - from.y) / 70);
  const a = { x: from.x + dx * 0.3, y: from.y + (to.y - from.y) * 0.3 + (leaves ? 9 * far : 0) };
  const b = { x: from.x + dx * 0.78, y: to.y + (from.y - to.y) * 0.12 + (lands ? 13 * far : 0) };
  const u = 1 - t, mix = (p0: number, p1: number, p2: number, p3: number) => u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3;
  return { x: mix(from.x, a.x, b.x, to.x), y: mix(from.y, a.y, b.y, to.y) };
}

/** Moves a bird by `dt` seconds. `speed` is in units of the picture for each second. False: it is gone for good. */
export function moveFlyer(bird: Flyer, dt: number, speed: number, place: (spot: Spot) => Point): boolean {
  bird.t += dt;
  while (bird.t >= bird.seconds) {
    const done = bird.legs[bird.leg];
    if (isFlight(done)) bird.at = place(done.to);
    if (bird.leg === bird.legs.length - 1) return false;
    bird.t -= bird.seconds;
    bird.leg += 1;
    bird.from = bird.at;
    const next = bird.legs[bird.leg];
    if (!isFlight(next)) { bird.seconds = next.stay; continue; }
    const to = place(next.to), far = Math.hypot(to.x - bird.from.x, to.y - bird.from.y);
    bird.seconds = Math.max(0.45, far / (speed * (bird.scared ? 1.7 : 1)));
    if (Math.abs(to.x - bird.from.x) > 1) bird.facing = to.x > bird.from.x ? 1 : -1;
  }
  const leg = bird.legs[bird.leg], before = bird.legs[bird.leg - 1];
  if (!isFlight(leg)) {
    // The tree sways, and the bird with it.
    const spot = bird.legs.slice(0, bird.leg).findLast(isFlight);
    if (spot) bird.at = place(spot.to);
    bird.angle = 0;
    return true;
  }
  const lands = isLanding(leg.to), leaves = Boolean(before && !isFlight(before)) || bird.scared;
  const t = bird.t / bird.seconds, eased = lands && leaves ? t * t * (3 - 2 * t) : lands ? 1 - (1 - t) ** 1.6 : leaves ? t ** 1.35 : t;
  const next = wayPoint(bird.from, place(leg.to), eased, leaves, lands), dx = next.x - bird.at.x, dy = next.y - bird.at.y;
  if (Math.hypot(dx, dy) > 0.01) {
    const angle = Math.max(-0.5, Math.min(0.5, Math.atan2(dy, Math.abs(dx) + 0.001)));
    bird.angle += (angle - bird.angle) * Math.min(1, dt * 8);
  }
  bird.at = next;
  return true;
}

/** It leaves from where it is, on the side it is nearer to. */
export function scare(bird: Flyer, rng: Rng) {
  if (bird.scared) return;
  const side = Math.abs(bird.at.x) > 8 ? (bird.at.x > 0 ? 1 : -1) : bird.facing;
  Object.assign(bird, { legs: [{ stay: 0, does: "look" }, { to: { at: "out", side, high: 0.6 + rng() * 0.3 } }] satisfies Leg[], leg: 0, t: 0, seconds: 0, from: bird.at, scared: true });
}
