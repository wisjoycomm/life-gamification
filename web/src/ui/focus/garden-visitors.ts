/** The birds that visit the garden: they fly in, do something and fly away again. A tap on one scares it off. */
import { birdSize, drawBird } from "./bird-art";
import { flightPose, widthOf, type FlightPose, type Point } from "./bird-flight";
import { ease } from "./tree-crown";
import { clamp, lerpColor } from "./garden-palette";
import { mulberry32 } from "./garden-pcg";
import { homeScene } from "./garden-place";
import { HERO_X, HERO_Y, placeOf as landInView, type Garden } from "./garden-scene";
import { drawGrassBladeCluster } from "./garden-shapes";
import { chooseVisit, isFlight, isLanding, isOwl, isStanding, moveFlyer, NEST_TRIPS, newFlyer, planVisit, scare, untilFlight, type Flyer, type Guest, type Plan, type Spot } from "./visits";

type Graphics = Garden["nestG"];

/** Units of the picture for each second. */
const speedOf = (guest: Guest) => (isOwl(guest) ? 50 : 70);
/** Seconds that an empty nest stays before the wind takes it apart. */
const NEST_STAYS = 260;
const TWIGS = 18;

/** Half of what is seen of the picture, and how far up it goes, from the foot of the tree. */
const viewOf = ({ viewW, scene }: Garden) => ({ half: viewW / 2 / scene.scale.x, top: HERO_Y + scene.position.y / scene.scale.y });

function placeOf(garden: Garden, spot: Spot): Point {
  const { half, top } = viewOf(garden);
  if (spot.at === "sky") return { x: spot.side * half * spot.wide, y: -top - 24 };
  if (spot.at === "out") return { x: spot.side * (half + 26), y: -top * (0.2 + spot.high * 0.65) };
  if (spot.at === "air") return { x: 0, y: -top * (0.24 + spot.high * 0.65) };
  if (spot.at === "ground") return { x: clamp((spot.x < 0 ? -1 : 1) * (30 + Math.abs(spot.x) * 34), 16 - half, half - 16), y: 9 + Math.abs(spot.x) * 5 };
  return { x: (garden.nest?.side ?? 1) * 32, y: 11 }; // In the grass beside the roots.
}

/** Small beside the tree, which is the one to look at. The camera kneels in front of a young tree, so there they are smaller still. */
const sizeInView = ({ cameraM }: Garden) => 0.56 * (0.72 + 0.28 * ease(0.1, 0.7, cameraM));

/** Its twigs come one after another, and later fall one after another. The bird sits between the hollow and the rim. */
function drawNest(garden: Garden, shade: (color: number) => number) {
  const { nestG, nestBackG, nest } = garden;
  nestG.visible = nestBackG.visible = Boolean(nest && nest.built > 0);
  if (!nest || nest.built <= 0) return;
  const { x, y } = placeOf(garden, { at: "nest" }), rng = mulberry32(nest.seed), colors = [0x8a6036, 0xc39a5f, 0xe3c48a];
  for (const g of [nestG, nestBackG]) {
    g.position.set(x, y);
    g.scale.set(1.3 * sizeInView(garden));
    g.clear();
  }
  const bowl = ease(0.1, 0.8, nest.built);
  // A dark hollow with a shadow under it sets it off against leaves of any color.
  if (bowl > 0) nestBackG.ellipse(0, 1.4, 11, 4.6).fill({ color: 0x1c120a, alpha: bowl * 0.22 }).ellipse(0, -2.7, 8.6, 1.9).fill({ color: shade(0x2f1d10), alpha: bowl });
  if (bowl > 0) nestG.moveTo(-8.4, -2.6).quadraticCurveTo(0, 0, 8.4, -2.6).bezierCurveTo(7.4, 3.6 * bowl, -7.4, 3.6 * bowl, -8.4, -2.6).fill({ color: shade(0x6e4a2a), alpha: bowl });
  for (let i = 0; i < TWIGS; i++) {
    const a = rng(), b = rng(), c = rng(), d = rng(), step = nest.built * TWIGS - i;
    // One second for each twig that the wind takes.
    const falls = nest.falling && step < 0 ? -step / TWIGS * 7 : 0, blown = falls * falls * 9 * (a + 0.4);
    if (step <= 0 && (!nest.falling || falls >= 1.2)) continue;
    const cx = (a - 0.5) * 9 + blown * (nest.side || 1), cy = -1.6 + b * 2.6 - Math.sin(Math.min(1, falls) * Math.PI) * 3 * b + falls * 2, half = 3.6 + c * 3, tilt = (d - 0.5) * 3 + falls * 4 * (d - 0.5);
    nestG.moveTo(cx - half, cy - tilt - 1).quadraticCurveTo(cx, cy + 1.4, cx + half, cy + tilt - 1)
      .stroke({ color: shade(colors[i % 3]), width: 0.9 + c * 0.4, cap: "round", alpha: Math.min(1, step > 0 ? step : 1.2 - falls) });
  }
}

const seedOfVisit = (garden: Garden) => Math.floor(Math.random() * 0x7fffffff) ^ garden.state.seed;

/** Starts a visit now. The dev panel asks for a certain one. */
export function startVisit(garden: Garden, wish?: Pick<Plan, "guest" | "story">) {
  const rng = mulberry32(seedOfVisit(garden)), night = garden.currentCelestial.daylight < 0.35, still = garden.reducedMotion.matches;
  if (wish?.story === "nest") garden.nest = null;
  const { nest } = garden, ready = nest && !nest.falling && nest.built >= 1 ? nest.guest : null;
  const mayNest = !still && !nest && !garden.cachedTree.wonders.some(({ kind }) => kind === "bird_nest");
  let next = wish ?? chooseVisit({ night, nest: ready, mayNest, still }, garden.lastVisit, rng);
  if (next.story === "home" && !ready || next.story === "nest" && !mayNest) next = { guest: next.guest, story: "sit" };
  if (next.story === "nest") {
    const side = rng() < 0.5 ? -1 : 1;
    garden.nest = { guest: next.guest, side, seed: Math.floor(rng() * 1e6), built: 0, goal: 0, falling: false, left: garden.elapsed };
  }
  const plan = planVisit(next, rng, still), place = (spot: Spot) => placeOf(garden, spot);
  garden.lastVisit = next;
  garden.visit = { plan, birds: plan.birds.map((legs) => newFlyer(legs, place)), gone: plan.birds.map(() => false), seed: rng() * 10 };
}

function endVisit(garden: Garden) {
  garden.visit = null;
  garden.nextVisitAt = garden.elapsed + 9 + Math.random() * 16;
}

function scareAll(garden: Garden) {
  garden.visit?.birds.forEach((bird) => scare(bird, Math.random));
}

function moveNest(garden: Garden, dt: number) {
  const { nest, visit } = garden;
  if (!nest) return;
  const used = visit && (visit.plan.story === "nest" || visit.plan.story === "home");
  if (used) nest.left = garden.elapsed;
  // Whoever was scared away does not finish it.
  if (!used && (nest.built < 1 || garden.elapsed - nest.left > NEST_STAYS) || garden.wilt > 0.4) nest.falling = true;
  if (nest.falling) nest.built -= dt / 7;
  else nest.built = Math.min(nest.goal, nest.built + dt / 9);
  // The last twigs need a moment to reach the ground.
  if (nest.falling && nest.built < -0.2) garden.nest = null;
}

export function moveVisitors(garden: Garden, dt: number) {
  const { guestGs, guestGroundG, guestGrassG } = garden, still = garden.reducedMotion.matches, daylight = garden.currentCelestial.daylight;
  const shade = (color: number) => lerpColor(color, 0x1c2538, (1 - daylight) * 0.34);
  if (garden.visitedTree !== garden.cachedTreeKey) {
    // The nest belonged to the tree that has just gone.
    garden.visitedTree = garden.cachedTreeKey;
    garden.nest = null;
    scareAll(garden);
  }
  const rough = garden.wilt > 0.3 || garden.air.rain > 0.45 || garden.air.hail > 0.2 || garden.air.snow > 0.85;
  if (rough || garden.shakeStress > 0.45 || garden.state.film) scareAll(garden);
  if (!garden.visit && !rough && !garden.state.film && (garden.wishedVisit || garden.elapsed >= garden.nextVisitAt)) {
    startVisit(garden, garden.wishedVisit ?? undefined);
    garden.wishedVisit = null;
  }
  const { visit } = garden;
  guestGroundG.clear();
  guestGrassG.clear();
  guestGs.forEach((g, i) => {
    const bird = visit?.birds[i];
    g.visible = false;
    if (!visit || !bird || visit.gone[i]) return;
    const { guest } = visit.plan, speed = speedOf(guest);
    if (!moveFlyer(bird, dt, speed, (spot) => placeOf(garden, spot))) { visit.gone[i] = true; return; }
    g.visible = true;
    showBird(garden, g, bird, guest, visit.seed + i * 3, still, shade, dt);
  });
  if (visit && visit.gone.every(Boolean)) endVisit(garden);
  moveNest(garden, dt);
  drawNest(garden, shade);
}

/**
 * The shadow of a bird on the ground, and some blades in front of its feet, so that it stands in the grass and not on it.
 * `near` from 0 to 1 makes the shadow darker as the bird comes down, and `sunk` is how far its feet are in the grass.
 */
function drawFooting(garden: Garden, x: number, y: number, size: number, seed: number, near: number, sunk: number) {
  const { guestGroundG, guestGrassG } = garden;
  for (const k of [1, 0.74, 0.48]) guestGroundG.ellipse(x - 0.4 * size, y + 0.5 * size, 8 * size * k, 1.9 * size * k).fill({ color: 0x17240f, alpha: 0.13 * near });
  if (homeScene(landInView(garden)) === "beach" || sunk <= 0.02) return;
  const [base, mid, tip] = garden.currentGrass;
  for (let i = 0; i < 5; i++) drawGrassBladeCluster(guestGrassG, x + (i - 2 + Math.sin(seed + i * 2.1) * 0.35) * 2.9 * size, y + (1 + (i % 2) * 0.8) * size, size * (0.34 + ((i * 3) % 4) * 0.05) * sunk, Math.sin(seed * 2 + i) * 0.4 + Math.sin(garden.elapsed * 1.3 + i) * 0.08, 4, base, mid, tip, 0.96, 0.6);
}

/** What changes little by little when a bird does something else, so that nothing about it jumps. */
type Ease = { pitch: number; sink: number; settled: number; busy: number };
const eases = new WeakMap<Flyer, Ease>();

function showBird(garden: Garden, g: Graphics, bird: Flyer, guest: Guest, seed: number, still: boolean, shade: (color: number) => number, dt: number) {
  const leg = bird.legs[bird.leg], moves = isFlight(leg), { flight, age } = bird, owl = isOwl(guest), part = bird.seconds > 0 ? bird.t / bird.seconds : 1;
  const act = moves ? null : leg.does, stands = isStanding(bird), before = bird.legs.slice(0, bird.leg).findLast(isFlight), here = moves ? null : before?.to.at;
  if (act === "build" && garden.nest) garden.nest.goal = Math.max(garden.nest.goal, countTrips(bird) / NEST_TRIPS);
  const soft = eases.get(bird) ?? { pitch: 0, sink: 0, settled: 0, busy: 0 }, follow = (from: number, to: number, pace: number) => from + (to - from) * (1 - Math.exp(-dt * pace));
  const pose: FlightPose | null = flight && !still ? flightPose(flight, bird.t, { rate: (owl ? 11 : 21) / (Math.PI * 2), seed: seed / 6, owl }) : null;
  const inNest = here === "nest" || (moves && leg.to.at === "nest" && part > 0.7);
  eases.set(bird, soft);
  soft.pitch = pose ? (bird.t < dt * 1.5 && !bird.scared ? pose.pitch : follow(soft.pitch, pose.pitch, 22)) : 0;
  soft.sink = follow(soft.sink, inNest ? (act === "rest" ? 0.6 : -1) : 0, 7);
  soft.settled = follow(soft.settled, act === "rest" ? 1 : 0, 3);
  soft.busy = follow(soft.busy, act === "build" ? 1 : 0, 8);

  // Song birds look over their shoulder now and then, and look ahead before they leave.
  const leaves = untilFlight(bird), back = act === "look" && !owl && stands && bird.seconds - bird.t > 0.7 && Math.sin(age * 1.05 + seed * 2) > 0.45 ? -1 : 1;
  const want = bird.facing * back;
  if (still) bird.turned = want;
  else bird.turned += clamp(want - bird.turned, -dt * 9, dt * 9);
  const width = widthOf(bird.turned);

  const size = sizeInView(garden) * birdSize(guest), came = stands && !still && before ? bird.t + standsSince(bird) : Infinity;
  // Its wings fold after it came and open before it leaves.
  const unfold = still || !stands ? 0 : Math.max(1 - ease(0.02, owl ? 0.5 : 0.36, came), 1 - ease(0, 0.2, leaves));
  const twig = moves ? Boolean(leg.twig) : act === "build" && bird.t < 1;
  g.clear();
  drawBird(g, guest, { beat: null, ...pose, ...(pose ? { pitch: soft.pitch } : {}), unfold, settled: soft.settled, act, t: act === "sing" ? bird.t : age, twig, seed }, shade);

  const calm = moves ? 1 : ease(0, 0.2, bird.seconds - bird.t), peck = act === "peck" ? Math.max(0, Math.sin(bird.t * 6.4)) ** 3 * calm : 0, busy = Math.sin(age * 9) * 0.16 * soft.busy;
  // The knees give way when it touches the ground, and bend before it jumps into the air. It turns round with a small hop.
  const dip = still ? 0 : came < 0.36 ? Math.sin(came / 0.36 * Math.PI) * 0.13 : leaves < 0.3 ? Math.sin((1 - leaves / 0.3) * Math.PI) * 0.13 : 0;
  const hop = stands && !owl ? (1 - Math.abs(bird.turned)) * 1.5 * size : 0;
  const { x, y } = bird.at;
  g.position.set(x, y + soft.sink - hop);
  g.scale.set((pose ? pose.width * bird.facing * width : owl ? 1 - 0.45 * unfold : width) * size, size * (1 - 0.03 * soft.settled + Math.sin(age * 2) * 0.025 * soft.settled - (owl ? peck * 0.22 : 0) - dip));
  g.rotation = owl || pose ? 0 : (peck * 0.85 + busy) * width;
  g.alpha = 1;
  if (still && flight && moves) {
    // No flight for whoever wants less motion: it fades in where it will sit, and out from there.
    const arrives = isLanding(leg.to), spot = arrives ? placeOf(garden, leg.to) : bird.from;
    g.position.set(spot.x, spot.y);
    g.alpha = arrives ? part : 1 - part;
    return;
  }
  // The ground under it: where it stands, hops, comes down or has just left.
  const floor = here === "ground" || (moves && !flight) ? y : moves && leg.to.at === "ground" ? placeOf(garden, leg.to).y : before?.to.at === "ground" && flight?.leaves ? bird.from.y : null;
  if (floor !== null) drawFooting(garden, x, here === "ground" ? y : floor, size, seed, ease(0, 1, 1 - (floor - y) / 30), here === "ground" ? Math.min(ease(0, 0.3, came), ease(0, 0.2, leaves)) : moves && !flight ? 1 : 0);
}

/** Seconds it has stood here before this step: one place may have several things to do. */
function standsSince(bird: Flyer): number {
  let seconds = 0;
  for (let i = bird.leg - 1; i >= 0; i--) {
    const leg = bird.legs[i];
    if (isFlight(leg)) return bird.legs.slice(0, i).findLast(isFlight)?.to.at === "ground" && leg.to.at === "ground" ? Infinity : seconds;
    seconds += leg.stay;
  }
  return Infinity;
}

/** How many loads of twigs it has brought until now. */
const countTrips = (bird: Flyer) => bird.legs.slice(0, bird.leg).filter((leg) => isFlight(leg) && leg.twig).length;

/** A tap on a bird scares it and whoever is with it. Takes a point of the picture on the page. */
export function tapVisitor(garden: Garden, localX: number, localY: number): boolean {
  const { guestGs, scene, visit } = garden;
  if (!visit) return false;
  const x = (localX - scene.position.x) / scene.scale.x - HERO_X, y = (localY - scene.position.y) / scene.scale.y - HERO_Y;
  const hit = visit.birds.some((bird, i) => guestGs[i].visible && !bird.scared && Math.hypot(x - guestGs[i].position.x, y - (guestGs[i].position.y - 4)) <= 15);
  if (hit) scareAll(garden);
  return hit;
}
