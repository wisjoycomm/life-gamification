/** The golden plain at the foot of Kilimanjaro, with its flat trees and its animals. */
import { boulder, hazeUnder, leafClump, range, reeds, snowCaps } from "./garden-land";
import { massif, mirrored, openWater, shrubs, soft, type Kit, type Scene } from "./garden-view-kit";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

/** An umbrella thorn far away: `s` is its height. */
function thorn({ mid, c, sun }: Kit, x: number, y: number, s: number, fog = 0, lean = 0.1) {
  const wood = c(0x5b4534, fog), deep = c(0x3f5a30, fog), leaf = c(0x66833c, fog), shine = c(0xc6d17c, fog);
  mid.ellipse(x - sun * s * 0.1, y + 0.2, s * 0.62, s * 0.05).fill({ color: deep, alpha: 0.28 });
  mid.poly([x - s * 0.035, y, x - s * 0.018 + lean * s * 0.3, y - s * 0.5, x + s * 0.018 + lean * s * 0.3, y - s * 0.5, x + s * 0.035, y]).fill(wood);
  for (const [dx, dy] of [[-0.42, 0.78], [-0.16, 0.86], [0.14, 0.88], [0.44, 0.8]] as const) mid.moveTo(x + lean * s * 0.24, y - s * 0.42).quadraticCurveTo(x + (dx * 0.3 + lean) * s, y - s * 0.62, x + (dx + lean) * s, y - s * dy).stroke({ color: wood, width: Math.max(0.4, s * 0.022), cap: "round" });
  const pads = [[-0.4, 0.82, 0.3], [0.42, 0.84, 0.3], [0, 0.9, 0.36], [-0.2, 0.96, 0.24], [0.22, 0.97, 0.22]] as const;
  for (const [i, [dx, dy, r]] of pads.entries()) leafClump(mid, x + (dx + lean) * s, y - (dy - 0.03) * s, r * s, i + x, 0.3);
  mid.fill(deep);
  for (const [i, [dx, dy, r]] of pads.entries()) leafClump(mid, x + (dx + lean) * s, y - (dy + 0.015) * s, r * s * 0.94, i + x + 2, 0.25);
  mid.fill(leaf);
  for (const [i, [dx, dy, r]] of pads.entries()) leafClump(mid, x + (dx + lean + sun * r * 0.2) * s, y - (dy + 0.05) * s, r * s * 0.6, i + x + 5, 0.2);
  mid.fill({ color: shine, alpha: 0.5 });
}

/** An elephant that walks to the `way` side. `s` is its height. */
function elephant({ mid, c, sun, stones: { dark } }: Kit, x: number, y: number, s: number, way: number, fog = 0) {
  const skin = c(0x847a72, fog), deep = c(0x5b534e, fog), lit = c(0xc9bcab, fog), X = (v: number) => x + v * way * s, Y = (v: number) => y - v * s;
  mid.ellipse(x, y + 0.2, s * 0.72, s * 0.07).fill({ color: dark, alpha: 0.3 });
  for (const [dx, tone] of [[-0.3, deep], [0.22, deep], [-0.44, skin], [0.34, skin]] as const) mid.poly([X(dx - 0.09), Y(0.46), X(dx - 0.075), Y(0), X(dx + 0.085), Y(0), X(dx + 0.1), Y(0.46)]).fill(tone);
  mid.moveTo(X(-0.56), Y(0.42)).bezierCurveTo(X(-0.66), Y(0.86), X(-0.36), Y(1.02), X(0), Y(0.95)).bezierCurveTo(X(0.22), Y(0.92), X(0.34), Y(1), X(0.46), Y(1.02)).bezierCurveTo(X(0.66), Y(1.02), X(0.74), Y(0.84), X(0.75), Y(0.66)).bezierCurveTo(X(0.76), Y(0.44), X(0.82), Y(0.24), X(0.76), Y(0.06)).lineTo(X(0.69), Y(0.07)).bezierCurveTo(X(0.72), Y(0.24), X(0.64), Y(0.4), X(0.6), Y(0.52)).bezierCurveTo(X(0.5), Y(0.5), X(0.4), Y(0.42), X(0.3), Y(0.36)).bezierCurveTo(X(0), Y(0.28), X(-0.3), Y(0.3), X(-0.56), Y(0.42)).closePath().fill(skin);
  mid.ellipse(X(-0.1), Y(0.84), s * 0.36, s * 0.08).fill({ color: lit, alpha: 0.4 }).ellipse(X(0.6) + sun * s * 0.02, Y(0.92), s * 0.1, s * 0.05).fill({ color: lit, alpha: 0.4 });
  mid.moveTo(X(0.44), Y(0.94)).bezierCurveTo(X(0.18), Y(0.98), X(0.12), Y(0.62), X(0.34), Y(0.44)).bezierCurveTo(X(0.44), Y(0.52), X(0.5), Y(0.72), X(0.44), Y(0.94)).closePath().fill(deep).moveTo(X(0.42), Y(0.9)).bezierCurveTo(X(0.22), Y(0.92), X(0.18), Y(0.66), X(0.33), Y(0.52)).bezierCurveTo(X(0.42), Y(0.58), X(0.46), Y(0.74), X(0.42), Y(0.9)).closePath().fill({ color: skin, alpha: 0.75 });
  mid.moveTo(X(0.62), Y(0.54)).quadraticCurveTo(X(0.74), Y(0.34), X(0.92), Y(0.38)).stroke({ color: c(0xfbf4df, fog), width: s * 0.045, cap: "round" }).circle(X(0.6), Y(0.78), Math.max(0.25, s * 0.02)).fill(c(0x241f1d, fog)).moveTo(X(-0.57), Y(0.66)).quadraticCurveTo(X(-0.68), Y(0.5), X(-0.63), Y(0.28)).stroke({ color: deep, width: s * 0.03, cap: "round" });
}

/** A giraffe of height `s`. */
function giraffe({ mid, c, rng }: Kit, x: number, y: number, s: number, way: number, fog = 0) {
  const coat = c(0xe3b76c, fog), patch = c(0x9a5f2e, fog), deep = c(0x7a5330, fog), X = (v: number) => x + v * way * s, Y = (v: number) => y - v * s;
  for (const [dx, tone] of [[-0.14, deep], [0.1, deep], [-0.19, coat], [0.15, coat]] as const) mid.poly([X(dx - 0.022), Y(0.42), X(dx - 0.012), Y(0), X(dx + 0.014), Y(0), X(dx + 0.026), Y(0.42)]).fill(tone);
  mid.moveTo(X(-0.24), Y(0.4)).quadraticCurveTo(X(-0.26), Y(0.52), X(-0.1), Y(0.55)).quadraticCurveTo(X(0.06), Y(0.58), X(0.14), Y(0.66)).lineTo(X(0.27), Y(0.95)).lineTo(X(0.33), Y(0.93)).quadraticCurveTo(X(0.26), Y(0.66), X(0.21), Y(0.42)).quadraticCurveTo(X(0), Y(0.34), X(-0.24), Y(0.4)).closePath().fill(coat);
  mid.ellipse(X(0.345), Y(0.945), s * 0.065, s * 0.03).fill(coat).ellipse(X(0.4), Y(0.93), s * 0.02, s * 0.018).fill(deep);
  for (const dx of [0.28, 0.305]) mid.moveTo(X(dx), Y(0.96)).lineTo(X(dx - 0.006), Y(1.01)).stroke({ color: deep, width: s * 0.014 });
  for (let i = 0; i < 20; i++) { const t = rng(), neck = i % 2; mid.ellipse(neck ? X(0.16 + t * 0.12) : X(-0.2 + t * 0.38), neck ? Y(0.6 + t * 0.3) : Y(0.41 + rng() * 0.12), s * 0.024, s * 0.02).fill(patch); }
  mid.moveTo(X(-0.24), Y(0.48)).quadraticCurveTo(X(-0.3), Y(0.4), X(-0.27), Y(0.28)).stroke({ color: deep, width: s * 0.014 });
}

/** Zebras and gnus, so far away that they are only a few strokes. */
const herd = ({ mid, c, rng }: Kit, x: number, y: number, count: number, s: number, fog: number) => {
  for (let i = 0; i < count; i++) {
    const px = x + (rng() - 0.5) * count * s * 1.7, py = y + (rng() - 0.5) * s * 1.6, way = rng() < 0.5 ? -1 : 1, zebra = rng() < 0.5, coat = c(zebra ? 0xeeeae0 : 0x4f4640, fog), ink = c(0x3c3532, fog);
    for (const dx of [-0.3, -0.22, 0.22, 0.3]) mid.rect(px + dx * s - s * 0.03, py - s * 0.42, s * 0.06, s * 0.42).fill(coat);
    mid.ellipse(px, py - s * 0.52, s * 0.4, s * 0.18).fill(coat).poly([px + way * s * 0.26, py - s * 0.6, px + way * s * 0.5, py - s * 0.84, px + way * s * 0.68, py - s * 0.7, px + way * s * 0.44, py - s * 0.44]).fill(coat);
    if (zebra) for (let k = -3; k < 4; k++) mid.rect(px + k * s * 0.1, py - s * 0.68, s * 0.035, s * 0.3).fill({ color: ink, alpha: 0.75 });
  }
};

/** Kilimanjaro: a wide flat dome with ice on it, and the ragged top of Mawenzi beside it. */
function kilimanjaro(kit: Kit, middle: number, top: number, floor: number, fog: number) {
  const { far, c, at, white, rng, side: way, haze } = kit, k = at(1, 0, 6);
  const line: Line = (x) => {
    const d = (x - middle) / 150, flat = Math.max(0, Math.abs(d) - 0.17), dome = Math.exp(-((flat * 1.55) ** 1.35)), peak = 0.56 * Math.max(0, 1 - Math.abs(d * way - 0.62) / 0.3) ** 1.5;
    return floor - (floor - top) * Math.max(dome, peak * 1.12 + dome * 0.24) - 1.1 * Math.sin(x * 0.11 + k) - 0.7 * Math.sin(x * 0.27);
  };
  massif(kit, far, line, c(0x6f7f95, fog), 182, 0.55);
  snowCaps(far, line, top + (floor - top) * 0.3, lerpColor(c(0xffffff, 0, 0.6), haze, 0.05), 0.5);
  for (let i = 0; i < 8; i++) { const x = middle + (i - 3.5) * 9 + rng() * 5, y = line(x) + 7; far.poly([x - 1.8, y - 5, x + 1.6, y - 5, x + 0.5, y + 4 + rng() * 9]).fill({ color: white, alpha: 0.6 }); }
  hazeUnder(far, line, haze, 0.06, (floor - top) * 0.45, 4, 182);
  // A belt of cloud lies around the mountain.
  const belt = top + (floor - top) * 0.62;
  for (let i = 0; i < 54; i++) { const x = middle + (rng() + rng() - 1) * 190, r = 7 + rng() * 13; far.ellipse(x, belt + (rng() - 0.5) * 8, r, r * 0.22).fill({ color: lerpColor(haze, white, 0.55), alpha: 0.2 }); }
  return line;
}
/** Golden grass in rows, each nearer one stronger. */
function plain(kit: Kit, top: number, rows: number, fog: number) {
  const { mid, c, rng, at } = kit, k = at(1, 0, 6);
  for (let i = 0; i < rows; i++) {
    const t = i / Math.max(1, rows - 1), line: Line = (x) => top + i * (26 / rows) + Math.sin(x * 0.02 + i * 1.7 + k) * (0.5 + t * 1.3), f = fog * (1 - t);
    range(mid, line, c([0xc4ad62, 0xb89c52, 0xcfb96e][i % 3], f), 1, 0, 240);
    for (let n = 0; n < 190; n++) { const x = -190 + rng() * (W + 380), y = line(x) + rng() * 3, h = 0.8 + t * 2.6; mid.poly([x - 0.25, y, x + (rng() - 0.4) * h, y - h, x + 0.3, y]).fill({ color: c(rng() < 0.6 ? 0xeadb9a : 0x8f7838, f), alpha: 0.6 }); }
  }
}
const tallGrass = (kit: Kit) => { const { bank } = kit.shape; for (let i = 0; i < 520; i++) { const x = -150 + kit.rng() * (W + 300), y = bank(x) + kit.rng() * 9, h = 3 + kit.rng() * 6; if (Math.abs(x - HERO_X) > 24) kit.mid.poly([x - 0.35, y, x + (kit.rng() - 0.35) * h * 0.6, y - h, x + 0.4, y]).fill({ color: kit.c([0xeedd98, 0xc8a954, 0x9c8340][i % 3]), alpha: 0.85 }); } };

export const snowPeak: Scene = (kit) => {
  const { at, m, rng, shape: { bank } } = kit, line = kilimanjaro(kit, m(at(118, 104, 132)), at(82, 76, 88), 146, 0.34);
  plain(kit, 142, 6, 0.5);
  for (let i = 0; i < 30; i++) { const x = -180 + i * 24 + rng() * 16; thorn(kit, x, 144 + rng() * 3, 4 + rng() * 3, 0.46, rng() * 0.2 - 0.1); }
  herd(kit, m(at(214, 204, 226)), 150, 16, 2.6, 0.24);
  for (const [plainX, y, s, fog] of [[66, 151, 15, 0.26], [238, 149, 12, 0.3], [284, 154, 20, 0.16], [122, 148, 9, 0.36]] as const) thorn(kit, m(plainX + at(0, -8, 8)), y, s * at(1, 0.85, 1.15), fog);
  const way = -kit.side, ex = m(at(132, 124, 142));
  elephant(kit, ex, 159, 9, way, 0.08); elephant(kit, ex - way * 13, 158.4, 7.6, way, 0.1); elephant(kit, ex - way * 21, 158.6, 4.4, way, 0.1);
  kit.onBanks(() => {
    tallGrass(kit);
    const x = m(at(268, 260, 276));
    thorn(kit, x, bank(x) + 5, at(54, 48, 60), 0, -0.08 * kit.side);
    const gx = m(at(232, 226, 240)); giraffe(kit, gx, bank(gx) + 3, 31, way); giraffe(kit, gx + 15 * kit.side, bank(gx) + 1, 24, -way, 0.04);
  });
  return line;
};

export const waterhole: Scene = (kit) => {
  const { mid, c, at, m, rng, sun, shape: { bank } } = kit, top = 157, k = at(1, 0, 6);
  plain(kit, 140, 6, 0.46);
  for (let i = 0; i < 26; i++) thorn(kit, -180 + i * 28 + rng() * 18, 142 + rng() * 4, 6 + rng() * 5, 0.4, rng() * 0.2 - 0.1);
  for (const [plainX, y, s] of [[78, 152, 24], [278, 151, 28], [226, 148, 15]] as const) thorn(kit, m(plainX + at(0, -8, 8)), y, s, 0.14);
  // Mud lies around the water, and every foot has left a mark in it.
  const edge: Line = (x) => top - 2.6 + 1.2 * Math.sin(x * 0.05 + k) - 4 * Math.exp(-(((x - HERO_X) / 200) ** 4)) + 4;
  range(mid, (x) => edge(x) - 2.6, c(0x9a7a50), 1, 0, 240);
  openWater(kit, top, 200, 0xa9b9a4, 0x5f7f7a, 0.5);
  for (let i = 0; i < 120; i++) { const x = -190 + rng() * (W + 380); mid.ellipse(x, edge(x) - 1 + rng() * 1.4, 1 + rng() * 2, 0.4).fill({ color: c(0x6a5236), alpha: 0.4 }); }
  const way = kit.side, ex = m(at(126, 116, 134));
  for (const [dx, dy, s, turn] of [[0, 1, 17, 1], [-22, 0.4, 15, 1], [-36, 1.4, 8.5, 1], [-52, 0, 14, 1]] as const) {
    const x = ex + dx * way, y = top + dy;
    mirrored(mid, y, (px) => y - s * 0.95 * Math.max(0, 1 - (Math.abs(px - x) / (s * 0.66)) ** 4), 0.55, c(0x5b534e), 0.24);
    elephant(kit, x, y, s, way * turn);
  }
  herd(kit, m(244), top + 0.6, 6, 6, 0.02);
  kit.onBanks(() => {
    tallGrass(kit);
    for (const plainX of [118, 232]) reeds(mid, rng, m(plainX), bank(m(plainX)) + 2, 11, c(0x8a8a42), c(0xd2c266), c(0x6b4226));
    const x = m(at(288, 280, 296)); thorn(kit, x, bank(x) + 5, 50, 0, -0.1 * kit.side);
    for (const [plainX, r] of [[92, 4], [84, 2.6], [246, 3.2]] as const) boulder(mid, m(plainX), bank(m(plainX)) + 2, r, { ...kit.stones, stone: c(0xa98d6e) }, sun, false);
  });
  return (x) => 139 + 0 * x;
};

/** Round old rocks that stand in the grass like an island. A lion watches from there. */
export const kopje: Scene = (kit) => {
  const { mid, c, at, m, rng, sun, shape: { bank } } = kit;
  plain(kit, 139, 7, 0.5);
  for (let i = 0; i < 28; i++) thorn(kit, -180 + i * 26 + rng() * 18, 141 + rng() * 3, 4 + rng() * 4, 0.44, rng() * 0.2 - 0.1);
  herd(kit, m(128), 146, 26, 3, 0.3); herd(kit, m(210), 150, 12, 4.2, 0.2);
  for (const [plainX, y, s, fog] of [[96, 152, 22, 0.16], [222, 148, 13, 0.26], [146, 146, 9, 0.34]] as const) thorn(kit, m(plainX + at(0, -8, 8)), y, s, fog);
  const granite = { stone: c(0xa8917a), lit: c(0xf0d9b6), dark: c(0x57473d), moss: c(0x8a8a4a) };
  kit.onBanks(() => {
    const x = m(at(272, 264, 280)), y = bank(x) + 5, s = at(1, 0.9, 1.12), out = kit.side;
    for (const [dx, dy, r] of [[30, -3, 20], [4, -2, 22], [-20, 0, 13], [17, -17, 17], [0, -20, 12], [-10, 3, 9], [38, 3, 12], [14, 4, 10], [-30, 3, 6]] as const) boulder(mid, x + dx * s * out, y + dy * s, r * s, granite, sun, false);
    shrubs(kit, 22, x - 34 * s, x + 44 * s, () => y, 4, 3, c(0x6f7f3c), c(0xbfc878));
    const fx = x + 26 * s * out; thorn(kit, fx, y - 20 * s, 30 * s, 0, 0.08 * out);
    lion(kit, x + 1 * s * out, y - 28.4 * s, 13 * s, -out);
    tallGrass(kit);
    const t = m(at(74, 66, 82)); thorn(kit, t, bank(t) + 5, 46, 0, 0.1 * out);
    for (const [plainX, r] of [[120, 5], [110, 3]] as const) boulder(mid, m(plainX), bank(m(plainX)) + 2, r, granite, sun, false);
  });
  return (x) => 138 + 0 * x;
};

function lion({ mid, c }: Kit, x: number, y: number, s: number, way: number) {
  const coat = c(0xd9a658), deep = c(0xa9773a), mane = c(0x7d4a24), X = (v: number) => x + v * way * s, Y = (v: number) => y - v * s;
  mid.moveTo(X(-0.62), Y(0)).bezierCurveTo(X(-0.72), Y(0.36), X(-0.4), Y(0.44), X(-0.1), Y(0.38)).bezierCurveTo(X(0.1), Y(0.36), X(0.2), Y(0.5), X(0.36), Y(0.42)).lineTo(X(0.42), Y(0.02)).lineTo(X(0.72), Y(0.02)).lineTo(X(0.7), Y(-0.04)).lineTo(X(-0.62), Y(-0.04)).closePath().fill(coat);
  mid.ellipse(X(-0.4), Y(0.14), s * 0.2, s * 0.15).fill({ color: deep, alpha: 0.5 }).moveTo(X(-0.6), Y(0.1)).quadraticCurveTo(X(-0.92), Y(0.04), X(-0.9), Y(-0.16)).stroke({ color: coat, width: s * 0.05, cap: "round" }).circle(X(-0.9), Y(-0.18), s * 0.05).fill(mane);
  leafClump(mid, X(0.34), Y(0.52), s * 0.27, 3); mid.fill(mane);
  leafClump(mid, X(0.36), Y(0.55), s * 0.19, 5); mid.fill({ color: c(0xa9682f), alpha: 0.8 });
  mid.ellipse(X(0.44), Y(0.55), s * 0.13, s * 0.13).fill(coat).ellipse(X(0.53), Y(0.5), s * 0.075, s * 0.055).fill(c(0xf0cf94)).circle(X(0.585), Y(0.515), s * 0.022).fill(c(0x3a2418)).circle(X(0.47), Y(0.58), s * 0.016).fill(c(0x3a2418)).circle(X(0.36), Y(0.68), s * 0.045).fill(coat);
}

/** A shallow lake, pink at its edges. */
export const flamingos: Scene = (kit) => {
  const { far, mid, c, at, m, rng, shape: { bank } } = kit, top = 144, cone = m(at(238, 226, 250)), peak = at(100, 94, 106);
  const line: Line = (x) => { const d = Math.abs(x - cone) / 104; return 145 - (145 - peak) * soft(1 - d) ** 0.85 - 1.2 * Math.sin(x * 0.13); };
  massif(kit, far, line, c(0x6f8290, 0.4), 182, 0.6);
  hazeUnder(far, line, kit.haze, 0.06, 18, 4, 182);
  range(far, (x) => top - 3 - 1.6 * Math.sin(x * 0.03), c(0xa9a765, 0.34), 1, 0, 182);
  for (let i = 0; i < 34; i++) thorn(kit, -180 + i * 21 + rng() * 14, top - 1.4, 5 + rng() * 5, 0.36, rng() * 0.2 - 0.1);
  const { far: pale } = openWater(kit, top, 200, 0xb9d0d3, 0x6f9fae, 0.5);
  mirrored(mid, top, line, 0.4, lerpColor(pale, c(0x6f8290), 0.5), 0.24);
  // A ribbon of thousands of them, and then single ones.
  for (let i = 0; i < 620; i++) { const t = rng() ** 1.5, x = m(150) + (rng() + rng() - 1) * 250, y = top + 1.4 + t * 5; mid.ellipse(x, y, 0.5 + t * 0.7, 0.35 + t * 0.35).fill({ color: c(i % 4 ? 0xf29aa8 : 0xfbd3d6, 0.16), alpha: 0.9 }); }
  const birds = Array.from({ length: 34 }, () => ({ x: HERO_X + (rng() < 0.5 ? -1 : 1) * (10 + rng() * 150), y: 153 + rng() ** 1.4 * 13 })).sort((a, b) => a.y - b.y);
  for (const { x, y } of birds) flamingo(kit, x, y, 3.4 + (y - 153) * 0.62, rng() < 0.5 ? -1 : 1, rng() < 0.45);
  kit.onBanks(() => {
    tallGrass(kit);
    const x = m(at(82, 74, 92)); thorn(kit, x, bank(x) + 5, at(50, 44, 56), 0, 0.1 * kit.side);
    for (const plainX of [126, 226, 262]) reeds(mid, rng, m(plainX), bank(m(plainX)) + 2, 10, c(0x8a8f46), c(0xd2c86c), c(0x6b4226));
    for (const [plainX, s] of [[238, 17], [252, 15]] as const) flamingo(kit, m(plainX + at(0, -5, 5)), bank(m(plainX)) + 1, s, -kit.side, plainX > 240);
  });
  return line;
};

/** `eats`: with its head in the water. */
function flamingo({ mid, c, white }: Kit, x: number, y: number, s: number, way: number, eats: boolean) {
  const pink = c(0xf08a9c), pale = c(0xfbc9cf), leg = c(0xd9607a), X = (v: number) => x + v * way * s, Y = (v: number) => y - v * s;
  mid.ellipse(x, y + 0.2, s * 0.2, Math.max(0.2, s * 0.02)).fill({ color: white, alpha: 0.4 });
  for (const dx of [-0.04, 0.05]) mid.moveTo(X(dx), Y(0.5)).lineTo(X(dx * 1.4), Y(0)).stroke({ color: leg, width: Math.max(0.25, s * 0.028) });
  mid.ellipse(X(-0.02), Y(0.6), s * 0.23, s * 0.14).fill(pink).ellipse(X(-0.08), Y(0.64), s * 0.15, s * 0.07).fill({ color: pale, alpha: 0.9 }).poly([X(-0.2), Y(0.64), X(-0.36), Y(0.52), X(-0.16), Y(0.52)]).fill(c(0xc95a72));
  if (eats) mid.moveTo(X(0.18), Y(0.62)).bezierCurveTo(X(0.42), Y(0.66), X(0.4), Y(0.3), X(0.32), Y(0.1)).stroke({ color: pink, width: Math.max(0.4, s * 0.06), cap: "round" }).ellipse(X(0.31), Y(0.08), s * 0.06, s * 0.05).fill(pale);
  else mid.moveTo(X(0.18), Y(0.62)).bezierCurveTo(X(0.42), Y(0.66), X(0.1), Y(0.96), X(0.3), Y(1.02)).stroke({ color: pink, width: Math.max(0.4, s * 0.06), cap: "round" }).ellipse(X(0.33), Y(1.01), s * 0.07, s * 0.05).fill(pale).poly([X(0.38), Y(1.03), X(0.48), Y(0.93), X(0.38), Y(0.96)]).fill(c(0x3a2f33));
}
