/** The red rock of the American south-west: a canyon from its rim, a crack full of light, towers on a plain and a river that turns back. */
import { boulder, hazeUnder, leafClump, range } from "./garden-land";
import { beside, shrubs, soft, type Kit, type Scene } from "./garden-view-kit";
import { choicesOf, type Line } from "./garden-place";
import { lerpColor } from "./garden-palette";
import { inRootClearing } from "./garden-flora";
import { mulberry32 } from "./garden-pcg";
import { HERO_X, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";

const LAYERS = [0xd9b48a, 0xc98a5c, 0xe0c39a, 0xb5623f, 0xcf8257, 0x9c4f38, 0xbf7650, 0x8a4636] as const;
/** 0 to 1 in steps, as soft stone wears away under hard stone. */
const stair = (t: number, steps: number) => { const at = Math.min(0.9999, Math.max(0, t)) * steps, k = Math.floor(at); return (k + soft((at - k - 0.55) / 0.45)) / steps; };

/** Rock in level layers under `line`. The same layer lies at the same height everywhere. `thick`: how high one layer is. */
function strata({ c, rng, sun }: Kit, g: Kit["mid"], line: Line, top: number, floor: number, thick: number, fog: number, from = -220, to = W + 220) {
  const shape = (yAt: Line) => { const points: number[] = []; for (let x = from; x <= to; x += 2.5) points.push(x, Math.min(floor, yAt(x))); return [...points, to, floor, from, floor]; };
  g.poly(shape(line)).fill(c(LAYERS[0], fog));
  for (let y = top, i = 0; y < floor; y += thick * (0.6 + rng() * 0.8), i++) {
    const level = y, k = i * 2.3, wave: Line = (x) => Math.max(line(x), level + Math.sin(x * 0.05 + k) * thick * 0.08);
    g.poly(shape(wave)).fill(c(LAYERS[(i + 1) % 8], fog));
    // Each hard edge throws a shadow on the soft layer under it.
    const upper: number[] = [], lower: number[] = [];
    for (let x = from; x <= to; x += 2.5) { const a = wave(x); upper.push(x, Math.min(floor, a)); lower.unshift(x, Math.min(floor, a + thick * 0.16)); }
    g.poly([...upper, ...lower]).fill({ color: c(0x5b2f2c, fog), alpha: 0.28 });
  }
  // Gullies run down the walls. One side of them is in the sun.
  for (let x = from; x < to; x += thick * (0.5 + rng() * 1.3)) {
    const a = line(x), w = thick * (0.16 + rng() * 0.5), deep = Math.min(floor - a, thick * (1 + rng() * 5)), up = line(x + 5) - line(x - 5);
    if (deep > 1) g.poly([x, a, x + w, line(x + w), x + w * 1.6, a + deep, x - w * 0.5, a + deep]).fill({ color: up * sun < -1 || rng() < 0.34 ? c(0xffd9a6, fog) : c(0x4b2a30, fog), alpha: 0.16 });
  }
}
/** Sagebrush on the red earth, and stones. */
function sage(kit: Kit, stones: readonly (readonly [number, number])[]) {
  const { mid, c, m, at, sun, shape: { bank } } = kit;
  shrubs(kit, 60, -150, W + 150, (x) => bank(x) + 1, 12, 2.3, c(0x7f8c6a), c(0xc9d0a6));
  for (const [plain, r] of stones) boulder(mid, m(plain + at(0, -5, 5)), bank(m(plain)) + 2.5, r, redStone(kit), sun, false);
}
const redStone = ({ c }: Kit) => ({ stone: c(0xb5684a), lit: c(0xf5bd8c), dark: c(0x58302c), moss: c(0x7f8c6a) });
/** A small juniper or a pinyon pine that stands on the rock. */
function scrub({ mid, c, sun }: Kit, x: number, y: number, s: number, fog = 0) {
  mid.rect(x - s * 0.05, y - s * 0.3, s * 0.1, s * 0.3).fill(c(0x6a4f40, fog));
  for (const [i, [dx, dy, r]] of ([[0, 0.5, 0.36], [-0.26, 0.36, 0.26], [0.27, 0.38, 0.25], [0.04, 0.78, 0.24]] as const).entries()) leafClump(mid, x + dx * s, y - dy * s, r * s, i + x);
  mid.fill(c(0x41593c, fog));
  for (const [i, [dx, dy, r]] of ([[0, 0.5, 0.36], [-0.26, 0.36, 0.26], [0.27, 0.38, 0.25], [0.04, 0.78, 0.24]] as const).entries()) leafClump(mid, x + (dx + sun * r * 0.3) * s, y - (dy + r * 0.3) * s, r * s * 0.55, i + x + 4);
  mid.fill({ color: c(0xa9ba7c, fog), alpha: 0.55 });
}

export const rim: Scene = (kit) => {
  const { far, mid, c, at, rng, sky, m, shape: { bank } } = kit, k = at(0.8, 0, 6);
  const back: Line = (x) => 124 - 0.8 * Math.sin(x * 0.03 + k);
  strata(kit, far, back, 126, 184, 5, 0.5);
  // Mesas and temples stand in the canyon, each row nearer and lower.
  for (const [row, [base, high, fog, wide]] of [[136, 15, 0.42, 0.021], [146, 21, 0.3, 0.017], [158, 27, 0.17, 0.0135], [172, 30, 0.05, 0.0105]].entries()) {
    const line: Line = (x) => { const open = row > 1 ? beside(x, 14, 90) * 0.8 + 0.2 : 1, t = 0.5 + 0.34 * Math.sin(x * wide + k * (row + 1)) + 0.2 * Math.sin(x * wide * 2.7 + row * 2 + k) + 0.06 * Math.sin(x * wide * 8 + row); return base - high * stair(t * open, 4); };
    strata(kit, row < 1 ? far : mid, line, base - high, Math.min(200, base + 24), 2.8 + row * 1.3, fog);
    hazeUnder(row < 1 ? far : mid, line, lerpColor(kit.haze, c(0xa98fb0), 0.35), 0.07 - row * 0.013, 12 + row * 3, 4, 200);
    // Far down the river shines between the walls.
    if (row === 2) for (let i = 0; i < 24; i++) { const t = i / 23; mid.ellipse(HERO_X + Math.sin(t * 5 + k) * 20 * (0.4 + t), 159 + t * 16, 3 + t * 7, 0.6 + t * 0.9).fill({ color: lerpColor(sky(0.6), c(0x4f9a94), 0.5), alpha: 0.9 }); }
  }
  kit.onBanks(() => {
    // The edge itself: pale stone that breaks off in blocks.
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const x = HERO_X + side * (38 + i * 15 + rng() * 6), y = bank(x) + 1, w = 9 + rng() * 6, h = 4 + rng() * 6; mid.poly([x - w, y + 1, x - w * 0.9, y - h * 0.8, x + w * 0.8, y - h, x + w, y + 1]).fill(c(0xd9bd98)).poly([x - w * 0.9, y - h * 0.8, x + w * 0.8, y - h, x + w * 0.7, y - h * 0.72, x - w * 0.8, y - h * 0.56]).fill({ color: c(0xfff0d2), alpha: 0.6 }); mid.rect(x - w * 0.9, y - h * 0.34, w * 1.8, 0.5).fill({ color: c(0x7a4a38), alpha: 0.5 }); }
    sage(kit, [[114, 6], [102, 4], [242, 5], [256, 7.4]]);
    for (const [plain, s] of [[84, 24], [274, 30], [292, 20], [66, 16]] as const) scrub(kit, m(plain + at(0, -5, 5)), bank(m(plain)) + 3, s);
  });
  return back;
};

/** Between two walls that water has polished, the light falls in from above. */
export const slot: Scene = (kit) => {
  const { far, mid, c, at, rng, day, sun } = kit, k = at(1, 0, 6), glow = c(0xffc27a);
  range(far, (x) => 128 - 30 * beside(x, 0, 46), c(0xe89a5c, 0.2), 1, 0, 190);
  for (const [row, [gap, fog]] of [[30, 0], [54, 0], [88, 0]].entries()) for (const side of [-1, 1]) {
    const bright = [0xe58a4e, 0xc9653c, 0x9a4634][row], deep = [0xa84f34, 0x84392e, 0x562a2c][row], phase = k + row * 1.7 + side, mine = gap + at(0, -4, 4);
    const edge = (y: number) => HERO_X + side * (mine + (9 + row * 4) * Math.sin(y * 0.026 + phase) + (3 + row) * Math.sin(y * 0.071 + phase * 2) - Math.max(0, 90 - y) * 0.1 + Math.max(0, -y) * 0.16);
    const wallAt = (off: number) => { const points: number[] = []; for (let y = 176; y >= -480; y -= 4) points.push(edge(y) + side * off, y); return points; };
    const out = HERO_X + side * 420;
    mid.poly([...wallAt(0), out, -480, out, 176]).fill(c(bright, fog));
    // Lines of old dunes flow along the wall, each one a little darker than the one before.
    for (let i = 1; i < 15; i++) { const off = i * (4.5 + row * 1.5) + (i % 3) * 2; const line: number[] = []; for (let y = 176; y >= -480; y -= 4) line.push(edge(y + i * 9) + side * (off + 4 * Math.sin(y * 0.034 + i + phase)), y); mid.poly([...line, out, -480, out, 176]).fill({ color: c(i % 4 === 1 ? 0xf3a566 : lerpColor(bright, deep, i / 14)), alpha: i % 4 === 1 ? 0.34 : 0.55 }); }
    const rimLight = wallAt(0), inner = wallAt(2.4 + row);
    const back: number[] = []; for (let i = inner.length - 2; i >= 0; i -= 2) back.push(inner[i], inner[i + 1]);
    mid.poly([...rimLight, ...back]).fill({ color: glow, alpha: 0.5 - row * 0.1 });
    for (let i = 0; i < 5; i++) mid.poly([...wallAt(0), HERO_X + side * (gap + 14 + i * 9), -480, HERO_X + side * (gap + 14 + i * 9), 176]).fill({ color: c(0x3c1f28), alpha: 0.03 * row });
  }
  // Sand on the floor, and a beam with dust in it.
  range(mid, (x) => 164 - 4 * beside(x, 10, 80), c(0xd99a66), 1, 0, 240);
  for (let i = 0; i < 7; i++) mid.ellipse(HERO_X + Math.sin(i + k) * 8, 166 + i * 2.4, 74 + i * 14, 1.5).fill({ color: c(i % 2 ? 0xf0bd88 : 0xb87448), alpha: 0.4 });
  if (day > 0.2) {
    const x = HERO_X + sun * 16;
    for (let i = 0; i < 5; i++) mid.poly([x - 7 + i * 1.2, -40, x + 7 - i * 1.2, -40, x - sun * 8 + 20 - i * 3, 170, x - sun * 8 - 20 + i * 3, 170]).fill({ color: 0xffe9bd, alpha: 0.05 * day });
    for (let i = 0; i < 60; i++) { const y = 20 + rng() * 146; mid.circle(x - (sun * 8 * (y + 40)) / 210 + (rng() - 0.5) * (12 + y * 0.12), y, 0.3 + rng() * 0.5).fill({ color: 0xfff3d6, alpha: 0.5 * day * rng() }); }
  }
  kit.onBanks(() => { for (const [plain, r] of [[116, 7], [103, 5], [90, 9], [236, 6], [252, 9], [268, 6]] as const) boulder(mid, kit.m(plain + at(0, -5, 5)), kit.shape.bank(kit.m(plain)) + 2.5, r, redStone(kit), sun, false); });
  return (x) => 130 - 30 * beside(x, 0, 46);
};

/** Towers that are left of a land that has gone. */
export const towers: Scene = (kit) => {
  const { far, mid, c, at, rng, m, shape: { bank } } = kit, k = at(1, 0, 6), mesa: Line = (x) => 141 - 10 * stair(0.5 + 0.6 * Math.sin(x * 0.016 + k), 2);
  strata(kit, far, mesa, 131, 184, 3, 0.52);
  const ground: Line = (x) => 146 + 0.8 * Math.sin(x * 0.03 + k);
  for (let i = 0; i < 6; i++) range(mid, (x) => ground(x) + i * 4, c([0xcf8a5a, 0xc07448, 0xd99a68][i % 3], 0.34 - i * 0.06), 1, 0, 240);
  for (const [plain, half, high, base, fog] of [[196, 12, 26, 148, 0.4], [136, 15, 40, 150, 0.28], [236, 20, 50, 153, 0.18], [78, 34, 62, 157, 0.06], [292, 38, 56, 158, 0.04]] as const) {
    const x0 = m(plain + at(0, -7, 7)), tall = high * at(1, 0.85, 1.15), phase = rng() * 6;
    // A sheer tower on a cone of rubble.
    const line: Line = (x) => { const d = Math.abs(x - x0) / half, notch = 0.05 * Math.sin(x * 0.5 + phase) + 0.05 * Math.sign(Math.sin(x * 0.27 + phase)); return d < 1 ? base - tall * (1 - 0.06 * d + notch * 0.6) : d < 2.5 ? base - tall * 0.44 * ((2.5 - d) / 1.5) ** 1.2 : base + 1; };
    strata(kit, mid, line, base - tall, base + 1, tall * 0.085, fog, x0 - half * 2.6, x0 + half * 2.6);
    // Cracks go down the sheer part.
    for (let i = 0; i < 12; i++) { const x = x0 + (rng() * 2 - 1) * half * 0.94, y = line(x) + 1, w = half * (0.03 + rng() * 0.07); mid.poly([x, y, x + w, y, x + w * 0.8, y + tall * (0.3 + rng() * 0.22), x + w * 0.2, y + tall * 0.34]).fill({ color: c(0x4b2528, fog), alpha: 0.4 }); }
    const lit = kit.sun < 0 ? x0 - half : x0 + half * 0.5; mid.poly([lit, line(lit + half * 0.1) + 1, lit + half * 0.5, line(lit + half * 0.4) + 1, lit + half * 0.5, base - tall * 0.46, lit, base - tall * 0.46]).fill({ color: c(0xffd5a0, fog), alpha: 0.24 });
  }
  for (let i = 0; i < 150; i++) { const t = rng(), x = -180 + rng() * (W + 360), y = 149 + t * 20, r = 0.6 + t * 1.8; mid.ellipse(x, y, r, r * 0.6).fill({ color: c(i % 3 ? 0x8a9268 : 0xb9b980, 0.24 * (1 - t)), alpha: 0.9 }); }
  kit.onBanks(() => {
    sage(kit, [[112, 5], [122, 3], [238, 6], [226, 3.4]]);
    for (const [plain, s] of [[268, 24], [88, 20]] as const) scrub(kit, m(plain + at(0, -6, 6)), bank(m(plain)) + 3, s);
  });
  return (x) => mesa(x) - 1;
};

/** From high above: the river goes around one rock and comes back. */
export const bend: Scene = (kit) => {
  const { far, mid, c, at, rng, sky, m, shape: { bank } } = kit, k = at(1, 0, 6), plateau: Line = (x) => 116 + 1.2 * Math.sin(x * 0.03 + k) - 4 * stair(0.5 + 0.6 * Math.sin(x * 0.019 + k), 2);
  strata(kit, far, plateau, 113, 190, 4, 0.34);
  // The outer wall goes down to the river in a wide bow.
  const cx = m(at(172, 166, 180)), bow: Line = (x) => 124 + 9 * soft(1 - Math.abs(x - cx) / 170);
  strata(kit, mid, bow, 124, 200, 4.4, 0.18);
  const ring = (rx: number, ry: number, y: number) => Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2, wave = 1 + 0.03 * Math.sin(a * 3 + k); return [cx + Math.cos(a) * rx * wave, y + Math.sin(a) * ry * wave]; }).flat();
  const deep = lerpColor(c(0x2f6f6a), sky(0.3), 0.25), shine = lerpColor(c(0x5fae98), sky(0.7), 0.35);
  mid.poly(ring(142, 24, 155)).fill(c(0xd9a878, 0.1)).poly(ring(137, 22, 155.4)).fill(deep).poly(ring(131, 19.4, 155.2)).fill({ color: shine, alpha: 0.6 });
  for (let i = 0; i < 90; i++) { const a = rng() * Math.PI * 2, r = 0.84 + rng() * 0.15; mid.ellipse(cx + Math.cos(a) * 137 * r, 155.4 + Math.sin(a) * 22 * r, 2 + rng() * 5, 0.35).fill({ color: kit.white, alpha: 0.26 }); }
  // Green grows only at the water.
  for (let i = 0; i < 90; i++) { const a = rng() * Math.PI * 2; leafClump(mid, cx + Math.cos(a) * 111, 154 + Math.sin(a) * 14.6, 1 + rng() * 1.3, i, 0.7); }
  mid.fill(c(0x6f8f4a, 0.06));
  const rock: Line = (x) => { const d = Math.abs(x - cx) / 108; return d > 1 ? 170 : 155 + 12 * Math.sqrt(1 - d * d) * 0 - 32 * stair(1.3 * (1 - d) + 0.05 * Math.sin(x * 0.12 + k), 5) + 1; };
  strata(kit, mid, (x) => Math.min(rock(x), 154 + 13 * Math.sqrt(Math.max(0, 1 - ((x - cx) / 108) ** 2))), 123, 168, 4.6, 0.06, cx - 107, cx + 107);
  kit.onBanks(() => {
    sage(kit, [[108, 7], [96, 5], [120, 4], [240, 6], [254, 8], [270, 5]]);
    scrub(kit, m(at(284, 276, 292)), bank(m(284)) + 3, 26); scrub(kit, m(72), bank(m(72)) + 3, 20);
  });
  return plateau;
};

/** The red ground in front: level slabs of stone, pebbles and a few low sages. */
export function drawRedEarth({ meadowG: g, shape }: Garden, { tint }: SkyLight) {
  const rng = mulberry32((shape.land ^ 0x1b873593) >>> 0 || 1), { at } = choicesOf(shape.land, 0x2e1b2138), k = at(1, 0, 6);
  const pale = tint(0xd9976c, 0.85), deep = tint(0x7a402e, 0.9), sage = tint(0x7f8c6a, 0.85), fresh = tint(0xc9d0a6, 0.8);
  const near = (y: number) => 0.6 + Math.max(0, y - 184) / 70;
  for (let i = 0; i < 26; i++) {
    const y = 190 + (i / 26) ** 1.5 * 200, x = HERO_X + (rng() - 0.5) * 420, s = near(y), w = (14 + rng() * 26) * s, h = (1.2 + rng() * 1.6) * s;
    if (inRootClearing(x, y) || Math.abs(x - HERO_X) < 52 && y < 204) continue;
    const rim = Array.from({ length: 15 }, (_, n) => { const a = (n / 15) * Math.PI * 2, r = 0.8 + 0.2 * Math.sin(n * 2.4 + i + k); return [x + Math.cos(a) * w * r, y + Math.sin(a) * h * r]; }).flat();
    g.poly(rim.map((v, n) => (n % 2 ? v + 0.9 * s : v))).fill({ color: deep, alpha: 0.45 }).poly(rim).fill({ color: pale, alpha: 0.5 });
  }
  for (let i = 0; i < 260; i++) {
    const y = 187 + rng() ** 1.4 * 200, x = -90 + rng() * (W + 180), r = (0.4 + rng() ** 2 * 1.7) * near(y);
    if (inRootClearing(x, y)) continue;
    g.ellipse(x + r * 0.3, y + r * 0.35, r * 1.2, r * 0.5).fill({ color: deep, alpha: 0.4 }).ellipse(x, y, r, r * 0.66).fill(lerpColor(pale, deep, rng() * 0.5)).ellipse(x - r * 0.24, y - r * 0.2, r * 0.5, r * 0.26).fill({ color: pale, alpha: 0.8 });
  }
  for (let i = 0; i < 16; i++) {
    const y = 192 + rng() * 150, side = rng() < 0.5 ? -1 : 1, x = HERO_X + side * (62 + rng() * 150), r = (2.2 + rng() * 2) * near(y);
    g.ellipse(x, y + 0.4, r * 1.3, r * 0.3).fill({ color: deep, alpha: 0.4 });
    for (const [n, dx] of [-0.7, 0, 0.7].entries()) leafClump(g, x + dx * r, y - r * (0.5 + 0.3 * (n % 2)), r * 0.72, i + n, 0.8);
    g.fill(sage);
    for (const [n, dx] of [-0.7, 0, 0.7].entries()) leafClump(g, x + dx * r, y - r * (0.72 + 0.3 * (n % 2)), r * 0.4, i + n + 4, 0.7);
    g.fill({ color: fresh, alpha: 0.55 });
  }
}
