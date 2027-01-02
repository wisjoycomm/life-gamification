/** The further views of the two places of Premium: the rice terraces of Mu Cang Chai and the bay of Ha Long. */
import { cloudSea } from "./garden-biomes";
import { boulder, hazeUnder, range, treeline } from "./garden-land";
import { drawTerraces, junk, karst, RICE, rockColors, stiltHouse } from "./garden-premium-places";
import { beside, openWater, surf, type Kit, type Scene } from "./garden-view-kit";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

const wide = { from: -190, to: W + 190 };
const houseColors = ({ c, night }: Kit) => ({ wood: c(0x5b4330, 0, 0.9), roof: c(0x8d7247, 0, 0.9), lit: c(0xf0dcae, 0, 0.8), night });

/** A round hill with a rice field on every step, like a tray of sticky rice. */
function mound({ mid, c, rng, day, garden: { wilt } }: Kit, x: number, base: number, half: number, high: number, steps: number, crop: number, fog: number) {
  const dry = (color: number) => lerpColor(c(color, fog), c(0x94845a, fog), wilt * 0.6), [deep, field, bright] = RICE[crop].map(dry), bank = dry(crop === 1 ? 0x5f7040 : 0x6d7a35), rim = c(0xf3eeaa, fog);
  for (let i = 0; i < steps; i++) {
    const t = i / steps, w = half * (1 - t ** 1.35) ** 0.62, next = half * (1 - ((i + 1) / steps) ** 1.35) ** 0.62, y = base - high * t, flat = 0.13, wall = (high / steps) * 1.15;
    const ring = (r: number, dy: number) => Array.from({ length: 40 }, (_, k) => { const a = (k / 40) * Math.PI * 2, wave = 1 + 0.025 * Math.sin(a * 5 + i * 0.7 + x) + 0.015 * Math.sin(a * 9 + i); return [x + Math.cos(a) * r * wave, y + dy + Math.sin(a) * r * flat * wave]; }).flat();
    mid.poly(ring(w, wall * 0.5)).fill(bank).poly(ring(w, -wall * 0.1)).fill(rim).poly(ring(w * 0.985, 0)).fill(i % 3 ? field : lerpColor(field, bright, 0.5));
    for (let n = 0; n < half * 0.9; n++) {
      const a = rng() * Math.PI, r = next + (w - next) * rng(), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * flat, s = 0.5 + half / 90;
      mid.poly([px - 0.2 * s, py, px + (rng() - 0.4) * s, py - 1.3 * s, px + 0.2 * s, py]).fill({ color: rng() < 0.4 ? deep : lerpColor(bright, 0xffffff, 0.1 * day), alpha: 0.8 });
    }
  }
  return base - high;
}

/** Round hills with fields like rings. */
export const mounds: Scene = (kit) => {
  const { far, mid, c, at, pick, rng, sun, m, shape: { bank } } = kit, k = at(0.7, 0, 6), crop = pick(3);
  const back: Line = (x) => 134 - 15 * beside(x, 10, 150) - 4 * Math.sin(x * 0.03 + k);
  treeline(far, rng, { ...wide, step: 5, size: 11, yAt: back, colors: [c(0x3f6b4c, 0.42), c(0x52805a, 0.42)], sun, alpha: 0.9 });
  range(far, back, c(0x7fa257, 0.24), 1, 2, 184);
  for (let i = 1; i < 9; i++) range(far, (x) => back(x) + i * 3.6 + Math.sin(x * 0.09 + i) * 0.7, c([0xc9a84a, 0x8aa84e][i % 2], 0.3), 0.55, 0, 184);
  hazeUnder(far, back, kit.haze, 0.05, 8, 3, 184);
  const floor: Line = (x) => 157 + Math.sin(x * 0.04 + k);
  range(mid, floor, c(0x8aa550, 0.06), 1, 0, 240);
  for (const [plain, base, half, high, steps, fog] of [[196, 158, 26, 12, 6, 0.3], [134, 161, 34, 17, 7, 0.18], [30, 166, 62, 36, 10, 0.04], [330, 166, 66, 38, 10, 0.04], [92, 172, 46, 27, 9, 0], [256, 173, 58, 40, 11, 0]] as const) {
    const x = m(plain + at(0, -6, 6)), peak = mound(kit, x, base, half * at(1, 0.9, 1.1), high * at(1, 0.85, 1.15), steps, crop, fog);
    if (half > 40) { treeline(mid, rng, { from: x - 7, to: x + 7, step: 5, size: 9, yAt: () => peak + 1, colors: [c(0x3d6b44, fog), c(0x5b8348, fog)], lit: c(0xb7cf6c, fog), sun, alpha: 1, pines: 0.1 }); stiltHouse(mid, x + 9 * kit.side, peak + 3, 0.55, houseColors(kit)); }
  }
  kit.onBanks(() => { for (const [plain, r] of [[124, 4], [224, 3.6]] as const) boulder(mid, m(plain), bank(m(plain)) + 4, r, kit.stones, sun); });
  return back;
};

/** A hamlet on ridges that stand out of a sea of clouds. */
export const hamlet: Scene = (kit) => {
  const { garden, light, far, mid, c, at, rng, sun, m, haze } = kit, k = at(1.1, 0, 6);
  const ridge = (base: number, high: number, turn: number, way: number): Line => (x) => base - high * beside(x, 6, 120) * (way * (x - HERO_X) > 0 ? 1 : 0.55) - 3 * Math.sin(x * 0.037 + k + turn) - 1.2 * Math.sin(x * 0.09 + turn);
  const plans = [[far, 134, 30, 0, 1, 0.42, 9], [far, 146, 32, 2, -1, 0.24, 12], [mid, 161, 30, 4, 1, 0.04, 16]] as const;
  for (const [row, [g, base, high, turn, way, fog, size]] of plans.entries()) {
    const line = ridge(base, high, turn, way * kit.side);
    treeline(g, rng, { ...wide, step: size * 0.6, size, yAt: (x) => line(x) + 0.5, colors: [c(0x35634a, fog), c(0x4c7a50, fog)], lit: c(0xa9c26c, fog), sun, alpha: 0.95, pines: 0.5 });
    range(g, line, c(0x7c9f54, fog), 1, 2, row < 2 ? 184 : 240);
    for (let i = 1; i < 7; i++) range(g, (x) => line(x) + 2 + i * (2.4 + row) + Math.sin(x * 0.08 + i * 1.3) * 0.8, c([0xb9a452, 0x86a552, 0xd0bb62][i % 3], fog), 0.7, 0, row < 2 ? 184 : 240);
    if (row > 0) for (const [plain, dy, s] of (row === 1 ? [[74, 7, 0.75], [92, 10, 0.8], [110, 8, 0.7], [290, 6, 0.7]] : [[232, 6, 1.15], [254, 2, 1.3], [279, 4, 1.25], [60, 3, 1.1], [98, 5, 1.15], [306, 7, 1.2]]) as [number, number, number][]) {
      const x = m(plain + at(0, -7, 7)), y = line(x) + dy;
      treeline(mid, rng, { from: x - 9 * s, to: x + 11 * s, step: 8, size: 13 * s, yAt: () => y - 2, colors: [c(0x3d6b44, fog), c(0x5b8348, fog)], lit: c(0xb7cf6c, fog), sun, alpha: 1, pines: 0.1 });
      stiltHouse(mid, x, y, s, houseColors(kit));
    }
    cloudSea(garden, light, rng, sun, g, base - 2 + row * 2, base + 9 + row * 2, 2 + row, 12 + row * 5, 0.07);
  }
  for (let i = 0; i < 5; i++) for (const part of [1, 0.7, 0.4]) mid.ellipse(m(40 + i * 70), 146 + (i % 2) * 8, 40 * part, 3 * part).fill({ color: haze, alpha: 0.08 });
  return ridge(134, 30, 0, kit.side);
};

/** Between the terraces a stream turns a wheel of bamboo that lifts the water to the fields. */
export function drawMill(kit: Kit): number {
  const { garden, mid, c, at, rng, sun, m, side: way, day, sky, stones: { dark } } = kit, ground = drawTerraces(garden, kit.celestial, kit.light);
  const from = m(at(220, 210, 230)), flow = (t: number) => ({ x: from + Math.sin(t * 6) * 9 * (0.3 + t) + way * t * t * 26, y: 137 + t * 50, wide: 0.5 + t * t * 15 });
  garden.brook = flow;
  const left: number[] = [], right: number[] = [];
  for (let i = 0; i <= 30; i++) { const { x, y, wide: w } = flow(i / 30); left.push(x - w, y); right.unshift(x + w, y); }
  mid.poly([...left.map((v, i) => (i % 2 ? v : v - 2.2)), ...right.map((v, i) => (i % 2 ? v : v + 2.2))]).fill(c(0x8a7f5e)).poly([...left, ...right]).fill(lerpColor(c(0x4f9fb0), sky(0.6), 0.35));
  for (let i = 0; i < 90; i++) { const t = rng(), { x, y, wide: w } = flow(t); mid.ellipse(x + (rng() * 2 - 1) * w * 0.8, y, 0.6 + t * 3, 0.2 + t * 0.4).fill({ color: kit.white, alpha: 0.24 + day * 0.3 }); }
  for (let i = 0; i < 26; i++) { const t = 0.1 + rng() * 0.88, { x, y, wide: w } = flow(t); boulder(mid, x + (i % 2 ? 1 : -1) * (w + rng() * 2.4), y + 0.8, 0.9 + t * 4 * (0.5 + rng() * 0.6), kit.stones, sun); }
  // The wheel stands at the stream, with a cup at every spoke.
  const t = 0.72, spot = flow(t), r = at(18, 16, 20), x = spot.x + way * (spot.wide + 7), y = spot.y - r + 3, wood = c(0x8a6a44), lit = c(0xd9bd88), deep = c(0x4f3c28);
  mid.ellipse(x, y + r + 1, r * 1.1, 1.8).fill({ color: dark, alpha: 0.35 });
  for (const dx of [-5, 5]) mid.poly([x + dx * 1.5 - 0.9, y + r + 1, x - 0.7, y - 1, x + 0.7, y - 1, x + dx * 1.5 + 0.9, y + r + 1]).fill(deep);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a), b = a + 0.3;
    mid.moveTo(x, y).lineTo(x + cx * r, y + cy * r).stroke({ color: i % 2 ? wood : lit, width: 0.6 }).moveTo(x + cx * r * 0.55, y + cy * r * 0.55).lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r).stroke({ color: wood, width: 0.35 });
    mid.poly([x + cx * r - cy * 2.2, y + cy * r + cx * 2.2, x + cx * r * 1.1 - cy * 2, y + cy * r * 1.1 + cx * 2, x + cx * r * 1.1 + cy * 0.6, y + cy * r * 1.1 - cx * 0.6, x + cx * r + cy * 0.8, y + cy * r - cx * 0.8]).fill(i % 2 ? lit : wood);
  }
  for (const [ring, width, color] of [[1, 1.1, wood], [0.94, 0.5, lit], [0.55, 0.6, wood]] as const) mid.circle(x, y, r * ring).stroke({ color, width });
  mid.circle(x, y, 1.9).fill(deep).circle(x, y, 1).fill(lit);
  // A trough of bamboo carries the water away.
  mid.poly([x - way * 3, y - r - 0.6, x + way * 44, y - r + 3.4, x + way * 44, y - r + 5, x - way * 3, y - r + 1]).fill(wood).poly([x - way * 3, y - r - 0.6, x + way * 44, y - r + 3.4, x + way * 44, y - r + 4, x - way * 3, y - r]).fill({ color: kit.white, alpha: 0.5 });
  for (const dx of [14, 28, 42]) mid.rect(x + way * dx - 0.5, y - r + 2 + dx * 0.08, 1, r + 6).fill(deep);
  for (let i = 0; i < 16; i++) mid.ellipse(x - way * (r * 0.5 - rng() * r), y + r * 0.8 + rng() * 4, 0.5, 0.9).fill({ color: kit.white, alpha: 0.7 });
  return ground;
}

/** The green strips of sand between the rocks of the bay, as one sees them from above. */
function shoal({ mid, c, white }: Kit, x: number, y: number, half: number, fog: number) {
  mid.ellipse(x, y + half * 0.03, half * 1.5, half * 0.26).fill({ color: c(0x7fe0cf, fog), alpha: 0.34 }).ellipse(x, y, half * 1.24, half * 0.18).fill({ color: white, alpha: 0.3 * (1 - fog) });
}

/** From the top of an island the whole bay lies below. */
export const peak: Scene = (kit) => {
  const { garden, light, mid, c, at, rng, sun, m, night, white, shape: { bank } } = kit, top = 121, colors = rockColors(garden, light);
  openWater(kit, top, 200, 0x8fd0c6, 0x1f857f, 0.6);
  // Hundreds of rocks, the farthest no more than shadows.
  for (let row = 0; row < 15; row++) {
    const t = row / 14, y = top + 1 + t ** 1.35 * 47, size = 4 + t ** 1.2 * 19, fog = 0.72 * (1 - t) ** 0.9;
    for (let x = -210 + rng() * 40; x < W + 210; x += size * (1.5 + rng() * 2.6) + 5) {
      const px = x + (rng() - 0.5) * 8, free = Math.abs(px - HERO_X) < 20 + t * 46;
      if (free && t > 0.35 && rng() < 0.85) continue;
      const w = size * (0.7 + rng() * 0.8), h = size * (0.55 + rng() * 0.65);
      shoal(kit, px, y, w * 0.5, fog);
      karst(mid, rng, px, y, w, h, colors(fog), sun, 0.14);
    }
  }
  for (let i = 0; i < 12; i++) { const y = 138 + rng() * 32, s = (y - 116) / 46, x = HERO_X + (rng() * 2 - 1) * (30 + s * 60); mid.poly([x - 2.6 * s, y, x + 3 * s, y, x + 2 * s, y + 1 * s, x - 2 * s, y + 1 * s]).fill(c(0x6a452f)).rect(x - 1.4 * s, y - 1.2 * s, 2.8 * s, 1.2 * s).fill(white).moveTo(x - 3 * s, y + 0.8 * s).lineTo(x - 11 * s, y + 1.5 * s).stroke({ color: white, width: 0.5 * s, alpha: 0.5 }); if (night > 0) softGlow(mid, x, y, 5 * s, 0xfde68a, night * 0.5); }
  kit.onBanks(() => {
    for (const [plain, dy, r] of [[132, 3, 8], [120, 2, 11], [102, 1, 14], [80, 3, 12], [54, 2, 16], [20, 5, 20], [220, 3, 9], [234, 2, 12], [252, 1, 14], [276, 3, 11], [304, 2, 17], [340, 5, 21], [-30, 8, 24], [392, 8, 24]] as const) boulder(mid, m(plain + at(0, -4, 4)), bank(m(plain)) + dy, r * at(0.9, 0.7, 1.05), kit.stones, sun);
    treeline(mid, rng, { from: -180, to: 96, step: 12, size: 15, yAt: (x) => bank(x) + 4, colors: [c(0x35683f), c(0x4f8045)], lit: c(0xa9c862), sun, alpha: 1, pines: 0 });
    treeline(mid, rng, { from: 258, to: W + 180, step: 12, size: 15, yAt: (x) => bank(x) + 4, colors: [c(0x35683f), c(0x4f8045)], lit: c(0xa9c862), sun, alpha: 1, pines: 0 });
  });
  return () => top - 3;
};

/** Houses, a school and gardens of fish that float in a ring of rocks. */
export const floating: Scene = (kit) => {
  const { garden, light, far, mid, c, at, pick, rng, sun, m, night, white } = kit, top = 143, colors = rockColors(garden, light);
  for (const [fog, step, w, h] of [[0.64, 22, 26, 42], [0.42, 30, 32, 62]] as const) { for (let x = -200 + rng() * step; x < W + 200; x += step * (0.6 + rng() * 0.6)) karst(far, rng, x, top + 1, w * (0.7 + rng() * 0.6), h * (0.6 + rng() * 0.6) * (0.5 + 0.5 * beside(x, 0, 80)), colors(fog), sun, 0); hazeUnder(far, () => top, kit.haze, 0.06, -18, 3, top + 2); }
  openWater(kit, top, 200, 0x86c7bd, 0x237f78, 0.5);
  for (const [plain, w, h, fog, dy] of [[110, 34, 52, 0.24, 1], [66, 50, 80, 0.16, 3], [14, 62, 96, 0.1, 5], [252, 40, 62, 0.22, 1], [300, 56, 88, 0.14, 4], [356, 60, 92, 0.1, 6]] as const) karst(mid, rng, m(plain + at(0, -8, 8)), top + dy, w * at(1, 0.85, 1.15), h * at(1, 0.8, 1.15), colors(fog), sun, 0.2);
  const paints = [0x3f8f9c, 0xd9a441, 0x6fa04f, 0xc4573f, 0x4f78b0, 0xe0d2ae] as const, roofs = [0x8a4a38, 0x5f6f78, 0x3f7f8c] as const, start = pick(6), deck = c(0x8a6a48), dark = c(0x1f4f4c);
  const raft = (x: number, y: number, s: number, i: number) => {
    mid.ellipse(x, y + 1.8 * s, 12 * s, 1.1 * s).fill({ color: dark, alpha: 0.5 });
    for (const dx of [-7, -2.4, 2.4, 7]) mid.ellipse(x + dx * s, y + 1.2 * s, 1.9 * s, 0.9 * s).fill(c(0x3f6fa8));
    mid.rect(x - 11 * s, y - 0.5 * s, 22 * s, 1.5 * s).fill(deck).rect(x - 11 * s, y - 0.5 * s, 22 * s, 0.4 * s).fill(c(0xd9bd88)).rect(x - 7 * s, y - 7 * s, 14 * s, 6.6 * s).fill(c(paints[(start + i) % 6]));
    for (let k = 0; k < 9; k++) mid.rect(x + (-7 + k * 1.6) * s, y - 7 * s, 0.25 * s, 6.6 * s).fill({ color: dark, alpha: 0.2 });
    mid.rect(x - 1.4 * s, y - 5.4 * s, 2.8 * s, 5 * s).fill(c(0x5a3f2c)).rect(x - 5.6 * s, y - 5.4 * s, 2.8 * s, 2.4 * s).rect(x + 2.9 * s, y - 5.4 * s, 2.8 * s, 2.4 * s).fill(lerpColor(c(0x4a5f68), 0xffdc8a, 0.25 + night * 0.75));
    mid.poly([x - 9 * s, y - 6.6 * s, x - 6.4 * s, y - 10.6 * s, x + 6.4 * s, y - 10.6 * s, x + 9 * s, y - 6.6 * s]).fill(c(roofs[i % 3])); for (let k = 1; k < 8; k++) mid.moveTo(x + (-9 + k * 2.25) * s, y - 6.6 * s).lineTo(x + (-6.4 + k * 1.6) * s, y - 10.6 * s).stroke({ color: dark, width: 0.2 * s, alpha: 0.4 });
    for (let k = 0; k < 4; k++) mid.ellipse(x + (rng() - 0.5) * 12 * s, y + (3 + k * 1.5) * s, 4 * s, 0.35 * s).fill({ color: c(paints[(start + i) % 6]), alpha: 0.24 });
    if (night > 0) softGlow(mid, x, y - 4 * s, 13 * s, 0xfde68a, night * 0.34);
  };
  const cages = (x: number, y: number, s: number) => { for (let i = 0; i <= 3; i++) mid.moveTo(x + (i * 6 - 9) * s, y).lineTo(x + (i * 7 - 10.5) * s, y + 5 * s).stroke({ color: deck, width: 0.8 * s }); for (let i = 0; i <= 2; i++) mid.rect(x - (9 + i * 0.75) * s, y + i * 2.5 * s - 0.35 * s, (18 + i * 1.5) * s, 0.8 * s).fill(deck); };
  for (const [i, [plain, y, s]] of ([[150, 147.5, 0.52], [168, 148, 0.55], [190, 147.6, 0.5], [207, 148.6, 0.56], [134, 151, 0.7], [222, 153, 0.8], [112, 157, 0.95], [246, 160, 1.05]] as const).entries()) raft(m(plain + at(0, -3, 3)), y, s, i);
  cages(m(196), 154, 0.8);
  cages(m(146), 160, 1);
  const hull = c(0x5d3f2c), rib = c(0x4a2b20);
  junk(mid, m(at(206, 196, 214)), 167, 0.62, kit.side, { hull, sail: c(0xb5532f), sailLit: c(0xe39156), rib, shade: dark }, night);
  for (const [plain, y, s] of [[172, 161, 0.8], [128, 168, 1.1]] as const) {
    // Someone rows home under a straw hat.
    const x = m(plain + at(0, -8, 8));
    mid.ellipse(x, y + 1 * s, 8 * s, 0.7 * s).fill({ color: dark, alpha: 0.5 }).moveTo(x - 7 * s, y - 0.8 * s).quadraticCurveTo(x, y + 2.4 * s, x + 7 * s, y - 0.8 * s).quadraticCurveTo(x, y + 0.6 * s, x - 7 * s, y - 0.8 * s).fill(hull).rect(x - 0.9 * s, y - 3.4 * s, 1.9 * s, 3.4 * s).fill(c(0x3d4f86)).poly([x - 2 * s, y - 3.2 * s, x, y - 5 * s, x + 2 * s, y - 3.2 * s]).fill(c(0xf1deb0)).moveTo(x - 1 * s, y - 2 * s).lineTo(x + 5 * s, y + 1.2 * s).stroke({ color: deck, width: 0.4 * s });
  }
  surf(mid, rng, -200, W + 200, top + 1, white, 0.14);
  return () => top - 26;
};

/** From the mouth of a cave: dark rock all around, and the bay in the light. */
export const cave: Scene = (kit) => {
  const { garden, light, far, mid, c, at, rng, m, sun, night, shape: { bank } } = kit, top = 143, colors = rockColors(garden, light);
  for (let x = -60 + rng() * 20; x < W + 60; x += 20 * (0.6 + rng() * 0.7)) karst(far, rng, x, top + 1, 24 * (0.7 + rng() * 0.7), 46 * (0.5 + rng() * 0.7) * (0.55 + 0.45 * beside(x, 0, 70)), colors(0.56), sun, 0);
  hazeUnder(far, () => top, kit.haze, 0.07, -16, 3, top + 2);
  openWater(kit, top, 200, 0x8fd6c8, 0x26938a, 0.6);
  for (const [plain, w, h, fog] of [[122, 30, 50, 0.24], [232, 34, 58, 0.2], [204, 13, 20, 0.26]] as const) karst(mid, rng, m(plain + at(0, -6, 6)), top + 2, w, h * at(1, 0.8, 1.15), colors(fog), sun, 0.2);
  junk(mid, m(at(158, 148, 166)), top + 12, 0.8, kit.side, { hull: c(0x5d3f2c), sail: c(0xb5532f), sailLit: c(0xe39156), rib: c(0x4a2b20), shade: c(0x2a5a55) }, night);
  // The rock has an opening in the shape of a leaning arch. Layer on layer it turns from warm light to darkness.
  const lean = at(8, -12, 12) * kit.side, k = at(1, 0, 6), rock = [0xb59a78, 0x8f775f, 0x6b594c, 0x4b403b, 0x332e2f].map((color) => c(color, 0, 0.9));
  const opening = (grow: number, rough: number) => Array.from({ length: 61 }, (_, i) => {
    const a = Math.PI * (1 - i / 60), bump = 1 + (0.05 * Math.sin(a * 7 + k) + 0.035 * Math.sin(a * 13 + k * 2) + 0.02 * Math.sin(a * 29)) * rough;
    return [HERO_X + lean * Math.sin(a) + Math.cos(a) * (114 + grow) * bump, 186 - Math.sin(a) ** 0.72 * (176 + grow * 1.25) * bump];
  });
  for (const [i, grow] of [0, 7, 17, 31, 50].entries()) {
    const edge = opening(grow, 1 + i * 0.12), right = edge.slice(30), left = edge.slice(0, 31);
    mid.poly([-420, 260, left[0][0], 260, ...left.flat(), left[30][0], -620, -420, -620]).fill(rock[i]).poly([W + 420, 260, right[30][0], 260, ...[...right].reverse().flat(), right[0][0], -620, W + 420, -620]).fill(rock[i]);
  }
  // Ribs and stains of water on the walls, and stones that hang from the roof.
  for (let i = 0; i < 90; i++) {
    const at01 = rng(), e = opening(4 + rng() * 60, 1)[Math.floor(at01 * 60)], long = 10 + rng() * 26, w = 1 + rng() * 3, dx = (e[0] - HERO_X) * 0.06;
    mid.poly([e[0] - w, e[1], e[0] + w, e[1] - 1, e[0] + dx + w * 0.3, e[1] + long]).fill({ color: rock[i % 3 ? 4 : 0], alpha: i % 3 ? 0.26 : 0.2 });
  }
  for (let i = 0; i < 46; i++) {
    const u = 0.13 + rng() * 0.74, [x, y] = opening(rng() * 26, 1)[Math.round(u * 60)], long = (5 + rng() ** 2 * 25) * Math.sin(u * Math.PI), w = 1.4 + long * 0.13;
    mid.poly([x - w, y - 6, x - w * 0.55, y + long * 0.35, x - w * 0.12, y + long, x + w * 0.16, y + long, x + w * 0.5, y + long * 0.3, x + w, y - 6]).fill(rock[1 + (i % 3)]).poly([x + sun * w * 0.15, y - 3, x + sun * w * 0.1, y + long * 0.8, x + sun * w * 0.5, y + long * 0.2, x + sun * w * 0.9, y - 3]).fill({ color: rock[0], alpha: 0.6 });
  }
  kit.onBanks(() => {
    for (const [plain, dy, r] of [[118, 3, 7], [104, 2, 11], [84, 3, 14], [60, 4, 18], [238, 3, 7], [252, 2, 11], [272, 3, 15], [298, 4, 19]] as const) boulder(mid, m(plain + at(0, -4, 4)), bank(m(plain)) + dy, r * at(0.9, 0.75, 1.05), kit.stones, sun);
  });
  return () => top - 20;
};
