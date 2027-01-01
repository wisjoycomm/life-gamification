/** The birds that visit the garden: they fly in, do something and fly away again. A tap on one scares it off. */
import { ease } from "./tree-crown";
import { clamp, lerpColor } from "./garden-palette";
import { mulberry32 } from "./garden-pcg";
import { HERO_X, HERO_Y, type Garden } from "./garden-scene";
import { wonderWorldPoint } from "./garden-wonder-shapes";
import { chooseVisit, isFlight, isOwl, moveFlyer, NEST_TRIPS, newFlyer, planVisit, scare, type Act, type Flyer, type Guest, type Plan, type Point, type Spot } from "./visits";

type Graphics = Garden["nestG"];
type Look = { back: number; wing: number; belly: number; head: number; beak: number; cheek?: number; bar?: number; crest?: number; tail: number; bill: number; size: number };

const SONGBIRDS: Record<Exclude<Guest, "owl" | "barnOwl">, Look> = {
  sparrow: { back: 0x9a7048, wing: 0x6f4c2f, belly: 0xeadfca, head: 0x8a5a38, cheek: 0xf4ecdd, bar: 0xe8d9bb, beak: 0x4a3a2c, tail: 5, bill: 1.9, size: 0.86 },
  bulbul: { back: 0x7d5e45, wing: 0x5f4635, belly: 0xf6f0e6, head: 0x2b2421, cheek: 0xd8463a, crest: 4.4, beak: 0x2a2320, tail: 7, bill: 2.2, size: 0.96 },
  magpie: { back: 0x27303f, wing: 0x1c2430, belly: 0xf4f4f0, head: 0x232b39, bar: 0xffffff, beak: 0x20242c, tail: 9.5, bill: 2.4, size: 1.02 },
  kingfisher: { back: 0x2389b8, wing: 0x176a9c, belly: 0xe98a3c, head: 0x2f9fcb, cheek: 0xffffff, bar: 0x8fdcf2, beak: 0x2c2a2c, tail: 3.2, bill: 5.4, size: 0.92 },
  robin: { back: 0x87765a, wing: 0x6b5b43, belly: 0xf4ede0, head: 0xdf7434, bar: 0xb7a588, beak: 0x4b3b2a, tail: 5, bill: 1.8, size: 0.84 },
};
const OWLS = {
  owl: { body: 0x7a5638, dark: 0x54391f, belly: 0xe2cda6, face: 0xe2cda6, eye: 0xf2b134, tufts: true },
  barnOwl: { body: 0xc99a5c, dark: 0x9a7240, belly: 0xfbf4e6, face: 0xfffaf0, eye: 0x3a2a22, tufts: false },
} as const;

/** Units of the picture for each second. */
const speedOf = (guest: Guest) => (isOwl(guest) ? 46 : 64);
/** Seconds that an empty nest stays before the wind takes it apart. */
const NEST_STAYS = 260;
const TWIGS = 18;

/** Half of what is seen of the picture, and how far up it goes, from the foot of the tree. */
const viewOf = ({ viewW, scene }: Garden) => ({ half: viewW / 2 / scene.scale.x, top: HERO_Y + scene.position.y / scene.scale.y });

/** The clumps with nothing but sky above them, from left to right. Birds sit on top of them. */
function findPerches(garden: Garden) {
  const clumps = garden.art.clumps.map(({ x, y, r }, index) => ({ x, y, r, index })).filter(({ r }) => r > 5);
  const free = clumps.filter((one) => !clumps.some((next) => next !== one && Math.hypot(next.x - one.x, next.y - (one.y - one.r * 0.8)) < next.r * 0.72));
  return (free.length ? free : clumps).sort((a, b) => a.x - b.x).map(({ index }) => index);
}

/** Low in the crown on one side, where a nest is easy to see. */
function findNestPlace(garden: Garden, side: -1 | 1) {
  const { clumps } = garden.art;
  return clumps.reduce((best, next, i) => (next.x * side + next.y * 0.6 > clumps[best].x * side + clumps[best].y * 0.6 ? i : best), 0);
}

function placeOf(garden: Garden, spot: Spot): Point {
  const { half, top } = viewOf(garden), { clumps } = garden.art;
  if (spot.at === "out") return { x: spot.side * (half + 26), y: -top * (0.2 + spot.high * 0.65) };
  if (spot.at === "air") return { x: 0, y: -top * (0.24 + spot.high * 0.65) };
  if (spot.at === "ground") return { x: clamp((spot.x < 0 ? -1 : 1) * (30 + Math.abs(spot.x) * 34), 16 - half, half - 16), y: 9 + Math.abs(spot.x) * 5 };
  const clump = spot.at === "nest" ? clumps[garden.nest?.clump ?? 0] : clumps[garden.perches[Math.min(garden.perches.length - 1, Math.floor(clamp(spot.pick, 0, 1) * garden.perches.length))]];
  if (!clump) return { x: 44, y: 8 };
  const [x, y] = spot.at === "nest"
    ? wonderWorldPoint(clump.x + clump.r * 0.3 * (garden.nest?.side ?? 1), clump.y + clump.r * 0.3, garden.treeBody.rotation)
    : wonderWorldPoint(clump.x, clump.y - clump.r * 0.78, garden.treeBody.rotation);
  return { x, y };
}

/** The camera kneels in front of a young tree. A bird must not look like a giant beside it. */
const sizeInView = ({ cameraM }: Garden) => 0.66 + 0.34 * ease(0.1, 0.7, cameraM);

type Pose = { /** -1 to 1 while it flies. */ wing: number | null; act: Act | null; t: number; twig: boolean; seed: number };

/** Three small waves that leave the beak. */
function drawSong(g: Graphics, x: number, y: number, t: number, color: number) {
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.9 + i / 3) % 1;
    g.arc(x, y, 2.5 + p * 8, -0.75, 0.35).stroke({ color, width: 0.7, cap: "round", alpha: (1 - p) * Math.min(1, p * 5) * 0.8 });
  }
}

/** Looks to the right, with its feet at 0, 0. */
function drawSongbird(g: Graphics, look: Look, pose: Pose, shade: (color: number) => number) {
  const { act, t, wing } = pose, back = shade(look.back), feather = shade(look.wing), head = shade(look.head), belly = shade(look.belly);
  const singing = act === "sing", asleep = act === "rest", beak = shade(look.beak);
  const flick = wing === null && !asleep ? Math.max(0, Math.sin(t * 2.3 + pose.seed)) ** 14 * 2.6 : 0, up = singing ? 0.9 : 0;
  const nod = act === "look" ? Math.sin(t * 3.1 + pose.seed) > 0.72 ? 0.8 : 0 : 0;
  const hx = 3.7 - nod * 0.5 - (asleep ? 1 : 0), hy = (asleep ? -7.4 : -8.8) - up + nod * 0.4;
  g.clear();
  // The far wing, the tail, the body with its breast.
  if (wing !== null) g.moveTo(1.6, -6.6).quadraticCurveTo(0.8, -8 - wing * 9, -4.4, -8 - wing * 11.5).quadraticCurveTo(-4, -6, -3, -4.8).fill(lerpColor(feather, 0x101820, 0.22));
  g.poly([-3.4, -6.4, -4.6 - look.tail, -4.2 - flick - (wing === null ? 0 : 1.6), -4.8 - look.tail, -2.6 - flick - (wing === null ? 0 : 1.6), -3, -3.4]).fill(feather);
  g.moveTo(-5.2, -5.4).bezierCurveTo(-3.6, -8.8 - up * 0.4, 1.6, -9 - up, 5, -8.2 - up).bezierCurveTo(6.4, -4.6, 2.4, -1.2, -1, -1.6).bezierCurveTo(-3.4, -1.9, -5, -3.4, -5.2, -5.4).fill(back);
  g.moveTo(5.2, -7.4 - up).bezierCurveTo(6.4, -4.2, 2.6, -1.1, -1, -1.6).bezierCurveTo(-1.6, -3.4, 2, -4.4, 2.6, -7.2 - up).fill(belly);
  // The head.
  if (look.crest) g.poly([hx - 2.6, hy - 1.4, hx - 2.2 - look.crest * 0.25, hy - 2.2 - look.crest * (singing ? 1.15 : 0.9), hx + 1.5, hy - 2.2]).fill(head);
  const open = singing ? Math.max(0, Math.sin(t * 9)) * 1.2 : 0;
  g.poly([hx + 2.2, hy - 0.9 - open * 0.3, hx + 2.6 + look.bill, hy + 0.2 - open, hx + 2.3, hy + 0.4]).fill(beak)
    .poly([hx + 2.2, hy + 0.2, hx + 2.3 + look.bill * 0.86, hy + 0.5 + open * 0.8, hx + 2, hy + 1.2]).fill(beak);
  g.circle(hx, hy, 3.05).fill(head);
  if (look.cheek !== undefined) g.ellipse(hx - 0.2, hy + 1.2, 1.35, 0.95).fill(shade(look.cheek));
  if (asleep || (t + pose.seed) % 3.7 < 0.13) g.moveTo(hx + 0.4, hy - 0.4).lineTo(hx + 1.8, hy - 0.3).stroke({ color: 0x14100e, width: 0.5, cap: "round" });
  else g.circle(hx + 1.1, hy - 0.5, 0.78).fill(0x14100e).circle(hx + 1.35, hy - 0.8, 0.26).fill(0xffffff);
  // The near wing: folded, or on its beat.
  if (wing === null) {
    g.moveTo(1.8, -7.2 - up * 0.6).bezierCurveTo(2.4, -4.4, -1.6, -3, -7, -3.8 - flick * 0.4).bezierCurveTo(-4.4, -5.6, -2.4, -8.2, 1.8, -7.2 - up * 0.6).fill(feather);
    if (look.bar !== undefined) g.moveTo(0.6, -5.2).quadraticCurveTo(-1.4, -4.4, -4.2, -4.4).stroke({ color: shade(look.bar), width: 0.9, cap: "round" });
    if (!asleep) for (const x of [-0.6, 1.2]) g.moveTo(x, -1.8).lineTo(x + 0.3, 0.2).lineTo(x + 1.5, 0.3).stroke({ color: beak, width: 0.55, cap: "round", join: "round" });
  } else {
    g.moveTo(2.4, -6.4).quadraticCurveTo(1.4, -7 - wing * 10, -5, -7 - wing * 13).quadraticCurveTo(-6, -5.6 - wing * 5, -3.2, -4.4).fill(feather);
    if (look.bar !== undefined) g.moveTo(0.4, -6.4 - wing * 3).lineTo(-3.6, -6.4 - wing * 7).stroke({ color: shade(look.bar), width: 0.9, cap: "round" });
  }
  if (pose.twig) g.moveTo(hx + 1, hy + 1.8).lineTo(hx + 7.6, hy - 1).moveTo(hx + 5.2, hy).lineTo(hx + 6.8, hy + 1.4).stroke({ color: shade(0x7a5230), width: 0.8, cap: "round" });
  if (singing) drawSong(g, hx + 5, hy, t, 0xfffbe8);
}

/** Looks out of the picture, with its feet at 0, 0. */
function drawOwl(g: Graphics, look: (typeof OWLS)[keyof typeof OWLS], pose: Pose, shade: (color: number) => number) {
  const { act, t, wing } = pose, body = shade(look.body), dark = shade(look.dark), belly = shade(look.belly), face = shade(look.face);
  const edge = { color: belly, width: 0.6, alpha: 0.7 }, puff = act === "sing" ? Math.max(0, Math.sin(t * 4)) * 0.7 : 0;
  // An owl turns its head slowly, waits, and turns it back.
  const wave = act === "look" ? clamp(Math.sin(t * 0.75 + pose.seed) * 2.4, -1, 1) : 0, turn = wave * 2.1, hy = -11.6 - puff * 0.4;
  g.clear();
  if (wing !== null) {
    for (const s of [-1, 1]) {
      g.moveTo(s * 3, -10).quadraticCurveTo(s * 12, -13 - wing * 8, s * 21, -8 - wing * 13).quadraticCurveTo(s * 17, -4 - wing * 7, s * 12, -4.4 - wing * 4).quadraticCurveTo(s * 7, -1, s * 3, -3.4).fill(dark)
        .moveTo(s * 3, -9.4).quadraticCurveTo(s * 10, -11 - wing * 6, s * 15.5, -7.6 - wing * 8.6).quadraticCurveTo(s * 9, -5 - wing * 3, s * 3, -5).fill(body);
    }
  }
  g.ellipse(0, -6.5, 5.6 + puff, 7).fill(body).stroke(edge).ellipse(0, -5, 3.6 + puff, 4.8).fill(belly);
  for (let i = 0; i < 6; i++) g.moveTo(-2 + (i % 3) * 2 - 0.5, -6.6 + Math.floor(i / 3) * 2.4).lineTo(-2 + (i % 3) * 2 + 0.5, -6.6 + Math.floor(i / 3) * 2.4).stroke({ color: body, width: 0.6, cap: "round", alpha: 0.7 });
  if (look.tufts) for (const s of [-1, 1]) g.poly([s * 5.2 + turn * 0.4, hy + 0.4, s * 4.6 + turn * 0.4, hy - 5.4, s * 1.5 + turn * 0.4, hy - 2]).fill(dark);
  g.ellipse(turn * 0.3, hy, 5.7, 4.7).fill(body).stroke(edge);
  const blink = (t + pose.seed) % 4.3 < 0.17 || act === "sing";
  for (const s of [-1, 1]) {
    const x = s * 2.25 + turn, small = clamp(1 - Math.max(0, s * wave) * 0.3, 0.6, 1);
    g.ellipse(x, hy, 2.4 * small, 2.4).fill(face);
    if (blink) g.moveTo(x - 1.4 * small, hy).quadraticCurveTo(x, hy + 0.8, x + 1.4 * small, hy).stroke({ color: dark, width: 0.7, cap: "round" });
    else g.ellipse(x, hy, 1.45 * small, 1.45).fill(look.eye).circle(x + turn * 0.12, hy, look.tufts ? 0.8 : 0.5).fill(look.tufts ? 0x2a1c10 : 0x120c08).circle(x + 0.4, hy - 0.45, 0.28).fill(0xffffff);
  }
  g.poly([turn - 0.9, hy + 1.4, turn + 0.9, hy + 1.4, turn, hy + 3.4]).fill(0xd98a2b);
  for (const x of [-2.2, 2.2]) g.moveTo(x, 0.2).lineTo(x, wing === null ? 1.6 : 2.6).stroke({ color: 0xd98a2b, width: 1, cap: "round" });
  if (act === "sing") drawSong(g, 7, hy + 1, t * 0.6, 0xfff1c4);
}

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
    // One second for each twig that falls.
    const falls = nest.falling && step < 0 ? -step / TWIGS * 7 : 0;
    if (step <= 0 && (!nest.falling || falls >= 1.2)) continue;
    const cx = (a - 0.5) * 9, cy = -1.6 + b * 2.6 + 26 * falls * falls, half = 3.6 + c * 3, tilt = (d - 0.5) * 3 + falls * 4 * (d - 0.5);
    nestG.moveTo(cx - half, cy - tilt - 1).quadraticCurveTo(cx, cy + 1.4, cx + half, cy + tilt - 1)
      .stroke({ color: shade(colors[i % 3]), width: 0.9 + c * 0.4, cap: "round", alpha: Math.min(1, step > 0 ? step : 1.2 - falls) });
  }
}

const seedOfVisit = (garden: Garden) => Math.floor(Math.random() * 0x7fffffff) ^ garden.state.seed;
const hasCrown = (garden: Garden) => garden.visualM >= 0.45 && garden.art.clumps.length > 0;

/** Starts a visit now. The dev panel asks for a certain one. */
export function startVisit(garden: Garden, wish?: Pick<Plan, "guest" | "story">) {
  const rng = mulberry32(seedOfVisit(garden)), night = garden.currentCelestial.daylight < 0.35, still = garden.reducedMotion.matches, crown = hasCrown(garden);
  if (wish?.story === "nest") garden.nest = null;
  const { nest } = garden, ready = nest && !nest.falling && nest.built >= 1 ? nest.guest : null;
  const mayNest = !still && !nest && !garden.cachedTree.wonders.some(({ kind }) => kind === "bird_nest");
  let next = wish ?? chooseVisit({ night, crown, nest: ready, mayNest, still }, garden.lastVisit, rng);
  if (next.story === "home" && !ready || next.story === "nest" && !mayNest || !crown && next.story !== "pass") next = { guest: next.guest, story: crown ? "sit" : "ground" };
  garden.perches = findPerches(garden);
  if (next.story === "nest") {
    const side = rng() < 0.5 ? -1 : 1;
    garden.nest = { guest: next.guest, clump: findNestPlace(garden, side), side, seed: Math.floor(rng() * 1e6), built: 0, goal: 0, falling: false, left: garden.elapsed };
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
  if (!used && (nest.built < 1 || garden.elapsed - nest.left > NEST_STAYS) || garden.wilt > 0.4 || !garden.art.clumps[nest.clump]) nest.falling = true;
  if (nest.falling) nest.built -= dt / 7;
  else nest.built = Math.min(nest.goal, nest.built + dt / 9);
  // The last twigs need a moment to reach the ground.
  if (nest.falling && nest.built < -0.2) garden.nest = null;
}

export function moveVisitors(garden: Garden, dt: number) {
  const { guestGs } = garden, still = garden.reducedMotion.matches, daylight = garden.currentCelestial.daylight;
  const shade = (color: number) => lerpColor(color, 0x1c2538, (1 - daylight) * 0.34);
  if (garden.visitedTree !== garden.cachedTreeKey) {
    // The nest belonged to the tree that has just gone.
    garden.visitedTree = garden.cachedTreeKey;
    garden.nest = null;
    scareAll(garden);
  }
  const rough = garden.wilt > 0.3 || garden.air.rain > 0.45 || garden.air.hail > 0.2 || garden.air.snow > 0.85;
  if (rough || garden.shakeStress > 0.45) scareAll(garden);
  if (!garden.visit && !rough && (garden.wishedVisit || garden.elapsed >= garden.nextVisitAt)) {
    startVisit(garden, garden.wishedVisit ?? undefined);
    garden.wishedVisit = null;
  }
  const { visit } = garden;
  guestGs.forEach((g, i) => {
    const bird = visit?.birds[i];
    g.visible = false;
    if (!visit || !bird || visit.gone[i]) return;
    const { guest } = visit.plan, speed = speedOf(guest);
    if (!moveFlyer(bird, dt, speed, (spot) => placeOf(garden, spot))) { visit.gone[i] = true; return; }
    g.visible = true;
    showBird(garden, g, bird, guest, visit.seed + i * 3, still, shade);
  });
  if (visit && visit.gone.every(Boolean)) endVisit(garden);
  moveNest(garden, dt);
  drawNest(garden, shade);
}

function showBird(garden: Garden, g: Graphics, bird: Flyer, guest: Guest, seed: number, still: boolean, shade: (color: number) => number) {
  const leg = bird.legs[bird.leg], flies = isFlight(leg), before = bird.legs.slice(0, bird.leg).findLast(isFlight), here = flies ? null : before?.to.at;
  const act = flies ? null : leg.does, inNest = here === "nest", owl = isOwl(guest), part = bird.seconds > 0 ? bird.t / bird.seconds : 1;
  if (act === "build" && garden.nest) garden.nest.goal = Math.max(garden.nest.goal, countTrips(bird) / NEST_TRIPS);
  // Some beats, then it glides. Before it lands it beats fast.
  const lands = flies && leg.to.at !== "out" && leg.to.at !== "air" && part > 0.72, rate = owl ? 11 : 21;
  const glides = flies && !lands && !bird.scared && Math.sin(bird.t * (owl ? 1.9 : 3.4) + seed) < (owl ? -0.1 : -0.35);
  const wing = !flies ? null : glides ? 0.22 : Math.sin(bird.t * rate * (lands ? 1.3 : 1) + seed) * (lands ? 0.75 : 1);
  const twig = flies ? Boolean(leg.twig) : act === "build" && bird.t < 1;
  const pose: Pose = { wing, act, t: bird.t, twig, seed };
  const size = sizeInView(garden) * (owl ? 1 : SONGBIRDS[guest as keyof typeof SONGBIRDS].size);
  if (owl) drawOwl(g, OWLS[guest as keyof typeof OWLS], pose, shade);
  else drawSongbird(g, SONGBIRDS[guest as keyof typeof SONGBIRDS], pose, shade);

  // Song birds look over their shoulder now and then.
  const back = act === "look" && !owl && Math.sin(bird.t * 1.05 + seed * 2) > 0.45 ? -1 : 1;
  const peck = act === "peck" ? Math.max(0, Math.sin(bird.t * 6.4)) ** 3 : 0, busy = act === "build" ? Math.sin(bird.t * 9) * 0.16 : 0;
  const { x, y } = bird.at;
  g.position.set(x, y + (inNest ? (act === "rest" ? 0.6 : -1) : 0) - (glides ? 0 : flies && !owl ? Math.sin(bird.t * rate + seed) * 0.7 : 0));
  g.scale.set((owl ? 1 : bird.facing * back) * size, size * (act === "rest" ? 0.97 + Math.sin(bird.t * 2) * 0.025 : owl && peck ? 1 - peck * 0.22 : 1));
  g.rotation = owl ? (flies ? bird.angle * bird.facing * 0.45 : 0) : (flies ? bird.angle * bird.facing : (peck * 0.85 + busy) * bird.facing * back);
  g.alpha = 1;
  if (still && flies) {
    // No flight for whoever wants less motion: it fades in where it will sit, and out from there.
    const arrives = leg.to.at !== "out", spot = arrives ? placeOf(garden, leg.to) : bird.from;
    g.position.set(spot.x, spot.y);
    g.rotation = 0;
    g.alpha = arrives ? part : 1 - part;
  }
}

/** How many loads of twigs it has brought until now. */
const countTrips = (bird: Flyer) => bird.legs.slice(0, bird.leg).filter((leg) => isFlight(leg) && leg.twig).length;

/** A tap on a bird scares it and whoever is with it. Takes a point of the picture on the page. */
export function tapVisitor(garden: Garden, localX: number, localY: number): boolean {
  const { guestGs, scene, visit } = garden;
  if (!visit) return false;
  const x = (localX - scene.position.x) / scene.scale.x - HERO_X, y = (localY - scene.position.y) / scene.scale.y - HERO_Y;
  const hit = visit.birds.some((bird, i) => guestGs[i].visible && !bird.scared && Math.hypot(x - guestGs[i].position.x, y - (guestGs[i].position.y - 7)) <= 15);
  if (hit) scareAll(garden);
  return hit;
}
