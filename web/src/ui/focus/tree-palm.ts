/** The palms, with dates or with coconuts: a trunk without limbs, and a crown of long feathers at its top that climbs while they open. Pure. */
import { lerpColor } from "./garden-palette";
import type { AerialRoot, BranchSegment, TreeAdornment, TreeColorVariant, TreeMutation, TreeSpecies } from "./garden-pcg";
import { bearsOf } from "./tree-bears";
import { clamp, ease, mix, pointOnQuad, type LeafClump, type Spray } from "./tree-crown";
import { shiftColor, type TreeSelf } from "./tree-self";

export const isPalm = (species: TreeSpecies) => species === "palm" || species === "coconut";

type Rng = () => number;
type Point = { x: number; y: number };
const range = (rng: Rng, from: number, to: number) => from + rng() * (to - from);

/**
 * A feather of the crown, seen from the front. `side` is the way it goes, `rise` how steep it starts (in radians over the
 * horizon), `bow` how far its tip sinks, `near` how close it is to the viewer (-1 to 1), and `long` its length on the picture.
 */
export type Frond = { side: -1 | 1; rise: number; long: number; bow: number; near: number };

const UPRIGHT = 1.42, HANGING = -1.2;
/** The rib of a feather as a curve from (x, y). A new one stands upright and sinks into its place. `sag`: how far it hangs because the tree withers. */
export function ribOf({ side, rise, long, bow }: Frond, { x, y }: Point, open: number, size: number, sag: number) {
  const steep = mix(mix(UPRIGHT, rise, ease(0.1, 1, open)), HANGING, sag * 0.7), reach = long * size * open * (1 - 0.12 * sag);
  const flat = Math.cos(steep), up = Math.sin(steep), sink = reach * (bow * open + 0.18 * sag) * (0.35 + 0.65 * Math.abs(flat));
  return { x0: x, y0: y, cx: x + side * flat * reach * 0.56, cy: y - up * reach * 0.62 - sink * 0.1, x1: x + side * flat * reach, y1: y - up * reach + sink };
}
export type Rib = ReturnType<typeof ribOf>;

/** Where a leaflet of a feather lies and which way it points. `u` is its place along the rib, and `v` its side. */
export function leafletAt(rib: Rib, { u, v, rot }: Pick<Spray, "u" | "v" | "rot">, size: number) {
  const foot = pointOnQuad(rib, u), on = pointOnQuad(rib, Math.min(1, u + 0.04)), back = pointOnQuad(rib, Math.max(0, u - 0.04));
  const way = Math.atan2(on.y - back.y, on.x - back.x), turn = way + v * mix(1.02, 0.34, u) + rot;
  // The leaflets are soft: their tips hang a little.
  const hang = turn + 0.16 * Math.cos(turn);
  return { x: foot.x + Math.cos(hang) * size * 0.47, y: foot.y + Math.sin(hang) * size * 0.47, rot: hang };
}

/** When each part of the trunk has grown: the crown sits on the ground for a while, as on a real palm. */
const CLIMB = [0.02, 0.34, 0.54, 0.73, 0.9] as const;

export function growPalm({ rng, coco, mutation, stature, wide, trunkW, lean }: { rng: Rng; /** A coconut palm: slender, leaning, with fewer and softer feathers. */ coco: boolean; mutation: TreeMutation; stature: number; wide: number; trunkW: number; lean: -1 | 1 }) {
  const branches: BranchSegment[] = [], clumps: LeafClump[] = [], hearts: number[] = [], roots: AerialRoot[] = [], tips: Point[] = [];
  const twins = mutation === "twin_trunks" || mutation === "heart_arch", old = mutation === "ancient_banyan";
  const tall = clamp(range(rng, 68, 84) * clamp(stature, 0.8, 1.14) * (coco ? 1.34 : 1), 58, coco ? 114 : 92), sway = coco ? lean * range(rng, 20, 33) : range(rng, -9, 9), curl = range(rng, 4, 9) * (coco ? -lean : lean);
  for (const side of twins ? [-1, 1] as const : [0] as const) {
    const high = tall * (mutation === "twin_trunks" && side > 0 ? 0.74 : mutation === "windswept" ? 0.84 : 1);
    /** The line of the trunk, from 0 at the ground to 1 at the crown. */
    const line = (f: number): Point => ({
      x: mutation === "windswept" ? lean * (7 * f + 30 * f * f)
        : mutation === "twisted_spiral" ? lean * 15 * Math.sin(f * 6.6) * (1 - 0.45 * f)
          : mutation === "twin_trunks" ? side * (3 + 25 * Math.pow(f, 1.25))
            : mutation === "heart_arch" ? side * 27 * Math.sin(Math.PI * Math.pow(f, 1.4) * 0.94)
              : sway * f * f + curl * Math.sin(f * Math.PI),
      y: -high * f,
    });
    const thick = trunkW * (twins ? 0.82 : old ? 1.35 : 1) * (coco ? 0.5 : 1), foot = coco ? 1.45 : 1;
    let last = -1;
    for (let i = 0; i < 4; i++) {
      const from = line(i / 4), to = line((i + 1) / 4), half = line((i + 0.5) / 4);
      last = branches.push({
        x0: from.x, y0: from.y, cx: 2 * half.x - (from.x + to.x) / 2, cy: 2 * half.y - (from.y + to.y) / 2, x1: to.x, y1: to.y,
        w0: thick * (1 - 0.05 * i) * (i ? 1 : foot), w1: thick * (1 - 0.05 * (i + 1)), depth: i ? 1 : 0, startM: CLIMB[i], endM: CLIMB[i + 1], parent: last, at: i ? 1 : 0,
      }) - 1;
    }
    const top = line(1), count = Math.round(range(rng, 17, 23) * (coco ? 0.76 : 1)) - (twins ? 5 : 0) + (old ? 5 : 0), first = rng() * 6.28, long = clamp(range(rng, 43, 51) * wide * (coco ? 0.98 : 1), 36, 58) * (twins ? 0.82 : old ? 1.08 : 1);
    const fronds = Array.from({ length: count }, (_, i): Frond & { from: number } => {
      // Around the trunk in steps of the golden angle, the youngest upright in the middle and the oldest hanging.
      const age = (i + 0.5) / count, turn = first + i * 2.39996, steep = mix(1.3, coco ? -0.34 : -0.62, Math.pow(age, 0.86)) + (rng() - 0.5) * 0.18;
      const near = Math.cos(steep) * Math.sin(turn), flat = Math.cos(steep) * Math.cos(turn) * 1.06
        + (mutation === "windswept" ? lean * 0.5 : mutation === "heart_arch" ? side * 0.34 : mutation === "twin_trunks" ? side * 0.12 : 0);
      const up = Math.sin(steep) * (mutation === "windswept" ? 0.72 : 1) - 0.12 * near;
      return {
        side: flat < 0 ? -1 : 1, rise: Math.atan2(up, Math.abs(flat)), long: long * clamp(Math.hypot(flat, up), 0.62, 1.12) * range(rng, 0.93, 1.07),
        bow: range(rng, 0.24, 0.42) + (coco ? 0.13 : 0), near, from: 0.07 + 0.6 * Math.pow(age, 0.9),
      };
    });
    // Those at the back first, so that the near ones lie on them.
    for (const { from, ...frond } of fronds.sort((a, b) => a.near - b.near)) {
      const rib = ribOf(frond, top, 1, 1, 0), index = branches.push({ ...rib, w0: 2, w1: 0.5, depth: 2, startM: from, endM: from + 0.26, parent: last, at: 1, frond }) - 1;
      if (Math.abs(rib.x1) > 14) tips.push({ x: rib.x1, y: rib.y1 });
      const pairs = Math.round(frond.long / (coco ? 3.5 : 2.9)), sprays: Spray[] = [];
      for (let k = 0; k < pairs; k++) {
        const u = mix(0.13, 1, k / (pairs - 1)), full = Math.pow(Math.sin(Math.PI * mix(0.17, 0.9, u)), 0.55);
        for (const v of [-1, 1]) sprays.push({ u, v, size: frond.long * (coco ? 0.4 : 0.35) * full * range(rng, 0.9, 1.1), rot: (rng() - 0.5) * 0.2, tone: rng() - 0.5, stamp: Math.floor(rng() * 3) });
      }
      const middle = pointOnQuad(rib, 0.5);
      clumps.push({ x: middle.x, y: middle.y, rx: Math.abs(rib.x1 - rib.x0) / 2 + 5, ry: Math.max(Math.abs(rib.y1 - rib.y0) / 2, 4) + 5, ends: [index], sprays });
    }
    // The dates hang out of the middle of the crown.
    hearts.push(clumps.push({ x: top.x, y: top.y, rx: 11, ry: 10, ends: [last], sprays: [] }) - 1);
    if (old) for (let i = 0; i < 7; i++) {
      const x = top.x + (i - 3) * 6.5 + range(rng, -2, 2);
      roots.push({ x, y: top.y + 2 + Math.abs(i - 3), len: range(rng, 22, 52) });
    }
  }
  return { branches, clumps, hearts, roots, tips };
}

/** Bunches of dates or nuts around the top of the trunk. */
export function hangDates(clumps: readonly LeafClump[], hearts: readonly number[], colors: TreeColorVariant, rng: Rng, self?: TreeSelf["bears"]): TreeAdornment[] {
  const plain = bearsOf(colors.bears), count = Math.max(2, Math.round((hearts.length > 1 ? 4 : 6) * plain.many * (self?.many ?? 1)));
  return hearts.flatMap((clump) => Array.from({ length: count }, (_, i): TreeAdornment => {
    const u = clamp(((i + 0.5) / count * 2 - 1) * 0.94 + (rng() - 0.5) * 0.12, -0.95, 0.95), v = 0.26 * (1 - u * u) + rng() * 0.08, { x, y, rx, ry } = clumps[clump], hue = self ? (rng() - 0.5) * self.mixed * 24 : 0;
    return {
      kind: colors.adornmentKind, x: x + u * rx, y: y + v * ry, clump, u, v, r: range(rng, 2.7, 3.5) * plain.size * (self?.size ?? 1), rot: u * 3,
      // Some bunches are riper than others.
      color: shiftColor(lerpColor(colors.adornmentPrimary, colors.adornmentSecondary, rng() * 0.45), { hue }), secondary: shiftColor(colors.adornmentSecondary, { hue }), center: colors.adornmentCenter,
      appearM: mix(0.74, 0.92, rng()),
    };
  }));
}
