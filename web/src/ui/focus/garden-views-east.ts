/** The further views of the two places in the warm middle: Kyoto and Da Nang. */
import { bamboo, farShore, pagoda, torii } from "./garden-biomes";
import { boulder, hazeUnder, leafClump, palm, range, treeline } from "./garden-land";
import { beside, house, islet, mirrored, openWater, shrubs, soft, surf, type Kit, type Scene } from "./garden-view-kit";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

const wide = { from: -190, to: W + 190 };

/** A lantern of stone. */
function lantern({ mid, stones: { stone, lit, dark }, sun, night }: Kit, x: number, y: number, s: number) {
  mid.ellipse(x, y, 5 * s, 1.1 * s).fill({ color: dark, alpha: 0.4 }).rect(x - 2.6 * s, y - 1.4 * s, 5.2 * s, 1.5 * s).fill(stone).rect(x - 1 * s, y - 7 * s, 2 * s, 6 * s).fill(stone).rect(x - 2.8 * s, y - 8 * s, 5.6 * s, 1.3 * s).fill(stone)
    .rect(x - 2 * s, y - 11.4 * s, 4 * s, 3.5 * s).fill(stone).rect(x - 1.2 * s, y - 10.8 * s, 2.4 * s, 2.3 * s).fill({ color: 0xffdf8c, alpha: 0.55 + night * 0.45 })
    .moveTo(x - 5 * s, y - 11 * s).quadraticCurveTo(x - 1.8 * s, y - 12.2 * s, x, y - 14.8 * s).quadraticCurveTo(x + 1.8 * s, y - 12.2 * s, x + 5 * s, y - 11 * s).closePath().fill(dark).rect(x + sun * 0.5 * s - 0.3 * s, y - 7 * s, 0.6 * s, 5.6 * s).fill({ color: lit, alpha: 0.6 });
  softGlow(mid, x, y - 9.6 * s, 10 * s, 0xfde68a, 0.08 + night * 0.34);
}

/** A path through high bamboo. */
export const grove: Scene = (kit) => {
  const { far, mid, c, at, rng, m, haze, sky, white, day, shape: { bank } } = kit, green = lerpColor(c(0x7fae62), haze, 0.3);
  const line: Line = (x) => 150 + Math.sin(x * 0.05);
  // Behind the first stalks the wood is only light and green air.
  for (let i = 0; i < 12; i++) far.rect(-220, 150 - (i + 1) * 15, W + 440, (i + 1) * 15 + 30).fill({ color: lerpColor(green, lerpColor(sky(0.6), white, 0.4 * day), i / 14), alpha: 0.13 });
  for (const [count, fog, thick, foot] of [[120, 0.58, 0.7, 152], [90, 0.4, 1, 156]] as const) for (let i = 0; i < count; i++) {
    const x = -190 + rng() * (W + 380), tall = 120 + rng() * 60, lean = (rng() - 0.5) * 14, w = thick * (0.7 + rng() * 0.6);
    far.poly([x - w, foot, x + lean - w * 0.6, foot - tall, x + lean + w * 0.6, foot - tall, x + w, foot]).fill(c(0x6f9a4a, fog)).poly([x - w * 0.5, foot, x + lean - w * 0.3, foot - tall, x + lean, foot - tall, x, foot]).fill({ color: c(0xd5e39a, fog), alpha: 0.5 });
    for (let y = 8; y < tall; y += 9 + rng() * 3) far.rect(x + (lean * y) / tall - w * 1.1, foot - y, w * 2.2, 0.5).fill(c(0x4b6f3a, fog));
    for (let k = 0; k < 4; k++) leafClump(far, x + lean * 0.8 + (rng() - 0.5) * 22, foot - tall * (0.55 + rng() * 0.5), 5 + rng() * 7, i + k, 0.55).fill({ color: c(k % 2 ? 0x8dbb55 : 0x5a9150, fog), alpha: 0.5 });
  }
  hazeUnder(far, line, haze, 0.07, -26, 5, 182);
  range(mid, (x) => 154 + Math.sin(x * 0.06) * 0.5, c(0x7d8a4c), 1, 0, 240);
  // The path comes toward the tree, with a low fence of brushwood on both sides.
  const bend = at(10, -22, 22), at2 = (t: number) => ({ x: HERO_X + bend * (1 - t) ** 2 * 2, y: 154 + t * 30, wide: 3 + t * t * 34 }), left: number[] = [], right: number[] = [];
  for (let i = 0; i <= 12; i++) { const { x, y, wide: w } = at2(i / 12); left.push(x - w, y); right.unshift(x + w, y); }
  mid.poly([...left, ...right]).fill(c(0xd8c9a0));
  for (let i = 0; i < 60; i++) { const { x, y, wide: w } = at2(rng()); mid.ellipse(x + (rng() * 2 - 1) * w * 0.9, y, 1 + rng() * 2, 0.3).fill({ color: c(rng() < 0.5 ? 0xa8955f : 0xf4eac8), alpha: 0.6 }); }
  const cane = { stem: c(0x6f9a4a), lit: c(0xc4d98a), joint: c(0x4b6f3a), leaf: c(0x3f7a45), leafLit: c(0x8dbb55) };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 46; i++) {
      const t = i / 46, p = at2(t), x = p.x + side * (p.wide + 1 + t * 3), h = 3.6 + t * 9;
      mid.poly([x - 0.9 - t, p.y, x - 0.5 - t * 0.5, p.y - h, x + 0.5 + t * 0.5, p.y - h - rng(), x + 0.9 + t, p.y]).fill(c(i % 3 ? 0x8a7448 : 0x6b5836));
    }
  }
  kit.onBanks(() => {
    for (const [plain, dy, tall] of [[118, 1, 150], [108, 4, 168], [95, 1, 140], [84, 6, 176], [68, 3, 150], [54, 8, 170], [36, 4, 150], [18, 8, 176], [-4, 5, 160], [-28, 8, 176], [-54, 6, 160], [-84, 9, 180], [232, 1, 158], [243, 5, 172], [256, 2, 140], [268, 7, 178], [284, 3, 156], [300, 8, 172], [318, 4, 150], [338, 8, 176], [360, 5, 160], [386, 8, 176], [414, 6, 166], [446, 9, 180]] as const) {
      const x = m(plain + at(0, -5, 5)) + (rng() - 0.5) * 4;
      bamboo(mid, rng, x, bank(x) + dy, tall * (0.85 + rng() * 0.25), cane);
    }
    lantern(kit, m(at(126, 120, 131)), 173, 1.1);
  });
  return (x) => line(x) - 12;
};

/** A garden pond with a red bridge that bends like a rainbow. */
export const bridge: Scene = (kit) => {
  const { garden, mid, c, at, rng, sun, m, light, night, stones, shape: { bank } } = kit, top = 151, k = at(1, 0, 6);
  const shore: Line = (x) => top - 9 - 4 * Math.sin(x * 0.022 + k) - 2 * Math.sin(x * 0.06);
  farShore(garden, rng, shore, sun, light, top + 3);
  // Maples and clipped pines stand at the far bank, and a tea house between them.
  for (const [from, to] of [[-180, 150], [200, W + 180]] as const) treeline(kit.far, rng, { from, to, step: 15, size: 24, yAt: () => top - 1, colors: [c(0xb8452f, 0.14), c(0xd98a3a, 0.14)], firs: c(0x356450, 0.14), lit: c(0xffc37a, 0.1), sun, alpha: 0.96, pines: 0.4 });
  const tea = m(at(118, 104, 128));
  house(kit, tea, top + 0.6, 1.3, { wall: 0xf0e4c8, roof: 0x5a5148, beams: true, chimney: false, fog: 0.06 });
  const { far: pale } = openWater(kit, top, 200, 0x8fc0b0, 0x356f62, 0.35);
  mirrored(mid, top, (x) => shore(x) - 12, 0.9, lerpColor(pale, c(0x8a4a34), 0.4), 0.3);
  const bx = m(at(248, 238, 258)), by = 167, half = 42, rise = at(15, 12, 18), red = c(0xcf4230), deep = c(0x8f2a24), lit = c(0xff9a78), arch = (u: number) => by - rise * (1 - u * u);
  for (const up of [0, 1]) for (let i = 0; i < 20; i++) mid.ellipse(bx + (rng() * 2 - 1) * half * 0.8, by + 3 + rng() * 9, 2 + rng() * 6, 0.35).fill({ color: up ? red : deep, alpha: 0.2 });
  for (const u of [-0.62, -0.22, 0.22, 0.62]) mid.rect(bx + u * half - 1, arch(u), 2, by + 3 - arch(u)).fill(deep);
  const curve = (dy: number) => Array.from({ length: 21 }, (_, i) => { const u = (i / 20) * 2 - 1; return [bx + u * half, arch(u) + dy]; });
  mid.poly([...curve(-1).flat(), ...curve(1.8).reverse().flat()]).fill(red).poly([...curve(1.8).flat(), ...curve(2.9).reverse().flat()]).fill(deep);
  for (const [dy, thick] of [[-8, 1.1], [-5, 0.7]] as const) mid.poly([...curve(dy).flat(), ...curve(dy + thick).reverse().flat()]).fill(red);
  mid.poly([...curve(-8.1).flat(), ...curve(-7.7).reverse().flat()]).fill({ color: lit, alpha: 0.8 });
  for (let i = 0; i <= 10; i++) { const u = (i / 10) * 2 - 1, x = bx + u * half, y = arch(u); mid.rect(x - 0.6, y - 9, 1.2, 9).fill(i % 5 ? red : deep); if (i % 5 === 0) mid.circle(x, y - 9.8, 1.2).fill(c(0xd9b45c)); }
  // Lily pads, and carp under the water.
  for (let i = 0; i < 17; i++) { const x = HERO_X + (rng() * 2 - 1) * 46, y = 158 + rng() * 14, r = 1.6 + rng() * 2.6; mid.ellipse(x, y + 0.4, r, r * 0.34).fill({ color: c(0x24504a), alpha: 0.5 }).ellipse(x, y, r, r * 0.32).fill(c(0x6ba04f)); if (i % 4 === 0) leafClump(mid, x, y - 1, 1.3, i, 0.7).fill(c(0xf3c3d4)); }
  for (let i = 0; i < 5; i++) { const x = m(196 + i * 9 + rng() * 6), y = 172 + rng() * 5; mid.moveTo(x - 3, y).quadraticCurveTo(x, y - 1.1, x + 3, y).quadraticCurveTo(x, y + 1.1, x - 3, y).fill({ color: c(i % 2 ? 0xf08a4a : 0xf6efe2), alpha: 0.75 }); }
  kit.onBanks(() => {
    for (const [plain, dy, r] of [[134, 1, 4.6], [126, 3, 6], [116, 2, 3.4], [214, 2, 4], [284, 2, 5], [294, 4, 7]] as const) boulder(mid, m(plain + at(0, -5, 5)), bank(m(plain)) + dy, r, stones, sun);
    shrubs(kit, 26, -120, W + 120, bank, 7, 4.4, c(0x3f7048), c(0x9dbb5c));
    lantern(kit, m(at(106, 98, 112)), 170, 1.15);
  });
  softGlow(mid, tea, top - 5, 16, 0xfde68a, night * 0.3);
  return (x) => shore(x) - 10;
};

/** A hill white and pink with old cherry trees, and a pagoda that looks out of them. */
export const cherries: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, haze, night, shape: { bank } } = kit, k = at(0.8, 0, 6), up = at(1, 0.85, 1.15);
  const hill = (base: number, high: number, turn: number): Line => (x) => base - high * up * beside(x, 0, 130) - 2.6 * Math.sin(x * 0.033 + k + turn);
  const pink = [0xf0a9c0, 0xe58fb0] as const, pale = [0xf8d3de, 0xf1b9cd] as const, glow = 0xfff2f2;
  const rows = [[146, 36, 13, 7, 0.5, 0], [150, 30, 17, 9, 0.32, 1], [154, 20, 22, 12, 0.16, 2], [159, 9, 28, 16, 0.02, 3]] as const;
  for (const [base, high, size, step, fog, row] of rows) {
    const line = hill(base, high, row), g = row < 2 ? far : mid;
    if (row === 2) { const x = m(at(270, 256, 280)); pagoda(mid, x, line(x) + 1, at(38, 33, 43), c(0x4d5a66, 0.12), c(0xb7694f, 0.1), c(0xdfe4dc, 0.1), 0.35 + night * 0.6); }
    range(g, line, c(row % 2 ? 0x93ab62 : 0x809f60, fog), 1, 0, row < 2 ? 184 : 240);
    treeline(g, rng, { ...wide, step, size, yAt: (x) => line(x) + 1, colors: [c(row % 2 ? pale[0] : pink[0], fog, 0.7), c(row % 2 ? pale[1] : pink[1], fog, 0.7)], firs: c(0x4f7f5c, fog), lit: c(glow, fog, 0.65), sun, alpha: 0.96, pines: row === 1 ? 0.14 : 0.04, trunk: c(0x6b4f48, fog) });
    hazeUnder(g, line, lerpColor(haze, c(0xffd9e4, 0, 0.6), 0.3), 0.035, 5, 3, 182);
  }
  kit.onBanks(() => {
    // Steps of stone go up to a gate, and petals lie on the grass.
    torii(mid, m(106), bank(m(106)) + 3, at(27, 23, 31), c(0xcf4a35), c(0x3a3340), c(0xffb08a));
    for (let i = 0; i < 9; i++) { const t = i / 9, x = m(122) - (1 - t) * 8 * kit.side, y = bank(x) + 16 - (1 - t) * 15; mid.ellipse(x, y, 4 + t * 5, 0.9 + t * 0.7).fill(c(0xa9aaa2)).ellipse(x, y - 0.5, 3.6 + t * 4.6, 0.6 + t * 0.5).fill({ color: c(0xe6e4d6), alpha: 0.8 }); }
    for (let i = 0; i < 420; i++) { const x = -160 + rng() * (W + 320); mid.ellipse(x, bank(x) + rng() * 20, 0.9, 0.4).fill({ color: c(i % 3 ? 0xfadce6 : 0xf2a9c4, 0, 0.6), alpha: 0.8 }); }
    lantern(kit, m(at(228, 222, 236)), 172, 1.15);
  });
  return hill(146, 36, 0);
};

/** Towers of a city by the sea. By night their windows shine. */
function skyline({ mid, c, rng, night, sun, stones: { dark } }: Kit, from: number, to: number, yAt: Line, size: number, fog: number, glow: number) {
  for (let x = from; x < to;) {
    const w = size * (0.24 + rng() * 0.34), h = size * (0.4 + rng() ** 1.6 * 1.5), y = yAt(x), paint = c([0xe8e6dc, 0xc9d8de, 0xa9c4cf, 0xe9d8c0, 0xd6dcd6][Math.floor(rng() * 5)], fog);
    mid.rect(x, y - h, w, h + 1).fill(paint).rect(sun < 0 ? x + w * 0.62 : x, y - h, w * 0.38, h + 1).fill({ color: dark, alpha: 0.16 * (1 - fog) });
    if (rng() < 0.3) mid.rect(x + w * 0.3, y - h - size * 0.07, w * 0.4, size * 0.08).fill(paint);
    const rows = Math.floor(h / (size * 0.075)), cols = Math.max(2, Math.floor(w / (size * 0.075)));
    for (let r = 1; r < rows; r++) for (let i = 0; i < cols; i++) {
      const lamp = rng() < 0.5;
      mid.rect(x + w * ((i + 0.22) / cols), y - h + r * size * 0.075, (w / cols) * 0.56, size * 0.036).fill(lamp && night > 0.3 ? { color: rng() < 0.7 ? 0xffe09a : 0xbfe4ff, alpha: night * 0.95 * glow } : { color: c(0x6f8c9c, fog), alpha: 0.55 });
    }
    x += w * (1.04 + rng() * 0.5);
  }
}

/** From the green mountain over the bay: the long white beach and the city behind it. */
export const heights: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, side: way, white, haze, shape: { bank } } = kit, top = 135, k = at(1, 0, 6);
  // The mountains of the pass close the bay.
  const ridge: Line = (x) => top + 3 - 24 * soft(((x - m(150)) * way + 30) / 130) * (0.8 + 0.2 * Math.sin(x * 0.05 + k)) - 3 * Math.abs(Math.sin(x * 0.07 + k));
  range(far, ridge, c(0x5f8a84, 0.45), 1, 0, 175);
  hazeUnder(far, ridge, haze, 0.06, 5, 3, 175);
  const { far: pale } = openWater(kit, top, 200, 0x6fd0cd, 0x1f7f9c, 0.5);
  // The coast swings in a long bow from the far left to the near left.
  const coast = (t: number) => ({ x: m(206 - 150 * soft(t * 1.1) - t * t * 70), y: top + 0.6 + t ** 1.6 * 32 }), edge = Array.from({ length: 30 }, (_, i) => coast(i / 29));
  const land = (push: number, drop: number) => [m(-260), top + 0.4, ...edge.flatMap(({ x, y }, i) => [x + push * way * (0.4 + (2.4 * i) / 29), y + drop * (0.2 + i / 29)]), m(-260), 172];
  for (const [push, drop, color, alpha] of [[9, 1.6, lerpColor(pale, white, 0.25), 0.5], [5.4, 1, white, 0.6], [3.4, 0.6, c(0xf4e6bd), 1]] as const) mid.poly(land(push, drop)).fill({ color, alpha });
  mid.poly(land(-3, -1)).fill(c(0x7fa860, 0.14));
  const town = (t: number, back: number): Line => (x) => { const u = clampShare((m(206) - x) * way, 220); return top + 1 + u ** 1.6 * 30 * t - back; };
  const [a, b] = [m(194), m(-230)].sort((p, q) => p - q);
  skyline(kit, a, b, town(0.45, 0), 9, 0.36, 0.8);
  skyline(kit, a, b, town(0.8, 1), 12.5, 0.2, 1);
  for (let i = 0; i < 90; i++) { const t = rng() ** 0.7, { x, y } = coast(t); leafClump(mid, x - way * (4 + rng() * 12) * (0.4 + t), y - 0.6 - rng(), 0.9 + t * 1.8, i, 0.7).fill(c(0x4f8a50, 0.16)); }
  for (let i = 0; i < 9; i++) { const x = m(210 + rng() * 110), y = top + 4 + rng() * 22, s = 0.3 + (y - top) / 34; mid.poly([x - 3 * s, y, x + 3.4 * s, y, x + 2.2 * s, y + 1.1 * s, x - 2.2 * s, y + 1.1 * s]).fill(c(i % 2 ? 0x2f6fa8 : 0xb5452f)).rect(x - 0.8 * s, y - 1.4 * s, 1.8 * s, 1.4 * s).fill(white).moveTo(x - 4 * s, y + 1 * s).lineTo(x - 13 * s, y + 1.8 * s).stroke({ color: white, width: 0.4 * s, alpha: 0.4 }); }
  kit.onBanks(() => {
    // The wood of the mountain falls down on both sides.
    for (const [from, to] of [[-190, 126], [226, W + 190]] as const) for (const [dy, size, fog] of [[1, 13, 0.1], [4, 17, 0]] as const) treeline(mid, rng, { from: Math.min(m(from), m(to)), to: Math.max(m(from), m(to)), step: 7, size, yAt: (x) => bank(x) + dy, colors: [c(0x2f6a45, fog), c(0x468a4a, fog)], lit: c(0xb4cf68, fog), sun, alpha: 1, pines: 0 });
    for (const plain of [120, 236]) boulder(mid, m(plain), bank(m(plain)) + 5, 5, kit.stones, sun);
  });
  return ridge;
};
const clampShare = (value: number, whole: number) => Math.max(0, Math.min(1, value / whole));

/** The old road over the pass, where the mountains fall into the sea. */
export const pass: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, side: way, haze, white, stones: { dark, lit }, shape: { bank } } = kit, top = 142, k = at(0.4, 0, 6);
  openWater(kit, top, 200, 0x7cc9cf, 0x1f7594, 0.6);
  islet(kit, m(at(216, 204, 228)), top + 3, 12, 5, 0.4);
  const slope = (reach: number, high: number, turn: number, base: number): Line => (x) => { const u = (m(reach) - x) * way; return base - high * (soft(u / 150) * 0.72 + Math.max(0, u) ** 0.5 * 0.022 * (1 + 0.3 * Math.sin(x * 0.045 + k + turn))) + (u < 0 ? 3 : 0) - (u > 0 ? 2 * Math.sin(x * 0.11 + turn) * soft(u / 40) : 0); };
  const ridges = [[214, 84, 0, 143, 0.5], [190, 78, 1.7, 146, 0.32], [164, 62, 3.1, 151, 0.14]] as const;
  for (const [reach, high, turn, base, fog] of ridges) {
    const line = slope(reach, high, turn, base);
    range(mid, line, c(0x3f7a55, fog), 1, 0, base + 1);
    // Ribs run down to the water, one side of each in the sun.
    for (let x = -210; x < W + 210; x += 7 + rng() * 9) { const y = line(x); if ((m(reach) - x) * way < 6) continue; const w = 5 + rng() * 9, deep = (base - y) * (0.5 + rng() * 0.5); mid.poly([x, y + 0.6, x + w * sun, line(x + w * sun) + 1, x + w * 0.6 * sun + way * 5, y + deep, x + way * 3, y + deep * 0.9]).fill({ color: c(0xa9cb74, fog), alpha: 0.22 }).poly([x, y + 0.6, x - w * sun, line(x - w * sun) + 1, x - w * 0.5 * sun + way * 5, y + deep, x + way * 3, y + deep * 0.9]).fill({ color: dark, alpha: 0.16 * (1 - fog) }); }
    const from = way > 0 ? -190 : m(reach) + 8, to = way > 0 ? m(reach) - 8 : W + 190;
    treeline(mid, rng, { from, to, step: 4.5, size: 4 + 8 * (0.5 - fog), yAt: (x) => line(x) + 0.5, colors: [c(0x35704c, fog), c(0x4a8452, fog)], lit: c(0xb4cf68, fog), sun, alpha: 0.95, pines: 0 });
    for (let i = 0; i < 6; i++) range(mid, line, haze, 0.035 * (1 + fog * 2), 12 + i * 6, base + 1);
    surf(mid, rng, m(reach + 2), m(reach - 400), base + 0.8, white, 0.5 * (1 - fog));
  }
  // Clouds catch on the tops, for here two climates meet.
  for (let i = 0; i < 7; i++) { const x = m(112 - i * 34 + at(0, -16, 16)), y = slope(190, 78, 1.7, 146)(x) + 4 + rng() * 6; for (const part of [1, 0.8, 0.6, 0.4]) mid.ellipse(x, y, 30 * part, 5 * part).fill({ color: lerpColor(haze, white, 0.55), alpha: 0.13 }); }
  // The road winds down the nearest slope.
  const near = slope(164, 62, 3.1, 151), road = Array.from({ length: 40 }, (_, i) => { const t = i / 39, swing = Math.sin(t * 9.4); return { x: m(20 + t * 84 + swing * 26 * (1 - t * 0.35)), t }; });
  for (const [thick, color] of [[2.6, c(0x6f6a58)], [1.7, c(0xdcd2b6)]] as const) {
    mid.moveTo(road[0].x, near(road[0].x) + 4);
    for (const { x, t } of road) mid.lineTo(x, near(x) + (151 - near(x)) * (0.16 + t * 0.62));
    mid.stroke({ color, width: thick, cap: "round", join: "round" });
  }
  kit.onBanks(() => {
    // The old gate of brick on the top of the pass.
    const x = m(at(266, 254, 276)), y = bank(x) + 4, s = at(1.1, 1, 1.25), brick = c(0xa8664a), joint = c(0x6f4232), stone = c(0xb0aa98);
    mid.ellipse(x, y + 0.8, 20 * s, 2).fill({ color: dark, alpha: 0.35 }).rect(x - 15 * s, y - 3 * s, 30 * s, 3.4 * s).fill(stone).rect(x - 13 * s, y - 19 * s, 26 * s, 16.4 * s).fill(brick);
    for (let row = 0; row < 12; row++) for (let i = 0; i < 12; i++) if (rng() < 0.6) mid.rect(x + (-12.8 + i * 2.15 + (row % 2)) * s, y - (4.2 + row * 1.3) * s, 1.8 * s, 0.9 * s).fill({ color: rng() < 0.4 ? lit : joint, alpha: 0.26 });
    mid.rect(x - 4.4 * s, y - 10 * s, 8.8 * s, 10.2 * s).circle(x, y - 10 * s, 4.4 * s).fill(c(0x2f2a2a)).rect(x - 3.2 * s, y - 9 * s, 6.4 * s, 9 * s).fill({ color: kit.sky(0.7), alpha: 0.75 });
    mid.rect(x - 14 * s, y - 20.6 * s, 28 * s, 1.9 * s).fill(stone).rect(x - 8 * s, y - 26 * s, 16 * s, 5.6 * s).fill(brick).rect(x - 5 * s, y - 25 * s, 10 * s, 2.6 * s).fill(stone);
    for (let i = 0; i < 6; i++) mid.rect(x + (-13.6 + i * 4.9) * s, y - 22.6 * s, 2.6 * s, 2.2 * s).fill(brick);
    for (let i = 0; i < 22; i++) leafClump(mid, x + (rng() * 2 - 1) * 14 * s, y - rng() * 19 * s, 0.9 + rng(), i, 0.7).fill({ color: c(0x5f8a45), alpha: 0.8 });
    shrubs(kit, 40, -120, W + 120, bank, 7, 3.4, c(0x3f7a45), c(0xaecb62));
    for (const [plain, r] of [[124, 5], [114, 3.4], [222, 4]] as const) boulder(mid, m(plain), bank(m(plain)) + 3, r, kit.stones, sun);
  });
  range(far, () => top + 1, c(0x7cc9cf, 0.5), 0.5, 0, 175);
  return slope(190, 78, 1.7, 146);
};

/** At the river in the middle of the city, with a bridge that hangs on ropes. */
export const river: Scene = (kit) => {
  const { mid, c, at, rng, m, sun, night, white, sky, shape: { bank } } = kit, top = 149;
  skyline(kit, -200, W + 200, () => top - 3, 30, 0.42, 0.8);
  treeline(mid, rng, { ...wide, step: 5, size: 7, yAt: () => top - 3, colors: [c(0x4f8a55, 0.3), c(0x5f9a58, 0.3)], lit: c(0xbfd77c, 0.3), sun, alpha: 1, pines: 0 });
  skyline(kit, -200, 132, () => top, 38, 0.18, 1);
  skyline(kit, 216, W + 200, () => top, 38, 0.18, 1);
  mid.rect(-220, top - 2, W + 440, 2.6).fill(c(0xb9b6a8, 0.14));
  openWater(kit, top, 200, 0x8fc4c4, 0x2f7d8a, 0.45);
  // The lights of the city stand in the water as long stripes.
  for (let i = 0; i < 90; i++) { const x = -160 + rng() * (W + 320), y = top + 1 + rng() * 8, color = [0xffd98a, 0xffb26b, 0x9fe0ff, 0xff9ab8][i % 4]; for (let r = 0; r < 4; r++) mid.ellipse(x + (rng() - 0.5) * 1.4, y + r * 3.2, 1.6 - r * 0.2, 0.8).fill({ color, alpha: night * 0.34 * (1 - r * 0.2) }); }
  const deck = top - 8, steel = c(0xe9e6dc, 0.06), rope = c(0xb9bec0, 0.06), glow = [0xffd27a, 0xff8f6b, 0x8fd4ff];
  for (const plain of [100, 250]) for (const dx of [-1.6, 1.6]) mid.rect(m(plain) + dx - 0.7, deck - 42, 1.4, 53).fill(steel).rect(m(plain) - 2.2, deck - 42 + (dx > 0 ? 0 : 14), 4.4, 1.2).fill(steel);
  const hang = (x: number) => { const u = Math.abs(((x - 100) / 150) % 1), v = x < 100 || x > 250 ? Math.min(1, Math.min(Math.abs(x - 100), Math.abs(x - 250)) / 120) : 1 - Math.abs(u * 2 - 1); return deck - 41 * (1 - v) ** 1.8 - 2; };
  for (let x = -200; x < W + 200; x += 5) { const y = hang(x), next = hang(x + 5); mid.moveTo(m(x), y).lineTo(m(x + 5), next).stroke({ color: rope, width: 0.7 }).rect(m(x) - 0.15, y, 0.3, deck - y).fill({ color: rope, alpha: 0.8 }); if (night > 0.1) softGlow(mid, m(x), y, 2.6, glow[Math.floor((x + 200) / 60) % 3], night * 0.5); }
  mid.rect(-220, deck, W + 440, 2).fill(steel).rect(-220, deck + 2, W + 440, 1.3).fill(c(0x7f8a8c, 0.06));
  for (let x = -200; x < W + 200; x += 50) mid.rect(x + 23.5, deck + 3, 3, 11).fill(c(0xb0aea4, 0.06));
  // Boats for an evening on the water.
  for (const [plain, y, s, paint] of [[148, 160, 0.9, 0xd9533f], [206, 166, 1.25, 0x3f8f8a], [190, 156, 0.6, 0xe0a83f]] as const) {
    const x = m(plain + at(0, -10, 10));
    mid.ellipse(x, y + 2.2 * s, 13 * s, 0.9 * s).fill({ color: c(0x1f4a55), alpha: 0.45 }).poly([x - 11 * s, y - 1 * s, x + 13 * s, y - 1.4 * s, x + 9 * s, y + 2 * s, x - 9 * s, y + 2 * s]).fill(c(paint)).rect(x - 8 * s, y - 4.6 * s, 15 * s, 3.4 * s).fill(white).rect(x - 9 * s, y - 5.6 * s, 17 * s, 1.1 * s).fill(c(paint));
    for (let i = 0; i < 6; i++) mid.rect(x + (-7 + i * 2.4) * s, y - 4 * s, 1.5 * s, 1.7 * s).fill(lerpColor(sky(0.4), 0xffe09a, 0.3 + night * 0.7));
    if (night > 0) softGlow(mid, x, y - 3 * s, 13 * s, 0xffd98a, night * 0.34);
  }
  kit.onBanks(() => {
    const colors = { bark: c(0x7d6448), barkLit: c(0xa88a63), leaf: c(0x3c7f4a), leafLit: c(0x8fbf57) };
    for (const [plain, tall] of [[104, 46], [252, 50], [60, 54], [300, 52], [-10, 56], [366, 56]] as const) { const x = m(plain + at(0, -6, 6)); palm(mid, rng, x, bank(x) + 3, tall, plain < HERO_X ? -0.3 : 0.3, colors); }
    for (const plain of [126, 226, 82, 276, 30, 326]) { const x = m(plain), y = bank(x) + 3; mid.rect(x - 0.45, y - 17, 0.9, 17).fill(c(0x3f474c)).circle(x, y - 18, 1.7).fill(lerpColor(c(0xe9e6dc), 0xffe7a8, 0.3 + night * 0.7)); softGlow(mid, x, y - 18, 12, 0xffe09a, 0.04 + night * 0.5); }
  });
  return () => top - 24;
};
