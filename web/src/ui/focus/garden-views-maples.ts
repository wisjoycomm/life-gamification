/** Quebec in autumn: hills of maples, a still lake, a cabin where syrup is made, and the wide Saint Lawrence. */
import { boulder, hazeUnder, range, reeds, treeline } from "./garden-land";
import { beside, house, islet, mirrored, openWater, smoke, surf, type Kit, type Scene } from "./garden-view-kit";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

const wide = { from: -190, to: W + 190 };
const REDS = [[0xb23a26, 0xd9662c], [0xd9822b, 0xe9ab3c], [0xa82f2c, 0xc94f2e], [0xe0a23a, 0xc56a2a]] as const, GLOW = 0xffd98a, FIRS = 0x35604f;
/** A wood of maples with some firs between them. */
const wood = ({ c, rng, sun }: Kit, g: Kit["mid"], row: number, fog: number, more: { from?: number; to?: number; step: number; size: number; yAt: Line; pines?: number }) =>
  treeline(g, rng, { ...wide, pines: 0.18, ...more, colors: [c(REDS[row % 4][0], fog), c(REDS[row % 4][1], fog)], lit: c(GLOW, fog * 0.6), firs: c(FIRS, fog), sun, alpha: 1, trunk: c(0x5b4a42, fog) });

/** A row of hills behind the next, all of them red and gold, and a covered bridge over the brook. */
export const redHills: Scene = (kit) => {
  const { far, mid, c, at, sky, white, day, m, shape: { bank } } = kit, k = at(0.8, 0, 6);
  const line = (row: number): Line => (x) => 122 + row * 8.5 - (15 - row * 1.5) * Math.sin(x * (0.0125 + row * 0.0021) + k + row * 2.1) ** 2 - 2.5 * Math.sin(x * 0.043 + row + k);
  for (let row = 0; row < 5; row++) {
    const g = row < 2 ? far : mid, fog = 0.56 - row * 0.13, hill = line(row);
    range(g, hill, c(lerpColor(REDS[row % 4][0], 0x7b6a3a, 0.45), fog), 1, 0, 240);
    for (let n = 0; n < 3; n++) wood(kit, g, row + n, fog, { step: 3.6 + row * 1.5, size: 6 + row * 2.7, yAt: (x) => hill(x) + 1 + n * (2.6 + row * 0.7) });
    hazeUnder(g, hill, kit.haze, 0.045 - row * 0.006, 10 + row, 3, 190);
  }
  const field: Line = (x) => 163 - 4 * beside(x, 30, 120);
  range(mid, field, c(0xa9a04e), 1, 0, 240);
  // The brook comes from the hills to the bridge.
  const bx = m(at(266, 256, 274)), shine = lerpColor(sky(0.6), white, 0.3 * day);
  for (let i = 0; i < 22; i++) { const t = i / 21; mid.ellipse(bx + Math.sin(t * 5 + k) * 9 * (1 - t), 158 + t * 24, 2.4 + t * 9, 1 + t * 0.9).fill(lerpColor(shine, c(0x4f7f8c), 0.35)); }
  kit.onBanks(() => {
    const y = bank(bx), stream = (half: number) => mid.moveTo(bx - half, y - 2).bezierCurveTo(bx - half * 0.8, y + 8, bx - half * 2.2, y + 12, bx - half * 1.7, y + 26).lineTo(bx + half * 2, y + 26).bezierCurveTo(bx + half * 1.1, y + 14, bx + half * 1.7, y + 9, bx + half, y - 2).closePath();
    stream(11.6).fill(c(0x7d6b4a)); stream(10.4).fill(lerpColor(shine, c(0x4f7f8c), 0.4)); stream(6).fill({ color: shine, alpha: 0.4 });
    coveredBridge(kit, bx, bank(bx) - 1, at(1.15, 1, 1.25));
  });
  return line(0);
};

function coveredBridge({ mid, c, sun, night, stones: { dark, stone } }: Kit, x: number, y: number, s: number) {
  const red = c(0xa63a2c), deep = c(0x6f2520), roof = c(0x56504c);
  for (const side of [-1, 1]) mid.poly([x + side * 13 * s, y - 2 * s, x + side * 20 * s, y - 2 * s, x + side * 21 * s, y + 5 * s, x + side * 12 * s, y + 5 * s]).fill(stone);
  mid.rect(x - 17 * s, y - 15 * s, 34 * s, 13.6 * s).fill(red).rect(x - 17 * s, y - 2 * s, 34 * s, 1.5 * s).fill(deep);
  for (let i = 0; i < 17; i++) mid.rect(x + (-17 + i * 2) * s, y - 15 * s, 0.3 * s, 13.4 * s).fill({ color: deep, alpha: 0.7 });
  // Light falls in through a long gap under the roof.
  mid.rect(x - 15 * s, y - 12.6 * s, 30 * s, 2.2 * s).fill(lerpColor(c(0x35211d), 0xffcf80, 0.12 + night * 0.6));
  for (let i = 0; i < 9; i++) mid.rect(x + (-15 + i * 3.7) * s, y - 12.6 * s, 0.7 * s, 2.2 * s).fill(red);
  mid.poly([x - 20 * s, y - 14.6 * s, x - 16 * s, y - 21 * s, x + 16 * s, y - 21 * s, x + 20 * s, y - 14.6 * s]).fill(roof).poly([x - 16 * s, y - 21 * s, x + 16 * s, y - 21 * s, x + 17 * s, y - 19 * s, x - 17 * s, y - 19 * s]).fill({ color: c(0xffe6bd), alpha: 0.24 });
  mid.rect(sun < 0 ? x + 9 * s : x - 17 * s, y - 15 * s, 8 * s, 13.4 * s).fill({ color: dark, alpha: 0.16 });
}

/** A lake so still that the red wood stands in it twice. */
export const mirrorLake: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, shape: { bank } } = kit, top = 146, k = at(1.6, 0, 6);
  const back: Line = (x) => top - 17 - 13 * Math.sin(x * 0.0135 + k) ** 2 - 2 * Math.sin(x * 0.05 + k), shore: Line = (x) => top - 3 - 4 * Math.sin(x * 0.02 + k * 2) ** 2;
  range(far, back, c(0x9a5a3c, 0.4), 1, 0, 182);
  for (let n = 0; n < 4; n++) wood(kit, far, n, 0.42 - n * 0.05, { step: 4.4, size: 8, yAt: (x) => back(x) + 1 + n * 4.4, pines: 0.3 });
  hazeUnder(far, back, kit.haze, 0.05, 9, 3, 182);
  wood(kit, far, 1, 0.16, { step: 6.5, size: 14, yAt: (x) => shore(x) - 1 });
  wood(kit, far, 2, 0.06, { step: 7.5, size: 11, yAt: shore, pines: 0.3 });
  const { far: pale } = openWater(kit, top, 200, 0xa9c4cc, 0x46788a, 0.4);
  // The reflection is thick at the shore and comes apart on its way to us.
  for (const [i, long] of [0.6, 1.2, 1.9, 2.7, 3.6].entries()) mirrored(mid, top, (x) => shore(x) - 5 - 3 * Math.sin(x * 0.13 + i) - 2 * Math.sin(x * 0.31 + i * 2), long, c(REDS[i % 4][i % 2]), 0.13);
  for (let i = 0; i < 130; i++) { const x = -190 + rng() * (W + 380), y = top + rng() ** 1.6 * 24; mid.ellipse(x, y, 2 + rng() * 8, 0.35).fill({ color: rng() < 0.5 ? pale : c(0xe9a04a), alpha: 0.3 }); }
  const cx = m(at(136, 132, 140)), cy = top + at(8, 7, 10);
  mid.ellipse(cx, cy + 1.4, 12, 1).fill({ color: c(0x4a2a22), alpha: 0.4 }).moveTo(cx - 12, cy - 2.6).quadraticCurveTo(cx - 9, cy + 1.6, cx, cy + 1.6).quadraticCurveTo(cx + 9, cy + 1.6, cx + 12, cy - 2.6).quadraticCurveTo(cx + 7, cy - 0.4, cx, cy - 0.4).quadraticCurveTo(cx - 7, cy - 0.4, cx - 12, cy - 2.6).closePath().fill(c(0xa93a2a)).ellipse(cx, cy - 0.3, 8, 0.5).fill(c(0xe8cfa2));
  kit.onBanks(() => {
    // A jetty of planks goes out from the bank.
    const x = m(at(258, 248, 268)), y = bank(x) + 3;
    for (const dx of [-5, 5]) for (const t of [0, 0.5, 1]) mid.rect(x + dx * (1 - t * 0.3) - 0.6, y - 2 - t * 12, 1.2 - t * 0.3, 6 - t * 2).fill(c(0x54433a));
    mid.poly([x - 7, y + 1, x + 7, y + 1, x + 4.6, y - 13, x - 4.6, y - 13]).fill(c(0x9a8068));
    for (let i = 0; i < 11; i++) { const t = (i / 11) ** 0.85, half = 7 - t * 2.4; mid.rect(x - half, y + 1 - t * 14, half * 2, 0.35).fill({ color: c(0x4c3d34), alpha: 0.7 }); }
    reeds(mid, rng, m(222), bank(m(222)) + 2, 11, c(0x9a8a42), c(0xd8c06a), c(0x6b4226));
    for (const [plain, r] of [[130, 4.4], [122, 2.6], [88, 3.4], [292, 3.4]] as const) boulder(mid, m(plain), bank(m(plain)) + 2, r, kit.stones, sun);
  });
  return back;
};

/** The cabin where the sap of the maples boils to syrup, with a bucket on every trunk. */
export const sugarCabin: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, night, shape: { bank } } = kit, k = at(0.6, 0, 6), back: Line = (x) => 140 - 5 * Math.sin(x * 0.018 + k);
  range(far, back, c(0x9c7a44, 0.3), 1, 2, 184);
  for (let n = 0; n < 2; n++) wood(kit, far, n + 1, 0.46 - n * 0.1, { step: 6, size: 19, yAt: (x) => back(x) + n * 6 });
  hazeUnder(far, (x) => back(x) - 9, kit.haze, 0.06, 0, 4, 184);
  const floor: Line = (x) => 159 - 2.5 * beside(x) + Math.sin(x * 0.05 + k) * 0.7;
  range(mid, floor, c(0xb5924a), 1, 0, 240);
  for (const [size, fog, gap, dy, row] of [[40, 0.26, 20, -2, 0], [56, 0.1, 46, 2, 1]] as const) for (const side of [-1, 1]) {
    const from = HERO_X + side * gap, to = HERO_X + side * 360;
    wood(kit, mid, row + (side > 0 ? 2 : 0), fog, { from: Math.min(from, to), to: Math.max(from, to), step: size * 0.34, size, yAt: (x) => floor(x) + dy, pines: 0.1 });
  }
  const leaves = [0xd9652a, 0xefb244, 0xb33426, 0xe08a30].map((color) => c(color));
  kit.onBanks(() => {
    for (let i = 0; i < 460; i++) { const x = -160 + rng() * (W + 320), y = bank(x) + rng() * 20; mid.ellipse(x, y, 0.9 + rng(), 0.35 + rng() * 0.3).fill({ color: leaves[i % 4], alpha: 0.85 }); }
    const x = m(at(264, 254, 272)), y = bank(x) + 4, s = at(1.55, 1.4, 1.7);
    house(kit, x, y, s, { wall: 0x8a6446, roof: 0x5d6a6c, chimney: false });
    for (let i = 1; i < 5; i++) mid.rect(x - 7 * s, y - i * 1.28 * s, 14 * s, 0.22 * s).fill({ color: c(0x4c3526), alpha: 0.5 });
    // The steam goes out through a little roof on top of the other.
    mid.rect(x - 3.4 * s, y - 13 * s, 6.8 * s, 2.4 * s).fill(c(0x7a583e)).poly([x - 4.6 * s, y - 12.8 * s, x - 3.2 * s, y - 15 * s, x + 3.2 * s, y - 15 * s, x + 4.6 * s, y - 12.8 * s]).fill(c(0x4f5b5d));
    smoke(kit, x, y - 15 * s, 2.3);
    if (night > 0) softGlow(mid, x, y - 4 * s, 18 * s, 0xfdd07a, night * 0.24);
    for (let i = 0; i < 14; i++) { const wx = x - kit.side * (13 + (i % 5) * 1.7) * s, wy = y - 0.8 - Math.floor(i / 5) * 1.7 * s; mid.circle(wx, wy, 0.85 * s).fill(c(0xd9b380)).circle(wx, wy, 0.45 * s).fill(c(0x8f6a45)); }
    for (const plain of [92, 118]) {
      const tx = m(plain + at(0, -5, 5)), ty = bank(tx) + 4, w = 3.4;
      mid.poly([tx - w * 1.5, ty, tx - w, ty - 8, tx - w * 0.84, ty - 60, tx + w * 0.84, ty - 60, tx + w, ty - 8, tx + w * 1.5, ty]).fill(c(0x6a5a50));
      for (let i = 0; i < 5; i++) mid.rect(tx - w * 0.8 + i * w * 0.38, ty - 58, 0.5, 55).fill({ color: i * sun > 2 * sun ? c(0xb8a592) : c(0x42362f), alpha: 0.5 });
      mid.poly([tx - 2.4, ty - 20, tx + 2.4, ty - 20, tx + 2, ty - 14, tx - 2, ty - 14]).fill(c(0xaab4b8)).poly([tx + sun * 2.2, ty - 20, tx + sun * 0.9, ty - 20, tx + sun * 0.8, ty - 14, tx + sun * 1.9, ty - 14]).fill({ color: c(0xf2f6f6), alpha: 0.8 }).ellipse(tx, ty - 20, 2.6, 0.7).fill(c(0x6f7a80)).rect(tx - 0.3, ty - 22.6, 0.6, 2).fill(c(0x6f7a80));
      for (let n = 0; n < 2; n++) wood(kit, mid, n * 2, 0, { from: tx - 15, to: tx + 15, step: 9, size: 34, yAt: () => ty - 46 + n * 5, pines: 0 });
    }
  });
  return back;
};

/** The river is almost a sea here. A lighthouse stands on its point. */
export const greatRiver: Scene = (kit) => {
  const { far, mid, c, at, sun, m, night, white, rng, shape: { bank }, stones: { dark } } = kit, top = 145, k = at(0.9, 0, 6);
  const shore: Line = (x) => top - 5 - 9 * Math.sin(x * 0.011 + k) ** 2 - 1.4 * Math.sin(x * 0.06);
  range(far, shore, c(0x8a7a68, 0.5), 1, 0, 182);
  for (let n = 0; n < 2; n++) wood(kit, far, n * 2, 0.55 - n * 0.06, { step: 3.4, size: 5, yAt: (x) => shore(x) + 1 + n * 3 });
  openWater(kit, top, 200, 0x9fbfd0, 0x3c6f90, 0.6);
  for (const [plain, y, half, trees] of [[140, 148, 24, 5], [226, 149.5, 17, 6]] as const) islet(kit, m(plain + at(0, -10, 10)), y, half, trees, 0.34);
  const bx = m(at(128, 112, 140)), by = top + 11;
  mid.ellipse(bx, by + 1.6, 8, 0.8).fill({ color: c(0x24505c), alpha: 0.4 }).poly([bx - 7, by - 1, bx + 7.4, by - 1, bx + 5.4, by + 1.5, bx - 5, by + 1.5]).fill(c(0x2f4f78)).poly([bx - 0.4, by - 1.4, bx - 0.4, by - 15, bx - 6.4, by - 1.4]).fill(c(0xb5503a)).poly([bx + 0.5, by - 1.4, bx + 0.5, by - 13, bx + 5.4, by - 1.4]).fill(c(0xd9785a));
  kit.onBanks(() => {
    const x = m(at(264, 254, 272)), y = bank(x) + 3, s = at(1.25, 1.1, 1.4), red = c(0xbf3a2c), lamp = lerpColor(c(0xd8e6ea), 0xffe08a, 0.3 + night * 0.7);
    for (const [dx, r] of [[-20, 4], [-13, 6], [-2, 7], [9, 6.4], [18, 4.4]] as const) boulder(mid, x + dx * s, y + 2, r * s, kit.stones, sun, false);
    const ty = y - 3.4 * s, half = (t: number) => (4.4 - t * 1.7) * s, high = 32 * s;
    for (let i = 0; i < 5; i++) { const a = i / 5, b = (i + 1) / 5; mid.poly([x - half(a), ty - high * a, x - half(b), ty - high * b, x + half(b), ty - high * b, x + half(a), ty - high * a]).fill(i % 2 ? red : c(0xf6f1e6)); }
    mid.poly([x - sun * half(0), ty, x - sun * half(1), ty - high, x - sun * half(1) * 0.2, ty - high, x - sun * half(0) * 0.2, ty]).fill({ color: dark, alpha: 0.2 });
    mid.rect(x - 4.2 * s, ty - high - 1 * s, 8.4 * s, 1.2 * s).fill(c(0x3a3f44)).rect(x - 2.2 * s, ty - high - 5.4 * s, 4.4 * s, 4.4 * s).fill(lamp).rect(x - 0.2 * s, ty - high - 5.4 * s, 0.4 * s, 4.4 * s).fill(c(0x3a3f44)).moveTo(x - 3 * s, ty - high - 5.2 * s).quadraticCurveTo(x, ty - high - 10 * s, x + 3 * s, ty - high - 5.2 * s).closePath().fill(red).circle(x, ty - high - 8.2 * s, 0.6 * s).fill(red);
    for (const t of [0.3, 0.64]) mid.rect(x - 0.7 * s, ty - high * t - 2 * s, 1.4 * s, 2.4 * s).fill(lerpColor(c(0x3c4a55), 0xffd47a, night * 0.8));
    mid.rect(x - 1.1 * s, ty - 3.6 * s, 2.2 * s, 3.6 * s).fill(c(0x5a2a22));
    if (night > 0) { softGlow(mid, x, ty - high - 3 * s, 24 * s, 0xffe9a8, night * 0.6); for (const way of [-1, 1]) mid.poly([x, ty - high - 3.6 * s, x + way * 130, ty - high - 15, x + way * 130, ty - high + 8]).fill({ color: 0xffedb8, alpha: 0.07 * night }); }
    house(kit, x + kit.side * 17 * s, y, 0.8 * s, { wall: 0xf3ede0, roof: 0xb2402f });
    surf(mid, rng, x - 30 * s, x + 26 * s, y + 3.4, white, 0.2);
    wood(kit, mid, 1, 0, { from: m(70) - 20, to: m(70) + 20, step: 15, size: 30, yAt: (px) => bank(px) + 2, pines: 0.3 });
  });
  return shore;
};
