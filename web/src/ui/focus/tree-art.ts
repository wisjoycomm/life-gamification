import { secondAt, secondLeaves } from "./tree-self";
import type { Container, Graphics, Sprite, Texture } from "pixi.js";
import { lerpColor, WITHERED_COLORS } from "./garden-palette";
import { COLOR_SHOWS, type BranchSegment, type ProceduralTree, type TreeAdornment } from "./garden-pcg";
import { drawPlantedSeed } from "./garden-shapes";
import { leafShapeOf, type LeafStampBook } from "./leaf-stamps";
import { isPalm, leafletAt } from "./tree-palm";
import { branchGrowth, clamp, clumpAt, ease, girthAt, leafOpen, mix, placeIn, pointOnQuad, tipAt, treeScaleAt, type LiveClump, type WillowStrand } from "./tree-crown";

export type TreeLook = {
  /** Growth, 0 to 1. */
  m: number;
  /** How withered it is, 0 to 1. On the way every leaf turns brown, hangs and falls in its own time. */
  wilt?: number;
  /** How far a dead tree has dried up, 0 to 1: it bends, shrinks and loses its last leaves. */
  husk?: number;
  /** How much snow lies on it, 0 to 1. */
  snow?: number;
  /** It is coming back, 0 to 1: what grows again is fresh and not dry. */
  fresh?: number;
  /** The way to the light. Up is negative. */
  light: { x: number; y: number };
  /** What the hour and the weather make of a color. */
  shade?: (color: number) => number;
};

/** A leaf sprite and where it rests. `left` is how much of it was not shaken off, and `wait` the seconds until that grows again. */
export type LeafView = { sprite: Sprite; x: number; y: number; rot: number; scaleX: number; scaleY: number; color: number; left: number; wait: number; clump: number };
export type ClumpView = { view: Container; x: number; y: number; r: number; /** A feather of a palm: it hardly leaves its place, and turns around it. */ feather: boolean };
export type StrandView = { sprite: Sprite; phase: number; length: number };

type Point = { x: number; y: number };
/** One cut through a branch: its middle, the way across it, and how thick it is to either side. */
type Cut = Point & { nx: number; ny: number; left: number; right: number };

/** The gray of wood that has been dead for long. */
const DEAD_WOOD = 0x8f8578;
const DEAD_LEAVES = [0x574738, WITHERED_COLORS.leafDark, 0x937150, 0xb59a75] as const;
/** The first leaves of every tree are green. The color of its own comes with the crown. */
const FIRST_LEAVES = [0x3b7a48, 0x5a9e54, 0x86c169, 0xb8df8c] as const;
/** The same number for the same tree every time, without a list of dice. */
const dice = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Where each color of a leaf lies between the cool shadow inside a crown and the sun on top of it. */
const STEPS = [-0.02, 0.14, 0.36, 0.6, 0.82, 1.08] as const;
/** The four colors of a leaf with a cool shadow under them and warm sunlight over them. */
function lightScale(colors: readonly number[], shade: (color: number) => number, withered: boolean, sun = 0xf6f07c) {
  const cool = lerpColor(colors[0], 0x0f2a3d, withered ? 0.1 : 0.34), warm = lerpColor(colors[3], sun, withered ? 0.12 : 0.36);
  return [cool, ...colors, warm].map(shade);
}
function ramp(scale: readonly number[], light: number) {
  let i = 0;
  while (i < STEPS.length - 2 && light > STEPS[i + 1]) i++;
  return lerpColor(scale[i], scale[i + 1], clamp((light - STEPS[i]) / (STEPS[i + 1] - STEPS[i]), 0, 1));
}

/** `fork` is where the last limb leaves a branch, and how thick that limb is. The branch ends there and hands its wood on. */
function cutsOf(seg: BranchSegment, grown: number, scale: number, girth: number, bare: boolean, fork?: { at: number; w: number }): Cut[] {
  const t = Math.min(grown, fork?.at ?? 1);
  const steps = [16, 10, 7, 5, 4][Math.min(seg.depth, 4)];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const along = i / steps, u = along * t, inv = 1 - u;
    const { x, y } = pointOnQuad(seg, u);
    const dx = inv * (seg.cx - seg.x0) + u * (seg.x1 - seg.cx) || seg.x1 - seg.x0, dy = inv * (seg.cy - seg.y0) + u * (seg.y1 - seg.cy) || -1;
    const long = Math.hypot(dx, dy) || 1;
    const own = mix(seg.w0, seg.w1, 1 - Math.pow(1 - u, 1.4));
    const thick = (fork ? mix(own, Math.min(own, fork.w), ease(fork.at - 0.4, fork.at, u)) : own) / 2 * girth;
    // A tip that still grows is pointed, and so is a twig that carries nothing.
    const point = mix(1, 0.3 + 0.7 * t, along) * (bare ? mix(1, 0.35, along * along) : 1);
    const r = Math.max(0.42, thick * point);
    return { x: x * scale, y: y * scale, nx: -dy / long, ny: dx / long, left: r, right: r };
  });
}

const across = (cut: Cut, offset: number): Point => {
  const r = offset < 0 ? cut.left : cut.right;
  return { x: cut.x + cut.nx * r * offset, y: cut.y + cut.ny * r * offset };
};
/** The part of a branch between two lines along it. -1 is its left edge and 1 its right edge. */
function band(g: Graphics, cuts: readonly Cut[], from: number, to: number, first = 0) {
  const points: number[] = [];
  for (let i = first; i < cuts.length; i++) { const p = across(cuts[i], from); points.push(p.x, p.y); }
  for (let i = cuts.length - 1; i >= first; i--) { const p = across(cuts[i], to); points.push(p.x, p.y); }
  return g.poly(points);
}

/** A band that fades where a branch leaves another (`first` is not 0) and where it ends, so that no edge shows there. */
function softBand(g: Graphics, cuts: readonly Cut[], from: number, to: number, first: number, color: number, alpha: number) {
  const steps = cuts.length > 9 ? 4 : cuts.length > 6 ? 2 : 1;
  for (let i = 0; i < steps; i++) band(g, cuts.slice(0, cuts.length - i), from, to, first && first + i).fill({ color, alpha: 1 - Math.pow(1 - alpha, 1 / steps) });
}

/** The bark of each kind of tree, drawn along a thick branch. */
function paintBark(g: Graphics, cuts: readonly Cut[], style: ProceduralTree["barkStyle"], seed: number, dark: number, light: number, first: number) {
  const thick = Math.max(...cuts.map((cut) => cut.left));
  if (thick < 2.4) return;
  const line = (offset: number, from: number, to: number, color: number, width: number, alpha: number, wave: number) => {
    const a = Math.max(first, Math.round(from * (cuts.length - 1))), b = Math.round(to * (cuts.length - 1));
    if (b - a < 1) return;
    for (let i = a; i <= b; i++) {
      const p = across(cuts[i], offset + Math.sin(i * 1.3 + seed + offset * 9) * wave);
      if (i === a) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    }
    g.stroke({ color, width, alpha, cap: "round", join: "round" });
  };
  const thin = clamp(thick * 0.1, 0.4, 0.95);
  if (style === "scarred") {
    // Every feather that falls leaves a thin ring, close together at the top.
    for (let i = Math.max(1, first), k = 0; i < cuts.length; i++) for (const t of [0, 0.5]) {
      const a = cuts[i - 1], b = cuts[i], cut: Cut = { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), nx: mix(a.nx, b.nx, t), ny: mix(a.ny, b.ny, t), left: mix(a.left, b.left, t), right: mix(a.right, b.right, t) };
      const p = across(cut, -0.98), q = across(cut, 0.98), low = cut.left * (0.34 + 0.14 * dice(seed + k++));
      g.moveTo(p.x, p.y).quadraticCurveTo(cut.x, cut.y + low, q.x, q.y).stroke({ color: dark, width: thin * 0.95, alpha: 0.5, cap: "round" });
      g.moveTo(p.x, p.y + thin).quadraticCurveTo(cut.x, cut.y + low + thin, mix(p.x, q.x, 0.62), mix(p.y, q.y, 0.62) + low * 0.5 + thin).stroke({ color: light, width: thin * 0.7, alpha: 0.4, cap: "round" });
    }
    return;
  }
  if (style === "ringed") {
    // What is left of the old feathers: rows of stubs that go around the trunk and stand out at its sides.
    const far = [0];
    for (let i = 1; i < cuts.length; i++) far.push(far[i - 1] + Math.hypot(cuts[i].x - cuts[i - 1].x, cuts[i].y - cuts[i - 1].y));
    const step = thick * 0.62, at = (d: number): Cut => {
      let i = 1;
      while (i < cuts.length - 1 && far[i] < d) i++;
      const t = clamp((d - far[i - 1]) / Math.max(0.01, far[i] - far[i - 1]), 0, 1), a = cuts[i - 1], b = cuts[i];
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), nx: mix(a.nx, b.nx, t), ny: mix(a.ny, b.ny, t), left: mix(a.left, b.left, t), right: mix(a.right, b.right, t) };
    };
    for (let row = 0, d = far[Math.min(first, far.length - 1)] + step * 0.4; d < far[far.length - 1]; d += step, row++) {
      const cut = at(d), up = at(d + step * 1.05), low = at(Math.max(0, d - step * 0.35)), shift = row % 2 ? 0.25 : 0;
      for (const side of [-1, 1]) {
        const a = across(low, side * 0.9), b = across(up, side * 0.94), tip = across(up, side * (1.14 + 0.12 * dice(seed + row * 3.1 + side)));
        g.poly([a.x, a.y, tip.x, tip.y, b.x, b.y]).fill(side < 0 ? light : dark);
      }
      for (let k = -2; k <= 2; k++) {
        const from = (k + shift) * 0.5 - 0.25, mid = from + 0.25, to = from + 0.5;
        if (to < -0.95 || from > 0.95) continue;
        const a = across(up, clamp(from, -0.96, 0.96)), b = across(low, clamp(mid, -0.96, 0.96)), c = across(up, clamp(to, -0.96, 0.96)), m = across(cut, clamp(mid, -0.96, 0.96));
        g.poly([a.x, a.y, b.x, b.y, c.x, c.y, m.x, m.y]).fill({ color: light, alpha: 0.24 + 0.2 * dice(seed + row + k * 2.7) });
        g.moveTo(a.x, a.y).quadraticCurveTo(mix(a.x, b.x, 0.8), mix(a.y, b.y, 0.8), b.x, b.y).quadraticCurveTo(mix(c.x, b.x, 0.8), mix(c.y, b.y, 0.8), c.x, c.y).stroke({ color: dark, width: thin * 1.1, alpha: 0.6, cap: "round" });
      }
    }
    return;
  }
  if (style === "scaly" || style === "lenticel") {
    const rows = Math.round(cuts.length * 0.9);
    for (let row = first + 1; row < rows; row++) {
      const cut = cuts[row];
      for (const k of [0, 1]) {
        const roll = dice(seed + row * 3.7 + k * 11.3), from = mix(-0.8, 0.35, roll), to = from + mix(0.3, 0.62, dice(seed + row + k * 5.1));
        const a = across(cut, from), b = across(cut, Math.min(0.88, to)), sag = style === "scaly" ? 1.3 : 0.25;
        g.moveTo(a.x, a.y).quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y)
          .stroke({ color: style === "scaly" ? dark : light, width: thin, alpha: style === "scaly" ? 0.42 : 0.5, cap: "round" });
      }
    }
    return;
  }
  const count = Math.min(7, Math.round(thick * (style === "orchard" ? 0.5 : 0.72)) + 1);
  for (let k = 0; k < count; k++) {
    const offset = mix(-0.74, 0.74, (k + 0.5) / count) + (dice(seed + k) - 0.5) * 0.16;
    const from = dice(seed + k * 2.3) * 0.36, to = mix(0.6, 1, dice(seed + k * 4.1)), wave = style === "gnarled" ? 0.09 : 0.045;
    line(offset, from, to, dark, thin * 1.15, 0.4, wave);
    line(offset + 0.09, from + 0.05, to - 0.06, light, thin * 0.8, 0.3, wave);
  }
}

/**
 * Draws a tree at any age into layers that lie on each other in this order. The garden moves them,
 * the forest and the collection take a picture of them. Everything rests on (0, 0), the foot of the trunk.
 */
export function createTreeArt(pixi: Pick<typeof import("pixi.js"), "Container" | "Graphics" | "Sprite">, stamps: LeafStampBook) {
  const back = new pixi.Container(), wood = new pixi.Graphics(), sprouts = new pixi.Container(), crown = new pixi.Container();
  const spare: Sprite[] = [];
  let used = 0, boughs: Cut[][] = [];
  const art = {
    back, wood, sprouts, crown,
    leaves: [] as LeafView[],
    clumps: [] as ClumpView[],
    strands: [] as StrandView[],
    scale: 1,
    /** How far the crown reaches to a side. */
    reach: 0,
    live: [] as LiveClump[],
    /** Where a flower or a fruit is now. */
    placeOf(tree: ProceduralTree, item: TreeAdornment) {
      const live = art.live[item.clump];
      const { x, y } = placeIn(live, item.u, item.v, tree.clumps[item.clump].skirt?.droop);
      return { x: x * art.scale, y: y * art.scale };
    },
    paint,
    destroy() {
      for (const sprite of spare) sprite.destroy();
      for (const layer of [back, wood, sprouts, crown]) layer.destroy({ children: true });
    },
  };

  function put(parent: Container, texture: Texture, x: number, y: number, size: number, rot: number, color: number, alpha = 1): Sprite {
    const sprite = spare[used] ?? (spare[used] = new pixi.Sprite());
    used++;
    sprite.texture = texture;
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.scale.set(size / texture.width);
    sprite.rotation = rot;
    sprite.tint = color;
    sprite.alpha = alpha;
    parent.addChild(sprite);
    return sprite;
  }

  function paint(tree: ProceduralTree, look: TreeLook) {
    const { m, wilt = 0, fresh = 0, husk = 0, snow = 0 } = look;
    const shade = look.shade ?? ((color: number) => color);
    const scale = treeScaleAt(m), girth = girthAt(m, tree.species) * (1 - 0.3 * husk);
    const away = Math.hypot(look.light.x, look.light.y, 0.6);
    const lx = look.light.x / away, ly = look.light.y / away, lz = 0.6 / away;
    back.removeChildren();
    sprouts.removeChildren();
    for (const { view } of art.clumps) { view.removeChildren(); view.destroy(); }
    crown.removeChildren();
    wood.clear();
    used = 0;
    Object.assign(art, { leaves: [], clumps: [], strands: [], scale });

    const snowLit = shade(0xf7faff), snowDim = shade(0xb9c9e2);
    const shape = leafShapeOf(tree.species, tree.colors);
    const { sprays, single, strands } = stamps.of(shape), sag = Math.max(ease(0, 1, wilt) * 0.8, husk);
    const deadColors = lightScale(DEAD_LEAVES, shade, true), sun = shape === "blossom" ? 0xfffaf8 : undefined, leafColors = lightScale(tree.colors.foliage, shade, false, sun);
    const { self } = tree, secondColors = self && lightScale(secondLeaves(tree.colors.foliage, self), shade, false, sun);
    /** The color of a leaf in this light, with so much of the second color. */
    const leafColor = (value: number, second: number) => secondColors && second > 0 ? lerpColor(ramp(leafColors, value), ramp(secondColors, value), second) : ramp(leafColors, value);
    const greens = lightScale(FIRST_LEAVES, shade, false), firstColors = greens.map((color, i) => lerpColor(color, deadColors[i], wilt));
    const greenSprays = shape === "blossom" ? stamps.of("leaf").sprays : sprays;
    const [bark, barkDark, barkLight] = [WITHERED_COLORS.trunk, WITHERED_COLORS.trunkShadow, WITHERED_COLORS.trunkHighlight].map((dead, i) => shade(lerpColor(lerpColor(tree.colors.bark[i], dead, wilt), DEAD_WOOD, 0.45 * husk)));
    // A stem is green until it turns to wood.
    const green = (1 - wilt) * (1 - ease(0.15, 0.42, m));
    const base = lerpColor(bark, firstColors[2], green), dark = lerpColor(barkDark, firstColors[1], green), light = lerpColor(barkLight, firstColors[4], green);
    const limp = wilt > 0 && m < 0.3 ? hangHead(tree, m, wilt) : undefined, dried = husk > 0 ? dryUp(tree, m, husk) : undefined;
    const bow: Bow | undefined = limp && dried ? (place, size) => dried(limp(place, size), size) : dried ?? limp;
    const live = art.live = tree.clumps.map((clump) => {
      const place = clumpAt(tree, clump, m, sag), there = bow?.(place) ?? place;
      if (place.rib && bow) {
        const { x0, y0, cx, cy, x1, y1 } = place.rib, a = bow({ x: x0, y: y0 }), b = bow({ x: cx, y: cy }), c = bow({ x: x1, y: y1 });
        there.rib = { x0: a.x, y0: a.y, cx: b.x, cy: b.y, x1: c.x, y1: c.y };
      }
      return husk > 0 ? { ...there, rx: there.rx * (1 - 0.4 * husk), ry: there.ry * (1 - 0.4 * husk) } : there;
    });

    paintWood(tree, m, scale, girth, base, dark, light, lx, ly, husk, bow);
    if (snow > 0) coverBoughs(snow, snowLit);
    if (m < 0.36) paintSeedling(tree, m, scale, firstColors, single, wilt, (color) => shade(lerpColor(color, WITHERED_COLORS.leafDark, 0.72 * wilt)), bow);

    // How far each clump is from the middle of the crown decides how much light reaches it.
    const shown = live.filter(({ full }) => full > 0);
    const left = Math.min(...shown.map(({ x, rx }) => x - rx)), right = Math.max(...shown.map(({ x, rx }) => x + rx));
    const top = Math.min(...shown.map(({ y, ry }) => y - ry)), bottom = Math.max(...shown.map(({ y, ry }) => y + ry));
    const lit = (clump: LiveClump) =>
      0.25 * (((clump.x - (left + right) / 2) / Math.max(1, (right - left) / 2)) * lx + ((clump.y - (top + bottom) / 2) / Math.max(1, (bottom - top) / 2)) * ly);
    const secondIn = ({ x, y }: Point, roll: number) => self ? secondAt(self, (x - (left + right) / 2) / Math.max(1, (right - left) / 2), (y - (top + bottom) / 2) / Math.max(1, (bottom - top) / 2), roll) : 0;
    art.reach = Math.max(trunkRadius(tree, m) * 1.6, 5 + 20 * m, ...shown.map(({ x, rx }) => (Math.abs(x) + rx) * scale * 0.86));
    const young = mix(1.38, 1, ease(0.12, 0.7, m)), long = ease(0.2, 0.92, m);

    tree.clumps.forEach((clump, k) => {
      const place = live[k];
      if (place.full <= 0) return;
      const { skirt } = clump, open = lit(place), all = clump.sprays.length, { rib } = place, frond = tree.branches[clump.ends[0]].frond;
      // A pine opens its needles ring by ring. Another crown gets more leaves for as long as it grows.
      const out = skirt ? ease(0.1, 0.27, m) : 1;
      if (out <= 0) return;
      // This many leaves still hang on a dead tree.
      const kept = Math.max(3, all * Math.max(0.3, place.full) * (rib ? 0.9 : skirt ? 0.45 : 0.3)) * (1 - (rib ? 0.4 : 0.86) * husk);
      const grown = rib ? place.leaf : skirt ? place.leaf * mix(1.12, 1, m) : young;
      const list = clump.sprays.slice(0, Math.ceil(wilt === 1 ? kept : all)).flatMap((spray, i) => {
        const when = dice(i * 1.7 + k * 5.3), dry = ease(0.35 * when, 0.35 * when + 0.35, wilt) * (i < kept ? 1 : 1 - fresh), fallen = ease(0.4 + 0.45 * when, 0.55 + 0.45 * when, wilt);
        const opened = out * mix(skirt || rib ? 1 : leafOpen(i, all, place.full), clamp(kept - i, 0, 1) * Math.min(1, place.full * 3.3), fallen);
        if (opened <= 0) return [];
        const lies = rib && leafletAt(rib, spray, spray.size * grown), { x, y } = lies ?? placeIn(place, spray.u, spray.v, skirt?.droop);
        const ball = Math.sqrt(Math.max(0, 1 - spray.u * spray.u - spray.v * spray.v));
        // The tips of a pine's boughs are light and lie on the shadow under the next ring.
        const value = lies && frond
          // The side of a feather that looks at the sky shines, and the feathers behind the trunk lie in the shade of the others.
          ? 0.4 + 0.2 * frond.near - 0.24 * Math.sin(lies.rot) * (ly < 0 ? 1 : -1) + 0.14 * Math.cos(lies.rot) * lx + 0.16 * (spray.u - 0.4) + open * 0.8 + spray.tone * 0.22
          : skirt
          ? 0.05 + 0.5 * spray.v + 0.3 * (spray.u * lx + 0.3) + spray.tone * 0.2 + 0.12 * (k / tree.clumps.length) + open * 0.6
          : 0.33 + 0.62 * (spray.u * lx + spray.v * ly + ball * lz) + open + spray.tone * 0.26;
        // Every leaf comes out in fresh green and takes the color of the tree in its own time.
        const from = COLOR_SHOWS + 0.2 * (spray.tone + 0.5), own = ease(from, from + 0.1, m);
        // A green leaf makes room for a flower.
        const flower = shape !== "blossom" || own > 0.5, turning = shape === "blossom" ? 1 - 0.45 * Math.sin(own * Math.PI) : 1;
        const second = secondIn({ x, y }, dice(i * 3.1 + k * 7.7));
        const living = own >= 1 ? leafColor(value, second) : own <= 0 ? ramp(greens, value + 0.12) : shape === "blossom" ? (flower ? leafColor(value + 0.06, second) : ramp(greens, value + 0.06)) : lerpColor(ramp(greens, value + 0.12), leafColor(value, second), own);
        // Snow lies on what looks up.
        const white = snow > 0 ? 0.96 * snow * ease(0.3, 0.6, 0.5 * (0.5 - spray.v * 0.5) + 0.5 * value + spray.tone * 0.12) : 0;
        const snowy = (color: number) => white > 0 ? lerpColor(color, lerpColor(snowDim, snowLit, clamp(value * 1.3 + 0.25, 0, 1)), white) : color;
        return [{
          spray, x: x * scale, y: y * scale + (lies ? 0 : 2.5 * scale * dry), value, picture: (flower ? sprays : greenSprays)[spray.stamp],
          color: snowy(dry > 0 ? lerpColor(living, ramp(deadColors, value), dry) : living), rot: lies ? lies.rot + 0.3 * dry * Math.cos(lies.rot) : skirt ? spray.rot : mix(spray.rot, spray.rot * 0.4 + 0.5, dry),
          size: spray.size * scale * grown * opened * turning * (1 - 0.3 * husk),
        }];
      });
      if (!skirt && !rib && wilt < 0.75 && m > 0.3) {
        // Leaves behind the branches close the gaps with shadow.
        const far = ease(0.3, 0.6, m) * (1 - ease(0.35, 0.75, wilt));
        for (const { spray, size, picture } of list.slice(0, Math.ceil(clump.rx / 1.7))) {
          if (spray.v < -0.3) continue; // Above the crown there is only sky.
          const { x, y } = placeIn(place, spray.u * 0.86, spray.v * 0.8 + 0.1);
          put(back, picture, x * scale, y * scale, size * 1.5 * far, spray.rot + 1, lerpColor(leafColor(0.04 + open * 0.4 + spray.tone * 0.12, secondIn({ x, y }, 0.5)), deadColors[1], ease(0, 0.6, wilt) * (1 - fresh)));
        }
      }
      const view = new pixi.Container();
      // A feather swings from its foot.
      const cx = (rib?.x0 ?? place.x) * scale, cy = (rib?.y0 ?? place.y) * scale;
      view.pivot.set(cx, cy);
      view.position.set(cx, cy);
      crown.addChild(view);
      art.clumps.push({ view, x: cx, y: cy, r: place.rx * scale, feather: Boolean(rib) });
      if (rib) {
        const parts = 7, wide = 0.11, rough = lerpColor(lerpColor(leafColor(0.78 + 0.16 * frond!.near, 0), bark, 0.34), deadColors[2], ease(0.1, 0.7, wilt));
        for (let i = 0; i < parts; i++) {
          const a = pointOnQuad(rib, i / parts), b = pointOnQuad(rib, (i + 1) / parts), long = Math.hypot(b.x - a.x, b.y - a.y) * scale * 1.45;
          if (long < 0.3) continue;
          const sprite = put(view, single, (a.x + b.x) / 2 * scale, (a.y + b.y) / 2 * scale, long, Math.atan2(b.y - a.y, b.x - a.x), rough);
          sprite.scale.y *= mix(2.1, 0.7, i / (parts - 1)) * scale * place.leaf / (long * wide);
        }
      }
      for (const strand of tree.strands) if (strand.clump === k) hang(strand, place, view, open);
      list.sort(rib ? (a, b) => a.spray.u - b.spray.u : skirt ? (a, b) => b.spray.v - a.spray.v : (a, b) => a.value - b.value);
      for (const { x, y, size, rot, color, picture } of list) {
        const sprite = put(view, picture, x, y, size, rot, color);
        art.leaves.push({ sprite, x, y, rot, scaleX: sprite.scale.x, scaleY: sprite.scale.y, color, left: 1, wait: 0, clump: art.clumps.length - 1 });
      }
    });

    function hang(strand: WillowStrand, place: LiveClump, view: Container, open: number) {
      if (long <= 0) return;
      const { x, y } = placeIn(place, strand.u, strand.v);
      // Each twig comes out in its own time, short and in fresh green like the leaves.
      const from = COLOR_SHOWS + 0.03 + 0.2 * Math.abs((strand.phase * 7.3) % 1), out = ease(from, from + 0.2, m), own = ease(from, from + 0.16, m);
      const length = Math.min(strand.length * mix(0.4, 1, long) * out * scale * mix(1, strand.stamp > 0 ? 0 : 0.8, wilt) * (1 - 0.6 * husk), -y * scale - 1.5);
      if (length < 1.5) return;
      const wide = 8.6 * scale * mix(1.4, 1, long) * ease(0, 9, length);
      // The leaves of a short twig are as large as those of a long one, so it needs a picture of its own length.
      const thin = length / wide, texture = strands.reduce((best, next) => Math.abs(next.height / next.width - thin) < Math.abs(best.height / best.width - thin) ? next : best);
      const value = strand.back ? 0.08 + strand.tone * 0.12 : 0.46 + open * 1.4 + 0.2 * strand.u * lx + strand.tone * 0.42;
      const sprite = put(strand.back ? back : view, texture, x * scale, y * scale, wide, 0, lerpColor(lerpColor(lerpColor(ramp(greens, value + 0.12), leafColor(value, secondIn({ x, y: y + length / scale / 2 }, Math.abs((strand.phase * 3.7) % 1))), own), ramp(deadColors, value), strand.stamp > 0 ? wilt * (1 - fresh) : wilt), snowDim, strand.back ? 0 : 0.42 * snow));
      sprite.anchor.set(0.5, 0);
      sprite.height = length;
      if (strand.stamp > 1) sprite.scale.x *= -1;
      art.strands.push({ sprite, phase: strand.phase, length });
    }
  }

  function paintWood(tree: ProceduralTree, m: number, scale: number, girth: number, base: number, dark: number, light: number, lx: number, ly: number, husk: number, bow?: Bow) {
    const forks = forksOf(tree), palm = isPalm(tree.species);
    const grown = tree.branches.flatMap((seg, index) => {
      const t = branchGrowth(seg, m);
      if (t <= 0 || seg.frond) return []; // The feathers of a palm bring their own ribs.
      const cuts = cutsOf(seg, t, scale, girth, !palm && !forks.has(index), tree.species === "pine" || palm || seg.depth > 1 ? undefined : forks.get(index));
      if (seg.depth === 0) {
        // The trunk widens into its roots. Its round foot goes on a little below the grass.
        const [ground] = cuts;
        cuts.unshift(...[1, 0.72, 0.36].map((deep) => ({ ...ground, y: ground.y + 1 + 3.2 * deep * Math.min(1, girth * 1.4) })));
        const foot = 15 * scale, spread = ease(0.12, 0.5, m), lift = seedTop(m);
        cuts.forEach((cut, i) => {
          const near = clamp(1 + cut.y / foot, 0, 1.1), low = Math.pow(near, 2.6) * spread;
          cut.left *= 1 + (tree.rootLeft - 1) * low;
          cut.right *= 1 + (tree.rootRight - 1) * low;
          cut.nx = mix(cut.nx, 1, Math.min(1, near));
          cut.ny *= 1 - Math.min(1, near);
          cut.y -= lift * i / (cuts.length - 1);
        });
        [0.42, 0.76, 0.94].forEach((narrow, i) => { cuts[i].left *= narrow; cuts[i].right *= narrow; });
      }
      if (husk > 0 && seg.depth > 0 && !palm && !forks.has(index)) {
        // A twig that carries no other one curls down.
        const end = cuts[cuts.length - 1], long = Math.hypot(end.x - cuts[0].x, end.y - cuts[0].y);
        cuts.forEach((cut, i) => { const u = i / (cuts.length - 1); cut.y += 0.4 * husk * long * u * u; cut.x -= 0.12 * husk * (end.x - cuts[0].x) * u * u; });
      }
      return [{ seg, cuts: bow ? cuts.map((cut) => bow(cut, scale)) : cuts, index }];
    });

    // One shape in one color first, so that no seam shows where a branch leaves another.
    const roots = rootsOf(tree, m);
    for (const root of roots) wood.poly(outline(root)).fill(base);
    for (const { seg, cuts } of grown) {
      wood.poly(outline(cuts)).fill(base);
      const end = cuts[cuts.length - 1];
      wood.circle(end.x, end.y, Math.max(end.left, 0.4)).fill(base);
      if (seg.depth > 0) wood.circle(cuts[0].x, cuts[0].y, cuts[0].left * 0.98).fill(base);
    }
    for (const root of roots) {
      band(wood, root, 0.2, 1).fill({ color: dark, alpha: 0.42 });
      band(wood, root, -0.95, -0.35).fill({ color: light, alpha: 0.4 });
    }
    // Then light on one side and shadow on the other, the thin branches before the thick ones.
    for (const { seg, cuts, index } of [...grown].reverse()) {
      const goesOn = seg.depth === 0 || seg.at >= (forks.get(seg.parent)?.at ?? 1) - 0.03, first = goesOn ? 0 : 1, half = cuts[Math.floor(cuts.length / 2)];
      if (half.left < 0.55) continue;
      const toLight = half.nx * lx + half.ny * ly, side = toLight >= 0 ? 1 : -1, clear = Math.min(1, Math.abs(toLight) * 1.5);
      if (seg.depth > 0 && !palm) (goesOn ? band(wood, cuts, -1, 1).fill({ color: dark, alpha: 0.1 + 0.09 * seg.depth }) : softBand(wood, cuts, -1, 1, first, dark, 0.1 + 0.09 * seg.depth));
      softBand(wood, cuts, -side * 0.12, -side, first, dark, 0.24 + 0.16 * clear);
      softBand(wood, cuts, -side * 0.56, -side, first, dark, 0.2 + 0.14 * clear);
      softBand(wood, cuts, side * 0.36, side * 0.9, first, light, 0.2 + 0.3 * clear);
      if (seg.depth <= 1 && m > 0.3) paintBark(wood, cuts, tree.barkStyle, index * 17.3 + (tree.seed % 97), dark, light, first);
      if (seg.depth === 0) {
        // The crown throws its shadow on the top of the trunk.
        for (const from of [0.5, 0.62, 0.74, 0.86]) band(wood, cuts, -1, 1, Math.round(from * (cuts.length - 1))).fill({ color: dark, alpha: 0.05 * ease(0.3, 0.7, m) });
      }
    }

    boughs = grown.map(({ cuts }) => cuts);
    paintAge(tree, m, grown.map(({ seg, cuts }) => ({ depth: seg.depth, cuts })), dark, light, lx);

    // The roots that an old tree lets down from its boughs.
    const drop = ease(0.6, 0.9, m);
    if (drop > 0) {
      for (const root of tree.aerialRoots) {
        const from = { x: root.x * scale, y: root.y * scale }, { x, y } = bow?.(from, scale) ?? from, end = Math.min(y + root.len * scale * drop, 2), roll = dice(root.x), curve = (roll - 0.5) * 7;
        // One that has reached the ground gets thick there. One that has not ends in a thin tip.
        const foot = end > 0 ? mix(1.3, 1.9, roll) : 0.35;
        const cuts = Array.from({ length: 9 }, (_, i): Cut => {
          const t = i / 8, r = mix(mix(1.7, 0.75, Math.min(1, t * 2)), foot, Math.max(0, t * 2 - 1)) * girth;
          return { x: x + curve * Math.sin(t * 3) + Math.sin(t * 9 + roll * 9) * 0.5, y: mix(y, end, t), nx: 1, ny: 0, left: r, right: r };
        });
        wood.poly(outline(cuts)).fill(lerpColor(base, dark, 0.55));
        band(wood, cuts, -0.8, -0.1).fill({ color: light, alpha: 0.4 });
      }
    }
  }

  /** A white line along the upper side of every bough. It gets thinner where the bough is steep. */
  function coverBoughs(snow: number, color: number) {
    for (const cuts of boughs) {
      const top: number[] = [], low: number[] = [];
      for (const [i, cut] of cuts.entries()) {
        // None where the bough comes out of the trunk.
        const up = cut.ny < 0 ? 1 : -1, flat = ease(0.25, 0.85, Math.abs(cut.ny)) * snow * ease(0.02, 0.22, i / cuts.length), edge = across(cut, up), deep = across(cut, up * (1 - 0.85 * flat));
        top.push(edge.x, edge.y - 0.7 * flat);
        low.unshift(deep.x, deep.y);
      }
      wood.poly([...top, ...low]).fill({ color, alpha: 0.95 });
    }
  }

  /** What years leave on a trunk: moss in the shade, a knot where a limb was, and spots of sun that fall through the leaves. */
  function paintAge(tree: ProceduralTree, m: number, limbs: readonly { depth: number; cuts: readonly Cut[] }[], dark: number, light: number, lx: number) {
    const old = ease(0.4, 0.8, m);
    if (old <= 0) return;
    limbs.forEach(({ depth, cuts }, k) => {
      const middle = cuts[Math.floor(cuts.length * 0.45)];
      if (depth > 1 || middle.left < 1.8 || isPalm(tree.species)) return;
      const spots = depth === 0 ? 9 : 5, seed = (tree.seed % 97) + k * 13.7;
      for (let i = 0; i < spots; i++) {
        const at = mix(0.12, 0.9, dice(seed + i * 3.1)), cut = cuts[Math.round(at * (cuts.length - 1))], place = across(cut, mix(-0.55, 0.65, dice(seed + i * 5.7))), r = mix(0.7, 1.7, dice(seed + i)) * old;
        wood.ellipse(place.x, place.y, r * 1.15, r * 0.8).fill({ color: light, alpha: 0.34 }).ellipse(place.x, place.y, r * 0.6, r * 0.42).fill({ color: 0xffedc0, alpha: 0.16 });
      }
      if (depth > 0 || tree.species === "pine") return;
      const knot = across(cuts[Math.round(cuts.length * 0.5)], lx > 0 ? -0.2 : 0.25), size = clamp(middle.left * 0.3, 0.8, 2.3) * old;
      wood.ellipse(knot.x, knot.y, size, size * 1.35).fill({ color: dark, alpha: 0.5 }).ellipse(knot.x, knot.y, size * 0.62, size * 0.9).fill({ color: light, alpha: 0.32 }).ellipse(knot.x, knot.y + size * 0.1, size * 0.34, size * 0.5).fill({ color: dark, alpha: 0.85 });
      const mossy = lerpColor(dark, 0x7f9a3c, 0.62);
      for (let i = 0; i < 26; i++) {
        const at = dice(seed + i * 2.9) ** 1.8 * 0.5, cut = cuts[Math.round(3 + at * (cuts.length - 4))], side = -Math.sign(lx || 1);
        const place = across(cut, side * mix(0.36, 0.94, dice(seed + i * 7.3))), r = mix(0.6, 1.5, dice(seed + i * 1.7)) * old * (1 - at);
        wood.ellipse(place.x, place.y, r * 1.2, r * 0.75).fill({ color: i % 3 ? mossy : lerpColor(mossy, 0xc4d46a, 0.4), alpha: 0.62 });
      }
    });
  }

  /** The seed in the ground, its first leaves, and how they make room for the crown. */
  function paintSeedling(tree: ProceduralTree, m: number, scale: number, colors: readonly number[], leaf: Texture, wilt: number, dye: (color: number) => number, bow?: Bow) {
    const seedGone = ease(0.06, 0.14, m), lift = seedTop(m);
    if (seedGone < 1) drawPlantedSeed(wood, tree.species, 0, -1.8 + 4.5 * seedGone, 1.1 * (1 - 0.35 * seedGone), 1 - seedGone * seedGone, dye);
    if (m < 0.015) return;
    const pine = tree.species === "pine";
    const tips = pine ? tree.clumps.flatMap(({ skirt, ends }) => skirt?.top ? ends : []) : tree.branches.flatMap((seg, index) => seg.depth === 0 ? [index] : []);
    const gone = 1 - ease(0.17, 0.33, m);
    const limp = 1.1 * wilt;
    for (const index of tips.slice(0, 2)) {
      const small = index === tips[0] ? 1 : 0.8;
      const at = (t: number) => { const p = tipAt(tree.branches, index, m, t * branchGrowth(tree.branches[index], m)), place = { x: p.x * scale, y: p.y * scale - lift * t }; return bow?.(place, scale) ?? place; };
      const add = (t: number, angle: number, size: number, tone: number, from: number) => {
        const open = ease(from, from + 0.05, m) * gone * small;
        if (open <= 0.01) return;
        const { x, y } = at(t), way = Math.cos(angle) < 0 ? -1 : 1;
        const sprite = put(sprouts, leaf, x, y, size * open, angle + way * limp, ramp(colors, tone));
        sprite.anchor.set(0.02, 0.5);
        sprite.scale.y *= way; // The lighter half of the leaf looks up on both sides.
      };
      if (pine) {
        const { x, y } = at(1), open = ease(0.012, 0.07, m) * gone * small;
        for (let i = 0; i < 11; i++) {
          const angle = -Math.PI / 2 + (i - 5) * 0.27 + limp * (i - 5) * 0.09, size = (9 - Math.abs(i - 5) * 0.5) * open;
          if (size > 0.4) wood.moveTo(x, y).quadraticCurveTo(x + Math.cos(angle) * size * 0.6, y + Math.sin(angle) * size * 0.75, x + Math.cos(angle) * size, y + Math.sin(angle) * size).stroke({ color: ramp(colors, 0.45 + (i % 3) * 0.22), width: 0.95, cap: "round" });
        }
      } else if (isPalm(tree.species)) {
        // A young date palm looks like grass: one blade after the other.
        for (const [i, turn] of [0.06, -0.34, 0.42, -0.72, 0.8].entries()) add(0.2, -Math.PI / 2 + turn, [17, 15, 14, 12, 11][i], 0.5 + (i % 3) * 0.18, 0.012 + i * 0.022);
      } else if (tree.species === "willow") {
        for (let i = 0; i < 9; i++) {
          const way = i % 2 ? 1 : -1, t = 0.3 + i * 0.085;
          add(t, way > 0 ? 0.12 - i * 0.05 : Math.PI - 0.12 + i * 0.05, 10.5 - i * 0.35, 0.45 + (i % 3) * 0.2, 0.015 + i * 0.011);
        }
        add(1, -Math.PI / 2 + 0.25, 8, 0.95, 0.1);
      } else {
        // Two round seed leaves, then pairs of real ones.
        add(mix(1, 0.5, ease(0.04, 0.1, m)), mix(-1.1, 0.1, ease(0.02, 0.07, m)), 6.6, 0.62, 0.005);
        add(mix(1, 0.5, ease(0.04, 0.1, m)), Math.PI + mix(1.1, -0.1, ease(0.02, 0.07, m)), 6.6, 0.78, 0.005);
        add(0.8, -0.32, 9.5, 0.66, 0.062);
        add(0.8, Math.PI + 0.32, 9.5, 0.82, 0.062);
        add(1, -0.95, 9, 0.8, 0.088);
        add(1, Math.PI + 0.95, 9, 0.95, 0.088);
        add(1, -Math.PI / 2 + 0.12, 7.5, 1, 0.115);
      }
    }
  }

  return art;
}
export type TreeArt = ReturnType<typeof createTreeArt>;

/** Moves a place on a plant that hangs its head. `size` is how large the plant is drawn. */
type Bow = <P extends Point>(place: P, size?: number) => P;
/** A seedling that withers bends to the ground with all it carries. The older it was, the stiffer it stays. */
function hangHead(tree: ProceduralTree, m: number, wilt: number): Bow {
  const limp = (1 - m / 0.3) * wilt, high = Math.max(...tree.branches.map((_, index) => -tipAt(tree.branches, index, m).y)) + seedTop(m) / treeScaleAt(m) + 0.1;
  return (place, size = 1) => {
    const f = clamp(-place.y / (high * size), 0, 1), far = high * size * limp * f * f;
    return { ...place, x: place.x + 0.55 * far, y: place.y + 0.34 * far * f };
  };
}

/** A dead tree dries up: it leans over, its top curls, its boughs sink, and all of it gets smaller. Its foot stays where it is. */
function dryUp(tree: ProceduralTree, m: number, husk: number): Bow {
  const high = Math.max(...tree.branches.map((_, index) => -tipAt(tree.branches, index, m).y)) + seedTop(m) / treeScaleAt(m) + 0.1;
  const side = tree.seed % 2 ? 1 : -1;
  return (place, size = 1) => {
    const h = high * size, f = clamp(-place.y / h, 0, 1.1), out = place.x / h, curl = ease(0.55, 1.1, f);
    // First it gives way to one side, then it hangs over to the other.
    const lean = 0.3 * f * f + 0.16 * curl - 0.09 * Math.sin(f * Math.PI) + 0.022 * f * Math.sin(f * 12 + tree.seed % 7);
    return {
      ...place,
      x: place.x * (1 - 0.38 * husk * f) + side * h * husk * lean,
      y: place.y >= 0 ? place.y : Math.min(-0.5, place.y * (1 - 0.3 * husk * f) + h * husk * f * (0.12 * curl + 0.42 * Math.min(1, out * out))),
    };
  };
}

/** How high the seed still stands under the shoot. */
const seedTop = (m: number) => 5.5 * (1 - ease(0.05, 0.14, m));

const outline = (cuts: readonly Cut[]) => {
  const points: number[] = [];
  for (const cut of cuts) { const p = across(cut, -1); points.push(p.x, p.y); }
  for (let i = cuts.length - 1; i >= 0; i--) { const p = across(cuts[i], 1); points.push(p.x, p.y); }
  return points;
};

function forksOf(tree: ProceduralTree) {
  const forks = new Map<number, { at: number; w: number }>();
  for (const { parent, at, w0 } of tree.branches) {
    const last = forks.get(parent);
    forks.set(parent, !last || at > last.at + 0.12 ? { at, w: w0 } : { at: Math.max(at, last.at), w: at < last.at - 0.12 ? last.w : Math.max(w0, last.w) });
  }
  return forks;
}

/** Half the width of the trunk where it leaves the ground, without its roots. */
export function trunkRadius(tree: ProceduralTree, m: number) {
  const trunks = tree.branches.filter(({ depth }) => depth === 0);
  return (trunks[0]?.w0 ?? 12) / 2 * girthAt(m, tree.species) * (trunks.length > 1 ? 1.3 : 1);
}

/** Roots that leave the trunk at the ground and go under the grass. */
function rootsOf(tree: ProceduralTree, m: number): Cut[][] {
  const grown = ease(0.26, 0.66, m);
  if (grown <= 0 || isPalm(tree.species)) return [];
  const r = trunkRadius(tree, m), scale = treeScaleAt(m);
  // A root starts inside the trunk, also when that leans.
  const trunks = tree.branches.filter(({ depth, y0 }) => depth === 0 && y0 > -1);
  const middleAt = (seg: BranchSegment, high: number) => { let u = 0; while (u < 1 && -pointOnQuad(seg, u).y * scale < high) u += 0.02; return pointOnQuad(seg, u).x * scale; };
  return ([[-1, tree.rootLeft * 1.55, 0.4], [1, tree.rootRight * 1.5, 0.38], [-0.4, 1.35, 0.34], [0.46, 1.5, 0.3]] as const).map(([side, reach, thick]) => {
    const way = Math.sign(side), from = side * r * 0.5, to = way * r * mix(0.8, reach, grown), low = (Math.abs(side) < 1 ? 4.4 : 3) * grown;
    const high = r * 0.62 * Math.abs(side), middles = trunks.map((trunk) => middleAt(trunk, high));
    const seg = { x0: from * 0.8 + (way < 0 ? Math.min(...middles) : Math.max(...middles)), y0: -high, cx: mix(from, to, 0.5), cy: low * 0.1, x1: to, y1: low, w0: r * 2 * thick, w1: 0.8, depth: 1 } as BranchSegment;
    const cuts = cutsOf(seg, 1, 1, 1, false);
    // Its upper side is the left one, whichever way it goes.
    return way < 0 ? cuts.map((cut) => ({ ...cut, nx: -cut.nx, ny: -cut.ny })) : cuts;
  });
}
