export type Palette = {
  night: boolean;
  sky: readonly [number, number, number, number];
  daySky?: readonly [number, number, number, number];
  sunCore: number;
  sunHalo: number;
  sunbeam: number;
  cloud: number;
  farHill: number;
  farTree: number;
  midHill: number;
  midContour: number;
  meadow: number;
  meadowShadow: number;
  meadowContour: number;
  mound: number;
  moundHighlight: number;
  pebble: number;
  trunk: number;
  trunkShadow: number;
  trunkHighlight: number;
  foliageDeep: number;
  foliageMid: number;
  foliageLight: number;
  foliageSun: number;
  blossomInt: number;
  blossomProf: number;
  sakuraMid: number;
  sakuraLight: number;
  bird: number;
  butterfly: number;
  mote: number;
  grass: number;
  flower: number;
};

export const PALETTES: Record<"warm" | "minimal" | "sakura" | "forest" | "tarot" | "solo", Palette> = {
  warm: {
    night: false,
    sky: [0xf7f2e7, 0xf2ead9, 0xebe0ca, 0xe4d6bc],
    sunCore: 0xfffcf2,
    sunHalo: 0xf6deab,
    sunbeam: 0xfff8e6,
    cloud: 0xfffdf8,
    farHill: 0xd9dec9,
    farTree: 0xc5ceb5,
    midHill: 0xc4d0b2,
    midContour: 0xaab996,
    meadow: 0xb7c69d,
    meadowShadow: 0x9db081,
    meadowContour: 0x95a87a,
    mound: 0x7c644d,
    moundHighlight: 0x967b60,
    pebble: 0xb2a594,
    trunk: 0x5c4636,
    trunkShadow: 0x413024,
    trunkHighlight: 0x7d624d,
    foliageDeep: 0x1d4b3a,
    foliageMid: 0x2d6a4f,
    foliageLight: 0x43936e,
    foliageSun: 0x7bc99f,
    blossomInt: 0xf6cf65,
    blossomProf: 0xf1b262,
    sakuraMid: 0xe89c8d,
    sakuraLight: 0xfbe5dd,
    bird: 0x57534e,
    butterfly: 0xf6cf65,
    mote: 0xfbe5a4,
    grass: 0x4b7f5d,
    flower: 0xfffaf0,
  },
  minimal: {
    night: false,
    sky: [0xf8fafc, 0xf1f5f9, 0xe7eef6, 0xdce6f2],
    sunCore: 0xffffff,
    sunHalo: 0xbae6fd,
    sunbeam: 0xf0f9ff,
    cloud: 0xffffff,
    farHill: 0xcbd5e1,
    farTree: 0xb6c4d4,
    midHill: 0xbcd3c7,
    midContour: 0x9ab9aa,
    meadow: 0xa7cbb9,
    meadowShadow: 0x89b49f,
    meadowContour: 0x7aa590,
    mound: 0x64748b,
    moundHighlight: 0x7c8ea6,
    pebble: 0x94a3b8,
    trunk: 0x475569,
    trunkShadow: 0x334155,
    trunkHighlight: 0x64748b,
    foliageDeep: 0x115e59,
    foliageMid: 0x0f766e,
    foliageLight: 0x14b8a6,
    foliageSun: 0x5eead4,
    blossomInt: 0x38bdf8,
    blossomProf: 0xfbbf24,
    sakuraMid: 0xf472b6,
    sakuraLight: 0xfce7f3,
    bird: 0x334155,
    butterfly: 0x38bdf8,
    mote: 0x7dd3fc,
    grass: 0x15803d,
    flower: 0xffffff,
  },
  sakura: {
    night: false,
    sky: [0xfdf5f3, 0xfbe9e5, 0xf7dbd5, 0xf1cbc5],
    sunCore: 0xfffaf7,
    sunHalo: 0xf7c5bd,
    sunbeam: 0xfff0ec,
    cloud: 0xfffafa,
    farHill: 0xe6d5d8,
    farTree: 0xd9c0c6,
    midHill: 0xd3cec1,
    midContour: 0xb9b0a0,
    meadow: 0xc4ccb4,
    meadowShadow: 0xa9b396,
    meadowContour: 0x9da888,
    mound: 0x7b5c58,
    moundHighlight: 0x98746f,
    pebble: 0xbba8a4,
    trunk: 0x5b4145,
    trunkShadow: 0x3d2a2d,
    trunkHighlight: 0x7c5b60,
    foliageDeep: 0x265947,
    foliageMid: 0x3b7a61,
    foliageLight: 0x63a688,
    foliageSun: 0x95cfb4,
    blossomInt: 0xe88d9c,
    blossomProf: 0xf3b391,
    sakuraMid: 0xe27c90,
    sakuraLight: 0xfde2e6,
    bird: 0x664c50,
    butterfly: 0xf7b2bd,
    mote: 0xf9cbd3,
    grass: 0x4f8465,
    flower: 0xfff4f5,
  },
  forest: {
    night: true,
    sky: [0x0d1714, 0x12221c, 0x192f27, 0x213c32],
    daySky: [0x5d7870, 0x769188, 0x91aba1, 0xadc2b8],
    sunCore: 0xecfdf5,
    sunHalo: 0x6ee7b7,
    sunbeam: 0x34d399,
    cloud: 0x1f382f,
    farHill: 0x193129,
    farTree: 0x25473b,
    midHill: 0x142b23,
    midContour: 0x2b5445,
    meadow: 0x173529,
    meadowShadow: 0x0e241b,
    meadowContour: 0x2d5e4a,
    mound: 0x362f2a,
    moundHighlight: 0x4d433b,
    pebble: 0x576b61,
    trunk: 0x473a32,
    trunkShadow: 0x2c241e,
    trunkHighlight: 0x635247,
    foliageDeep: 0x123c2d,
    foliageMid: 0x1d5e46,
    foliageLight: 0x2d8764,
    foliageSun: 0x6ee7b7,
    blossomInt: 0x6ee7b7,
    blossomProf: 0xfde68a,
    sakuraMid: 0xf9a8d4,
    sakuraLight: 0xfce7f3,
    bird: 0xb8cec0,
    butterfly: 0xa7f3d0,
    mote: 0xa7f3d0,
    grass: 0x2a7a58,
    flower: 0xd1fae5,
  },
  tarot: {
    night: true,
    sky: [0x140e20, 0x1c132d, 0x25193a, 0x2e2047],
    daySky: [0x6b6382, 0x847c9c, 0x9e97b3, 0xb9b2c9],
    sunCore: 0xfbf2d8,
    sunHalo: 0xd4af37,
    sunbeam: 0xe6c86e,
    cloud: 0x3a2a54,
    farHill: 0x262244,
    farTree: 0x38325e,
    midHill: 0x1f2737,
    midContour: 0x39445b,
    meadow: 0x1b2b33,
    meadowShadow: 0x121f26,
    meadowContour: 0x2e4a47,
    mound: 0x3d2e35,
    moundHighlight: 0x54404a,
    pebble: 0x635570,
    trunk: 0x4a3843,
    trunkShadow: 0x2c2028,
    trunkHighlight: 0x69505e,
    foliageDeep: 0x153b34,
    foliageMid: 0x235c4d,
    foliageLight: 0x37856d,
    foliageSun: 0x73c4a2,
    blossomInt: 0xf4cf6b,
    blossomProf: 0xe5989b,
    sakuraMid: 0xd48ca8,
    sakuraLight: 0xf7dce8,
    bird: 0xd8c7df,
    butterfly: 0xf4cf6b,
    mote: 0xf8de8c,
    grass: 0x34705b,
    flower: 0xf6e6b4,
  },
  solo: {
    night: true,
    sky: [0x09101c, 0x0e1829, 0x142238, 0x1a2c47],
    daySky: [0x546a82, 0x6b829b, 0x869db3, 0xa4b7c9],
    sunCore: 0xe6fbff,
    sunHalo: 0x22d3ee,
    sunbeam: 0x38bdf8,
    cloud: 0x1d314d,
    farHill: 0x172b42,
    farTree: 0x223d5c,
    midHill: 0x132736,
    midContour: 0x224359,
    meadow: 0x132f38,
    meadowShadow: 0x0d2128,
    meadowContour: 0x1d4d57,
    mound: 0x2c3747,
    moundHighlight: 0x3e4d63,
    pebble: 0x4b5e78,
    trunk: 0x3a4557,
    trunkShadow: 0x242c38,
    trunkHighlight: 0x53637a,
    foliageDeep: 0x0f3d3e,
    foliageMid: 0x16605c,
    foliageLight: 0x22998e,
    foliageSun: 0x67e8f9,
    blossomInt: 0x22d3ee,
    blossomProf: 0xa5b4fc,
    sakuraMid: 0x7dd3fc,
    sakuraLight: 0xe0f2fe,
    bird: 0x9dacc3,
    butterfly: 0x67e8f9,
    mote: 0x67e8f9,
    grass: 0x1f7a70,
    flower: 0xcffafe,
  },
};

export const WITHERED_COLORS = {
  skyTint: 0xe2dcd2,
  trunk: 0x54453a,
  trunkShadow: 0x382d25,
  trunkHighlight: 0x6d5b4d,
  leaf: 0x9c7244,
  leafDark: 0x735130,
};

export const NIGHT_SKY_STOPS: readonly [number, number, number, number] = [0x151c32, 0x1e2744, 0x2b3556, 0x3a4468];

/** The palette of the page's theme. */
export function readThemePalette(): Palette {
  const theme = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
  if (theme === "minimal-white") return PALETTES.minimal;
  if (theme === "sakura-parchment") return PALETTES.sakura;
  if (theme === "forest-moss") return PALETTES.forest;
  if (theme === "tarot-arcana") return PALETTES.tarot;
  if (theme === "solo-dark") return PALETTES.solo;
  return PALETTES.warm;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export function sampleSky(stops: readonly [number, number, number, number], t: number): number {
  const scaled = clamp(t, 0, 1) * 3;
  const idx = Math.min(2, Math.floor(scaled));
  return lerpColor(stops[idx], stops[idx + 1], scaled - idx);
}

export function tintTreeColor(col: number, nightShade: number, mistShift = 0, fog = 0, hazeBase = 0): number {
  const misted = mistShift > 0.01 ? lerpColor(col, 0x8e96ab, mistShift) : col;
  const dimmed = nightShade > 0.01 ? lerpColor(misted, 0x161d2e, nightShade * 0.36) : misted;
  return fog > 0.01 ? lerpColor(dimmed, hazeBase, fog) : dimmed;
}
