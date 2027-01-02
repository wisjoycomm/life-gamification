/** The further views of the three places in the north: Bavaria, Lake Inari and the west coast of Ireland. */
import { cloudSea, farShore } from "./garden-biomes";
import { boulder, hazeUnder, range, reeds, snowCaps, treeline } from "./garden-land";
import { beside, house, islet, massif, mirrored, openWater, seaCliffs, shrubs, smoke, soft, surf, type Kit, type Scene } from "./garden-view-kit";
import { softGlow } from "./garden-shapes";
import { lerpColor } from "./garden-palette";
import type { Line } from "./garden-place";
import { HERO_X, W } from "./garden-scene";

const wide = { from: -190, to: W + 190 };

/** A small boat with one white sail. */
function sailboat({ mid, c, white }: Kit, x: number, y: number, s: number) {
  mid.ellipse(x, y + 1.3 * s, 6 * s, 0.6 * s).fill({ color: c(0x24505c), alpha: 0.4 }).poly([x - 5 * s, y - 0.6 * s, x + 5.4 * s, y - 0.6 * s, x + 3.6 * s, y + 1.2 * s, x - 3.6 * s, y + 1.2 * s]).fill(c(0x8a5a3c))
    .poly([x - 0.3 * s, y - 1 * s, x - 0.3 * s, y - 11 * s, x - 4.8 * s, y - 1 * s]).fill(white).poly([x + 0.4 * s, y - 1 * s, x + 0.4 * s, y - 9.4 * s, x + 3.8 * s, y - 1 * s]).fill(c(0xdfe6ea));
}

/** A lake at the foot of high mountains. */
export const alpine: Scene = (kit) => {
  const { garden, far, mid, c, at, rng, sun, m, light, white, shape: { bank, land } } = kit, top = 148, k1 = at(0.9, 0, 6), k2 = at(2, 0, 6), high = at(50, 42, 60);
  const peaks: Line = (x) => 134 - high * Math.abs(Math.sin(x * 0.0135 + k1)) ** 1.25 - high * 0.2 * Math.abs(Math.sin(x * 0.05 + k2)) - 2.4 * Math.sin(x * 0.17 + k1) - 1.1 * Math.sin(x * 0.41);
  const rock = c(0x7d8b94, 0.16);
  massif(kit, far, peaks, rock, 172);
  snowCaps(far, peaks, 134 - high * 0.56, lerpColor(c(0xffffff, 0, 0.7), kit.haze, 0.06), 0.42);
  hazeUnder(far, peaks, kit.haze, 0.07, 26, 5, 172);
  const foot: Line = (x) => top - 9 - 7 * Math.sin(x * 0.019 + k2) - 3 * Math.sin(x * 0.053 + k1);
  farShore(garden, rng, foot, sun, light, top + 3);
  const { far: pale } = openWater(kit, top, 200, 0x9ad0cf, 0x2f8f98);
  mirrored(mid, top, peaks, 0.36, lerpColor(pale, rock, 0.5), 0.24);
  mirrored(mid, top, foot, 0.9, c(0x3c6650), 0.3);
  kit.onBanks(() => {
    // A boathouse on poles, and a sail.
    const x = m(at(96, 84, 106)), y = bank(x) + 2;
    for (const dx of [-8, -2.5, 3, 8]) mid.rect(x + dx - 0.5, y - 3, 1, 6).fill(c(0x4d3b2e));
    mid.rect(x - 11, y - 3.4, 22, 1.4).fill(c(0x8a6c50));
    house(kit, x, y - 3, 1.05, { wall: 0x8c6848, roof: 0x6b4a3c });
    sailboat(kit, m(land ? at(0, 204, 232) : 222), top + at(9, 6, 11), at(0.9, 0.7, 1.1));
    reeds(mid, rng, m(132), bank(m(132)) + 2, 12, c(0x6f8f4a), c(0xb5bf6a), c(0x6b4226));
    for (const [plain, r] of [[224, 3.6], [234, 2.2], [126, 2.6]] as const) boulder(mid, m(plain), bank(m(plain)) + 1.5, r, kit.stones, sun);
  });
  surf(mid, rng, -200, W + 200, top + 0.8, white, 0.16);
  return peaks;
};

/** The edge of a beech wood in October. */
export const autumn: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, tint, p, day, shape: { bank } } = kit, k = at(1.2, 0, 6);
  const hill: Line = (x) => 138 - 7 * Math.sin(x * 0.016 + k) - 3 * Math.sin(x * 0.041 + 2);
  const gold = [0xc9752c, 0xe0a03a] as const, red = [0xa9472c, 0xcf6a33] as const, glow = 0xffdf8a;
  treeline(far, rng, { ...wide, step: 6, size: 13, yAt: hill, colors: [c(0xa8683c, 0.5), c(0xc08a48, 0.5)], lit: c(glow, 0.5), sun, alpha: 0.9, pines: 0.15 });
  range(far, hill, c(0x8a8246, 0.25), 1, 2, 182);
  treeline(far, rng, { ...wide, step: 8, size: 17, yAt: (x) => hill(x) + 7, colors: [c(gold[0], 0.34), c(red[1], 0.34)], lit: c(glow, 0.3), firs: c(0x3f6650, 0.34), sun, alpha: 0.95, pines: 0.12 });
  hazeUnder(far, hill, kit.haze, 0.07, 5, 3, 182);
  const floor: Line = (x) => 158 + 5 * (1 - beside(x, 20, 80)) + Math.sin(x * 0.05) * 0.8;
  range(mid, floor, c(0xa98a45), 1, 0, 240);
  // Row before row the trees get larger. They stand back where the tree of the session is.
  for (const [size, step, fog, gap, lift, set] of [[30, 12, 0.3, 26, 0, gold], [42, 17, 0.16, 46, 3, red], [58, 23, 0, 74, 7, gold]] as const) {
    for (const side of [-1, 1]) {
      const from = HERO_X + side * gap, to = HERO_X + side * 360;
      for (let x = from; (to - x) * side > 0; x += side * step * (0.7 + rng() * 0.6)) {
        // Grey trunks with a bright side.
        const foot = floor(x) + lift, tall = size * (0.5 + rng() * 0.2), w = size * 0.022;
        mid.poly([x - w * 1.5, foot + 1, x - w * 0.8, foot - tall, x + w * 0.8, foot - tall, x + w * 1.5, foot + 1]).fill(c(0x5a4a40, fog)).poly([x + sun * w * 0.3, foot, x + sun * w * 0.2, foot - tall, x + sun * w * 0.8, foot - tall, x + sun * w * 1.3, foot]).fill({ color: c(0xd9c4a0, fog), alpha: 0.5 });
      }
      treeline(mid, rng, { from: Math.min(from, to), to: Math.max(from, to), step: step * 0.8, size, yAt: (x) => floor(x) + lift - size * 0.16, colors: [c(set[0], fog), c(set[1], fog)], lit: c(glow, fog * 0.5), sun, alpha: 0.96, pines: 0, trunk: c(0x5a4a40, fog) });
    }
    hazeUnder(mid, (x) => floor(x) + lift - 16, lerpColor(kit.haze, c(0xffe0a0), 0.3), 0.022, 0, 3, 200);
  }
  // Fallen leaves lie in drifts.
  const leaves = [0xd9852f, 0xe9b64a, 0xb5502c, 0xc7a04a].map((color) => tint(color, 0.8));
  kit.onBanks(() => {
    for (let i = 0; i < 420; i++) {
      const x = -160 + rng() * (W + 320), y = bank(x) + rng() * 20;
      mid.ellipse(x, y, 0.9 + rng() * 0.9, 0.35 + rng() * 0.3).fill({ color: leaves[i % 4], alpha: 0.6 + day * 0.3 });
    }
  });
  return hill;
};

/** An old town in a valley, with the onion tower of its church. */
export const town: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, night, stones: { dark } } = kit, k = at(0.4, 0, 6);
  const back: Line = (x) => 132 - 9 * Math.sin(x * 0.017 + k) - 3 * Math.sin(x * 0.047 + 1);
  treeline(far, rng, { ...wide, step: 5, size: 11, yAt: back, colors: [c(0x47705a, 0.42), c(0x557a55, 0.42)], sun, alpha: 0.9 });
  range(far, back, c(0x8fae62, 0.22), 1, 2, 182);
  // Fields lie on the slope like a quilt.
  for (let i = 0; i < 26; i++) {
    const x = -180 + i * 29 + rng() * 10, w = 20 + rng() * 26, y = back(x + w / 2) + 7 + rng() * 9, lean = (rng() - 0.5) * 12, h = 4 + rng() * 5, color = [0xd9c468, 0xa9c266, 0x7fa557, 0xc2a65a][i % 4];
    far.poly([x, y, x + w, y - lean * 0.2, x + w + lean, y + h, x + lean, y + h + lean * 0.1]).fill({ color: c(color, 0.24), alpha: 0.75 });
    for (let r = 1; r < 5; r++) far.moveTo(x + (w * r) / 5, y).lineTo(x + (w * r) / 5 + lean, y + h).stroke({ color: c(0x5f7a44, 0.3), width: 0.25, alpha: 0.5 });
  }
  hazeUnder(far, back, kit.haze, 0.05, 8, 3, 182);
  const slope: Line = (x) => 161 - 7 * beside(x, 20, 110) + 1.4 * Math.sin(x * 0.04 + k);
  range(mid, slope, c(0x86a955), 1, 0, 240);
  const walls = [0xf3e6cc, 0xe9cfa0, 0xf0dcd0, 0xdfe2d2] as const, roofs = [0xb5573a, 0xa34a35, 0xc46a45] as const;
  const near = (x: number) => Math.abs(x - HERO_X) < 18;
  const rows = [[-10, 0.62, 13, 0.3], [-4, 0.82, 17, 0.16], [3, 1.05, 23, 0]] as const, churchX = m(at(264, 250, 274));
  for (const [row, [dy, s, step, fog]] of rows.entries()) {
    if (row === 1) church(kit, churchX, slope(churchX) - 5, at(1.25, 1.1, 1.4));
    for (let x = 40 + rng() * 10; x < 318; x += step * (0.85 + rng() * 0.7)) if (!near(x) && rng() < 0.9) house(kit, x, slope(x) + dy + rng() * 1.4, s * (0.85 + rng() * 0.3), { wall: walls[Math.floor(rng() * 4)], roof: roofs[Math.floor(rng() * 3)], beams: row > 0 && rng() < 0.55, fog });
    treeline(mid, rng, { from: 20, to: 336, step: 30, size: 8 + row * 3, yAt: (x) => slope(x) + dy + 1.6, colors: [c(0x4f7a48, fog), c(0x6a9150, fog)], lit: c(0xc3d27c, fog), sun, alpha: 1, pines: 0.2 });
  }
  for (const [from, to] of [[-190, 34], [320, W + 190]] as const) for (const [dy, size] of [[-4, 20], [3, 26]] as const) treeline(mid, rng, { from, to, step: 12, size, yAt: (x) => slope(x) + dy, colors: [c(0x40694a), c(0x5b8348)], lit: c(0xb5c870), sun, alpha: 0.98 });
  if (night < 0.9) smoke(kit, m(118), 142, 0.8);
  mid.ellipse(HERO_X, 168, 130, 2).fill({ color: dark, alpha: 0.05 });
  return back;
};

function church({ mid, c, sun, night, stones: { dark } }: Kit, x: number, y: number, s: number) {
  const wall = c(0xf6ecd8, 0.06), roof = c(0xa84e38, 0.06), copper = c(0x5f9a8a, 0.06), shade = { color: dark, alpha: 0.18 }, lamp = lerpColor(c(0x59636b), 0xffdc8a, 0.25 + night * 0.75);
  mid.rect(x + 3 * s, y - 9 * s, 17 * s, 9 * s).fill(wall).poly([x + 2 * s, y - 8.6 * s, x + 4 * s, y - 15 * s, x + 18.5 * s, y - 15 * s, x + 21 * s, y - 8.6 * s]).fill(roof);
  for (const dx of [6, 10, 14]) mid.rect(x + dx * s, y - 7 * s, 1.4 * s, 4 * s).fill(lamp).circle(x + (dx + 0.7) * s, y - 7 * s, 0.7 * s).fill(lamp);
  mid.rect(x - 3.6 * s, y - 25 * s, 7.2 * s, 25 * s).fill(wall).rect(sun < 0 ? x + 0.8 * s : x - 3.6 * s, y - 25 * s, 2.8 * s, 25 * s).fill(shade);
  mid.rect(x - 4 * s, y - 25.5 * s, 8 * s, 0.8 * s).fill(c(0xd6c4a2)).rect(x - 4 * s, y - 16 * s, 8 * s, 0.6 * s).fill(c(0xd6c4a2)).circle(x, y - 19.6 * s, 1.9 * s).fill(c(0x3c4a58)).circle(x, y - 19.6 * s, 1.4 * s).fill(c(0xf4e6bd)).rect(x - 0.8 * s, y - 13 * s, 1.6 * s, 3.4 * s).fill(lamp);
  // The onion.
  mid.moveTo(x - 3.9 * s, y - 25.4 * s).quadraticCurveTo(x - 2.4 * s, y - 27 * s, x - 2.6 * s, y - 28 * s).quadraticCurveTo(x - 5.4 * s, y - 31 * s, x - 2.2 * s, y - 34 * s).quadraticCurveTo(x - 0.6 * s, y - 35.4 * s, x, y - 39 * s).quadraticCurveTo(x + 0.6 * s, y - 35.4 * s, x + 2.2 * s, y - 34 * s).quadraticCurveTo(x + 5.4 * s, y - 31 * s, x + 2.6 * s, y - 28 * s).quadraticCurveTo(x + 2.4 * s, y - 27 * s, x + 3.9 * s, y - 25.4 * s).closePath().fill(copper)
    .ellipse(x + sun * 1.5 * s, y - 31.2 * s, 0.8 * s, 2 * s).fill({ color: c(0xd8f0e0), alpha: 0.5 }).rect(x - 0.2 * s, y - 42.5 * s, 0.4 * s, 4 * s).fill(c(0xd9b45c)).rect(x - 1 * s, y - 41.5 * s, 2 * s, 0.4 * s).fill(c(0xd9b45c));
}

/** The open lake with its many wooded islands. */
export const islands: Scene = (kit) => {
  const { garden, mid, c, at, pick, rng, sun, m, light, shape: { bank } } = kit, top = 140, k = at(1, 0, 6);
  const shore: Line = (x) => top - 4 - 2.4 * Math.sin(x * 0.023 + k) - 1.2 * Math.sin(x * 0.07);
  farShore(garden, rng, shore, sun, light, top + 3);
  openWater(kit, top, 200, 0x8fbfd0, 0x2f6f8f);
  mirrored(mid, top, (x) => shore(x) - 7, 0.9, c(0x3a6258), 0.26);
  const move = at(0, -14, 14);
  for (const [plain, y, half, trees, fog] of [[150, 142.5, 16, 7, 0.45], [214, 143, 22, 7, 0.42], [92, 143.4, 20, 8, 0.38], [286, 144, 26, 8, 0.36], [20, 145, 30, 9, 0.32], [196, 147, 11, 9, 0.26], [122, 148, 16, 11, 0.22], [248, 150, 20, 13, 0.14], [150, 152.5, 8, 9, 0.1], [84, 154, 22, 16, 0.04], [300, 156, 24, 18, 0]] as const) islet(kit, m(plain + move * (0.4 + rng())), y, half * at(1, 0.75, 1.2), trees, fog);
  kit.onBanks(() => {
    // Bare rocks that the ice has rounded, and a red cabin at the water.
    for (const [plain, dy, r] of [[136, 1.5, 5], [128, 3, 3], [216, 1.5, 4.4], [225, 3, 6], [238, 2, 3]] as const) boulder(mid, m(plain + at(0, -5, 5)), bank(m(plain)) + dy, r, kit.stones, sun, false);
    const x = m(at(108, 98, 116));
    house(kit, x, bank(x) + 4, 1, { wall: pick(2) ? 0x8a6a48 : 0xa8402f, roof: 0x4f4a48 });
  });
  return (x) => shore(x) - 4;
};

/** From a bare hill one looks over woods and lakes without an end. */
export const fell: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, sky, white, day, shape: { bank } } = kit, k = at(0.6, 0, 6), top = 128;
  const hills: Line = (x) => top - 5 - 6 * Math.sin(x * 0.012 + k) ** 2 - 2 * Math.sin(x * 0.04 + k);
  range(far, hills, c(0x6c8f94, 0.45), 1, 0, 182);
  range(far, (x) => top + 2 - 3 * Math.sin(x * 0.019 + 2 + k), c(0x53786f, 0.34), 1, 0, 182);
  for (let i = 0; i < 9; i++) range(mid, (x) => 133 + i * 6 + Math.sin(x * 0.03 + i * 2) * (0.6 + i * 0.2), c(lerpColor(0x527a66, 0x37624a, i / 8), 0.34 - i * 0.042), 1, 0, 240);
  // Lakes lie in the woods like pieces of the sky.
  const shine = lerpColor(sky(0.8), white, 0.25 * day), lakes = Array.from({ length: 15 }, (_, i) => {
    const t = (i + 0.5) / 15, y = 134 + t ** 1.25 * 40, side = i % 2 ? 1 : -1;
    return { x: HERO_X + side * (8 + rng() * (i % 3 ? 130 : 60)) + at(0, -20, 20), y, wide: (16 + rng() * 26) * (0.5 + t * 1.1), high: (0.9 + t * 3.4) * (0.7 + rng() * 0.5), turn: rng() * 6 };
  });
  for (const { x, y, wide: w, high: h, turn } of lakes) {
    const points: number[] = [];
    for (let a = 0; a < 26; a++) { const on = (a / 26) * Math.PI * 2, r = 1 + 0.2 * Math.sin(on * 3 + turn) + 0.12 * Math.sin(on * 5 + turn * 2); points.push(x + Math.cos(on) * w * r, y + Math.sin(on) * h * r); }
    mid.poly(points).fill(lerpColor(shine, c(0x4f86a0), 0.25)).ellipse(x + sun * w * 0.2, y - h * 0.2, w * 0.5, h * 0.35).fill({ color: white, alpha: 0.22 + 0.2 * day });
  }
  const wet = (x: number, y: number) => lakes.some((lake) => ((x - lake.x) / (lake.wide * 1.04)) ** 2 + ((y - lake.y - 0.6) / (lake.high * 1.15)) ** 2 < 1);
  const dark = [0x2f5a48, 0x3b6b4c, 0x487a55].map((color) => color);
  for (let i = 0; i < 2100; i++) {
    const t = (i / 2100) ** 0.8, y = 133 + t * 46, h = 1.6 + t * 5.4, x = -150 + rng() * (W + 300), fog = 0.36 * (1 - t);
    if (wet(x, y)) continue;
    mid.poly([x - h * 0.26, y, x, y - h, x + h * 0.26, y]).fill({ color: c(dark[i % 3], fog), alpha: 0.95 });
    if (i % 2) mid.poly([x, y - h, x + sun * h * 0.26, y, x + sun * h * 0.04, y]).fill({ color: c(0x9db878, fog), alpha: 0.42 });
  }
  kit.onBanks(() => {
    // Heather, stones and a cairn on the hill.
    shrubs(kit, 170, -150, W + 150, (x) => bank(x) - 0.5, 10, 2.1, c(0x8a4f6d), c(0xd79ab8));
    for (const [plain, r] of [[124, 5], [116, 3], [232, 6], [243, 3.4], [84, 4]] as const) boulder(mid, m(plain + at(0, -8, 8)), bank(m(plain)) + 3, r, kit.stones, sun);
    const x = m(at(258, 246, 268)), y = bank(x) + 3;
    for (const [i, r] of [6, 5, 4.2, 3.3, 2.4].entries()) boulder(mid, x + Math.sin(i * 2) * 0.6, y - i * 3.2, r, kit.stones, sun, false);
  });
  return hills;
};

/** A cabin of logs in the pine wood, with a tent of wood beside it. */
export const cabin: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, night, stones: { dark }, shape: { bank } } = kit, k = at(0.5, 0, 6), back: Line = (x) => 142 - 4 * Math.sin(x * 0.02 + k);
  treeline(far, rng, { ...wide, step: 5, size: 20, yAt: back, colors: [c(0x3c6a5c, 0.5), c(0x4b7762, 0.5)], sun, alpha: 0.9, pines: 0.9 });
  range(far, back, c(0x5c7f58, 0.3), 1, 2, 184);
  hazeUnder(far, (x) => back(x) - 12, kit.haze, 0.07, 0, 4, 184);
  const floor: Line = (x) => 160 - 3 * beside(x) + Math.sin(x * 0.06 + k) * 0.7;
  range(mid, floor, c(0x6f8f4f), 1, 0, 240);
  for (const [size, step, fog, gap, dy] of [[38, 9, 0.32, 14, -3], [52, 13, 0.16, 34, 0], [68, 20, 0, 82, 4]] as const) for (const side of [-1, 1]) {
    const from = HERO_X + side * gap, to = HERO_X + side * 360;
    treeline(mid, rng, { from: Math.min(from, to), to: Math.max(from, to), step, size, yAt: (x) => floor(x) + dy, colors: [c(0x2c5a48, fog), c(0x3a6b4f, fog)], lit: c(0xa6bf78, fog), sun, alpha: 0.98, pines: 0.9 });
  }
  kit.onBanks(() => {
    const x = m(at(264, 250, 272)), y = bank(x) + 5, s = at(1.35, 1.2, 1.45), wood = c(0x8f6a45), lit = c(0xd9b380), gap = c(0x4a3524), lamp = lerpColor(c(0x4a5560), 0xffd47a, 0.35 + night * 0.65);
    mid.ellipse(x, y + 0.6, 23 * s, 2.2).fill({ color: dark, alpha: 0.35 });
    for (let i = 0; i < 7; i++) {
      // Logs that cross at the corners.
      const ly = y - 1.1 * s - i * 1.75 * s;
      mid.roundRect(x - 16.5 * s, ly - 0.9 * s, 33 * s, 1.7 * s, 0.8 * s).fill(wood).rect(x - 16 * s, ly - 0.75 * s, 32 * s, 0.5 * s).fill({ color: lit, alpha: 0.5 }).rect(x - 16 * s, ly + 0.62 * s, 32 * s, 0.35 * s).fill({ color: gap, alpha: 0.7 });
      for (const end of [-14.6, 14.6]) mid.circle(x + end * s, ly, 0.95 * s).fill(lit).circle(x + end * s, ly, 0.5 * s).fill(wood);
    }
    mid.rect(x - 3 * s, y - 9 * s, 5 * s, 9 * s).fill(gap).rect(x - 2.6 * s, y - 8.6 * s, 4.2 * s, 8.6 * s).fill(c(0x6f4d33));
    for (const wx of [-10.5, 6]) mid.rect(x + wx * s, y - 8.6 * s, 5 * s, 4.4 * s).fill(c(0xf2ead8)).rect(x + (wx + 0.6) * s, y - 8 * s, 3.8 * s, 3.2 * s).fill(lamp).rect(x + (wx + 2.3) * s, y - 8 * s, 0.4 * s, 3.2 * s).fill(c(0xf2ead8));
    // Turf grows on the roof.
    mid.poly([x - 20 * s, y - 11.6 * s, x - 13 * s, y - 21 * s, x + 13 * s, y - 21 * s, x + 20 * s, y - 11.6 * s]).fill(c(0x5f7f3f)).rect(x - 20 * s, y - 12.2 * s, 40 * s, 1.3 * s).fill(gap);
    for (let i = 0; i < 120; i++) { const t = rng(), gx = x + (rng() * 2 - 1) * (13 + 6.6 * t) * s, gy = y - (21 - t * 8.8) * s; mid.poly([gx - 0.3, gy, gx + (rng() - 0.4) * 1.6, gy - 2.1 * s, gx + 0.3, gy]).fill(c(i % 3 ? 0x86a24f : 0xbfca70)); }
    mid.rect(x + 7 * s, y - 26 * s, 3.4 * s, 7 * s).fill(c(0x8f8a84)).rect(x + 6.6 * s, y - 26.4 * s, 4.2 * s, 1 * s).fill(c(0x5c5854));
    smoke(kit, x + 8.6 * s, y - 27 * s, 1.1);
    if (night > 0) softGlow(mid, x, y - 6 * s, 26 * s, 0xfdd07a, night * 0.26);
    for (let i = 0; i < 12; i++) { const wx = x - side(kit) * (22 + (i % 4) * 2) * s, wy = y - 1 - Math.floor(i / 4) * 2.1 * s; mid.circle(wx, wy, 1.05 * s).fill(lit).circle(wx, wy, 0.55 * s).fill(wood); }
    kota(kit, m(at(88, 76, 98)), 1);
  });
  return back;
};
const side = ({ shape }: Kit) => shape.side;

/** A tent of split trunks that the Sami built, with the fire inside. */
function kota({ mid, c, sun, night, shape: { bank }, stones: { dark } }: Kit, x: number, s: number) {
  const y = bank(x) + 4;
  mid.ellipse(x, y + 0.4, 13 * s, 1.8 * s).fill({ color: dark, alpha: 0.35 });
  for (let i = 0; i < 11; i++) { const u = (i / 10) * 2 - 1, n = ((i + 1) / 10) * 2 - 1; if (i < 10) mid.poly([x + u * 11 * s, y + (1 - u * u) * 1.2, x + n * 11 * s, y + (1 - n * n) * 1.2, x + n * 1.6 * s, y - 22 * s, x + u * 1.6 * s, y - 22 * s]).fill(c(i % 2 ? 0x9a744c : 0x80603f)); }
  mid.poly([x - sun * 1 * s, y + 1, x - sun * 11 * s, y, x - sun * 1.6 * s, y - 22 * s]).fill({ color: dark, alpha: 0.24 });
  for (const dx of [-3, -1, 1.4, 3.2]) mid.poly([x - dx * 0.3 * s - 0.3, y - 21 * s, x + dx * s, y - 26 * s, x - dx * 0.3 * s + 0.5, y - 21 * s]).fill(c(0x5c4430));
  mid.poly([x - 2.6 * s, y + 1, x - 1.4 * s, y - 10 * s, x + 1.4 * s, y - 10 * s, x + 2.6 * s, y + 1]).fill(lerpColor(c(0x3a2a20), 0xffb55a, 0.25 + night * 0.6));
  if (night > 0) softGlow(mid, x, y - 4 * s, 13 * s, 0xffb55a, night * 0.34);
}

/** On the stones under the cliffs, with the sea between them. */
export const foot: Scene = (kit) => {
  const { mid, c, at, rng, sun, m, side: way, white, shape: { bank } } = kit, top = 145;
  openWater(kit, top, 200, 0x8fb9bd, 0x2f7480, 0.45);
  seaCliffs(kit, top, [[m(232), at(26, 20, 32), 0.55, 1], [m(252), at(42, 34, 50), 0.38, 3], [m(272), at(66, 54, 76), 0.2, 6], [m(300), at(104, 84, 122), 0.04, 12]], way);
  seaCliffs(kit, top, [[m(112), at(38, 28, 46), 0.42, 2], [m(84), at(78, 60, 92), 0.14, 7], [m(48), at(118, 96, 140), 0, 13]], -way);
  // Towers that the sea has cut off from the land.
  for (const [plain, high, half, fog, dy] of [[196, 22, 4, 0.4, 2], [150, 36, 6, 0.2, 6], [216, 15, 3.4, 0.12, 8]] as const) {
    const x = m(plain + at(0, -6, 6)), y = top + dy, tall = high * at(1, 0.8, 1.25), left: number[] = [], right: number[] = [];
    const tip = (rng() - 0.5) * half * 1.4;
    for (let i = 0; i <= 9; i++) { const t = i / 9, w = half * (1.5 - t * 0.95 + 0.34 * Math.sin(t * 9 + high)), lean = tip * t * t; left.push(x + lean - w * (0.8 + rng() * 0.3), y - t * tall * (0.94 + rng() * 0.05)); right.unshift(x + lean + w * (0.8 + rng() * 0.3), y - t * tall); }
    const sunny = sun < 0 ? left : right, split = Array.from({ length: 10 }, (_, i) => [x + tip * (i / 9) ** 2 + Math.sin(i * 1.9) * half * 0.2, y - (i / 9) * tall * 0.97]);
    mid.poly([...left, ...right]).fill(c(0x6a645c, fog)).poly([...sunny, ...(sun < 0 ? split.slice().reverse() : split).flat()]).fill({ color: c(0xcdb896, fog), alpha: 0.42 });
    for (let t = 0.1 + rng() * 0.06; t < 0.9; t += 0.07 + rng() * 0.1) { const w = half * (1.3 - t * 0.9), cx = x + tip * t * t; mid.poly([cx - w, y - t * tall, cx, y - t * tall - 0.5, cx + w * (0.3 + rng() * 0.7), y - t * tall + 0.3, cx, y - t * tall + 0.3]).fill({ color: c(0x33373d, fog), alpha: 0.55 }); }
    mid.ellipse(x + tip, y - tall * 0.99, half * 0.75, 1.2).fill(c(0x86a055, fog));
    surf(mid, rng, x - half * 2, x + half * 2, y, white, 0.9);
  }
  for (let row = 0; row < 3; row++) surf(mid, rng, -200, W + 200, 160 + row * 5, white, 0.3 + row * 0.12);
  kit.onBanks(() => {
    for (let i = 0; i < 34; i++) { const x = -60 + rng() * (W + 120); if (Math.abs(x - HERO_X) > 22) boulder(mid, x, bank(x) - 0.5 + rng() * 5, 1.6 + rng() * 4.4, kit.stones, sun, rng() < 0.3); }
  });
  return (x) => top - 4 + 0 * x;
};

/** Bare limestone full of cracks, where flowers grow, and a tomb of the Stone Age. */
export const karren: Scene = (kit) => {
  const { far, mid, c, at, rng, sun, m, stones: { dark }, shape: { bank } } = kit, k = at(0.7, 0, 6);
  // Grey hills with steps, like a pile of plates.
  for (const [base, high, fog, turn] of [[142, 24, 0.42, 0], [150, 17, 0.2, 2.4]] as const) {
    const line: Line = (x) => base - high * (0.5 + 0.5 * Math.sin(x * 0.014 + k + turn)) ** 1.3 - 1.2 * Math.sin(x * 0.07 + turn);
    range(far, line, c(0xa9aca4, fog), 1, 0, 184);
    for (let i = 1; i < 9; i++) { const step: Line = (x) => line(x) + i * 2.5 + (1 - (base - line(x)) / high) * i * 0.6; range(far, step, c(i % 2 ? 0x8f948e : 0xbcbdb0, fog), 0.62, 0, 184); range(far, step, c(0x7f9a62, fog), 0.14, 1, 184); }
    hazeUnder(far, line, kit.haze, 0.03, 8, 3, 184);
  }
  const plain: Line = (x) => 157 + 0.8 * Math.sin(x * 0.03 + k);
  range(mid, plain, c(0x6a7a5a), 1, 0, 240);
  // Slabs with green cracks between them, each row nearer and larger than the one behind.
  const rows = 15, cell = 0.62, joint = (row: number, i: number) => { const a = Math.sin(row * 127.1 + i * 311.7) * 43758.5, b = Math.sin(row * 269.5 + i * 183.3) * 43758.5; return { wx: (i + (a - Math.floor(a) - 0.5) * 0.62 + (row % 2) * 0.5) * cell, z: 2.6 * 0.9 ** (row + (b - Math.floor(b) - 0.5) * 0.55) }; };
  const seen = ({ wx, z }: { wx: number; z: number }) => ({ x: HERO_X + 6 + (wx * 34) / z, y: 142 + 40 / z });
  for (let row = 0; row < rows; row++) for (let i = -40; i < 40; i++) {
    const corners = [joint(row, i), joint(row, i + 1), joint(row + 1, i + 1), joint(row + 1, i)].map(seen), mx = corners.reduce((sum, p) => sum + p.x, 0) / 4, my = corners.reduce((sum, p) => sum + p.y, 0) / 4, size = (my - 142) / 20;
    if (mx < -200 || mx > W + 200) continue;
    const inset = (part: number, dy = 0) => corners.flatMap((p) => [mx + (p.x - mx) * part, my + (p.y - my) * part + dy]), tone = rng();
    mid.poly(inset(0.95, 0.5 * size)).fill({ color: dark, alpha: 0.6 }).poly(inset(0.92)).fill(c(tone < 0.4 ? 0xaeb0a8 : tone < 0.75 ? 0x9da19b : 0xc2c1b4));
    mid.poly([corners[0], corners[1]].flatMap((p) => [mx + (p.x - mx) * 0.9, my + (p.y - my) * 0.9]).concat([mx + (corners[1].x - mx) * 0.6, my + (corners[1].y - my) * 0.3, mx + (corners[0].x - mx) * 0.7, my + (corners[0].y - my) * 0.35])).fill({ color: c(0xf4f0e0), alpha: 0.34 });
    if (rng() < 0.3) mid.ellipse(mx, my, 1.6 * size, 0.4 * size).fill({ color: dark, alpha: 0.24 });
    if (rng() < 0.2) for (let k = 0; k < 5; k++) mid.circle(corners[1].x + (rng() - 0.5) * 2 * size, corners[1].y + (rng() - 0.5) * size, 0.34 * size).fill(c([0x4f6fd0, 0xe06aa0, 0xf4f0e0][row % 3]));
  }
  // A wall of stones without mortar crosses the field.
  for (let x = -190; x < W + 190; x += 2.6) { const y = plain(x) + 1.4; for (let i = 0; i < 3; i++) mid.ellipse(x + (i % 2) * 1.3, y - i * 1.4, 1.5 + rng() * 0.5, 0.9).fill(c([0x8d908a, 0xaeb0a6, 0x757a78][Math.floor(rng() * 3)])); }
  kit.onBanks(() => {
    const x = m(at(266, 252, 276)), y = bank(x) + 3, s = at(1, 0.9, 1.15), slab = c(0xa2a49c), shine = c(0xe4e0cc);
    mid.ellipse(x, y + 0.8, 19 * s, 2.2).fill({ color: dark, alpha: 0.4 }).rect(x - 6 * s, y - 11 * s, 12 * s, 11 * s).fill({ color: c(0x3a3f42), alpha: 0.85 });
    for (const [dx, w, h] of [[-8.6, 3, 12.4], [5.4, 3.2, 13.6], [-2, 2.2, 10]] as const) mid.poly([x + dx * s, y, x + (dx + 0.5) * s, y - h * s, x + (dx + w - 0.3) * s, y - (h + 0.4) * s, x + (dx + w) * s, y]).fill(c(0x8b8e88)).poly([x + (dx + (sun > 0 ? w * 0.55 : 0)) * s, y, x + (dx + (sun > 0 ? w * 0.5 : 0.4)) * s, y - h * s, x + (dx + (sun > 0 ? w - 0.3 : w * 0.45)) * s, y - h * s, x + (dx + (sun > 0 ? w : w * 0.45)) * s, y]).fill({ color: shine, alpha: 0.45 });
    mid.poly([x - 15 * s, y - 11.6 * s, x - 12 * s, y - 14.6 * s, x + 4 * s, y - 17.6 * s, x + 16 * s, y - 18 * s, x + 15 * s, y - 14.6 * s, x - 2 * s, y - 12 * s]).fill(slab).poly([x - 14 * s, y - 12.8 * s, x - 12 * s, y - 14.6 * s, x + 4 * s, y - 17.6 * s, x + 16 * s, y - 18 * s, x + 4 * s, y - 15.8 * s]).fill({ color: shine, alpha: 0.6 });
    for (const [plainX, r] of [[112, 7], [124, 4], [98, 4.6], [222, 4]] as const) boulder(mid, m(plainX + at(0, -8, 8)), bank(m(plainX)) + 2, r, kit.stones, sun);
  });
  return (x) => 142 - 20 * (0.5 + 0.5 * Math.sin(x * 0.014 + k)) ** 1.3;
};

/** An old watchtower where the land ends. */
export const tower: Scene = (kit) => {
  const { mid, c, at, rng, sun, m, side: way, night, stones: { dark, lit }, shape: { bank } } = kit, top = 143;
  openWater(kit, top, 200, 0x8fb9c4, 0x2b6f86, 0.6);
  for (const [plain, half, high, fog] of [[130, 24, 4, 0.5], [92, 15, 2.6, 0.45]] as const) { const x = m(plain); mid.moveTo(x - half, top + 1).quadraticCurveTo(x - half * 0.3, top - high * 2, x + half * 0.4, top - high * 0.8).quadraticCurveTo(x + half * 0.8, top - high * 0.5, x + half, top + 1).closePath().fill(c(0x6f8578, fog)); }
  seaCliffs(kit, top, [[m(206), at(16, 12, 20), 0.6, 0.6], [m(222), at(25, 20, 31), 0.46, 2], [m(240), at(38, 30, 46), 0.3, 4], [m(262), at(54, 44, 64), 0.12, 8]], way);
  cloudSea(kit.garden, kit.light, rng, sun, kit.far, 138, 142, 1, 9, 0.02);
  surf(mid, rng, -200, W + 200, 158, kit.white, 0.24);
  kit.onBanks(() => {
    const x = m(at(86, 74, 98)), y = bank(x) + 4, s = at(1.15, 1, 1.3), stone = c(0x9b958a), gap = c(0x56534f), lamp = lerpColor(c(0x3c4248), 0xffd47a, 0.1 + night * 0.85);
    // The tower and its broken wall.
    mid.ellipse(x, y + 0.8, 17 * s, 2).fill({ color: dark, alpha: 0.35 });
    mid.poly([x + 6 * s * way, y, x + 6 * s * way, y - 9 * s, x + 12 * s * way, y - 7.4 * s, x + 17 * s * way, y - 8 * s, x + 21 * s * way, y - 4 * s, x + 26 * s * way, y - 3 * s, x + 28 * s * way, y]).fill(stone);
    mid.rect(x - 8 * s, y - 30 * s, 16 * s, 30 * s).fill(stone).poly([x - 9 * s, y, x - 8 * s, y - 8 * s, x + 8 * s, y - 8 * s, x + 9 * s, y]).fill(stone);
    for (let i = 0; i < 6; i++) { const w = 16 / 6; mid.rect(x + (-8 + i * w) * s, y - 30 * s, w * s + 0.1, 30 * s).fill(sun * (i - 2.5) > 0 ? { color: lit, alpha: 0.07 * Math.abs(i - 2.5) * 2 } : { color: dark, alpha: 0.07 * Math.abs(i - 2.5) * 2 }); }
    for (let row = 0; row < 18; row++) for (let i = 0; i < 6; i++) if (rng() < 0.5) mid.rect(x + (-7.8 + i * 2.6 + (row % 2) * 1.2) * s, y - (1.4 + row * 1.66) * s, (1.4 + rng()) * s, 0.9 * s).fill({ color: rng() < 0.5 ? lit : gap, alpha: 0.2 });
    for (let i = 0; i < 5; i++) mid.rect(x + (-9 + i * 3.9) * s, y - 34.4 * s, 2.4 * s, 3 * s).fill(stone);
    mid.rect(x - 9 * s, y - 31.8 * s, 18 * s, 2.4 * s).fill(stone).rect(x - 9 * s, y - 29.6 * s, 18 * s, 0.7 * s).fill({ color: gap, alpha: 0.7 });
    for (const [dx, dy] of [[-0.7, 24], [2.6, 15], [-3.4, 12]] as const) mid.rect(x + dx * s, y - dy * s, 1.5 * s, 3.4 * s).fill(lamp);
    mid.rect(x - 2 * s, y - 5.6 * s, 4 * s, 5.6 * s).circle(x, y - 5.6 * s, 2 * s).fill(gap);
    for (let i = 0; i < 26; i++) mid.ellipse(x + (rng() * 2 - 1) * 8 * s, y - rng() ** 2 * 20 * s, 1.5, 1).fill({ color: c(0x5f7f45), alpha: 0.7 });
    if (night > 0) softGlow(mid, x, y - 22 * s, 12 * s, 0xfdd07a, night * 0.34);
    for (const [plain, r] of [[222, 6], [233, 3.6], [212, 3], [128, 4]] as const) boulder(mid, m(plain), bank(m(plain)) + 3, r, kit.stones, sun);
  });
  return (px) => top - 12 * soft(((px - m(206)) * way) / 60) - 3;
};
