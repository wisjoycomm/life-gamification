/** Who visits the garden and what they do there. Nothing here draws, see garden-visitors.ts. */
import { flightAt, planFlight, speedIn, type Flight, type Point } from "./bird-flight";
import { ease } from "./tree-crown";

/** Song birds come by day and owls in the night. */
export const GUESTS = [
  { id: "sparrow", night: false }, { id: "bulbul", night: false }, { id: "magpie", night: false },
  { id: "kingfisher", night: false }, { id: "robin", night: false }, { id: "owl", night: true }, { id: "barnOwl", night: true },
] as const;
export type Guest = (typeof GUESTS)[number]["id"];
export const isOwl = (guest: Guest) => guest === "owl" || guest === "barnOwl";

/**
 * `nest`: brings twigs until the nest is ready, rests in it and leaves. `home`: comes back to that nest.
 * `sit`: stands in the grass and sings. `ground`: looks for food there. `hunt`: an owl that turns in the air and goes down for something.
 * `pair`: two of a kind. `pass`: flies by. None of them sits in the tree: on its leaves a bird looks like a giant.
 */
export const STORIES = ["nest", "home", "sit", "ground", "hunt", "pair", "pass"] as const;
export type Story = (typeof STORIES)[number];

/** `x` runs from -1 to 1. The side is where the bird comes from or goes to: out of the top of the picture (`sky`) or past its edge (`out`). */
export type Spot = { at: "sky"; side: -1 | 1; wide: number } | { at: "out"; side: -1 | 1; high: number } | { at: "ground"; x: number } | { at: "nest" } | { at: "air"; high: number };
export type Act = "look" | "sing" | "peck" | "build" | "rest";
export type Leg = { to: Spot; twig?: boolean } | { stay: number; does: Act };
export type Plan = { guest: Guest; story: Story; birds: Leg[][] };
export type Flyer = {
  legs: Leg[]; leg: number; t: number; seconds: number; /** Since it came. */ age: number; from: Point; at: Point; scared: boolean;
  /** Where it looks or is about to look. `turned` follows it, from -1 to 1. */
  facing: -1 | 1; turned: number;
  /** While it flies. A hop is no flight. */
  flight: Flight | null; /** Where its flight went when it began. */ aim: Point;
  /** The speed it had when something scared it in the air. It carries the bird on for a moment. */ push: Point | null;
};

/** How many times a bird brings twigs for one nest. */
export const NEST_TRIPS = 4;

type Rng = () => number;
const pickOf = <T,>(list: readonly T[], rng: Rng) => list[Math.floor(rng() * list.length)];

export type Around = { night: boolean; /** Whose nest is ready. */ nest: Guest | null; mayNest: boolean; still: boolean };

/** The next visit: never the same bird or the same story twice in a row. */
export function chooseVisit(around: Around, last: Pick<Plan, "guest" | "story"> | null, rng: Rng): Pick<Plan, "guest" | "story"> {
  const { night, nest, mayNest } = around;
  if (around.still) return { guest: pickOf(GUESTS.filter((g) => g.night === night && g.id !== last?.guest), rng).id, story: "sit" };
  const stories: Story[] = night
    ? ["sit", "hunt", "pass"]
    : ["sit", "pair", "ground", "pass", ...(nest ? ["home"] as const : [])];
  // A nest is the best thing to watch, so the first one comes soon.
  if (!night && !nest && mayNest && last?.story !== "nest" && rng() < 0.55) return { guest: pickOf(GUESTS.filter((g) => !g.night && g.id !== last?.guest), rng).id, story: "nest" };
  const story = pickOf(stories.filter((s) => s !== last?.story), rng);
  if (story === "home" && nest) return { guest: nest, story };
  return { guest: pickOf(GUESTS.filter((g) => g.night === night && g.id !== last?.guest), rng).id, story };
}

/** The whole visit, step by step: down from the sky, and up into it again. */
export function planVisit({ guest, story }: Pick<Plan, "guest" | "story">, rng: Rng, still = false): Plan {
  const side = () => (rng() < 0.5 ? -1 : 1) as -1 | 1, between = (a: number, b: number) => a + (b - a) * rng();
  const from = side(), out = (s: -1 | 1): Leg => ({ to: { at: "out", side: s, high: between(0.35, 0.9) } });
  // Never straight down or up: over its own side of the tree it comes from further out.
  const sky = (s: -1 | 1, x: number = s): Leg => ({ to: { at: "sky", side: s, wide: (x < 0 ? -1 : 1) === s ? between(1.25, 1.6) : between(0.6, 1.1) } }), ground = (x: number): Leg => ({ to: { at: "ground", x } });
  const stay = (does: Act, a: number, b: number): Leg => ({ stay: between(a, b), does });
  const start = (x?: number): Leg => sky(from, x), away = (x?: number): Leg => sky(side(), x);
  /** A little further in the grass, on the same side of the tree. */
  const beside = (x: number, by: number) => (x < 0 ? -1 : 1) * (Math.abs(x) > 0.5 ? Math.abs(x) - by : Math.abs(x) + by);
  // Whoever wants less motion gets a guest that only comes, sits and goes.
  if (still) return { guest, story, birds: [[start(), ground(between(-1, 1)), stay("look", 14, 22), away()]] };
  const visits: Record<Story, () => Leg[][]> = {
    nest: () => [[
      start(), { to: { at: "nest" } }, stay("look", 1.6, 2.6),
      ...Array.from({ length: NEST_TRIPS }, () => {
        const way = side();
        return [out(way), stay("look", 0.8, 2.2), { to: { at: "nest" }, twig: true }, stay("build", 2.4, 3.4)] satisfies Leg[];
      }).flat(),
      stay("rest", 8, 13), stay("sing", 2, 3), away(),
    ]],
    home: () => [[start(), { to: { at: "nest" } }, stay("look", 1.4, 2.4), stay("rest", 10, 18), away()]],
    sit: () => {
      const calm = isOwl(guest) ? 2 : 1, x = between(-1, 1), next = beside(x, 0.4);
      return [[start(x), ground(x), stay("look", 3 * calm, 6 * calm), stay("sing", 2, 3.4), ...(isOwl(guest) ? [] : [ground(next)]), stay("look", 3 * calm, 6 * calm), away(x)]];
    },
    ground: () => {
      const x = between(-1, 1);
      return [[start(x), ground(x), stay("peck", 2, 3.4), ground(beside(x, 0.25)), stay("look", 1, 2), stay("peck", 1.6, 3), ground(beside(x, 0.5)), stay("peck", 1.4, 2.4), away(x)]];
    },
    hunt: () => {
      // On across the garden, not back to where it came from.
      const x = -from * between(0, 1);
      return [[start(x), { to: { at: "air", high: between(0.1, 0.35) } }, ground(x), stay("peck", 1, 1.8), stay("look", 6, 10), away(x)]];
    },
    pair: () => {
      const x = between(0.1, 0.9) * side(), go = side(), last = sky(go, x), wait = between(5, 8);
      return [
        [start(x), ground(x), stay("look", 2.5, 2.5), stay("sing", 2.4, 2.4), { stay: wait, does: "look" }, last],
        [start(x), { stay: 1.3, does: "look" }, ground(x + 0.3 * Math.sign(x)), stay("look", 3, 3), stay("sing", 2.4, 2.4), { stay: wait - 0.9, does: "look" }, last],
      ];
    },
    pass: () => {
      const flock = isOwl(guest) ? 1 : 1 + Math.floor(rng() * 2), high = between(0.02, 0.42);
      return Array.from({ length: flock }, (_, i): Leg[] => [
        { to: { at: "out", side: from, high: high + between(-0.02, 0.2) } }, ...(i ? [{ stay: 0.7, does: "look" } satisfies Leg] : []), { to: { at: "air", high: high + i * 0.12 } }, { to: { at: "out", side: -from as -1 | 1, high: high + i * 0.12 } },
      ]);
    },
  };
  return { guest, story, birds: visits[story]() };
}

export const isFlight = (leg: Leg): leg is Extract<Leg, { to: Spot }> => "to" in leg;
export const isLanding = (spot: Spot) => spot.at === "ground" || spot.at === "nest";
/** The way between two places in the grass. */
export const isHop = (bird: Flyer) => {
  const leg = bird.legs[bird.leg], before = bird.legs.slice(0, bird.leg).findLast(isFlight);
  return isFlight(leg) && leg.to.at === "ground" && before?.to.at === "ground";
};

/** The first step puts the bird outside the picture, without a flight. */
export function newFlyer(legs: Leg[], place: (spot: Spot) => Point): Flyer {
  const first = legs[0], at = isFlight(first) ? place(first.to) : { x: 0, y: 0 };
  return { legs, leg: 0, t: 0, seconds: 0, age: 0, from: at, at, scared: false, facing: 1, turned: 1, flight: null, aim: at, push: null };
}

/** On the ground a bird hops: short low arcs, with a moment of rest after each. */
const HOP = 7;
function hopPoint(from: Point, to: Point, t: number): Point {
  const hops = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / HOP)), at = t * hops, done = Math.min(hops - 1, Math.floor(at));
  const jump = Math.min(1, (at - done) / 0.62), part = (done + jump * jump * (3 - 2 * jump)) / hops;
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part - Math.sin(jump * Math.PI) * 2.6 };
}

/** The last place it went to before this step. */
const lastSpot = (bird: Flyer) => bird.legs.slice(0, bird.leg).findLast(isFlight)?.to;
export const isStanding = (bird: Flyer) => { const spot = lastSpot(bird); return !isFlight(bird.legs[bird.leg]) && Boolean(spot && isLanding(spot)); };
/** Seconds until it flies off, for a bird that stands. */
export const untilFlight = (bird: Flyer) => {
  const next = bird.legs[bird.leg + 1];
  return !isFlight(bird.legs[bird.leg]) && next && isFlight(next) && !(next.to.at === "ground" && lastSpot(bird)?.at === "ground") ? bird.seconds - bird.t : Infinity;
};
/** Seconds in which the speed from before a fright is gone. */
const CARRIES = 0.34;
/** Seconds before it leaves a place when it looks where it will go. */
const LOOKS_AHEAD = 0.55;
const faceTo = (bird: Flyer, to: Point) => { if (Math.abs(to.x - bird.at.x) > 1) bird.facing = to.x > bird.at.x ? 1 : -1; };

/** Moves a bird by `dt` seconds. `cruise` is its speed in units of the picture for each second. False: it is gone for good. */
export function moveFlyer(bird: Flyer, dt: number, cruise: number, place: (spot: Spot) => Point): boolean {
  bird.t += dt;
  bird.age += dt;
  while (bird.t >= bird.seconds) {
    const done = bird.legs[bird.leg], stood = bird.scared ? !bird.push : isStanding(bird), seen = bird.leg > 0 || bird.scared;
    if (isFlight(done)) bird.at = place(done.to);
    if (bird.leg === bird.legs.length - 1) return false;
    bird.t -= bird.seconds;
    bird.leg += 1;
    bird.from = bird.at;
    bird.flight = null;
    const next = bird.legs[bird.leg];
    if (!isFlight(next)) { bird.seconds = next.stay; continue; }
    faceTo(bird, place(next.to));
    if (isHop(bird)) { bird.seconds = Math.max(0.3, Math.hypot(place(next.to).x - bird.from.x, place(next.to).y - bird.from.y) / 20); continue; }
    // Places that follow each other without a stop are one flight, so it does not halt in the air.
    const stops = [bird.from, place(next.to)];
    for (let more = bird.legs[bird.leg + 1]; more && isFlight(more); more = bird.legs[bird.leg + 1]) { stops.push(place(more.to)); bird.leg += 1; }
    const to = bird.legs[bird.leg] as Extract<Leg, { to: Spot }>, aim = bird.aim = stops[stops.length - 1];
    // On ahead, also for a bird that is almost out of the picture.
    if (bird.scared && to.to.at === "sky") stops[stops.length - 1] = { x: to.to.side * Math.max(aim.x * to.to.side, bird.from.x * to.to.side + 60), y: aim.y };
    bird.flight = planFlight(stops, { cruise: cruise * (bird.scared ? 1.6 : 1), leaves: stood, lands: isLanding(to.to), ...(bird.push ? { from: cruise * 0.2 } : {}) });
    bird.seconds = bird.flight.seconds;
    bird.facing = bird.flight.facing;
    // Nobody sees how it turns round outside the picture.
    if (!stood && !bird.push || !seen) bird.turned = bird.facing;
  }
  const leg = bird.legs[bird.leg], { flight } = bird;
  if (!isFlight(leg)) {
    const spot = lastSpot(bird), next = bird.legs[bird.leg + 1];
    if (spot) bird.at = place(spot);
    if (next && isFlight(next) && bird.seconds - bird.t < LOOKS_AHEAD) faceTo(bird, place(next.to));
  } else if (flight) {
    // The place may move while it flies, when the camera steps back.
    const { x, y } = flightAt(flight, bird.t), { aim, push } = bird, now = place(leg.to), part = ease(0, 1, bird.t / bird.seconds), on = CARRIES * (1 - Math.exp(-bird.t / CARRIES));
    bird.at = { x: x + (now.x - aim.x) * part + (push?.x ?? 0) * on, y: y + (now.y - aim.y) * part + (push?.y ?? 0) * on };
  } else bird.at = hopPoint(bird.from, place(leg.to), bird.t / bird.seconds);
  return true;
}

/** It leaves from where it is. In the air it flies on the way it was going, on the ground to the side it is nearer to. */
export function scare(bird: Flyer, rng: Rng) {
  if (bird.scared) return;
  const push = bird.flight ? speedIn(bird.flight, bird.t) : null;
  const side = push && Math.abs(push.x) > 1 ? (push.x > 0 ? 1 : -1) : Math.abs(bird.at.x) > 8 ? (bird.at.x > 0 ? 1 : -1) : bird.facing;
  Object.assign(bird, { legs: [{ stay: 0, does: "look" }, { to: { at: "sky", side, wide: 1.1 + rng() * 0.5 } }] satisfies Leg[], leg: 0, t: 0, seconds: 0, from: bird.at, scared: true, flight: null, push });
}
