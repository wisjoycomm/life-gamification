/**
 * How a bird gets from one place to another: along one curve without a corner, at a speed that never jumps, and with a pose that
 * begins and ends as the bird stands. The visitors and the birds that live on a tree all fly with this. Nothing here draws.
 */
import { ease } from "./tree-crown";

export type Point = { x: number; y: number };
export type Flight = {
  seconds: number; stops: readonly Point[]; tangents: readonly (readonly [Point, Point])[];
  /** When it is how far: `u` counts the stops. */
  times: number[]; us: number[]; speeds: number[];
  /** Where it looks at the start, and when it turns round on the way. */
  facing: -1 | 1; turns: number[]; leaves: boolean; lands: boolean;
};
type Way = { cruise: number; /** It starts from its feet. */ leaves?: boolean; /** It ends on its feet. */ lands?: boolean; /** The speed that it begins with, when it is not that of a bird on its way or on its feet. */ from?: number };

/** The body of a bird that stands is raised by so much. A flight begins and ends with it. */
const UPRIGHT = { song: -0.56, owl: -0.86 };
const STEPS = 64;
/** Units before the end where it starts to brake, and the seconds that it takes to turn round in the air. */
const BRAKES = 46, TURN = 0.42;

/** A curve that does not run past its end and come back: its pull is never stronger than the way is long. */
const within = (pull: number, way: number) => (pull * way > 0 ? Math.sign(pull) * Math.min(Math.abs(pull), 2.4 * Math.abs(way)) : pull);

export function planFlight(stops: readonly Point[], { cruise, leaves = false, lands = false, from = leaves ? cruise * 0.16 : cruise }: Way): Flight {
  const last = stops.length - 1, way = (i: number) => ({ x: stops[i + 1].x - stops[i].x, y: stops[i + 1].y - stops[i].y });
  const tangents = Array.from({ length: last }, (_, i) => {
    const d = way(i), long = Math.hypot(d.x, d.y) || 1, side = Math.sign(d.x) || 1;
    const middle = (k: number): Point => {
      const a = way(k - 1), b = way(k), la = Math.hypot(a.x, a.y) || 1, lb = Math.hypot(b.x, b.y) || 1;
      const t = { x: a.x / la + b.x / lb, y: a.y / la + b.y / lb }, l = Math.hypot(t.x, t.y) || 1;
      return { x: t.x / l * long, y: t.y / l * long };
    };
    // It leaves almost flat before it climbs, and comes in flat above the grass.
    const start = i > 0 ? middle(i) : leaves ? { x: side * long * 0.9, y: -long * 0.3 } : d;
    const end = i < last - 1 ? middle(i + 1) : lands ? { x: side * long * 0.9, y: long * 0.14 } : d;
    const fit = (p: Point) => ({ x: within(p.x, d.x), y: within(p.y, d.y) });
    return [fit(start), fit(end)] as const;
  });
  const flight: Flight = { seconds: 0, stops, tangents, times: [0], us: [0], speeds: [0], facing: 1, turns: [], leaves, lands };
  const us = Array.from({ length: last * STEPS + 1 }, (_, i) => i / STEPS), points = us.map((u) => pointOf(flight, u));
  const steps = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y)), total = steps.reduce((sum, step) => sum + step, 0);
  let done = 0;
  const speedAt = (s: number) => {
    const gone = Math.min(1, s / 32), fast = Math.sqrt(from * from + (cruise * cruise - from * from) * gone * (2 - gone));
    return Math.max(cruise * 0.07, lands ? Math.min(fast, cruise * Math.min(1, (total - s) / BRAKES) ** 0.56) : fast);
  };
  flight.speeds[0] = speedAt(0);
  steps.forEach((step) => { flight.speeds.push(speedAt(done + step)); flight.times.push(flight.times.at(-1)! + (2 * step) / (speedAt(done) + speedAt(done + step))); done += step; });
  Object.assign(flight, { us, seconds: Math.max(0.05, flight.times.at(-1)!) });
  let side = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    if (Math.abs(dx) < 0.02 || Math.sign(dx) === side) continue;
    if (side) flight.turns.push(flight.times[i - 1]); else flight.facing = Math.sign(dx) as -1 | 1;
    side = Math.sign(dx);
  }
  return flight;
}

/** The same, as fast as it must be to take this long. */
export function planFlightOf(seconds: number, stops: readonly Point[], way: Omit<Way, "cruise">): Flight {
  let cruise = 40;
  for (let i = 0; i < 12; i++) cruise *= planFlight(stops, { ...way, cruise }).seconds / seconds;
  return planFlight(stops, { ...way, cruise });
}

function pointOf({ stops, tangents }: Pick<Flight, "stops" | "tangents">, u: number): Point {
  const i = Math.min(stops.length - 2, Math.floor(u)), t = u - i, [m0, m1] = tangents[i], a = stops[i], b = stops[i + 1];
  const t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
  return { x: h[0] * a.x + h[1] * m0.x + h[2] * b.x + h[3] * m1.x, y: h[0] * a.y + h[1] * m0.y + h[2] * b.y + h[3] * m1.y };
}

export function flightAt(flight: Flight, t: number): Point {
  const { times, us, speeds } = flight;
  if (t <= 0) return pointOf(flight, 0);
  let low = 0, high = times.length - 1;
  if (t >= times[high]) return pointOf(flight, us[high]);
  while (high - low > 1) { const mid = (low + high) >> 1; if (times[mid] <= t) low = mid; else high = mid; }
  // Between two points it gets faster or slower evenly.
  const k = (t - times[low]) / (times[high] - times[low] || 1), a = speeds[low], b = speeds[high];
  return pointOf(flight, us[low] + (us[high] - us[low]) * (k * (2 * a + (b - a) * k) / (a + b)));
}

/** Units for each second. */
export function speedIn(flight: Flight, t: number): Point {
  const a = Math.max(0, t - 0.06), b = Math.min(flight.seconds, t + 0.06), p = flightAt(flight, a), q = flightAt(flight, b), dt = b - a || 1;
  return { x: (q.x - p.x) / dt, y: (q.y - p.y) / dt };
}

/** How wide a bird is that turns round: from 1 to -1, never as thin as paper. `k` from -1 to 1 is how far it has turned. */
export const widthOf = (k: number) => (k < 0 ? -1 : 1) * (0.3 + 0.7 * Math.sin(Math.min(1, Math.abs(k)) * Math.PI / 2));

/** Seconds of work after `x` seconds, for something that takes `w` seconds to start. */
const since = (x: number, w: number) => (x <= 0 ? 0 : x < w ? (x * x) / (2 * w) : x - w / 2);

export type FlightPose = { beat: number; glide: number; brake: number; /** 1: the wings are up, as in the moment when it stands. */ raised: number; pitch: number; /** See widthOf. */ width: number };

/** How it holds itself at `t`. `rate` is how fast its wings beat, in turns each second. */
export function flightPose(flight: Flight, t: number, { rate, seed = 0, owl = false }: { rate: number; seed?: number; owl?: boolean }): FlightPose {
  const { leaves, lands, seconds, facing, turns } = flight, left = seconds - t, { x, y } = speedIn(flight, t);
  const near = Math.max(leaves ? 1 - ease(0.02, 0.5, t) : 0, lands ? 1 - ease(0.02, 0.6, left) : 0);
  let width = facing * (turns.filter((at) => at <= t).length % 2 ? -1 : 1);
  for (const at of turns) if (Math.abs(t - at) < TURN) width = widthOf(Math.sign(width) * (Math.abs(t - at) / TURN));
  const climb = Math.max(-0.72, Math.min(0.5, Math.asin(Math.max(-1, Math.min(1, y / (Math.hypot(x, y) || 1)))) * 0.72)) * Math.abs(width);
  // Hard work where it starts and where it brakes. In between it rests on its wings now and then, but not while it climbs.
  const work = (leaves ? 0.3 * (since(0.8, 0.4) - since(0.8 - t, 0.4)) : 0) + (lands ? 0.3 * since(t - seconds + 1.1, 0.3) : 0);
  const free = (leaves ? ease(0.8, 1.3, t) : 1) * (lands ? ease(0.9, 1.4, left) : 1) * (1 - ease(0.12, 0.4, -climb));
  return {
    beat: (t + work) * rate + seed, glide: ease(owl ? 0 : 0.25, owl ? 0.6 : 0.75, -Math.sin(t * (owl ? 1.9 : 3.1) + seed)) * free,
    brake: Math.max(lands ? 1 - ease(0.15, 1, left) : 0, leaves ? 1 - ease(0.05, 0.4, t) : 0),
    raised: Math.max(lands ? 1 - ease(0, 0.16, left) : 0, leaves ? 1 - ease(0, 0.14, t) : 0),
    pitch: climb + ((owl ? UPRIGHT.owl : UPRIGHT.song) - climb) * near,
    // An owl stands with its face to the player, so it turns to the side as it leaves.
    width: width * (owl ? 1 - 0.45 * Math.max(leaves ? 1 - ease(0, 0.3, t) : 0, lands ? 1 - ease(0, 0.3, left) : 0) : 1),
  };
}
