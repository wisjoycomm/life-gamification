/** Crete: old olives over the sea, a gorge between high rocks, a turquoise cove and a white village. */
import { boulder, hazeUnder, range, treeline } from "./garden-land";
import { beside, islet, openWater, seaCliffs, shrubs, surf, type Kit, type Scene } from "./garden-view-kit";
import { leafClump } from "./garden-land";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

/** An old olive: a knotted trunk in two halves under round silver clumps. */
function oldOlive({ mid, c, sun }: Kit, x: number, y: number, s: number, fog = 0) {
  const bark = c(0x6f6253, fog), pale = c(0xb9aa92, fog), leaf = c(0x6f8560, fog), deep = c(0x4a6148, fog), shine = c(0xc9d4b4, fog);
  mid.ellipse(x - sun * s * 0.1, y + 0.3, s * 0.6, s * 0.06).fill({ color: deep, alpha: 0.35 });
  for (const [foot, top, w] of [[-0.06, -0.24, 0.085], [0.07, 0.2, 0.075]] as const) mid.moveTo(x + (foot - w) * s, y).quadraticCurveTo(x + (foot + w * 0.4) * s, y - s * 0.22, x + (top - w * 0.5) * s, y - s * 0.56).lineTo(x + (top + w * 0.5) * s, y - s * 0.56).quadraticCurveTo(x + (foot + w * 1.9) * s, y - s * 0.24, x + (foot + w) * s, y).closePath().fill(bark);
  mid.moveTo(x + sun * 0.09 * s, y - s * 0.02).quadraticCurveTo(x + sun * 0.06 * s, y - s * 0.22, x + sun * 0.2 * s, y - s * 0.5).stroke({ color: pale, width: s * 0.025, alpha: 0.7 });
  const balls = [[-0.3, 0.6, 0.25], [0.3, 0.62, 0.25], [0, 0.56, 0.24], [-0.14, 0.8, 0.24], [0.16, 0.82, 0.22], [-0.46, 0.5, 0.16], [0.46, 0.52, 0.16]] as const;
  for (const [i, [bx, by, r]] of balls.entries()) leafClump(mid, x + bx * s, y - by * s + r * s * 0.16, r * s, i + x, 0.86);
  mid.fill(deep);
  for (const [i, [bx, by, r]] of balls.entries()) leafClump(mid, x + (bx + sun * 0.02) * s, y - (by + 0.04) * s, r * s * 0.86, i + x + 3, 0.82);
  mid.fill(leaf);
  for (const [i, [bx, by, r]] of balls.entries()) leafClump(mid, x + (bx + sun * r * 0.24) * s, y - (by + r * 0.34) * s, r * s * 0.52, i + x + 7, 0.7);
  mid.fill({ color: shine, alpha: 0.55 });
}
/** A dark cypress, as thin as a candle. */
function cypress({ mid, c, sun }: Kit, x: number, y: number, h: number, fog = 0) {
  mid.rect(x - h * 0.015, y - h * 0.08, h * 0.03, h * 0.08).fill(c(0x5a4636, fog)).moveTo(x, y - h).bezierCurveTo(x + h * 0.1, y - h * 0.62, x + h * 0.12, y - h * 0.2, x + h * 0.04, y - h * 0.05).lineTo(x - h * 0.04, y - h * 0.05).bezierCurveTo(x - h * 0.12, y - h * 0.2, x - h * 0.1, y - h * 0.62, x, y - h).closePath().fill(c(0x2c4a38, fog))
    .moveTo(x, y - h * 0.97).bezierCurveTo(x + sun * h * 0.085, y - h * 0.62, x + sun * h * 0.1, y - h * 0.25, x + sun * h * 0.03, y - h * 0.08).quadraticCurveTo(x + sun * h * 0.03, y - h * 0.5, x, y - h * 0.97).closePath().fill({ color: c(0x7d9a62, fog), alpha: 0.6 });
}
const farIslands = (kit: Kit, top: number) => {
  const { mid, c, m, at } = kit, move = at(0, -16, 16);
  for (const [plain, half, high, fog] of [[108, 46, 9, 0.6], [232, 34, 6, 0.64], [176, 20, 3, 0.68]] as const) { const x = m(plain + move); mid.moveTo(x - half, top + 0.6).bezierCurveTo(x - half * 0.6, top - high * 0.5, x - half * 0.3, top - high, x - half * 0.05, top - high).bezierCurveTo(x + half * 0.3, top - high * 0.9, x + half * 0.4, top - high * 0.35, x + half, top + 0.6).closePath().fill(c(0x8b8f92, fog)); }
};
/** Lavender, thyme and sage. */
const herbs = (kit: Kit) => { const { bank } = kit.shape; shrubs(kit, 90, -150, W + 150, (x) => bank(x) + 1, 12, 2, kit.c(0x7d8a5a), kit.c(0xc9cf9a)); shrubs(kit, 46, -150, W + 150, (x) => bank(x) + 2, 12, 1.6, kit.c(0x8a6fa8), kit.c(0xd3bfe6)); };

/** Terraces with dry walls step down to the sea. */
export const olives: Scene = (kit) => {
  const { mid, c, at, rng, sun, m, white, shape: { bank } } = kit, top = 136, k = at(0.7, 0, 6);
  openWater(kit, top, 200, 0x7fc3d6, 0x2379a8, 0.6);
  farIslands(kit, top);
  const step = (row: number): Line => (x) => 149 + row * 7 - (6 + row) * beside(x, 20, 130) + 1.4 * Math.sin(x * 0.03 + k + row);
  for (let row = 0; row < 3; row++) {
    const line = step(row), fog = 0.24 - row * 0.1, wall = c(0xb9ab90, fog), gap = c(0x6f6654, fog);
    range(mid, line, c([0xa9a765, 0xb3a862, 0xa8a35a][row], fog), 1, 0, 240);
    for (let x = -190; x < W + 190; x += 2.2 + row * 0.5) for (let i = 0; i < 2; i++) mid.ellipse(x + i * 1.1, line(x) + 1 + i * (1.2 + row * 0.2), 1.2 + row * 0.25, 0.7 + row * 0.12).fill(rng() < 0.25 ? gap : lerpColor(wall, white, rng() * 0.25));
    for (let x = -180 + rng() * 20; x < W + 180; x += (19 + row * 8) * (0.8 + rng() * 0.5)) if (Math.abs(x - HERO_X) > 26 + row * 12) oldOlive(kit, x, line(x) + 0.8, 14 + row * 6.5 + rng() * 3, fog);
  }
  kit.onBanks(() => {
    herbs(kit);
    const x = m(at(272, 262, 280));
    oldOlive(kit, x, bank(x) + 5, at(50, 44, 56));
    // A big clay jar, as in the old palaces.
    const jx = m(at(92, 82, 104)), jy = bank(jx) + 5, clay = c(0xb9714a), lit = c(0xf0bb8c), deep = c(0x7d4530);
    mid.ellipse(jx, jy + 0.4, 7, 1.3).fill({ color: deep, alpha: 0.4 }).moveTo(jx - 3.4, jy).bezierCurveTo(jx - 8.6, jy - 8, jx - 7.6, jy - 15, jx - 3.8, jy - 17.6).lineTo(jx + 3.8, jy - 17.6).bezierCurveTo(jx + 7.6, jy - 15, jx + 8.6, jy - 8, jx + 3.4, jy).closePath().fill(clay).ellipse(jx, jy - 17.8, 4.8, 1.3).fill(deep).ellipse(jx, jy - 18.2, 4.8, 1.1).stroke({ color: lit, width: 0.6 }).ellipse(jx + sun * 3.4, jy - 10.6, 1.4, 4.4).fill({ color: lit, alpha: 0.6 });
    for (const dy of [5, 9.4, 13.6]) mid.moveTo(jx - 6.6, jy - dy).quadraticCurveTo(jx, jy - dy + 1.8, jx + 6.6, jy - dy).stroke({ color: deep, width: 0.6, alpha: 0.7 });
    for (const [plain, r] of [[122, 3.4], [232, 4], [224, 2.4]] as const) boulder(mid, m(plain), bank(m(plain)) + 2, r, kit.stones, sun, false);
  });
  return (x) => top - 3 + 0 * x;
};

/** Between walls of limestone that almost meet. */
export const gorge: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, sky, white, day, shape: { bank } } = kit, k = at(1, 0, 6);
  range(far, (x) => 118 - 22 * beside(x, 0, 70) + 3 * Math.sin(x * 0.07 + k), c(0xa59f93, 0.55), 1, 0, 190);
  // Wall before wall, each nearer one wider open and darker.
  for (const [row, [gap, high, fog]] of [[16, 62, 0.42], [34, 92, 0.24], [62, 132, 0.08]].entries()) for (const side of [-1, 1]) {
    const edge = HERO_X + side * (gap + at(0, -5, 5)), rock = c(0xa3967f, fog), lit = c(0xf0dfbb, fog), dark = c(0x5b5750, fog), foot = 158 + row * 3;
    const wall: Line = (x) => { const away = (x - edge) * side; return foot - high * (1 - Math.exp(-Math.max(0, away) / (gap * 0.34 + 5))) * (1 + 0.1 * Math.sin(x * 0.045 + k + row)) - 3 * Math.sin(x * 0.19 + row * 2) * Math.min(1, Math.max(0, away) / 20); };
    const far2 = HERO_X + side * 400, points: number[] = [];
    for (let x = edge; (far2 - x) * side > 0; x += side * 3) points.push(x, wall(x));
    mid.poly([...points, far2, foot, edge - side * 3, foot + 2]).fill(rock);
    for (let x = edge + side * 3; (far2 - x) * side > 0; x += side * (5 + rng() * 7)) { const w = 2 + rng() * 5, y = wall(x), deep = (foot - y) * (0.5 + rng() * 0.5); mid.poly([x, y + 1, x + w, wall(x + w) + 1, x + w * 0.7, y + deep, x - 1, y + deep * 0.9]).fill({ color: rng() < (side * sun < 0 ? 0.62 : 0.3) ? lit : dark, alpha: 0.28 }); }
    for (let i = 0; i < 9; i++) { const t = 0.12 + i * 0.1; for (let x = edge + side * (4 + rng() * 10); (x - edge) * side < 260; x += side * (18 + rng() * 26)) { const y = wall(x) + (foot - wall(x)) * t, w = 8 + rng() * 16; mid.poly([x, y, x + side * w, y + 0.6, x + side * w * 0.8, y + 1.5, x + side * 1, y + 1]).fill({ color: dark, alpha: 0.34 }); } }
    for (let i = 0; i < 26; i++) { const x = edge + side * (6 + rng() * 210), y = wall(x) + (foot - wall(x)) * rng() * 0.8, r = (1 + rng() * 1.8) * (0.7 + row * 0.3); leafClump(mid, x, y, r, i, 0.7).fill(c(0x6c8049, fog)); leafClump(mid, x + sun * r * 0.2, y - r * 0.24, r * 0.6, i + 2, 0.6).fill({ color: c(0xb7c274, fog), alpha: 0.7 }); }
    for (let i = 0; i < 4; i++) cypress(kit, edge + side * (4 + i * (10 + row * 6) + rng() * 8), foot + 1, 15 + row * 7 + rng() * 6, fog);
  }
  range(mid, (x) => 160 - 3 * beside(x, 12, 70), c(0xcabd9c, 0.06), 1, 0, 240);
  // A thin stream finds its way between white pebbles.
  const shine = lerpColor(sky(0.5), white, 0.3 * day);
  for (let i = 0; i < 26; i++) { const t = i / 25; mid.ellipse(HERO_X + Math.sin(t * 6 + k) * 12, 159 + t * 22, 2 + t * 10, 0.7 + t * 0.9).fill({ color: lerpColor(shine, c(0x4f9aa0), 0.4), alpha: 0.9 }); }
  for (let i = 0; i < 260; i++) { const t = rng(), x = HERO_X + (rng() - 0.5) * (60 + t * 190); mid.ellipse(x, 160 + t * 20, 0.5 + t * 1.6, 0.35 + t * 0.9).fill({ color: lerpColor(c(0xe9e0cb), c(0x8d8574), rng()), alpha: 0.85 }); }
  kit.onBanks(() => {
    herbs(kit);
    for (const [plain, r] of [[108, 9], [122, 5], [94, 6], [250, 10], [234, 5.4], [268, 7]] as const) boulder(mid, m(plain + at(0, -5, 5)), bank(m(plain)) + 3, r, { ...kit.stones, stone: c(0xb9ae98) }, sun, false);
    cypress(kit, m(286), bank(m(286)) + 4, 58); cypress(kit, m(297), bank(m(297)) + 5, 44);
  });
  return (x) => 117 - 22 * beside(x, 0, 70);
};

/** Water like glass over white sand. */
export const cove: Scene = (kit) => {
  const { mid, c, at, rng, sun, m, side: way, white, shape: { bank } } = kit, top = 140, stone = [0xb5a388, 0xf3e2bf, 0x6f6455, 0x8f9a5e] as const;
  openWater(kit, top, 200, 0x62c9d8, 0x1fa3b0, 0.5);
  farIslands(kit, top);
  seaCliffs(kit, top, [[m(226), at(20, 15, 25), 0.4, 1.5], [m(246), at(36, 28, 44), 0.22, 4], [m(270), at(62, 50, 74), 0.04, 9]], way, stone);
  seaCliffs(kit, top, [[m(118), at(24, 18, 30), 0.3, 3], [m(88), at(48, 38, 58), 0.06, 9]], -way, stone);
  // Pale sand shines through where the water is thin.
  for (let i = 0; i < 9; i++) mid.ellipse(HERO_X + Math.sin(i * 2) * 20, 162 + i * 2, 90 + i * 16, 3.4).fill({ color: c(0xa9efe2), alpha: 0.1 + i * 0.03 });
  for (let i = 0; i < 90; i++) mid.ellipse(-60 + rng() * (W + 120), 158 + rng() * 18, 3 + rng() * 8, 0.4).fill({ color: white, alpha: 0.24 });
  const bx = m(at(138, 128, 146)), by = top + 13;
  mid.ellipse(bx + 1, by + 4.4, 11, 1.3).fill({ color: c(0x126a78), alpha: 0.4 }).moveTo(bx - 11, by - 3).quadraticCurveTo(bx - 7, by + 2.4, bx, by + 2.4).quadraticCurveTo(bx + 8, by + 2.4, bx + 11, by - 3.6).quadraticCurveTo(bx, by + 0.6, bx - 11, by - 3).closePath().fill(c(0xf7f4ea)).moveTo(bx - 11, by - 3).quadraticCurveTo(bx, by + 0.6, bx + 11, by - 3.6).stroke({ color: c(0x2c7fb8), width: 1.1 }).rect(bx - 1, by - 9, 0.7, 9).fill(c(0x7a5a40)).rect(bx + 1, by - 4.6, 5, 4).fill(c(0x2c7fb8));
  kit.onBanks(() => {
    surf(mid, rng, HERO_X - 40, HERO_X + 40, 174, white, 0.5);
    for (let x = -60; x < W + 60; x += 3) mid.ellipse(x, bank(x) + 1, 4, 1.3).fill({ color: c(0xf3e4c2), alpha: 0.5 });
    herbs(kit);
    for (const [plain, r] of [[112, 7], [124, 4], [98, 5], [236, 6], [249, 9], [262, 5]] as const) boulder(mid, m(plain + at(0, -5, 5)), bank(m(plain)) + 2, r, { ...kit.stones, stone: c(0xcbbb9c), lit: c(0xfff0d0) }, sun, false);
    oldOlive(kit, m(at(282, 274, 290)), bank(m(282)) + 4, 40);
  });
  return (x) => top - 3 + 0 * x;
};

/** White houses like sugar cubes on a hill over the sea, and a mill with sails of cloth. */
export const whiteTown: Scene = (kit) => {
  const { mid, c, at, rng, sun, m, side: way, night, stones: { dark }, shape: { bank } } = kit, top = 138, k = at(1, 0, 6);
  openWater(kit, top, 200, 0x74c3de, 0x1e6fae, 0.6);
  farIslands(kit, top);
  const hill: Line = (x) => { const d = (x - m(282)) * way; return 158 - 46 * Math.exp(-((d / 74) ** 2)) - 1.5 * Math.sin(x * 0.06 + k); };
  range(mid, (x) => Math.min(178, hill(x) + 3 * Math.sin(x * 0.11)), c(0xb0a07c, 0.06), 1, 0, 240);
  for (let i = 0; i < 150; i++) { const x = -60 + rng() * (W + 120), y = hill(x) + 3 + rng() * (176 - hill(x)), r = 1 + ((y - 110) / 66) * 2.2 * rng(); if (y > 140) leafClump(mid, x, y, r + 0.6, i, 0.7); }
  mid.fill({ color: c(0x8b9a5e), alpha: 0.8 });
  for (const plain of [150, 168, 190, 205, 222]) oldOlive(kit, m(plain), hill(m(plain)) + 6 + rng() * 6, 9 + rng() * 4, 0.06);
  const blue = c(0x2f78b8), paint = c(0xfdfbf4), shade = c(0xa9bdd4), lamp = lerpColor(c(0x35618a), 0xffd68a, 0.1 + night * 0.9);
  const cubes = Array.from({ length: 64 }, () => { const x = m(282) + (rng() + rng() - 1) * 92, y = hill(x) + 1 + rng() * Math.max(4, 158 - hill(x)); return { x, y, w: 3.6 + rng() * 3.4, h: 4 + rng() * 3.6, kind: rng() }; }).sort((a, b) => a.y - b.y);
  for (const { x, y, w, h, kind } of cubes) {
    const grow = 0.72 + (y - 112) / 90;
    mid.rect(x - w * grow, y - h * grow, w * 2 * grow, h * grow).fill(paint).rect(sun < 0 ? x + w * 0.35 * grow : x - w * grow, y - h * grow, w * 0.65 * grow, h * grow).fill({ color: shade, alpha: 0.6 }).rect(x - w * 1.05 * grow, y - h * 1.08 * grow, w * 2.1 * grow, h * 0.13 * grow).fill(paint);
    for (const dx of [-0.5, 0.12]) mid.rect(x + dx * w * grow, y - h * 0.66 * grow, w * 0.3 * grow, h * 0.34 * grow).fill(kind < 0.6 ? blue : lamp);
    if (kind > 0.93) mid.circle(x, y - h * 1.08 * grow, w * 0.72 * grow).fill(blue).circle(x + sun * w * 0.24 * grow, y - h * 1.3 * grow, w * 0.26 * grow).fill({ color: c(0xbfe0f6), alpha: 0.6 }).rect(x - 0.2, y - h * 1.08 * grow - w * 1.1 * grow, 0.4, w * 0.5 * grow).fill(paint);
    if (kind < 0.16) { leafClump(mid, x + w * grow, y - 1.4, 2.2 * grow, x, 0.9).fill(c(0xd0457f)); leafClump(mid, x + w * grow, y - 2, 1.2 * grow, x, 0.9).fill({ color: c(0xf59ac0), alpha: 0.7 }); }
  }
  if (night > 0) softGlow(mid, m(282), 140, 70, 0xfdd88a, night * 0.22);
  for (const dx of [-70, -52, 62, 78]) { const x = m(282) + dx * way; cypress(kit, x, Math.min(168, hill(x) + 6), 20 + rng() * 8, 0.04); }
  kit.onBanks(() => {
    herbs(kit);
    const x = m(at(88, 78, 98)), y = bank(x) + 4, s = at(1.15, 1, 1.3), wood = c(0x6f5540);
    mid.ellipse(x, y + 0.6, 10 * s, 1.5).fill({ color: dark, alpha: 0.3 }).poly([x - 7.4 * s, y, x - 6 * s, y - 24 * s, x + 6 * s, y - 24 * s, x + 7.4 * s, y]).fill(paint).poly([x - sun * 7.4 * s, y, x - sun * 6 * s, y - 24 * s, x - sun * 1.4 * s, y - 24 * s, x - sun * 1.8 * s, y]).fill({ color: shade, alpha: 0.6 });
    mid.poly([x - 7.4 * s, y - 23.4 * s, x, y - 34 * s, x + 7.4 * s, y - 23.4 * s]).fill(c(0xb08a58)).poly([x, y - 34 * s, x + sun * 7.4 * s, y - 23.4 * s, x + sun * 2 * s, y - 23.4 * s]).fill({ color: c(0xf0d49a), alpha: 0.4 });
    mid.rect(x - 1.6 * s, y - 5.4 * s, 3.2 * s, 5.4 * s).fill(blue).rect(x - 1 * s, y - 14 * s, 2 * s, 2.6 * s).fill(lamp);
    const hx = x + way * 1 * s, hy = y - 25 * s, long = 14 * s;
    for (let i = 0; i < 8; i++) {
      const a = 0.2 + (i * Math.PI) / 4, n = a + 0.52, tip = [hx + Math.cos(a) * long, hy + Math.sin(a) * long];
      mid.moveTo(hx, hy).lineTo(tip[0], tip[1]).stroke({ color: wood, width: 0.5 * s });
      mid.poly([hx + Math.cos(a) * 2 * s, hy + Math.sin(a) * 2 * s, ...tip, hx + Math.cos(n) * long * 0.62, hy + Math.sin(n) * long * 0.62]).fill({ color: c(i % 2 ? 0xffffff : 0xf1e7d3), alpha: 0.95 });
    }
    mid.circle(hx, hy, 1.2 * s).fill(wood);
    for (const [plain, r] of [[120, 4], [130, 2.6], [232, 4]] as const) boulder(mid, m(plain), bank(m(plain)) + 2, r, kit.stones, sun, false);
  });
  return (x) => top - 3 + 0 * x;
};
