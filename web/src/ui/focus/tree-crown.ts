import { shiftColor, type TreeSelf } from "./tree-self";
import type { BranchSegment, ProceduralTree, TreeAdornment, TreeColorVariant, TreeMutation, TreeSpecies } from "./garden-pcg";
import { lerpColor } from "./garden-palette";
import { bearsOf } from "./tree-bears";
import { isPalm, ribOf, type Rib } from "./tree-palm";

type Rng = () => number;
type Point = { x: number; y: number };

/** A bunch of leaves. `u` and `v` are its place in the clump, -1 to 1. */
export type Spray = { u: number; v: number; size: number; rot: number; tone: number; stamp: number };

/** Leaves that belong together. A crown is a handful of clumps, and each is lit like a ball of its own. */
export type LeafClump = {
  /** Its middle and its reach on the grown tree. */
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** The branches that carry it, as places in `branches`. */
  ends: number[];
  /** On a pine: a ring of boughs that hangs around the trunk at `at` of the branch, and how far its tips droop. The `top` one is the last. */
  skirt?: { at: number; droop: number; top: boolean };
  /** In the order in which they come out. */
  sprays: Spray[];
};

/** A willow twig that hangs from a clump. */
export type WillowStrand = { clump: number; u: number; v: number; length: number; tone: number; back: boolean; phase: number; stamp: number };

export const clamp = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `from`, 1 after `to`, and a soft step between them. */
export const ease = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

export function pointOnQuad(seg: Pick<BranchSegment, "x0" | "y0" | "cx" | "cy" | "x1" | "y1">, t: number): Point {
  const inv = 1 - t;
  return {
    x: inv * inv * seg.x0 + 2 * inv * t * seg.cx + t * t * seg.x1,
    y: inv * inv * seg.y0 + 2 * inv * t * seg.cy + t * t * seg.y1,
  };
}

/** When the branches of each depth grow. */
const WINDOWS = [[0.01, 0.17], [0.13, 0.38], [0.3, 0.6], [0.48, 0.8], [0.66, 0.95]] as const;

/** Finds what each branch grows from. It starts when its parent has reached that place, and never in the air. */
export function linkBranches(branches: BranchSegment[]) {
  branches.forEach((seg, index) => {
    const [from, to] = WINDOWS[Math.min(seg.depth, WINDOWS.length - 1)];
    let nearest = Infinity;
    for (let j = 0; j < index; j++) {
      if (branches[j].depth !== seg.depth - 1) continue;
      for (let k = 0; k <= 40; k++) {
        const point = pointOnQuad(branches[j], k / 40);
        const far = Math.hypot(point.x - seg.x0, point.y - seg.y0);
        if (far < nearest - 1e-6) { nearest = far; seg.parent = j; seg.at = k / 40; }
      }
    }
    const parent = branches[seg.parent];
    seg.startM = parent ? Math.max(from, parent.startM + (parent.endM - parent.startM) * seg.at) : from;
    seg.endM = Math.max(to, Math.min(0.97, seg.startM + 0.12));
  });
}

/** How much of a branch is out, 0 to 1. A shoot is quick at first. */
export const branchGrowth = (seg: BranchSegment, m: number) => Math.pow(clamp((m - seg.startM) / (seg.endM - seg.startM), 0, 1), seg.depth ? 1 : 0.62);

/** Where the end of a branch is when the tree has grown to `m`. Before the branch is out, that is a place on its parent. */
export function tipAt(branches: readonly BranchSegment[], index: number, m: number, upTo = 1): Point {
  const seg = branches[index];
  if (seg.frond) return pointOnQuad(ribAt(branches, index, m).rib, upTo);
  const t = Math.min(upTo, branchGrowth(seg, m));
  return t > 0 || seg.parent < 0 ? pointOnQuad(seg, t) : tipAt(branches, seg.parent, m, seg.at);
}

/** A feather of a palm when the tree has grown to `m`: it stands on the top of the trunk, wherever that is by then. */
export function ribAt(branches: readonly BranchSegment[], index: number, m: number, sag = 0): { rib: Rib; open: number; size: number } {
  const seg = branches[index], open = ease(0, 1, branchGrowth(seg, m)), size = mix(0.5, 1, ease(0.1, 0.72, m));
  return { rib: ribOf(seg.frond!, tipAt(branches, seg.parent, m), open, size, sag), open, size };
}

/** How large the whole tree is drawn, and how thick its wood, against the grown tree. */
export const treeScaleAt = (m: number) => 0.44 + 0.62 * Math.pow(clamp(m, 0, 1), 0.8);
/** How far the crown of the grown tree reaches to a side and up. */
export function crownSize({ clumps }: Pick<ProceduralTree, "clumps">) {
  const scale = treeScaleAt(1);
  return { reach: Math.max(...clumps.map(({ x, rx }) => Math.abs(x) + rx)) * scale, top: Math.max(...clumps.map(({ y, ry }) => ry - y)) * scale };
}
/** A palm is thick before it is tall. */
export const girthAt = (m: number, species?: TreeSpecies) => species && isPalm(species) ? 0.06 + 0.94 * ease(0.05, 0.6, m) : 0.045 + 0.955 * Math.pow(clamp(m, 0, 1), 1.3);

type CrownStyle = { gap: number; pad: number; min: number; max: number; squash: number; size: number; cover: number };
/** The species whose leaves sit in clumps at the ends of their limbs. */
export type Crowned = Exclude<TreeSpecies, "pine" | "palm" | "coconut">;
const CROWNS: Record<Crowned, CrownStyle> = {
  oak: { gap: 19, pad: 8.5, min: 13.5, max: 24, squash: 0.84, size: 11.4, cover: 4 },
  blossom: { gap: 19, pad: 8.5, min: 13, max: 23, squash: 0.76, size: 10.2, cover: 4 },
  fruit: { gap: 17, pad: 8, min: 12.5, max: 20, squash: 0.9, size: 10.6, cover: 4 },
  banyan: { gap: 18, pad: 8.5, min: 13.5, max: 25, squash: 0.7, size: 10.8, cover: 4.2 },
  acacia: { gap: 17, pad: 8, min: 12.5, max: 21, squash: 0.44, size: 9.4, cover: 4.4 },
  olive: { gap: 17, pad: 8, min: 12, max: 20, squash: 0.82, size: 10.6, cover: 3.9 },
  maple: { gap: 18, pad: 8.5, min: 13, max: 23, squash: 0.88, size: 11.6, cover: 4 },
  juniper: { gap: 16, pad: 7, min: 10.5, max: 17, squash: 0.78, size: 10.5, cover: 4 },
  willow: { gap: 14, pad: 7, min: 12.5, max: 17, squash: 0.7, size: 13.5, cover: 2.4 },
};
/** The open middle of a Heart Arch stays free of leaves. */
const PORTAL = { x: 0, y: -44, rx: 13, ry: 21 };

/** Places leaves evenly on a disc and gives them out in a random order, so a young clump is thin and not half empty. */
function fillDisc(count: number, size: number, rng: Rng, upright: boolean): Spray[] {
  const sprays = Array.from({ length: count }, (_, k): Spray => {
    const far = Math.sqrt((k + 0.5) / count) * 0.96, angle = k * 2.39996 + rng() * 0.5;
    return {
      u: Math.cos(angle) * far, v: Math.sin(angle) * far,
      size: size * mix(0.84, 1.2, rng()) * (1 - 0.16 * far),
      rot: upright ? Math.cos(angle) * far * -0.5 + (rng() - 0.5) * 0.3 : rng() * Math.PI * 2,
      tone: rng() - 0.5, stamp: Math.floor(rng() * 3),
    };
  });
  for (let i = sprays.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [sprays[i], sprays[j]] = [sprays[j], sprays[i]];
  }
  return sprays;
}

/**
 * Gathers the ends of the branches into clumps that lie on each other like the scales of a fish: the lower ones
 * in front. On a willow the upper ones are in front, because their twigs hang over the others.
 */
export function growClumps(branches: readonly BranchSegment[], species: Crowned, mutation: TreeMutation, rng: Rng): LeafClump[] {
  const style = CROWNS[species];
  const parents = new Set(branches.map((seg) => seg.parent));
  const ends = branches.flatMap((seg, index) => seg.depth >= 2 || seg.depth === 1 && !parents.has(index) ? [index] : []);
  if (ends.length === 0) return [];
  const at = (index: number) => ({ x: branches[index].x1, y: branches[index].y1 });
  const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

  // The next clump starts at the end that is farthest from all others, until every end has one near it.
  const middles = [at(ends.reduce((top, index) => branches[index].y1 < branches[top].y1 ? index : top))];
  while (middles.length < 24) {
    let lone = middles[0], reach = 0;
    for (const index of ends) {
      const nearest = Math.min(...middles.map((middle) => far(middle, at(index))));
      if (nearest > reach) { reach = nearest; lone = at(index); }
    }
    if (reach < style.gap) break;
    middles.push(lone);
  }
  let groups: number[][] = [];
  for (let round = 0; round < 3; round++) {
    groups = middles.map(() => []);
    for (const index of ends) {
      let best = 0;
      middles.forEach((middle, k) => { if (far(middle, at(index)) < far(middles[best], at(index))) best = k; });
      groups[best].push(index);
    }
    groups.forEach((group, k) => {
      if (group.length > 0) middles[k] = { x: group.reduce((sum, i) => sum + at(i).x, 0) / group.length, y: group.reduce((sum, i) => sum + at(i).y, 0) / group.length };
    });
  }

  const clumps: LeafClump[] = [];
  const add = ({ x, y }: Point, group: number[], reach: number) => {
    let r = clamp(reach + style.pad, style.min, style.max);
    if (mutation === "heart_arch") {
      const away = Math.hypot((x - PORTAL.x) / PORTAL.rx, (y - PORTAL.y) / PORTAL.ry);
      if (away < 1) return;
      r = Math.min(r, Math.max(8, (away - 1) * PORTAL.rx * 1.5 + 6));
    }
    const count = Math.round(style.cover * Math.PI * r * r * style.squash / (0.55 * style.size * style.size));
    clumps.push({ x, y, rx: r, ry: r * style.squash, ends: group, sprays: fillDisc(Math.max(9, count), style.size, rng, species === "willow") });
  };
  groups.forEach((group, k) => { if (group.length > 0) add(middles[k], group, Math.max(...group.map((index) => far(middles[k], at(index))))); });
  // No twig stays bare: an end that sticks out of the leaves gets some of its own.
  for (const index of ends) {
    const { x, y } = at(index);
    if (!clumps.some((clump) => Math.hypot((clump.x - x) / clump.rx, (clump.y - y) / clump.ry) < 0.86)) add({ x, y: y - 1 }, [index], 0);
  }
  return clumps.sort((a, b) => species === "willow" ? b.y - a.y : a.y - b.y);
}

/** The rings of boughs of a pine, from the lowest, which the others cover, to the tip. `reach` is the length of a bough to each side. */
export function growSkirts(
  branches: readonly BranchSegment[],
  tiers: readonly { branch: number; at: number; left: number; right: number; height: number; droop: number; top: boolean }[],
  rng: Rng,
): LeafClump[] {
  return tiers.map(({ branch, at, left, right, height, droop, top }) => {
    const anchor = pointOnQuad(branches[branch], at);
    const reach = (left + right) / 2, x = anchor.x + (right - left) / 2;
    const sprays: Spray[] = [];
    const size = clamp(height * 0.92, 8, 17);
    for (const v of [1, 0.62, 0.26]) {
      const wide = reach * mix(0.3, 1, v), count = Math.max(2, Math.round((wide * 2) / (size * 0.4)));
      for (let i = 0; i <= count; i++) {
        const u = clamp((i / count) * 2 - 1 + (rng() - 0.5) * 0.12, -1, 1);
        sprays.push({ u, v: v + (rng() - 0.5) * 0.12, size: size * mix(0.86, 1.16, rng()) * (1 - 0.16 * Math.abs(u)), rot: -u * 0.98 + (rng() - 0.5) * 0.24, tone: rng() - 0.5, stamp: Math.floor(rng() * 3) });
      }
    }
    // The last ring sits at the tip and has a shoot that points up.
    if (top) sprays.push({ u: 0, v: -0.12, size: size * 0.8, rot: Math.PI, tone: 0.3, stamp: 0 });
    return { x, y: anchor.y, rx: reach, ry: height, ends: [branch], skirt: { at, droop, top }, sprays };
  });
}

/** How many leaves of a crown are out, 0 to 1. The first ones open while the seed leaves are still on the stem. */
const crownAge = (m: number) => 0.5 * ease(0.1, 0.4, m) + 0.5 * ease(0.26, 0.9, m);

/** How far leaf `i` of `count` is open. Several open at a time, each slowly, so that a crown fills without a jump. */
export function leafOpen(i: number, count: number, full: number) {
  const together = Math.max(5, count * 0.24);
  return ease(0, 1, (full * (count + together) - i) / together);
}

/** A clump when the tree has grown to `m`. `full` says how many of its leaves are out, 0 to 1, and `leaf` how large the boughs of a pine are. */
export type LiveClump = { x: number; y: number; rx: number; ry: number; full: number; leaf: number; /** The rib of a feather of a palm. */ rib?: Rib };

/** `sag` is how far the feathers of a palm hang because it withers. */
export function clumpAt(tree: Pick<ProceduralTree, "branches">, clump: LeafClump, m: number, sag = 0): LiveClump {
  if (tree.branches[clump.ends[0]].frond) {
    const { rib, open, size } = ribAt(tree.branches, clump.ends[0], m, sag), { x, y } = pointOnQuad(rib, 0.5);
    return { x, y, rx: Math.abs(rib.x1 - rib.x0) / 2 + 5 * open * size, ry: Math.max(Math.abs(rib.y1 - rib.y0) / 2, 4 * open * size) + 5 * open * size, full: open, leaf: open * size, rib };
  }
  if (clump.skirt) {
    const { at, top } = clump.skirt, seg = tree.branches[clump.ends[0]];
    const passed = seg.startM + (seg.endM - seg.startM) * at;
    // The ring widens while the tip climbs away from it, so a pine is a cone at every age.
    const wide = Math.pow(clamp((m - passed) / Math.max(0.12, 0.74 - passed), 0, 1), 0.55);
    const anchor = pointOnQuad(seg, at), aside = (clump.x - anchor.x) * wide;
    if (!top) return { x: anchor.x + aside, y: anchor.y, rx: clump.rx * wide, ry: clump.ry * mix(0.2, 1, Math.pow(wide, 0.7)), full: wide > 0 ? 1 : 0, leaf: clamp(wide, 0.42, 1) };
    // The last ring climbs with the tip, and the others come out from under it. On the way up it is wide and short, but never larger than in the end.
    const tip = tipAt(tree.branches, clump.ends[0], m, at), rx = mix(6, clump.rx, wide);
    return { x: tip.x + aside, y: tip.y, rx, ry: Math.min(mix(11, clump.ry, wide), clump.rx * clump.ry / rx), full: 1, leaf: mix(Math.min(1, 9.5 / clump.ry), 1, wide) };
  }
  let x = 0, y = 0;
  for (const end of clump.ends) {
    const tip = tipAt(tree.branches, end, m);
    x += tip.x;
    y += tip.y;
  }
  const size = mix(0.42, 1, ease(0.1, 0.46, m));
  return { x: x / clump.ends.length, y: y / clump.ends.length, rx: clump.rx * size, ry: clump.ry * size, full: crownAge(m), leaf: 1 };
}

/** Where a place in a clump lies. */
export function placeIn(live: Pick<LiveClump, "x" | "y" | "rx" | "ry">, u: number, v: number, droop = 0): Point {
  return droop
    ? { x: live.x + u * live.rx * mix(0.3, 1, v), y: live.y + v * live.ry * (1 - 0.3 * u * u) + droop * (live.rx / 36) * Math.pow(Math.abs(u), 1.6) * mix(0.4, 1, v) }
    : { x: live.x + u * live.rx, y: live.y + v * live.ry };
}

export function hangStrands(clumps: readonly LeafClump[], rng: Rng): WillowStrand[] {
  const strands: WillowStrand[] = [];
  const reach = Math.max(1, ...clumps.map((clump) => Math.abs(clump.x) + clump.rx));
  clumps.forEach((clump, index) => {
    for (const back of [true, false]) {
      const count = Math.round(clump.rx / (back ? 3.6 : 2.3));
      for (let i = 0; i < count; i++) {
        const u = clamp((count > 1 ? (i / (count - 1)) * 2 - 1 : 0) * 0.94 + (rng() - 0.5) * 0.24, -1, 1);
        const v = back ? mix(-0.2, 0.3, rng()) : mix(0.05, 0.62, rng()) * Math.sqrt(Math.max(0.1, 1 - u * u));
        // The curtain opens in the middle, where the trunk is, and nearly sweeps the grass at the sides.
        const x = clump.x + u * clump.rx, side = Math.min(1, Math.abs(x) / reach);
        const hem = -mix(34, 9, Math.pow(side, 0.8)) - rng() * 17;
        const length = clamp(hem - (clump.y + v * clump.ry), 15, 84) * mix(0.8, 1, rng());
        strands.push({ clump: index, u, v, length, tone: rng() - 0.5, back, phase: rng() * Math.PI * 2, stamp: Math.floor(rng() * 3) });
      }
    }
  });
  return strands;
}

/** Hangs flowers and fruit in the crown. They keep a little away from each other. */
export function decorate(clumps: readonly LeafClump[], species: TreeSpecies, colors: TreeColorVariant, rng: Rng, self?: TreeSelf["bears"]): TreeAdornment[] {
  const fruit = colors.adornmentKind === "fruit";
  const plain = bearsOf(colors.bears), size = plain.size * (self?.size ?? 1), many = plain.many * (self?.many ?? 1);
  const most = Math.round((species === "blossom" ? 58 : species === "fruit" ? 34 : species === "pine" ? 11 : 16) * many);
  const apart = (species === "blossom" ? 6.5 : species === "fruit" ? 9.5 : 13) / Math.sqrt(many);
  const found: TreeAdornment[] = [];
  if (clumps.length === 0) return found;
  const sum = clumps.reduce((total, clump) => total + clump.rx * clump.ry, 0);
  for (let tries = 0; tries < most * 9 && found.length < most; tries++) {
    let pick = rng() * sum, clump = 0;
    while (clump < clumps.length - 1 && (pick -= clumps[clump].rx * clumps[clump].ry) > 0) clump++;
    const { skirt } = clumps[clump];
    const u = mix(-0.8, 0.8, rng());
    // Fruit hangs below the leaves that carry it, flowers look at the light.
    const v = skirt ? mix(0.62, 1.02, rng()) : (fruit ? mix(-0.25, 0.9, rng()) : mix(-0.85, 0.6, rng())) * Math.sqrt(1 - u * u);
    const { x, y } = placeIn(clumps[clump], u, v, skirt?.droop);
    if (found.some((other) => Math.hypot(other.x - x, other.y - y) < apart)) continue;
    // Flowers have two colors on one tree. Fruit has one, and is more or less ripe.
    const roll = rng(), swap = !fruit && roll < 0.38, first = fruit ? lerpColor(colors.adornmentPrimary, colors.adornmentSecondary, roll * 0.32) : colors.adornmentPrimary;
    found.push({
      kind: colors.adornmentKind, x, y, clump, u, v,
      r: size * (species === "pine" ? mix(1.8, 2.4, rng()) : fruit ? mix(2.8, 3.8, rng()) : species === "blossom" ? mix(2.5, 3.8, rng()) : mix(1.7, 2.4, rng())),
      rot: rng() * Math.PI * 2,
      color: swap ? colors.adornmentSecondary : first,
      secondary: swap ? colors.adornmentPrimary : colors.adornmentSecondary,
      center: colors.adornmentCenter,
      appearM: mix(0.66, 0.92, rng()),
    });
  }
  // On some trees all of them are alike, on others no two.
  if (self) for (const item of found) {
    const hue = (rng() - 0.5) * self.mixed * (fruit ? 30 : 64);
    Object.assign(item, { color: shiftColor(item.color, { hue }), secondary: shiftColor(item.secondary, { hue }) });
  }
  return found;
}

/** Bends a tree that leans too far back over its roots, so its crown stays in the picture. */
export function standUp(branches: BranchSegment[], points: readonly Point[], most: number) {
  const ends = branches.filter((seg) => seg.depth >= 2);
  if (ends.length === 0) return;
  const left = Math.min(...ends.map((seg) => seg.x1)), right = Math.max(...ends.map((seg) => seg.x1));
  const top = Math.min(...branches.map((seg) => seg.y1));
  const middle = (left + right) / 2, over = middle - clamp(middle, -most, most);
  const narrow = Math.min(1, 78 / Math.max(1, (right - left) / 2));
  const bend = (point: Point) => {
    const high = clamp(point.y / top, 0, 1.1);
    return (point.x - over * high * (2 - high)) * mix(1, narrow, Math.min(1, high * 2));
  };
  for (const seg of branches) {
    [seg.x0, seg.cx, seg.x1] = [bend({ x: seg.x0, y: seg.y0 }), bend({ x: seg.cx, y: seg.cy }), bend({ x: seg.x1, y: seg.y1 })];
  }
  for (const point of points) point.x = bend(point);
}
