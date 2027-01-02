/** The shapes that every landscape of the garden is made of: hills, woods, water and stones. */
import type { Line } from "./garden-place";
import { mulberry32 } from "./garden-pcg";
import { lerpColor } from "./garden-palette";
import { W, type Garden } from "./garden-scene";
import { softGlow } from "./garden-shapes";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

/** A clump of leaves: round, with a ragged edge, so that it is no ball. `flat` makes it lower than wide. */
export function leafClump(g: Graphics, x: number, y: number, r: number, seed: number, flat = 1) {
  const points: number[] = [], count = 22;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, out = r * ((i % 2 ? 0.9 : 1.05) + Math.sin(seed * 3.1 + i * 2.3) * 0.07);
    points.push(x + Math.cos(a) * out, y + Math.sin(a) * out * flat);
  }
  return g.poly(points);
}

/** Pines and round trees from `from` to `to`, standing on the line `yAt`. `lit` is the color of the side to the sun, and `sun` that side, -1 or 1. */
export function treeline(g: Graphics, rng: () => number, { from, to, step, size, yAt, colors, lit, firs, sun, alpha, pines = 0.62, trunk }: {
  from: number; to: number; step: number; size: number; yAt: Line; colors: readonly [number, number]; lit?: number;
  /** The color of the firs, where the other trees are in bloom. */
  firs?: number; sun: number; alpha: number;
  /** The share of the pines. */
  pines?: number;
  /** The color of the stems, where it is not the one of the leaves. */
  trunk?: number;
}) {
  const stand: { x: number; h: number; pine: boolean; color: number; roll: number }[] = [];
  for (let x = from; x <= to; x += step * (0.55 + rng() * 0.75)) stand.push({ x, h: size * (0.55 + rng() * 0.9), pine: rng() < pines, color: colors[rng() < 0.5 ? 0 : 1], roll: rng() });
  // The large ones stand behind the small ones, so that a wood has depth.
  for (const { x, h, pine, color: plain, roll } of stand.sort((a, b) => b.h - a.h)) {
    const color = pine ? firs ?? plain : plain;
    const y = yAt(x) + 2;
    if (pine) {
      for (let tier = 0; tier < 5; tier++) {
        const base = y - tier * h * 0.19, half = h * (0.31 - tier * 0.05), top = base - h * 0.36;
        g.poly([x - half, base + h * 0.03, x - half * 0.5, base - h * 0.03, x, top, x + half * 0.5, base - h * 0.03, x + half, base + h * 0.03, x, base - h * 0.02]).fill({ color, alpha });
        if (lit !== undefined && firs === undefined) g.poly([x, top, x + sun * half * 0.92, base + h * 0.02, x + sun * half * 0.34, base - h * 0.05]).fill({ color: lit, alpha: alpha * 0.42 });
      }
      continue;
    }
    g.rect(x - h * 0.03, y - h * 0.2, h * 0.06, h * 0.2).fill({ color: trunk ?? color, alpha });
    const balls = [[0, 0.5, 0.3], [-0.24, 0.32, 0.23], [0.25, 0.34, 0.24], [-0.12, 0.64, 0.2], [0.14 + roll * 0.06, 0.62, 0.19]] as const;
    for (const [i, [bx, by, r]] of balls.entries()) leafClump(g, x + bx * h, y - by * h, r * h, roll * 9 + i);
    g.fill({ color, alpha });
    if (lit !== undefined) {
      // The sun lies on the upper side of each clump: a wide soft patch and a small bright one, all of them one shape.
      for (const [size, up, strength] of [[0.72, 0.24, 0.24], [0.42, 0.5, 0.3]] as const) {
        for (const [i, [bx, by, r]] of balls.entries()) leafClump(g, x + (bx + sun * r * up * 0.9) * h, y - (by + r * up) * h, r * h * size, roll * 7 + i * 1.7, 0.72);
        g.fill({ color: lit, alpha: alpha * strength });
      }
    }
  }
}

/** Everything under a line, down to `floor`, where something nearer hides it. Nothing is painted that nobody sees. */
export function range(g: Graphics, yAt: Line, color: number, alpha: number, lower = 0, floor = 200) {
  g.moveTo(-220, floor);
  for (let x = -220; x <= W + 220; x += 6) g.lineTo(x, yAt(x) + lower);
  g.lineTo(W + 220, floor).closePath().fill({ color, alpha });
}

/** The slopes that fall to the left or to the right (`side` -1 or 1) under a ridge, in soft layers with ribs like folded paper. */
export function slopes(g: Graphics, yAt: Line, side: number, color: number, alpha: number, deep: number) {
  const layers = 7;
  for (let layer = 0; layer < layers; layer++) {
    const part = 1 - layer / layers;
    const top: number[] = [], low: number[] = [];
    for (let x = -220; x <= W + 220; x += 5) {
      const fall = Math.max(0, Math.min(1, (yAt(x + 5) - yAt(x - 5)) * 0.16 * side)), rib = 0.72 + 0.28 * Math.sin(x * 0.33 + Math.sin(x * 0.11) * 2);
      top.push(x, yAt(x));
      low.unshift(x + side * deep * 0.3 * fall * part, yAt(x) + deep * part * Math.sqrt(fall) * rib);
    }
    g.poly([...top, ...low]).fill({ color, alpha: alpha / 4 });
  }
}

/** Haze that gets thicker toward the foot of a hill. */
export function hazeUnder(g: Graphics, yAt: Line, color: number, alpha: number, from: number, step: number, floor: number) {
  for (let i = 0; i < 6; i++) range(g, yAt, color, alpha, from + i * step, floor);
}

/** The rim of a slope in the sun. It fades into the ground under it, so there is no drawn contour. */
export function sunnyEdge(g: Graphics, yAt: Line, color: number, strength: number) {
  for (let i = 0; i < 5; i++) {
    const thick = 1.2 + i * 1.7;
    g.moveTo(-220, yAt(-220));
    for (let x = -220; x <= W + 220; x += 6) g.lineTo(x, yAt(x));
    for (let x = W + 220; x >= -220; x -= 6) g.lineTo(x, yAt(x) + thick);
    g.closePath().fill({ color, alpha: 0.13 * strength });
  }
}

/** A sunlit edge on top of a hill, and a body that gets darker downwards. */
export function roundHill(g: Graphics, yAt: Line, light: number, dark: number, strength: number) {
  sunnyEdge(g, yAt, light, strength);
  for (let i = 0; i < 5; i++) range(g, yAt, dark, 0.075 * strength, 9 + i * 7);
}

/** What makes a green slope look like grass from afar: paths of light and shade, and tiny blades that get longer toward the front. */
export function grassySlope(g: Graphics, rng: () => number, yAt: Line, light: number, dark: number, deep = 24) {
  for (let i = 0; i < 30; i++) {
    const x = -160 + rng() * (W + 320), y = yAt(x) + 4 + rng() * deep, wide = 12 + rng() * 28;
    for (const part of [1, 0.66]) g.ellipse(x, y, wide * part, (1 + rng() * 1.6) * part).fill({ color: i % 3 ? light : dark, alpha: 0.1 });
  }
  for (let i = 0; i < 560; i++) {
    const t = rng(), x = -160 + rng() * (W + 320), y = yAt(x) + 2 + t * deep, tall = 1.2 + t * 2.6, lean = (rng() - 0.35) * tall * 0.7;
    g.poly([x - 0.22 - t * 0.14, y, x + lean, y - tall, x + 0.22 + t * 0.14, y]).fill({ color: i % 5 < 2 ? light : dark, alpha: 0.5 });
  }
}

/** Water from the far shore at `top` down to `floor`. It takes the color of the sky far away and gets deeper toward the front. */
export function water(g: Graphics, rng: () => number, { top, floor, far, near, glint }: { top: number; floor: number; far: number; near: (t: number) => number; glint: number }) {
  const bands = 16, yOf = (i: number) => top + (floor - top) * (i / bands) ** 1.4;
  g.rect(-220, top, W + 440, floor - top).fill(far);
  for (let i = 1; i < bands; i++) g.rect(-220, yOf(i), W + 440, yOf(i + 1) - yOf(i) + 0.3).fill(near(i / (bands - 1)));
  // Ripples lie close together far away and get longer toward the front.
  for (let i = 0; i < 150; i++) {
    const t = rng(), y = top + 1 + (floor - top - 1) * t ** 1.5, wide = 3 + t * 17 * (0.5 + rng());
    g.ellipse(-120 + rng() * (W + 240), y, wide, 0.22 + t * 0.5).fill(i % 3 ? { color: glint, alpha: 0.1 + rng() * 0.16 } : { color: near(1), alpha: 0.3 });
  }
}

/** The way of the light over the water, from the sun or the moon to the viewer. */
export function glitter(g: Graphics, rng: () => number, x: number, top: number, floor: number, color: number, alpha: number) {
  for (let i = 0; i < 46; i++) {
    const t = i / 46, spread = 5 + t * 20;
    g.ellipse(x + (rng() - rng()) * spread, top + 1 + (floor - top) * t, 1.4 + rng() * (2 + t * 6), 0.25 + t * 0.4).fill({ color, alpha: alpha * (1 - t * 0.6) * (0.4 + rng() * 0.6) });
  }
}

/** The color of the near meadow. After a session that was given up it is dry. */
export const meadowColor = ({ palette: p, wilt }: Garden, { tint }: SkyLight) => lerpColor(tint(p.meadow, 0.82), tint(0xa08d58, 0.85), 0.72 * wilt);

/** Dark, light and sunlit color of the woods of a land: summer green, autumn, blue firs, and trees in bloom. */
const WOODS = [[0x44724f, 0x5b8348, 0xa9bf63], [0x9a5b38, 0xb98540, 0xf0c56a], [0x2f5f66, 0x43787a, 0x93c4b2], [0x4f7f5c, 0xb87592, 0xf6c9d6]] as const;
export const woodColors = ({ shape }: Garden) => WOODS[shape.woods];
export const inBloom = ({ shape }: Garden) => shape.woods === 3;

export type StoneColors = { stone: number; lit: number; dark: number; moss: number };

/** A boulder with a side in the sun, a side in the shade and moss on top. It stands at (x, y). */
export function boulder(g: Graphics, x: number, y: number, r: number, { stone, lit, dark, moss }: StoneColors, sun: number, mossy = true) {
  const rng = mulberry32(((Math.imul(Math.round(x * 7), 73856093) ^ Math.round(y * 7)) >>> 0) || 1), count = 9;
  const rim = Array.from({ length: count }, (_, i) => {
    const a = Math.PI + (i / (count - 1)) * Math.PI, far = r * (0.84 + rng() * 0.26);
    return { x: x + Math.cos(a) * far, y: y + Math.sin(a) * far * 0.74 };
  });
  const flat = (points: { x: number; y: number }[]) => points.flatMap((point) => [point.x, point.y]);
  const top = rim[4], heart = { x: x + sun * r * 0.12, y: y - r * 0.26 }, half = Math.floor(count / 2);
  const sunny = sun < 0 ? rim.slice(0, half + 1) : rim.slice(half), shady = sun < 0 ? rim.slice(half) : rim.slice(0, half + 1);
  g.ellipse(x - sun * r * 0.3, y + r * 0.06, r * 1.3, r * 0.26).fill({ color: dark, alpha: 0.3 }).ellipse(x, y + r * 0.05, r * 1.04, r * 0.2).fill({ color: dark, alpha: 0.4 });
  g.poly([...flat(rim), x + r * 0.7, y + r * 0.14, x - r * 0.68, y + r * 0.13]).fill(stone);
  g.poly([...flat(shady), heart.x, heart.y]).fill({ color: dark, alpha: 0.42 });
  g.poly([x - r * 0.95, y, heart.x, heart.y, x + r * 0.95, y, x + r * 0.68, y + r * 0.14, x - r * 0.66, y + r * 0.13]).fill({ color: dark, alpha: 0.24 });
  g.poly([...flat(sunny), heart.x, heart.y]).fill({ color: lit, alpha: 0.4 });
  const bright = sun < 0 ? sunny.slice(1, 4) : sunny.slice(1, 4);
  g.poly([...flat(bright), heart.x + sun * r * 0.22, heart.y - r * 0.12]).fill({ color: lit, alpha: 0.36 });
  g.moveTo(top.x, top.y + r * 0.1).lineTo(heart.x - sun * r * 0.05, heart.y).lineTo(heart.x - sun * r * 0.22, y - r * 0.02).stroke({ color: dark, width: Math.max(0.3, r * 0.045), alpha: 0.45, cap: "round", join: "round" });
  if (!mossy) return;
  const cap = rim.slice(2, 7);
  g.poly([...flat(cap), ...flat(cap.map((point, i) => ({ x: point.x + (x - point.x) * 0.14, y: point.y + r * (0.13 + (i % 2) * 0.12) })).reverse())]).fill({ color: moss, alpha: 0.85 });
  for (let i = 0; i < 4; i++) g.ellipse(cap[i].x, cap[i].y + r * 0.06, r * 0.16, r * 0.08).fill({ color: moss, alpha: 0.9 });
}

/** Reeds and cattails at the water. */
export function reeds(g: Graphics, rng: () => number, x: number, y: number, size: number, green: number, light: number, brown: number) {
  for (let i = 0; i < 9; i++) {
    const foot = x + (rng() - 0.5) * size * 0.9, tall = size * (0.6 + rng() * 0.6), lean = (rng() - 0.5) * size * 0.5;
    g.poly([foot - size * 0.028, y, foot + lean * 0.35 - size * 0.02, y - tall * 0.55, foot + lean, y - tall, foot + lean * 0.35 + size * 0.025, y - tall * 0.55, foot + size * 0.028, y]).fill({ color: i % 3 ? green : light, alpha: 0.95 });
    if (i % 4 === 0) g.ellipse(foot + lean * 0.8, y - tall * 0.9, size * 0.045, size * 0.13).fill(brown);
  }
}

/** Snow on everything that is higher than `line`. */
export function snowCaps(g: Graphics, yAt: Line, from: number, color: number, alpha: number) {
  for (const deep of [1, 0.72, 0.45]) {
    const top: number[] = [], low: number[] = [];
    for (let x = -220; x <= W + 220; x += 3) {
      const y = yAt(x), snow = Math.max(0, from - y) * deep;
      top.push(x, y - 0.2);
      low.unshift(x, y + snow * (0.62 + 0.3 * Math.sin(x * 0.9) + 0.18 * Math.sin(x * 0.37)));
    }
    g.poly([...top, ...low]).fill({ color, alpha });
  }
}

/** A palm that leans over the sand. */
export function palm(g: Graphics, rng: () => number, x: number, y: number, tall: number, way: number, colors: { bark: number; barkLit: number; leaf: number; leafLit: number }) {
  const bend = way * tall * (0.26 + rng() * 0.16), at = (t: number) => ({ x: x + bend * t * t, y: y - tall * t * (1 - 0.06 * t) });
  for (let i = 0; i < 16; i++) {
    const a = at(i / 16), b = at((i + 1) / 16), w = tall * (0.036 - i * 0.0011);
    g.poly([a.x - w, a.y, b.x - w * 0.9, b.y, b.x + w * 0.9, b.y, a.x + w, a.y]).fill(i % 2 ? colors.bark : colors.barkLit);
  }
  const top = at(1), size = tall * 0.5;
  for (let i = 0; i < 11; i++) {
    // Each leaf is a bow with fingers that hang down.
    const turn = -0.35 + (i / 10) * (Math.PI + 0.7), dx = Math.cos(turn), rise = 0.34 + 0.4 * Math.sin(turn), long = size * (0.8 + rng() * 0.3);
    const on = (t: number) => ({ x: top.x + dx * long * t, y: top.y - long * (rise * t * 1.5 - (0.75 + 0.35 * Math.abs(dx)) * t * t) });
    for (let k = 1; k < 12; k++) {
      const a = on(k / 12), b = on((k + 0.9) / 12), hang = size * 0.26 * Math.sin((k / 12) * Math.PI) + 0.8;
      g.poly([a.x, a.y - 0.4, b.x, b.y - 0.4, b.x + dx * hang * 0.45, b.y + hang, a.x + dx * hang * 0.1, a.y + hang * 0.35]).fill(i % 2 ? colors.leaf : colors.leafLit);
    }
  }
  for (const dx of [-1.4, 0.2, 1.6]) g.circle(top.x + dx, top.y + 1.6, tall * 0.026).fill(colors.bark);
}

export type HutColors = { wall: number; roof: number; lit: number; glow: number };

/** A landmark on a far hill: a cottage, a windmill or an old tower. A window shines in the evening. */
export function homestead(g: Graphics, kind: number, x: number, y: number, { wall, roof, lit, glow }: HutColors) {
  if (kind === 1) {
    g.poly([x - 4, y + 1, x - 2.6, y - 13, x + 2.6, y - 13, x + 4, y + 1]).fill(wall).poly([x - 3.4, y - 12.6, x, y - 17.5, x + 3.4, y - 12.6]).fill(roof);
    for (let i = 0; i < 4; i++) {
      const a = 0.5 + (i * Math.PI) / 2, cx = Math.cos(a), cy = Math.sin(a), hy = y - 12.5;
      g.moveTo(x, hy).lineTo(x + cx * 10, hy + cy * 10).stroke({ color: roof, width: 0.6 }).poly([x + cx * 2.4, hy + cy * 2.4, x + cx * 10, hy + cy * 10, x + cx * 10 - cy * 2.3, hy + cy * 10 + cx * 2.3, x + cx * 2.4 - cy * 1.9, hy + cy * 2.4 + cx * 1.9]).fill({ color: lit, alpha: 0.92 });
    }
  } else if (kind === 2) {
    g.rect(x - 3.6, y - 17, 7.2, 18).fill(wall).rect(x + 3, y - 8, 8, 9).fill(wall);
    for (const dx of [-3.8, -1.1, 1.6]) g.rect(x + dx, y - 19, 1.9, 2.4).fill(wall);
    for (const dx of [4.2, 7, 9.6]) g.rect(x + dx, y - 9.6, 1.5, 1.8).fill(wall);
    g.rect(x - 3.6, y - 17, 2, 18).fill({ color: lit, alpha: 0.4 });
  } else {
    g.rect(x - 5.5, y - 5, 11, 6.2).fill(wall).poly([x - 7, y - 5, x, y - 10.5, x + 7, y - 5]).fill(roof).rect(x + 2.2, y - 10.2, 2.2, 4.2).fill(wall);
  }
  const wy = kind === 1 ? y - 7 : kind === 2 ? y - 11 : y - 2.3;
  g.circle(x - 1.2, wy, 1.25).fill({ color: 0xfef08a, alpha: 0.65 + glow * 0.32 });
  softGlow(g, x - 1.2, wy, 7, 0xfde68a, 0.1 + glow * 0.24);
}
