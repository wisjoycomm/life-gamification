import type { Application, Container, Graphics } from "pixi.js";
import {
  BEACH_HEADLANDS,
  CLIFF_ISLETS,
  computeCelestial,
  computeMoonPhase,
  generateForestSlots,
  generateMeadowLayout,
  generateProceduralTree,
  getHillCurves,
  MAX_FOREST_TREES,
  sampleFarHillY,
  type BranchSegment,
  type CelestialState,
  type GardenBiome,
  type MeadowLayout,
  type MoonPhaseState,
  type ProceduralTree,
  type TreeSpecies,
} from "./garden-pcg";

export type GardenState = {
  progress: number;
  grown: number;
  grownSeeds: readonly number[];
  grownSpecies?: readonly TreeSpecies[];
  seed: number;
  species: TreeSpecies | "auto";
  variantIndex?: number;
  biome: GardenBiome;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  target: "INT" | "PROF";
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
};

export type GardenController = {
  update: (next: GardenState) => void;
  rustle: (normX?: number, normY?: number) => void;
  destroy: () => void;
};

type Palette = {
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

const PALETTES: Record<"warm" | "minimal" | "sakura" | "forest" | "tarot" | "solo", Palette> = {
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

const WITHERED_COLORS = {
  skyTint: 0xe2dcd2,
  trunk: 0x54453a,
  trunkShadow: 0x382d25,
  trunkHighlight: 0x6d5b4d,
  leaf: 0x9c7244,
  leafDark: 0x735130,
};

const W = 350;
const H = 236;
const HERO_X = 175;
const HERO_Y = 183;

const STARS = [
  [34, 24, 1.1], [72, 42, 0.9], [118, 19, 1.3], [164, 34, 0.8],
  [214, 22, 1.1], [252, 46, 0.9], [308, 28, 1.2], [326, 62, 0.85],
  [48, 68, 0.8], [136, 58, 0.9],
] as const;

type CloudState = { g: Graphics; x: number; y: number; speed: number; scale: number; lobes: number };
type Companion = { root: Container; swayOffset: number; swayAmp: number };
type Mote = { g: Graphics; x: number; y: number; vy: number; phase: number; amp: number; scale: number };
type LeafParticle = { g: Graphics; x: number; y: number; vx: number; vy: number; spin: number; active: boolean; life: number };
type Bird = { g: Graphics; x: number; y: number; speed: number; phase: number; scale: number };

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function sampleSky(stops: readonly [number, number, number, number], t: number): number {
  const scaled = clamp(t, 0, 1) * 3;
  const idx = Math.min(2, Math.floor(scaled));
  return lerpColor(stops[idx], stops[idx + 1], scaled - idx);
}

function readThemePalette(): Palette {
  const theme = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
  if (theme === "minimal-white") return PALETTES.minimal;
  if (theme === "sakura-parchment") return PALETTES.sakura;
  if (theme === "forest-moss") return PALETTES.forest;
  if (theme === "tarot-arcana") return PALETTES.tarot;
  if (theme === "solo-dark") return PALETTES.solo;
  return PALETTES.warm;
}

const NIGHT_SKY_STOPS: readonly [number, number, number, number] = [0x151c32, 0x1e2744, 0x2b3556, 0x3a4468];

function currentHour(state: GardenState): number {
  if (typeof state.hourOverride === "number" && Number.isFinite(state.hourOverride)) {
    return state.hourOverride;
  }
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

function targetMaturity(state: GardenState): number {
  if (state.withered) return 0.55;
  return clamp(state.progress, 0, 1);
}

function targetGhostAlpha(state: GardenState): number {
  return !state.hasSession && !state.withered && state.progress < 0.04 ? 0.18 : 0;
}

function perp(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

function drawTaperedBranch(
  g: Graphics,
  seg: BranchSegment,
  t: number,
  fillCol: number,
  shadowCol: number,
  hiCol: number,
  highlight: boolean,
  posScale = 1,
  girthScale = 1,
) {
  if (t <= 0.02) return;
  const sx0 = seg.x0 * posScale;
  const sy0 = seg.y0 * posScale;
  const scx = seg.cx * posScale;
  const scy = seg.cy * posScale;
  const sx1 = seg.x1 * posScale;
  const sy1 = seg.y1 * posScale;

  const qx0 = sx0 + (scx - sx0) * t;
  const qy0 = sy0 + (scy - sy0) * t;
  const qx1 = scx + (sx1 - scx) * t;
  const qy1 = scy + (sy1 - scy) * t;
  const bx = qx0 + (qx1 - qx0) * t;
  const by = qy0 + (qy1 - qy0) * t;

  const tipTaper = t < 1 ? 0.42 + 0.58 * t : 1;
  const r0 = seg.w0 * 0.5 * girthScale;
  const r1 = (seg.w0 + (seg.w1 - seg.w0) * t) * 0.5 * girthScale * tipTaper;
  const rMid = (r0 + r1) * 0.5;

  const [nx0, ny0] = perp(qx0 - sx0 || bx - sx0, qy0 - sy0 || by - sy0);
  const [nxM, nyM] = perp(bx - sx0, by - sy0);
  const [nx1, ny1] = perp(bx - qx0 || bx - sx0, by - qy0 || by - sy0);

  g.moveTo(sx0 - nx0 * r0, sy0 - ny0 * r0)
    .quadraticCurveTo(qx0 - nxM * rMid, qy0 - nyM * rMid, bx - nx1 * r1, by - ny1 * r1)
    .lineTo(bx + nx1 * r1, by + ny1 * r1)
    .quadraticCurveTo(qx0 + nxM * rMid, qy0 + nyM * rMid, sx0 + nx0 * r0, sy0 + ny0 * r0)
    .closePath()
    .fill(fillCol);

  // Seamless joint cap
  g.circle(bx, by, r1).fill(fillCol);

  // Subtle shadow edge on the right side for depth
  if (seg.depth <= 1) {
    g.moveTo(sx0 + nx0 * r0 * 0.82, sy0 + ny0 * r0 * 0.82)
      .quadraticCurveTo(qx0 + nxM * rMid * 0.82, qy0 + nyM * rMid * 0.82, bx + nx1 * r1 * 0.82, by + ny1 * r1 * 0.82)
      .stroke({ color: shadowCol, width: Math.max(1, r1 * 0.55), cap: "round", alpha: 0.52 });
  }

  // Sunlit rim on upper-left of trunk/primary boughs
  if (highlight && seg.depth <= 1) {
    g.moveTo(sx0 - nx0 * r0 * 0.78, sy0 - ny0 * r0 * 0.78)
      .quadraticCurveTo(qx0 - nxM * rMid * 0.78, qy0 - nyM * rMid * 0.78, bx - nx1 * r1 * 0.78, by - ny1 * r1 * 0.78)
      .stroke({ color: hiCol, width: Math.max(0.9, r1 * 0.35), cap: "round", alpha: 0.65 });
  }
}

function drawRotatedDab(g: Graphics, x: number, y: number, rx: number, ry: number, rot: number, color: number, alpha = 1) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    pts.push(x + lx * c - ly * s, y + lx * s + ly * c);
  }
  g.poly(pts).fill({ color, alpha });
}

function drawFlower(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  rot: number,
  primary: number,
  secondary: number,
  center: number,
  alpha = 0.96,
) {
  g.circle(x, y, r * 1.05).fill({ color: primary, alpha: alpha * 0.14 });
  for (let k = 0; k < 5; k++) {
    const ang = rot + (k * Math.PI * 2) / 5;
    const px = x + Math.cos(ang) * r * 0.52;
    const py = y + Math.sin(ang) * r * 0.52;
    g.circle(px, py, Math.max(0.85, r * 0.42)).fill({ color: k % 2 === 0 ? primary : secondary, alpha });
  }
  g.circle(x, y, Math.max(0.7, r * 0.22)).fill({ color: center, alpha });
}

function drawFruit(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  primary: number,
  secondary: number,
  center: number,
  alpha = 0.98,
) {
  g.moveTo(x, y - r * 0.85)
    .lineTo(x + 0.8, y - r * 1.45)
    .stroke({ color: 0x3b2a1e, width: Math.max(0.75, r * 0.24), cap: "round", alpha });
  g.ellipse(x + r * 0.48, y - r * 1.15, Math.max(1.1, r * 0.45), Math.max(0.65, r * 0.22)).fill({ color: 0x3b8c52, alpha });
  g.circle(x + r * 0.1, y + r * 0.1, r * 0.96).fill({ color: 0x1e293b, alpha: alpha * 0.18 });
  g.circle(x, y, r).fill({ color: primary, alpha });
  g.circle(x - r * 0.22, y - r * 0.18, r * 0.62).fill({ color: secondary, alpha: alpha * 0.50 });
  g.circle(x - r * 0.34, y - r * 0.34, Math.max(0.7, r * 0.22)).fill({ color: center, alpha: alpha * 0.92 });
}

function tintTreeColor(col: number, nightShade: number, mistShift = 0, fog = 0, hazeBase = 0): number {
  const misted = mistShift > 0.01 ? lerpColor(col, 0x8e96ab, mistShift) : col;
  const dimmed = nightShade > 0.01 ? lerpColor(misted, 0x161d2e, nightShade * 0.36) : misted;
  return fog > 0.01 ? lerpColor(dimmed, hazeBase, fog) : dimmed;
}

function drawMoonPhase(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  moon: MoonPhaseState,
  moonColor: number,
  moonHalo: number,
  bodyAlpha: number,
) {
  const glowScale = 0.28 + 0.72 * moon.illumination;
  const outerR = 40 * (0.76 + 0.24 * moon.illumination);
  for (let step = 0; step < 6; step++) {
    const tStep = step / 5;
    const rad = outerR - tStep * (outerR - r * 1.15);
    const col = step < 3 ? moonHalo : moonColor;
    g.circle(cx, cy, rad).fill({ color: col, alpha: (0.032 + tStep * 0.014) * glowScale * bodyAlpha });
  }

  g.circle(cx, cy, r)
    .fill({ color: moonColor, alpha: 0.08 * bodyAlpha })
    .circle(cx, cy, r)
    .stroke({ color: moonColor, width: 0.75, alpha: 0.18 * bodyAlpha });

  if (moon.illumination <= 0.015) return;

  const dir = moon.waxing ? 1 : -1;
  const kTerm = Math.cos(moon.phase * Math.PI * 2);
  const steps = 24;
  const pts: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const theta = -Math.PI * 0.5 + (i / steps) * Math.PI;
    pts.push(cx + dir * Math.cos(theta) * r, cy + Math.sin(theta) * r);
  }
  for (let i = steps; i >= 0; i--) {
    const theta = -Math.PI * 0.5 + (i / steps) * Math.PI;
    pts.push(cx + dir * Math.cos(theta) * r * kTerm, cy + Math.sin(theta) * r);
  }
  g.poly(pts).fill({ color: moonColor, alpha: 0.95 * bodyAlpha });

  if (moon.illumination >= 0.45) {
    g.circle(cx + dir * r * 0.34, cy - r * 0.22, r * 0.19)
      .fill({ color: 0x475569, alpha: 0.11 * bodyAlpha })
      .circle(cx + dir * r * 0.16, cy + r * 0.28, r * 0.14)
      .fill({ color: 0x475569, alpha: 0.09 * bodyAlpha })
      .circle(cx + dir * r * 0.46, cy + r * 0.10, r * 0.11)
      .fill({ color: 0x475569, alpha: 0.08 * bodyAlpha });
  }
}

export function mountGardenScene(
  host: HTMLElement,
  initial: GardenState,
  onUnavailable?: () => void,
): GardenController {
  let disposed = false;
  let state: GardenState = { ...initial };
  let palette = readThemePalette();
  let cachedTreeKey = "";
  let cachedTree: ProceduralTree = generateProceduralTree(state.seed, {
    species: state.species === "auto" ? undefined : state.species,
    variantIndex: state.variantIndex,
  });
  let cachedMeadow: MeadowLayout = generateMeadowLayout(state.seed);
  let visualM = targetMaturity(state);
  let targetM = visualM;
  let lastDrawnM = -1;
  let lastDrawnStateKey = "";
  let gust = 0;
  let elapsed = 0;
  let clockCheckAccum = 0;
  let sampledHour = currentHour(state);
  let cleanupFn: (() => void) | undefined;
  let pendingRustle: { x: number; y: number } | null = null;
  let forceDraw: (() => void) | null = null;

  void init().catch(() => {
    if (!disposed) onUnavailable?.();
  });

  return {
    update(next) {
      state = { ...next };
      targetM = targetMaturity(state);
      sampledHour = currentHour(state);
      clockCheckAccum = 0;
      forceDraw?.();
    },
    rustle(normX = 0.5, normY = 0.42) {
      gust = Math.min(1.35, gust + 0.85);
      pendingRustle = { x: normX * W, y: normY * H };
      forceDraw?.();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cleanupFn?.();
    },
  };

  async function init() {
    const { Application, Container, Graphics } = await import("pixi.js");
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    const initW = Math.max(host.clientWidth || W, 1);
    const initH = Math.max(host.clientHeight || H, 1);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    await app.init({
      width: initW,
      height: initH,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 1,
      backgroundColor: palette.sky[0],
      autoStart: !reducedMotion.matches,
      sharedTicker: false,
    });

    if (disposed) {
      app.destroy({ removeView: true }, { children: true });
      return;
    }

    const canvas = app.canvas;
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { display: "block", width: "100%", height: "100%" });
    host.appendChild(canvas);

    const scene = new Container();
    app.stage.addChild(scene);

    const skyLayer = new Container();
    const skyBg = new Graphics();
    const sunHaloG = new Graphics();
    const sunBeams = new Graphics();
    const starsG = new Graphics();
    const cloudsLayer = new Container();
    const birdsLayer = new Container();
    skyLayer.addChild(skyBg, starsG, sunBeams, sunHaloG, cloudsLayer, birdsLayer);

    const hillsLayer = new Container();
    const farHillsG = new Graphics();
    const farForestLayer = new Container();
    const farForestG = new Graphics();
    farForestLayer.addChild(farForestG);
    const midHillsG = new Graphics();
    const waterFxG = new Graphics();
    const companionsLayer = new Container();
    const meadowG = new Graphics();
    const grassLayer = new Container();
    hillsLayer.addChild(farHillsG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grassLayer);

    const heroTree = new Container();
    heroTree.position.set(HERO_X, HERO_Y);
    const ghostLayer = new Container();
    const ghostG = new Graphics();
    ghostLayer.addChild(ghostG);
    ghostLayer.alpha = targetGhostAlpha(state);
    const heroShadow = new Graphics();

    const treeBody = new Container();
    const trunkBaseG = new Graphics();
    const crownRig = new Container();
    const canopyBack = new Container();
    const canopyBackG = new Graphics();
    canopyBack.addChild(canopyBackG);
    const canopyMid = new Container();
    const canopyMidG = new Graphics();
    canopyMid.addChild(canopyMidG);
    const boughsG = new Graphics();
    const twigsLayer = new Container();
    const twigsG = new Graphics();
    const tendrilsLayer = new Container();
    const tendrilsG = new Graphics();
    tendrilsLayer.addChild(tendrilsG);
    twigsLayer.addChild(twigsG, tendrilsLayer);
    const canopyFront = new Container();
    const canopyFrontG = new Graphics();
    canopyFront.addChild(canopyFrontG);
    const canopySun = new Container();
    const canopySunG = new Graphics();
    canopySun.addChild(canopySunG);
    const blossoms = new Container();
    const blossomsG = new Graphics();
    blossoms.addChild(blossomsG);

    crownRig.addChild(canopyBack, canopyMid, boughsG, twigsLayer, canopyFront, canopySun, blossoms);
    treeBody.addChild(trunkBaseG, crownRig);
    heroTree.addChild(heroShadow, ghostLayer, treeBody);

    const particlesLayer = new Container();
    const butterflyG = new Graphics();
    particlesLayer.addChild(butterflyG);

    scene.addChild(skyLayer, hillsLayer, heroTree, particlesLayer);

    let clouds: CloudState[] = [];
    let grassGraphics: Graphics[] = [];
    let companions: Companion[] = [];

    const birds: Bird[] = [
      { g: new Graphics(), x: 64, y: 54, speed: 12, phase: 0.4, scale: 0.85 },
      { g: new Graphics(), x: 245, y: 74, speed: 9.5, phase: 2.1, scale: 0.68 },
    ];
    for (const b of birds) birdsLayer.addChild(b.g);

    const motes: Mote[] = Array.from({ length: 12 }, (_, i) => {
      const g = new Graphics();
      particlesLayer.addChild(g);
      return {
        g,
        x: 28 + ((i * 29) % 296),
        y: 35 + ((i * 41) % 145),
        vy: 5.5 + (i % 4) * 1.8,
        phase: i * 0.9,
        amp: 4 + (i % 3) * 2.5,
        scale: 0.75 + (i % 3) * 0.25,
      };
    });

    const leaves: LeafParticle[] = Array.from({ length: 10 }, (_, i) => {
      const g = new Graphics();
      particlesLayer.addChild(g);
      const ambient = i < 4;
      return {
        g,
        x: 115 + i * 28,
        y: 65 + (i % 3) * 22,
        vx: 8 + (i % 3) * 4,
        vy: 14 + (i % 4) * 4,
        spin: i * 0.7,
        active: ambient,
        life: ambient ? 1 : 0,
      };
    });

    function fitScene() {
      const w = Math.max(host.clientWidth || W, 1);
      const h = Math.max(host.clientHeight || H, 1);
      app.renderer.resize(w, h);
      const scale = Math.max(w / W, h / H);
      scene.scale.set(scale);
      scene.position.set((w - W * scale) / 2, (h - H * scale) / 2);
    }

    function ensurePCGForSeed() {
      const nextKey = `${state.seed}|${state.species}|${state.variantIndex ?? "auto"}`;
      if (cachedTreeKey !== nextKey) {
        cachedTreeKey = nextKey;
        cachedTree = generateProceduralTree(state.seed, {
          species: state.species === "auto" ? undefined : state.species,
          variantIndex: state.variantIndex,
        });
        cachedMeadow = generateMeadowLayout(state.seed);

        for (const c of clouds) c.g.destroy();
        cloudsLayer.removeChildren();
        clouds = cachedMeadow.clouds.map((cl) => {
          const g = new Graphics();
          cloudsLayer.addChild(g);
          return { g, ...cl };
        });

        for (const g of grassGraphics) g.destroy();
        grassLayer.removeChildren();
        grassGraphics = cachedMeadow.grass.map(() => {
          const g = new Graphics();
          grassLayer.addChild(g);
          return g;
        });
      }
    }

    function drawSkyAndBackdrop(celestial: CelestialState) {
      const p = palette;
      const withered = state.withered;

      let bandColors: [number, number, number, number];
      if (withered && !p.night) {
        bandColors = [0xe8e2d8, 0xe4ddd1, 0xdfd7ca, 0xd9d0c1];
      } else if (!p.night) {
        bandColors = [
          lerpColor(NIGHT_SKY_STOPS[0], p.sky[0], celestial.daylight),
          lerpColor(NIGHT_SKY_STOPS[1], p.sky[1], celestial.daylight),
          lerpColor(NIGHT_SKY_STOPS[2], p.sky[2], celestial.daylight),
          lerpColor(NIGHT_SKY_STOPS[3], p.sky[3], celestial.daylight),
        ];
        if (celestial.twilight > 0.01) {
          const tMix = celestial.twilight * 0.55;
          bandColors[2] = lerpColor(bandColors[2], 0xf3b896, tMix * 0.7);
          bandColors[3] = lerpColor(bandColors[3], 0xe89d84, tMix);
        }
      } else {
        const dayStops = p.daySky ?? p.sky;
        bandColors = [
          lerpColor(p.sky[0], dayStops[0], celestial.daylight),
          lerpColor(p.sky[1], dayStops[1], celestial.daylight),
          lerpColor(p.sky[2], dayStops[2], celestial.daylight),
          lerpColor(p.sky[3], dayStops[3], celestial.daylight),
        ];
        if (celestial.twilight > 0.01) {
          const tMix = celestial.twilight;
          bandColors[2] = lerpColor(bandColors[2], 0xc98b88, tMix * 0.45);
          bandColors[3] = lerpColor(bandColors[3], 0xd49684, tMix * 0.65);
        }
      }

      const darkMist = p.night ? celestial.daylight : 0;
      const mistCol = p.daySky?.[3] ?? 0xaab2c8;

      app.renderer.background.color = bandColors[0];
      skyBg.clear();
      const steps = 24;
      const topY = -20;
      const stepH = (H + 40) / steps;
      for (let i = 0; i < steps; i++) {
        skyBg.rect(-40, topY + i * stepH, W + 80, stepH + 1).fill(sampleSky(bandColors, i / (steps - 1)));
      }
      if (darkMist > 0.05) {
        skyBg
          .ellipse(W * 0.25, 42, 130, 20)
          .fill({ color: mistCol, alpha: 0.14 * darkMist })
          .ellipse(W * 0.72, 68, 145, 22)
          .fill({ color: mistCol, alpha: 0.13 * darkMist })
          .ellipse(W * 0.5, 118, 210, 26)
          .fill({ color: mistCol, alpha: 0.14 * darkMist });
      }

      starsG.clear();
      const starA = celestial.starAlpha;
      if (starA > 0.04) {
        for (const [sx, sy, sr] of STARS) {
          starsG.circle(sx, sy, sr).fill({ color: 0xfffcf2, alpha: 0.78 * starA });
        }
      }

      const cx = celestial.x;
      const cy = celestial.y;
      sunBeams.clear();
      if (!withered) {
        const isSun = celestial.kind === "sun";
        const beamAlpha = (state.running ? 0.14 : 0.08) * (isSun ? (p.night ? 0.65 : 1) : 0.42) * celestial.bodyAlpha;
        const beamColor = isSun ? lerpColor(p.sunbeam, 0xf7b277, celestial.twilight * 0.6) : 0xe2e8f0;
        sunBeams
          .poly([cx - 18, cy + 8, cx + 14, cy + 8, cx + 88, 200, cx - 22, 200])
          .fill({ color: beamColor, alpha: beamAlpha })
          .poly([cx + 12, cy + 6, cx + 34, cy + 6, cx + 135, 195, cx + 80, 195])
          .fill({ color: beamColor, alpha: beamAlpha * 0.7 });
      }

      sunHaloG.clear();
      if (!withered) {
        if (celestial.kind === "sun") {
          const sunCore = lerpColor(p.sunCore, 0xffe4a8, celestial.twilight * 0.55);
          const sunHalo = lerpColor(p.sunHalo, 0xf59e6c, celestial.twilight * 0.65);
          const sunAlpha = (p.night ? 0.72 : 0.90) * celestial.bodyAlpha;
          for (let step = 0; step < 6; step++) {
            const tStep = step / 5;
            const rad = 58 - tStep * 34;
            const col = step < 3 ? sunHalo : sunCore;
            sunHaloG.circle(cx, cy, rad).fill({ color: col, alpha: (p.night ? 0.036 : 0.048) * celestial.bodyAlpha });
          }
          sunHaloG.circle(cx, cy, 19).fill({ color: sunCore, alpha: sunAlpha });
          if (darkMist > 0.15) {
            sunHaloG.ellipse(cx + 8, cy + 5, 26, 7.5).fill({ color: mistCol, alpha: 0.48 * darkMist * celestial.bodyAlpha });
          }
        } else {
          const moonColor = p.night ? p.sunCore : 0xf7f2df;
          const moonHalo = p.night ? p.sunHalo : 0xcbd5e1;
          const moon = computeMoonPhase(new Date(), state.moonPhaseOverride);
          drawMoonPhase(sunHaloG, cx, cy, 13.5, moon, moonColor, moonHalo, celestial.bodyAlpha);
        }
      } else {
        sunHaloG.circle(cx, cy, 26).fill({ color: p.sunCore, alpha: 0.22 });
      }

      const nightShade = !p.night ? (1 - celestial.daylight) * 0.45 : 0;
      const dayLift = p.night ? celestial.daylight * 0.42 : 0;
      const liftTarget = p.daySky?.[2] ?? 0x8d97ab;
      const tint = (col: number, strength = 1) => {
        if (dayLift > 0.01) return lerpColor(col, liftTarget, dayLift * strength);
        if (nightShade > 0.01) return lerpColor(col, 0x1c2538, nightShade * strength);
        return col;
      };

      for (const c of clouds) {
        c.g.clear();
        const dayCloud = lerpColor(mistCol, 0xe8edf5, 0.35);
        const cloudCol = p.night ? lerpColor(p.cloud, dayCloud, celestial.daylight) : tint(p.cloud, 0.85);
        const alpha = p.night
          ? 0.36 + celestial.daylight * 0.30
          : (withered ? 0.52 : 0.76) * (1 - nightShade * 0.35);
        c.g
          .ellipse(0, 0, 24 * c.scale, 8.5 * c.scale)
          .fill({ color: cloudCol, alpha })
          .ellipse(-11 * c.scale, -3.5 * c.scale, 13 * c.scale, 7 * c.scale)
          .fill({ color: cloudCol, alpha })
          .ellipse(9 * c.scale, -4 * c.scale, 15 * c.scale, 8 * c.scale)
          .fill({ color: cloudCol, alpha });
        if (c.lobes > 3) {
          c.g.ellipse(18 * c.scale, -1 * c.scale, 10 * c.scale, 5.5 * c.scale).fill({ color: cloudCol, alpha });
        }
        c.g.position.set(c.x, c.y);
      }

      const curves = getHillCurves(cachedMeadow.farY, cachedMeadow.midY);
      const fy = cachedMeadow.farY;
      const biome = state.biome ?? "hills";

      farHillsG.clear();
      midHillsG.clear();
      meadowG.clear();
      waterFxG.clear();

      if (biome === "lake") {
        farHillsG
          .moveTo(-40, 240)
          .lineTo(-40, fy + 4)
          .lineTo(44, fy - 24)
          .lineTo(108, fy - 8)
          .lineTo(170, fy)
          .lineTo(234, fy - 26)
          .lineTo(306, fy - 9)
          .lineTo(W + 40, fy - 6)
          .lineTo(W + 40, 240)
          .closePath()
          .fill(tint(p.farHill))
          .moveTo(-40, fy + 4)
          .lineTo(44, fy - 24)
          .lineTo(108, fy - 8)
          .lineTo(170, fy)
          .lineTo(234, fy - 26)
          .lineTo(306, fy - 9)
          .lineTo(W + 40, fy - 6)
          .stroke({ color: tint(p.farTree), width: 1.2, alpha: p.night ? 0.72 : 0.55 });

        const waterTop = fy + 11;
        const skySample = sampleSky(bandColors, 0.75);
        const lakeBase = p.night
          ? lerpColor(lerpColor(p.sky[2], 0x18344e, 0.55), lerpColor(0x638fa3, skySample, 0.45), celestial.daylight)
          : tint(lerpColor(0x69a7bf, skySample, 0.42), 0.7);
        const lakeDeep = lerpColor(lakeBase, 0x10273b, p.night ? 0.35 - celestial.daylight * 0.14 : 0.22);

        midHillsG
          .rect(-40, waterTop, W + 80, 240 - waterTop)
          .fill(lakeBase)
          .rect(-40, waterTop + 26, W + 80, 240 - waterTop - 26)
          .fill({ color: lakeDeep, alpha: 0.45 })
          .moveTo(-40, waterTop)
          .lineTo(W + 40, waterTop)
          .stroke({ color: tint(p.farTree), width: 1, alpha: 0.45 });

        const reflectCol = celestial.kind === "sun" ? p.sunCore : p.sunHalo;
        for (let row = 0; row < 6; row++) {
          const ry = waterTop + 7 + row * 7;
          const rw = 20 - row * 1.4;
          midHillsG.ellipse(celestial.x, ry, Math.max(8, rw), 1.4).fill({ color: reflectCol, alpha: 0.24 - row * 0.025 });
        }

        const lilyPads = [
          [134, 165, 6.2],
          [148, 170, 4.8],
          [224, 166, 5.8],
          [236, 172, 4.4],
        ] as const;
        for (const [lx, ly, lr] of lilyPads) {
          midHillsG
            .ellipse(lx, ly, lr, lr * 0.44)
            .fill({ color: tint(p.grass, 0.7), alpha: 0.88 })
            .circle(lx + 1, ly - 1.2, 1.5)
            .fill({ color: p.sakuraLight, alpha: 0.92 });
        }

        meadowG
          .moveTo(-40, 250)
          .lineTo(-40, curves.mid.left.y0 + 1)
          .quadraticCurveTo(curves.mid.left.cx - 8, curves.mid.left.cy + 14, 132, 178)
          .quadraticCurveTo(175, 181, 218, 178)
          .quadraticCurveTo(curves.mid.right.cx + 10, curves.mid.right.cy + 10, W + 40, curves.mid.right.y1 + 2)
          .lineTo(W + 40, 250)
          .closePath()
          .fill(tint(p.meadow, 0.85))
          .moveTo(-40, curves.mid.left.y0 + 1)
          .quadraticCurveTo(curves.mid.left.cx - 8, curves.mid.left.cy + 14, 132, 178)
          .quadraticCurveTo(175, 181, 218, 178)
          .quadraticCurveTo(curves.mid.right.cx + 10, curves.mid.right.cy + 10, W + 40, curves.mid.right.y1 + 2)
          .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.8 });
      } else if (biome === "zen") {
        farHillsG
          .moveTo(curves.far.left.x0, 240)
          .lineTo(curves.far.left.x0, curves.far.left.y0)
          .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
          .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
          .lineTo(curves.far.right.x1, 240)
          .closePath()
          .fill(tint(p.farHill))
          .moveTo(curves.far.left.x0, curves.far.left.y0)
          .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
          .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
          .stroke({ color: tint(p.farTree), width: 1.1, alpha: 0.6 });

        const toriiBaseY = sampleFarHillY(56, fy) + 4;
        const toriiCol = tint(p.farTree, 0.85);
        farHillsG
          .rect(47, toriiBaseY - 19, 2.6, 19).fill({ color: toriiCol, alpha: 0.92 })
          .rect(62, toriiBaseY - 19, 2.6, 19).fill({ color: toriiCol, alpha: 0.92 })
          .rect(43, toriiBaseY - 19, 25.5, 2.6).fill({ color: toriiCol, alpha: 0.95 })
          .rect(45.5, toriiBaseY - 14.5, 20.5, 1.8).fill({ color: toriiCol, alpha: 0.9 });

        const sandBase = p.night ? lerpColor(0x242838, 0xbab3a6, celestial.daylight * 0.68) : tint(0xdfd6bf, 0.72);
        const rakeCol = p.night ? lerpColor(0x3b4259, 0x999184, celestial.daylight * 0.65) : tint(0xc4b79b, 0.72);
        const wallCol = tint(p.pebble, 0.8);
        midHillsG
          .rect(-40, 149, W + 80, 6).fill(wallCol)
          .rect(-40, 155, W + 80, 95).fill(sandBase);

        for (let rIdx = 0; rIdx < 5; rIdx++) {
          const ry = 160 + rIdx * 5;
          midHillsG.moveTo(-20, ry).lineTo(W + 20, ry).stroke({ color: rakeCol, width: 0.9, alpha: 0.45 });
        }
        for (let arcR = 24; arcR <= 52; arcR += 9) {
          midHillsG.ellipse(HERO_X, HERO_Y + 1, arcR * 1.45, arcR * 0.36).stroke({ color: rakeCol, width: 0.9, alpha: 0.42 });
        }
        midHillsG
          .moveTo(-40, 154)
          .quadraticCurveTo(60, 158, 128, 178)
          .lineTo(-40, 188)
          .closePath()
          .fill(tint(p.meadow, 0.86))
          .moveTo(W + 40, 154)
          .quadraticCurveTo(290, 158, 222, 178)
          .lineTo(W + 40, 188)
          .closePath()
          .fill(tint(p.meadow, 0.86));

        meadowG
          .moveTo(-40, 250)
          .lineTo(-40, 183)
          .quadraticCurveTo(85, 176, 175, 180)
          .quadraticCurveTo(265, 184, W + 40, 176)
          .lineTo(W + 40, 250)
          .closePath()
          .fill(tint(p.meadow, 0.85))
          .moveTo(-40, 183)
          .quadraticCurveTo(85, 176, 175, 180)
          .quadraticCurveTo(265, 184, W + 40, 176)
          .stroke({ color: tint(p.meadowContour, 0.85), width: 1.3, alpha: 0.8 });

        meadowG
          .ellipse(116, 185, 12, 6.5).fill(tint(p.pebble, 0.78))
          .ellipse(126, 187, 7, 4.2).fill(tint(p.mound, 0.75))
          .ellipse(238, 186, 10, 5.5).fill(tint(p.pebble, 0.78));

        const lx = 216;
        const ly = 181;
        meadowG
          .rect(lx - 3, ly - 9, 6, 9).fill(tint(p.pebble, 0.82))
          .rect(lx - 4.5, ly - 15, 9, 6).fill(tint(p.moundHighlight, 0.8))
          .rect(lx - 2.2, ly - 13.5, 4.4, 3.2).fill({ color: 0xfde68a, alpha: 0.92 })
          .moveTo(lx - 7, ly - 15).lineTo(lx, ly - 20).lineTo(lx + 7, ly - 15).closePath().fill(tint(p.pebble, 0.78));

        const bambooCol = tint(p.grass, 0.82);
        for (const bx of [10, 17, 333, 340]) {
          meadowG.rect(bx, 118, 2.2, 86).fill({ color: bambooCol, alpha: 0.75 });
          for (let ny = 132; ny <= 188; ny += 18) {
            meadowG.rect(bx - 0.6, ny, 3.4, 1).fill({ color: tint(p.meadowShadow, 0.8), alpha: 0.8 });
          }
        }
      } else if (biome === "cliff") {
        farHillsG
          .moveTo(-40, 240)
          .lineTo(-40, fy + 16)
          .lineTo(30, fy - 12)
          .lineTo(95, fy + 10)
          .lineTo(175, fy - 18)
          .lineTo(255, fy + 6)
          .lineTo(315, fy - 14)
          .lineTo(W + 40, fy + 12)
          .lineTo(W + 40, 240)
          .closePath()
          .fill({ color: tint(p.farHill), alpha: 0.58 });

        const rockDark = tint(p.mound, 0.8);
        const rockMid = tint(p.pebble, 0.82);
        const mossCap = tint(p.meadow, 0.88);
        for (const islet of CLIFF_ISLETS) {
          const topY = fy + islet.topOffset;
          const midX = (islet.xMin + islet.xMax) * 0.5;
          const w = islet.xMax - islet.xMin;
          farHillsG
            .moveTo(islet.xMin, topY + 2)
            .lineTo(islet.xMax, topY + 2)
            .lineTo(midX + w * 0.24, topY + 22)
            .lineTo(midX - w * 0.08, topY + 29)
            .lineTo(midX - w * 0.34, topY + 18)
            .closePath()
            .fill(rockDark)
            .moveTo(islet.xMin, topY + 2)
            .lineTo(midX, topY + 2)
            .lineTo(midX - w * 0.08, topY + 29)
            .lineTo(midX - w * 0.34, topY + 18)
            .closePath()
            .fill({ color: rockMid, alpha: 0.55 })
            .rect(islet.xMin - 1, topY - 1, w + 2, 5.5)
            .fill(mossCap);
        }

        const seaCloudCol = p.night ? lerpColor(0x1d243b, 0xb5bccd, celestial.daylight * 0.72) : tint(p.cloud, 0.78);
        midHillsG.rect(-40, 152, W + 80, 96).fill({ color: seaCloudCol, alpha: 0.78 });
        for (let cxCloud = -20; cxCloud <= W + 20; cxCloud += 42) {
          const cyCloud = 152 + (cxCloud % 3) * 4;
          midHillsG.circle(cxCloud, cyCloud, 24).fill({ color: seaCloudCol, alpha: 0.88 });
        }

        meadowG
          .moveTo(-40, 250)
          .lineTo(-40, 173)
          .quadraticCurveTo(60, 169, 175, 174)
          .quadraticCurveTo(285, 177, W + 40, 171)
          .lineTo(W + 40, 250)
          .closePath()
          .fill(rockDark)
          .poly([12, 182, 95, 180, 74, 245, -10, 245]).fill({ color: rockMid, alpha: 0.42 })
          .poly([245, 180, 342, 178, 355, 245, 224, 245]).fill({ color: rockMid, alpha: 0.36 })
          .moveTo(-40, 186)
          .lineTo(-40, 172)
          .quadraticCurveTo(60, 168, 175, 173)
          .quadraticCurveTo(285, 176, W + 40, 170)
          .lineTo(W + 40, 184)
          .quadraticCurveTo(285, 188, 175, 185)
          .quadraticCurveTo(60, 182, -40, 186)
          .closePath()
          .fill(mossCap)
          .moveTo(-40, 172)
          .quadraticCurveTo(60, 168, 175, 173)
          .quadraticCurveTo(285, 176, W + 40, 170)
          .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.85 });
      } else if (biome === "beach") {
        const horizonY = fy + 9;
        farHillsG
          .moveTo(-40, horizonY + 12)
          .lineTo(-40, fy + 2)
          .quadraticCurveTo(38, fy - 8, BEACH_HEADLANDS.left.xMax + 12, horizonY + 2)
          .lineTo(-40, horizonY + 12)
          .closePath()
          .fill(tint(p.farHill))
          .moveTo(BEACH_HEADLANDS.right.xMin - 12, horizonY + 2)
          .quadraticCurveTo(306, fy - 7, W + 40, fy + 3)
          .lineTo(W + 40, horizonY + 12)
          .closePath()
          .fill(tint(p.farHill));

        const seaCol = p.night
          ? lerpColor(lerpColor(p.sky[2], 0x16384d, 0.6), lerpColor(0x5289a3, sampleSky(bandColors, 0.72), 0.4), celestial.daylight)
          : tint(lerpColor(0x4ea3be, sampleSky(bandColors, 0.72), 0.38), 0.72);
        const surfCol = p.night ? lerpColor(0x1e4c63, 0x6eaeb0, celestial.daylight * 0.75) : tint(0x7bd3d0, 0.74);
        midHillsG
          .rect(-40, horizonY, W + 80, 240 - horizonY)
          .fill(seaCol)
          .rect(-40, 148, W + 80, 36)
          .fill({ color: surfCol, alpha: 0.6 })
          .moveTo(-40, horizonY)
          .lineTo(W + 40, horizonY)
          .stroke({ color: p.sunCore, width: 0.9, alpha: 0.35 });

        const reflectCol = celestial.kind === "sun" ? p.sunCore : p.sunHalo;
        for (let row = 0; row < 6; row++) {
          const ry = horizonY + 7 + row * 7.5;
          midHillsG.ellipse(celestial.x, ry, 24 - row * 2, 1.3).fill({ color: reflectCol, alpha: 0.25 - row * 0.025 });
        }

        const sandCol = p.night ? lerpColor(0x453d38, 0xc9b997, celestial.daylight * 0.72) : tint(0xe6d2a4, 0.76);
        const sandContour = p.night ? lerpColor(0x5c5147, 0xaa9977, celestial.daylight * 0.72) : tint(0xcbb27d, 0.8);
        const foamCol = p.night ? lerpColor(0x8da4b8, 0xf2eee4, celestial.daylight * 0.75) : 0xfffaf0;
        meadowG
          .moveTo(-40, 250)
          .lineTo(-40, 174)
          .quadraticCurveTo(70, 166, 175, 174)
          .quadraticCurveTo(280, 181, W + 40, 168)
          .lineTo(W + 40, 250)
          .closePath()
          .fill(sandCol)
          .moveTo(-40, 174)
          .quadraticCurveTo(70, 166, 175, 174)
          .quadraticCurveTo(280, 181, W + 40, 168)
          .stroke({ color: foamCol, width: 2.2, alpha: 0.72 })
          .moveTo(-40, 176)
          .quadraticCurveTo(70, 168, 175, 176)
          .quadraticCurveTo(280, 183, W + 40, 170)
          .stroke({ color: sandContour, width: 1.0, alpha: 0.65 });

        for (const [sx, sy] of [[96, 191], [142, 196], [238, 192], [278, 187]] as const) {
          meadowG.ellipse(sx, sy, 2.4, 1.6).fill({ color: foamCol, alpha: 0.78 });
        }
      } else {
        farHillsG
          .moveTo(curves.far.left.x0, 240)
          .lineTo(curves.far.left.x0, curves.far.left.y0)
          .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
          .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
          .lineTo(curves.far.right.x1, 240)
          .closePath()
          .fill(tint(p.farHill))
          .moveTo(curves.far.left.x0, curves.far.left.y0)
          .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
          .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
          .stroke({ color: tint(p.farTree), width: 1.1, alpha: p.night ? 0.65 : 0.45 });

        const distantRidges = [28, 42, 112, 125, 228, 242, 314, 328];
        for (let i = 0; i < distantRidges.length; i++) {
          const dx = distantRidges[i];
          const dy = sampleFarHillY(dx, fy) + 2 + (i % 2) * 2;
          const r = 6 + (i % 3) * 2.5;
          farHillsG.circle(dx, dy, r).fill({ color: tint(p.farTree), alpha: 0.85 });
        }

        midHillsG
          .moveTo(curves.mid.left.x0, 240)
          .lineTo(curves.mid.left.x0, curves.mid.left.y0)
          .quadraticCurveTo(curves.mid.left.cx, curves.mid.left.cy, curves.mid.left.x1, curves.mid.left.y1)
          .quadraticCurveTo(curves.mid.right.cx, curves.mid.right.cy, curves.mid.right.x1, curves.mid.right.y1)
          .lineTo(curves.mid.right.x1, 240)
          .closePath()
          .fill(tint(p.midHill))
          .moveTo(curves.mid.left.x0, curves.mid.left.y0)
          .quadraticCurveTo(curves.mid.left.cx, curves.mid.left.cy, curves.mid.left.x1, curves.mid.left.y1)
          .quadraticCurveTo(curves.mid.right.cx, curves.mid.right.cy, curves.mid.right.x1, curves.mid.right.y1)
          .stroke({ color: tint(p.midContour), width: 1.2, alpha: 0.65 });

        meadowG
          .moveTo(curves.meadow.left.x0, 250)
          .lineTo(curves.meadow.left.x0, curves.meadow.left.y0)
          .quadraticCurveTo(curves.meadow.left.cx, curves.meadow.left.cy, curves.meadow.left.x1, curves.meadow.left.y1)
          .quadraticCurveTo(curves.meadow.right.cx, curves.meadow.right.cy, curves.meadow.right.x1, curves.meadow.right.y1)
          .lineTo(curves.meadow.right.x1, 250)
          .closePath()
          .fill(tint(p.meadow, 0.82))
          .moveTo(curves.meadow.left.x0, curves.meadow.left.y0)
          .quadraticCurveTo(curves.meadow.left.cx, curves.meadow.left.cy, curves.meadow.left.x1, curves.meadow.left.y1)
          .quadraticCurveTo(curves.meadow.right.cx, curves.meadow.right.cy, curves.meadow.right.x1, curves.meadow.right.y1)
          .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.75 });
      }

      meadowG
        .ellipse(175, 226, 200, 32)
        .fill({ color: tint(p.meadowShadow, 0.85), alpha: 0.42 })
        .ellipse(HERO_X, HERO_Y + 3, 27, 7.5)
        .fill(tint(p.mound, 0.7))
        .ellipse(HERO_X - 4, HERO_Y + 1.5, 17, 4)
        .fill({ color: tint(p.moundHighlight, 0.7), alpha: 0.55 })
        .ellipse(HERO_X - 24, HERO_Y + 6, 4.5, 2.2)
        .fill(tint(p.pebble, 0.75))
        .ellipse(HERO_X + 22, HERO_Y + 7, 3.5, 1.8)
        .fill(tint(p.pebble, 0.75))
        .ellipse(HERO_X + 12, HERO_Y + 10, 2.5, 1.4)
        .fill(tint(p.pebble, 0.75));

      if (!withered) {
        const accentFlower = state.target === "PROF" ? p.blossomProf : p.blossomInt;
        for (const f of cachedMeadow.flowers) {
          meadowG
            .circle(f.x, f.y, 2.2 * f.s)
            .fill(f.kind === 0 ? p.flower : accentFlower)
            .circle(f.x, f.y, 0.9 * f.s)
            .fill(p.moundHighlight);
        }
      }

      grassGraphics.forEach((g, idx) => {
        const tuft = cachedMeadow.grass[idx];
        if (!tuft) return;
        g.clear();
        const col = withered ? WITHERED_COLORS.leafDark : tint(p.grass, 0.75);
        const lean = tuft.lean * 12;
        g.moveTo(-3 * tuft.s, 0)
          .quadraticCurveTo(-5 * tuft.s + lean, -7 * tuft.s, -7 * tuft.s + lean, -11 * tuft.s)
          .quadraticCurveTo(-2.5 * tuft.s, -6 * tuft.s, -1 * tuft.s, 0)
          .closePath()
          .fill(col)
          .moveTo(0, 0)
          .quadraticCurveTo(lean, -8 * tuft.s, 1 * tuft.s + lean, -13 * tuft.s)
          .quadraticCurveTo(2.5 * tuft.s, -6 * tuft.s, 2.5 * tuft.s, 0)
          .closePath()
          .fill(col)
          .moveTo(2.5 * tuft.s, 0)
          .quadraticCurveTo(5 * tuft.s + lean, -6 * tuft.s, 7 * tuft.s + lean, -9 * tuft.s)
          .quadraticCurveTo(4 * tuft.s, -4 * tuft.s, 4 * tuft.s, 0)
          .closePath()
          .fill(col);
        g.position.set(tuft.x, tuft.y);
      });
    }

    function rebuildCompanions(celestial: CelestialState) {
      for (const c of companions) c.root.destroy({ children: true });
      companions = [];
      companionsLayer.removeChildren();
      farForestG.clear();

      const p = palette;
      const count = Math.min(Math.max(state.grown, state.grownSeeds.length), MAX_FOREST_TREES);
      if (count <= 0) return;

      const recentSeeds = state.grownSeeds.slice(-count);
      const recentSpecies = state.grownSpecies ? state.grownSpecies.slice(-count) : [];
      const slotSeeds = Array.from({ length: count }, (_, i) => recentSeeds[i] ?? (i + 1) * 7919);
      const slots = generateForestSlots(count, slotSeeds, {
        farY: cachedMeadow.farY,
        midY: cachedMeadow.midY,
        biome: state.biome ?? "hills",
      }).map((slot, i) => ({
        slot,
        compSeed: slotSeeds[i],
        compSpecies: recentSpecies[i],
        index: i,
      }));

      const nightShade = (1 - celestial.daylight) * 0.42;
      const mistShift = p.night ? celestial.daylight * 0.08 : 0;
      const mistTarget = p.daySky?.[2] ?? 0x8d97ab;
      const hazeBase = p.night
        ? celestial.daylight > 0.01
          ? lerpColor(p.farHill, mistTarget, celestial.daylight * 0.42)
          : p.farHill
        : nightShade > 0.01
          ? lerpColor(p.farHill, 0x1c2538, nightShade)
          : p.farHill;

      const farTrees = slots.filter((entry) => entry.slot.tier === "far").sort((a, b) => a.slot.y - b.slot.y);
      for (const { slot, compSeed, compSpecies } of farTrees) {
        const tree = generateProceduralTree(compSeed, { maxDepth: 2, scale: slot.scale, species: compSpecies });
        const trunkCol = tintTreeColor(tree.colors.bark[0], nightShade, mistShift, slot.fog, hazeBase);
        const shadowCol = tintTreeColor(tree.colors.bark[1], nightShade, mistShift, slot.fog, hazeBase);
        const hiCol = tintTreeColor(tree.colors.bark[2], nightShade, mistShift, slot.fog, hazeBase);

        farForestG
          .ellipse(slot.x, slot.y + 0.5, 18 * slot.scale, 4.5 * slot.scale)
          .fill({ color: tintTreeColor(p.farHill, nightShade, mistShift, slot.fog * 0.5, hazeBase), alpha: 0.42 });

        for (const seg of tree.branches) {
          drawTaperedBranch(
            farForestG,
            {
              ...seg,
              x0: slot.x + seg.x0,
              y0: slot.y + seg.y0,
              cx: slot.x + seg.cx,
              cy: slot.y + seg.cy,
              x1: slot.x + seg.x1,
              y1: slot.y + seg.y1,
            },
            1,
            trunkCol,
            shadowCol,
            hiCol,
            false,
          );
        }
        for (const leaf of tree.leaves) {
          const base = leaf.blossom ? tree.colors.adornmentPrimary : lerpColor(tree.colors.foliage[leaf.shade], p.foliageMid, 0.18);
          drawRotatedDab(
            farForestG,
            slot.x + leaf.x,
            slot.y + leaf.y,
            leaf.rx,
            leaf.ry,
            leaf.rot,
            tintTreeColor(base, nightShade, mistShift, slot.fog, hazeBase),
            0.92,
          );
        }
      }

      const nearTrees = slots.filter((entry) => entry.slot.tier === "near").sort((a, b) => a.slot.y - b.slot.y);
      for (const { slot, compSeed, compSpecies, index } of nearTrees) {
        const tree = generateProceduralTree(compSeed, { maxDepth: 2, scale: slot.scale, species: compSpecies });
        const root = new Container();
        root.position.set(slot.x, slot.y);

        const g = new Graphics();
        g.ellipse(0, 1, 26 * slot.scale, 7 * slot.scale).fill({
          color: tintTreeColor(p.meadowShadow, nightShade, mistShift, slot.fog, hazeBase),
          alpha: 0.45,
        });
        const trunkCol = tintTreeColor(tree.colors.bark[0], nightShade, mistShift, slot.fog, hazeBase);
        const shadowCol = tintTreeColor(tree.colors.bark[1], nightShade, mistShift, slot.fog, hazeBase);
        const hiCol = tintTreeColor(tree.colors.bark[2], nightShade, mistShift, slot.fog, hazeBase);
        for (const seg of tree.branches) {
          drawTaperedBranch(g, seg, 1, trunkCol, shadowCol, hiCol, false);
        }
        for (const root of tree.aerialRoots) {
          g.moveTo(root.x, root.y)
            .quadraticCurveTo(root.x + 1, root.y + root.len * 0.55, root.x, root.y + root.len)
            .stroke({ color: shadowCol, width: Math.max(0.8, 1.3 * slot.scale), cap: "round", alpha: 0.72 });
        }

        const crownG = new Graphics();
        for (const leaf of tree.leaves) {
          const base = leaf.blossom ? tree.colors.adornmentPrimary : lerpColor(tree.colors.foliage[leaf.shade], p.foliageMid, 0.18);
          drawRotatedDab(
            crownG,
            leaf.x,
            leaf.y,
            leaf.rx,
            leaf.ry,
            leaf.rot,
            tintTreeColor(base, nightShade, mistShift, slot.fog, hazeBase),
            leaf.blossom ? 0.92 : 0.96,
          );
        }

        for (const ad of tree.adornments) {
          const colA = tintTreeColor(ad.color, nightShade, mistShift, slot.fog, hazeBase);
          const colB = tintTreeColor(ad.secondary, nightShade, mistShift, slot.fog, hazeBase);
          const colC = tintTreeColor(ad.center, nightShade, mistShift, slot.fog, hazeBase);
          if (ad.kind === "flower") {
            drawFlower(crownG, ad.x, ad.y, ad.r, ad.rot, colA, colB, colC, 0.95);
          } else {
            drawFruit(crownG, ad.x, ad.y, ad.r, colA, colB, colC, 0.96);
          }
        }
        for (const orb of tree.glowOrbs) {
          const col = tintTreeColor(orb.color, nightShade, mistShift, slot.fog, hazeBase);
          if (orb.stemLen && orb.stemLen > 0) {
            crownG.moveTo(orb.x, orb.y - orb.stemLen)
              .lineTo(orb.x, orb.y)
              .stroke({ color: hiCol, width: 0.75, alpha: 0.65 });
          }
          crownG.circle(orb.x, orb.y, orb.r * 2.1).fill({ color: col, alpha: 0.22 })
            .circle(orb.x, orb.y, orb.r * 1.1).fill({ color: col, alpha: 0.62 })
            .circle(orb.x, orb.y, Math.max(0.9, orb.r * 0.55)).fill({ color: 0xfffbeb, alpha: 0.92 });
        }

        root.addChild(g, crownG);
        companionsLayer.addChild(root);
        companions.push({ root, swayOffset: index * 1.4, swayAmp: 0.022 + (index % 2) * 0.01 });
      }
    }

    function drawGhostPreview() {
      ghostG.clear();
      if (state.withered) return;
      const tree = cachedTree;
      const leafCol = tree.colors.foliage[1];
      const gs = 1.06;

      // Single-pass crown mist behind the sketch (never stacks opacity)
      if (tree.leaves.length > 0) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const leaf of tree.leaves) {
          if (leaf.x - leaf.rx < minX) minX = leaf.x - leaf.rx;
          if (leaf.x + leaf.rx > maxX) maxX = leaf.x + leaf.rx;
          if (leaf.y - leaf.ry < minY) minY = leaf.y - leaf.ry;
          if (leaf.y + leaf.ry > maxY) maxY = leaf.y + leaf.ry;
        }
        const cx = (minX + maxX) * 0.5 * gs;
        const cy = (minY + maxY) * 0.5 * gs;
        const rx = Math.max(18, (maxX - minX) * 0.5 * gs);
        const ry = Math.max(16, (maxY - minY) * 0.5 * gs);
        ghostG
          .ellipse(cx, cy, rx, ry)
          .fill({ color: leafCol, alpha: 0.24 })
          .ellipse(cx, cy, rx, ry)
          .stroke({ color: leafCol, width: 1, alpha: 0.42 });
      }

      // Delicate botanical blueprint sketch of the branches
      for (const seg of tree.branches) {
        if (seg.depth > 3) continue;
        ghostG
          .moveTo(seg.x0 * gs, seg.y0 * gs)
          .quadraticCurveTo(seg.cx * gs, seg.cy * gs, seg.x1 * gs, seg.y1 * gs)
          .stroke({ color: tree.colors.bark[2], width: Math.max(0.85, seg.w1 * 0.28), cap: "round", alpha: 0.72 });
      }

      if (tree.species === "willow") {
        for (const vine of tree.tendrils) {
          ghostG
            .moveTo(vine.x * gs, vine.y * gs)
            .lineTo(vine.x * gs, (vine.y + vine.length) * gs)
            .stroke({ color: leafCol, width: 0.85, cap: "round", alpha: 0.45 });
        }
      }
    }

    function drawHeroTree(m: number) {
      const p = palette;
      const tree = cachedTree;
      const withered = state.withered;
      const celestial = computeCelestial(sampledHour);
      const nightShade = (1 - celestial.daylight) * 0.42;
      const mistShift = p.night ? celestial.daylight * 0.08 : 0;

      const treeScale = withered ? 0.85 : 0.34 + Math.pow(clamp((m - 0.04) / 0.96, 0, 1), 0.72) * 0.68;
      const girthScale = withered ? 0.82 : 0.08 + Math.pow(m, 1.95) * 0.92;

      heroShadow.clear();
      const shadowW = withered ? 22 : 5 + Math.pow(m, 1.1) * 32;
      heroShadow.ellipse(0, 2, shadowW, withered ? 5.2 : 2.2 + m * 3.4).fill({ color: p.meadowShadow, alpha: 0.45 });

      trunkBaseG.clear();
      boughsG.clear();
      twigsG.clear();
      tendrilsG.clear();
      canopyBackG.clear();
      canopyMidG.clear();
      canopyFrontG.clear();
      canopySunG.clear();
      blossomsG.clear();

      const branchM = withered ? Math.max(0.75, m) : m;
      const trunkSegs = tree.branches.filter((seg) => seg.depth === 0);
      let pivotX = 0;
      let pivotY = -12 * treeScale;
      let pivotCount = 0;
      let sumPx = 0;
      let sumPy = 0;
      for (const trunkSeg of trunkSegs) {
        if (branchM > trunkSeg.startM) {
          const tTrunk = clamp((branchM - trunkSeg.startM) / (trunkSeg.endM - trunkSeg.startM), 0, 1);
          const qx0 = trunkSeg.x0 + (trunkSeg.cx - trunkSeg.x0) * tTrunk;
          const qy0 = trunkSeg.y0 + (trunkSeg.cy - trunkSeg.y0) * tTrunk;
          const qx1 = trunkSeg.cx + (trunkSeg.x1 - trunkSeg.cx) * tTrunk;
          const qy1 = trunkSeg.cy + (trunkSeg.y1 - trunkSeg.cy) * tTrunk;
          sumPx += (qx0 + (qx1 - qx0) * tTrunk) * treeScale;
          sumPy += (qy0 + (qy1 - qy0) * tTrunk) * treeScale;
          pivotCount++;
        }
      }
      if (pivotCount > 0) {
        pivotX = sumPx / pivotCount;
        pivotY = sumPy / pivotCount;
      }
      for (const layer of [crownRig, twigsLayer, tendrilsLayer, canopyBack, canopyMid, canopyFront, canopySun, blossoms]) {
        layer.position.set(pivotX, pivotY);
        layer.pivot.set(pivotX, pivotY);
      }

      const trunkCol = withered ? WITHERED_COLORS.trunk : tintTreeColor(tree.colors.bark[0], nightShade, mistShift);
      const shadowCol = withered ? WITHERED_COLORS.trunkShadow : tintTreeColor(tree.colors.bark[1], nightShade, mistShift);
      const hiCol = withered ? WITHERED_COLORS.trunkHighlight : tintTreeColor(tree.colors.bark[2], nightShade, mistShift);
      const deepCol = tintTreeColor(tree.colors.foliage[0], nightShade, mistShift);
      const midCol = tintTreeColor(tree.colors.foliage[1], nightShade, mistShift);
      const lightCol = tintTreeColor(tree.colors.foliage[2], nightShade, mistShift);
      const sunCol = tintTreeColor(tree.colors.foliage[3], nightShade, mistShift);
      const blossomCol = tintTreeColor(tree.colors.adornmentPrimary, nightShade, mistShift);

      // Stage 0: Planted seed/acorn nestled in soil mound (absorbs as roots form)
      if (!withered && m < 0.22) {
        const seedAlpha = 1 - clamp((m - 0.12) / 0.10, 0, 1);
        trunkBaseG
          .ellipse(0, 0.5, 4.4, 3.1)
          .fill({ color: p.trunkHighlight, alpha: seedAlpha })
          .ellipse(0, -1.6, 4.6, 1.8)
          .fill({ color: p.trunkShadow, alpha: seedAlpha });
      }

      // Stage 0-1: Slender green sprout stem + twin cotyledon leaves
      if (!withered && m > 0.02 && m < 0.24) {
        const sproutGrow = clamp((m - 0.02) / 0.12, 0, 1);
        const sproutFade = 1 - clamp((m - 0.15) / 0.09, 0, 1);
        const h = sproutGrow * 14;
        trunkBaseG
          .moveTo(0, 0)
          .quadraticCurveTo(-1.2 * sproutGrow, -h * 0.55, 0, -h)
          .stroke({ color: p.foliageLight, width: 1.5, cap: "round", alpha: sproutFade });
        if (sproutGrow > 0.25) {
          const leafScale = clamp((sproutGrow - 0.25) / 0.75, 0.2, 1);
          drawRotatedDab(trunkBaseG, -4.0 * leafScale, -h - 1, 4.0 * leafScale, 2.0 * leafScale, -0.45, p.foliageSun, sproutFade);
          drawRotatedDab(trunkBaseG, 4.0 * leafScale, -h - 1, 4.0 * leafScale, 2.0 * leafScale, 0.45, p.foliageLight, sproutFade);
        }
      }

      // Root flare hugging soil mound (grows in only after trunk begins thickening m=0.26..0.66)
      const rootScale = withered ? 1 : clamp((m - 0.26) / 0.40, 0, 1);
      if (rootScale > 0.02) {
        const rootSpan = trunkSegs.length >= 2 ? 1.28 : 1;
        const rootW = (tree.branches[0]?.w0 ?? 12) * 0.5 * girthScale * rootScale * rootSpan;
        const rootH = 12 * treeScale * rootScale;
        trunkBaseG
          .moveTo(-rootW * tree.rootLeft, 2.5)
          .quadraticCurveTo(-rootW * 0.85, -rootH * 0.35, -rootW * 0.72, -rootH)
          .lineTo(rootW * 0.72, -rootH)
          .quadraticCurveTo(rootW * 0.85, -rootH * 0.35, rootW * tree.rootRight, 2.5)
          .quadraticCurveTo(0, 4.8, -rootW * tree.rootLeft, 2.5)
          .closePath()
          .fill(trunkCol);
      }

      for (const seg of tree.branches) {
        if (branchM <= seg.startM) continue;
        const t = clamp((branchM - seg.startM) / (seg.endM - seg.startM), 0, 1);
        const branchTarget = seg.depth === 0 ? trunkBaseG : seg.depth <= 2 ? boughsG : twigsG;
        drawTaperedBranch(branchTarget, seg, t, trunkCol, shadowCol, hiCol, true, treeScale, girthScale);
        if (!withered && seg.depth === 0 && m > 0.25 && t > 0.4) {
          const midX = ((seg.x0 + seg.cx * 2 + seg.x1) * 0.25) * treeScale;
          const midY = ((seg.y0 + seg.cy * 2 + seg.y1) * 0.25) * treeScale;
          const topX = seg.x1 * treeScale;
          const topY = seg.y1 * treeScale;
          if (tree.barkStyle === "lenticel") {
            // Horizontal sakura/cherry bark lenticel stripes along curving trunk
            for (let bIdx = 1; bIdx <= 4; bIdx++) {
              const frac = bIdx / 5;
              const bx = ((1 - frac) * seg.x0 + frac * (seg.cx * 0.6 + seg.x1 * 0.4)) * treeScale;
              const by = ((1 - frac) * seg.y0 + frac * seg.y1) * treeScale * t;
              const barW = (3.2 - frac * 0.9) * girthScale;
              trunkBaseG
                .moveTo(bx - barW, by)
                .lineTo(bx + barW, by - 0.5)
                .stroke({ color: hiCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.58 });
            }
          } else if (tree.barkStyle === "scaly") {
            // Layered alpine pine bark plate arcs along straight vertical spire
            for (let bIdx = 1; bIdx <= 4; bIdx++) {
              const by = -5 - bIdx * 5.2 * treeScale;
              const bw = 2.6 * girthScale;
              trunkBaseG
                .moveTo(-bw, by)
                .quadraticCurveTo(0, by + 1.8, bw, by)
                .stroke({ color: shadowCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.45 });
            }
          } else if (tree.barkStyle === "gnarled") {
            trunkBaseG
              .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 3)
              .quadraticCurveTo(midX + 1.8 * girthScale, midY, topX * 0.65, topY * t + 3)
              .stroke({ color: shadowCol, width: Math.max(1, 1.2 * girthScale), cap: "round", alpha: 0.45 });
          } else if (tree.barkStyle === "orchard") {
            trunkBaseG
              .moveTo(midX - 1.5 * girthScale, seg.y0 * treeScale - 4)
              .quadraticCurveTo(midX - 0.8 * girthScale, midY, midX + 0.5 * girthScale, midY - 6 * treeScale)
              .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.46 });
          } else {
            // Furrowed stout oak bark crevices
            trunkBaseG
              .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 4)
              .quadraticCurveTo(midX - 1.5 * girthScale, midY, midX - 0.8 * girthScale, midY - 12 * treeScale)
              .stroke({ color: shadowCol, width: Math.max(1, 1.4 * girthScale), cap: "round", alpha: 0.50 })
              .moveTo(midX + 2.0 * girthScale, seg.y0 * treeScale - 6)
              .quadraticCurveTo(midX + 2.2 * girthScale, midY + 2, midX + 1.2 * girthScale, midY - 10 * treeScale)
              .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.48 });
          }
        }
      }

      if (!withered && m > 0.62 && tree.aerialRoots.length > 0) {
        const rootDropScale = clamp((m - 0.62) / 0.30, 0, 1);
        for (const root of tree.aerialRoots) {
          const rx = root.x * treeScale;
          const ry = root.y * treeScale;
          const rLen = root.len * treeScale * rootDropScale;
          boughsG
            .moveTo(rx, ry)
            .quadraticCurveTo(rx + 1.5, ry + rLen * 0.55, rx, ry + rLen)
            .stroke({ color: shadowCol, width: Math.max(1.0, 1.5 * girthScale), cap: "round", alpha: 0.72 });
        }
      }

      // Stage 2 bridge (0.14..0.46): delicate young shoots at sapling tips before crown canopy develops
      if (!withered && m > 0.14 && m < 0.46) {
        const budAlpha = clamp((m - 0.14) / 0.08, 0, 1) * (1 - clamp((m - 0.36) / 0.10, 0, 1));
        for (const seg of tree.branches) {
          if (seg.depth > 1 || m <= seg.startM) continue;
          const t = clamp((m - seg.startM) / (seg.endM - seg.startM), 0, 1);
          const qx0 = seg.x0 + (seg.cx - seg.x0) * t;
          const qy0 = seg.y0 + (seg.cy - seg.y0) * t;
          const qx1 = seg.cx + (seg.x1 - seg.cx) * t;
          const qy1 = seg.cy + (seg.y1 - seg.cy) * t;
          const bx = (qx0 + (qx1 - qx0) * t) * treeScale;
          const by = (qy0 + (qy1 - qy0) * t) * treeScale;
          const budScale = seg.depth === 0 ? 1.15 : 0.95;
          drawRotatedDab(canopyFrontG, bx - 3.0 * budScale, by - 1.2, 3.6 * budScale, 1.8 * budScale, -0.5, sunCol, budAlpha);
          drawRotatedDab(canopyFrontG, bx + 3.0 * budScale, by - 1.2, 3.6 * budScale, 1.8 * budScale, 0.5, lightCol, budAlpha);
          drawRotatedDab(canopyFrontG, bx, by - 3.0 * budScale, 2.8 * budScale, 1.6 * budScale, 0, sunCol, budAlpha * 0.9);
        }
      }

      if (withered) {
        // Sparse curled dry leaves on outer tips
        let drawn = 0;
        for (let i = tree.branches.length - 1; i >= 0 && drawn < 5; i--) {
          const b = tree.branches[i];
          if (b.depth >= 2) {
            drawRotatedDab(
              canopyFrontG,
              b.x1 * treeScale,
              b.y1 * treeScale,
              4.2,
              2.2,
              drawn * 0.8,
              drawn % 2 === 0 ? WITHERED_COLORS.leaf : WITHERED_COLORS.leafDark,
              0.92,
            );
            drawn++;
          }
        }
        return;
      }

      // Willow / trailing tendrils
      if (tree.tendrils.length > 0) {
        for (const vine of tree.tendrils) {
          if (m < vine.appearM) continue;
          const vt = clamp((m - vine.appearM) / 0.22, 0, 1);
          const vx = vine.x * treeScale;
          const vy = vine.y * treeScale;
          const len = vine.length * treeScale * vt;
          const swayX = Math.sin(vine.phase) * 3;
          tendrilsG
            .moveTo(vx, vy)
            .quadraticCurveTo(vx + swayX, vy + len * 0.55, vx + swayX * 0.7, vy + len)
            .stroke({ color: midCol, width: 1.5, cap: "round", alpha: 0.88 });
          // Tiny hanging leaf beads
          for (let step = 0.30; step <= 0.96; step += 0.26) {
            const lx = vx + swayX * step;
            const ly = vy + len * step;
            tendrilsG.ellipse(lx, ly, 2.3, 3.8).fill({ color: lightCol, alpha: 0.9 });
          }
        }
      }

      for (const leaf of tree.leaves) {
        if (m < leaf.appearM) continue;
        const pop = clamp((m - leaf.appearM) / 0.16, 0.25, 1);
        const lx = leaf.x * treeScale;
        const ly = leaf.y * treeScale;
        const rx = leaf.rx * treeScale * pop;
        const ry = leaf.ry * treeScale * pop;

        if (leaf.blossom) {
          drawRotatedDab(canopyFrontG, lx, ly, rx * 0.86, ry * 0.86, leaf.rot, blossomCol, 0.86);
          continue;
        }

        if (leaf.shade === 0) {
          drawRotatedDab(canopyBackG, lx, ly, rx, ry, leaf.rot, deepCol, 0.96);
        } else if (leaf.shade === 1) {
          drawRotatedDab(canopyMidG, lx, ly, rx, ry, leaf.rot, midCol, 0.95);
        } else if (leaf.shade === 2) {
          drawRotatedDab(canopyFrontG, lx, ly, rx, ry, leaf.rot, lightCol, 0.94);
        } else {
          drawRotatedDab(canopySunG, lx, ly, rx * 0.9, ry * 0.85, leaf.rot, sunCol, 0.84);
        }
      }

      for (const ad of tree.adornments) {
        if (m < ad.appearM) continue;
        const pop = clamp((m - ad.appearM) / 0.16, 0.25, 1);
        const ax = ad.x * treeScale;
        const ay = ad.y * treeScale;
        const ar = ad.r * treeScale * pop;
        const colA = tintTreeColor(ad.color, nightShade, mistShift);
        const colB = tintTreeColor(ad.secondary, nightShade, mistShift);
        const colC = tintTreeColor(ad.center, nightShade, mistShift);
        if (ad.kind === "flower") {
          drawFlower(blossomsG, ax, ay, ar, ad.rot, colA, colB, colC, 0.96);
        } else {
          drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98);
        }
      }

      for (const orb of tree.glowOrbs) {
        if (m < orb.appearM) continue;
        const pop = clamp((m - orb.appearM) / 0.16, 0.25, 1);
        const ox = orb.x * treeScale;
        const oy = orb.y * treeScale;
        const r = orb.r * treeScale * pop;
        const col = tintTreeColor(orb.color, nightShade, mistShift);
        if (orb.stemLen && orb.stemLen > 0) {
          blossomsG
            .moveTo(ox, oy - orb.stemLen * treeScale * pop)
            .lineTo(ox, oy)
            .stroke({ color: hiCol, width: 0.9, cap: "round", alpha: 0.65 });
        }
        blossomsG
          .circle(ox, oy, r * 2.4)
          .fill({ color: col, alpha: 0.20 })
          .circle(ox, oy, r * 1.45)
          .fill({ color: col, alpha: 0.45 })
          .circle(ox, oy, Math.max(1.1, r * 0.72))
          .fill({ color: 0xfffbeb, alpha: 0.95 });
      }
    }

    function drawParticlesStyle() {
      const p = palette;
      const col = state.withered ? WITHERED_COLORS.leaf : p.mote;
      for (const m of motes) {
        m.g.clear();
        m.g
          .circle(0, 0, 3.2 * m.scale)
          .fill({ color: col, alpha: p.night ? 0.25 : 0.16 })
          .circle(0, 0, 1.3 * m.scale)
          .fill({ color: col, alpha: 0.9 });
      }

      const isSakura = cachedTree.species === "blossom";
      const leafCol = state.withered ? WITHERED_COLORS.leaf : isSakura ? cachedTree.colors.adornmentSecondary : cachedTree.colors.foliage[2];
      const altCol = state.withered ? WITHERED_COLORS.leafDark : cachedTree.colors.adornmentPrimary;
      leaves.forEach((l, idx) => {
        l.g.clear();
        l.g.ellipse(0, 0, 3.2, 1.6).fill({ color: idx % 3 === 0 ? altCol : leafCol, alpha: 0.88 });
      });

      butterflyG.clear();
      butterflyG
        .ellipse(-2.5, -1.5, 2.6, 1.8)
        .fill({ color: p.butterfly, alpha: 0.95 })
        .ellipse(2.5, -1.5, 2.6, 1.8)
        .fill({ color: p.butterfly, alpha: 0.95 })
        .ellipse(-1.8, 1.4, 1.9, 1.4)
        .fill({ color: p.flower, alpha: 0.9 })
        .ellipse(1.8, 1.4, 1.9, 1.4)
        .fill({ color: p.flower, alpha: 0.9 });

      for (const b of birds) {
        b.g.clear();
        b.g
          .moveTo(-4.5 * b.scale, -2.4 * b.scale)
          .quadraticCurveTo(-2.2 * b.scale, -3.2 * b.scale, 0, 0)
          .quadraticCurveTo(2.2 * b.scale, -3.2 * b.scale, 4.5 * b.scale, -2.4 * b.scale)
          .stroke({ color: p.bird, width: 1.2, cap: "round", alpha: 0.72 });
      }
    }

    function syncStaticAndState() {
      ensurePCGForSeed();
      const nextPalette = readThemePalette();
      const themeTag = nextPalette === PALETTES.warm ? "w" : nextPalette === PALETTES.minimal ? "m" : nextPalette === PALETTES.sakura ? "k" : nextPalette === PALETTES.forest ? "f" : nextPalette === PALETTES.tarot ? "t" : "s";
      const minuteBucket = Math.round(sampledHour * 60);
      const moonBucket = Math.round(computeMoonPhase(new Date(), state.moonPhaseOverride).phase * 100);
      const biome = state.biome ?? "hills";
      const stateKey = `${themeTag}|${biome}|${minuteBucket}|${moonBucket}|${state.seed}|${state.species}|${state.variantIndex ?? "auto"}|${state.withered}|${state.running}|${state.hasSession}|${state.target}|${state.grown}|${state.grownSeeds.join(",")}|${(state.grownSpecies ?? []).join(",")}`;
      if (stateKey !== lastDrawnStateKey) {
        palette = nextPalette;
        const celestial = computeCelestial(sampledHour);
        drawSkyAndBackdrop(celestial);
        rebuildCompanions(celestial);
        drawGhostPreview();
        drawParticlesStyle();
        lastDrawnStateKey = stateKey;
        lastDrawnM = -1;
      }
      if (Math.abs(visualM - lastDrawnM) > 0.004 || lastDrawnM < 0) {
        drawHeroTree(visualM);
        lastDrawnM = visualM;
      }
    }

    function stepAnimation(dt: number) {
      elapsed += dt;
      clockCheckAccum += dt;
      if (clockCheckAccum >= 15) {
        clockCheckAccum = 0;
        sampledHour = currentHour(state);
      }
      gust = Math.max(0, gust - dt * 1.25);

      if (pendingRustle) {
        const origin = pendingRustle;
        pendingRustle = null;
        let spawned = 0;
        for (let i = 4; i < leaves.length && spawned < 6; i++) {
          const leaf = leaves[i];
          if (!leaf.active) {
            leaf.active = true;
            leaf.life = 1;
            leaf.x = clamp(origin.x + (spawned - 2.5) * 14, 75, 275);
            leaf.y = clamp(origin.y + ((spawned % 3) - 1) * 12, 40, 145);
            leaf.vx = 18 + (spawned % 3) * 9;
            leaf.vy = 16 + (spawned % 2) * 8;
            spawned++;
          }
        }
      }

      if (Math.abs(targetM - visualM) > 0.002) {
        visualM += (targetM - visualM) * Math.min(1, dt * 2.6);
      } else {
        visualM = targetM;
      }
      const ghostTarget = targetGhostAlpha(state);
      ghostLayer.alpha += (ghostTarget - ghostLayer.alpha) * Math.min(1, dt * 2.2);
      syncStaticAndState();

      for (const c of clouds) {
        c.x += c.speed * dt;
        if (c.x > W + 45) c.x = -45;
        c.g.x = c.x;
      }

      // Gliding distant birds (transform-only wing flap)
      for (const b of birds) {
        b.x += b.speed * dt;
        if (b.x > W + 24) b.x = -24;
        const by = b.y + Math.sin(elapsed * 1.1 + b.phase) * 3;
        b.g.position.set(b.x, by);
        b.g.scale.y = Math.sin(elapsed * 5.2 + b.phase);
      }

      // Meadow butterfly (Lissajous flight)
      butterflyG.visible = !state.withered;
      if (!state.withered) {
        const bx = HERO_X + Math.sin(elapsed * 0.72) * 62 + Math.cos(elapsed * 1.45) * 14;
        const by = 164 + Math.sin(elapsed * 1.35) * 14 + Math.cos(elapsed * 2.1) * 5;
        butterflyG.position.set(bx, by);
        butterflyG.scale.x = 0.35 + Math.abs(Math.sin(elapsed * 12)) * 0.65;
        butterflyG.rotation = Math.cos(elapsed * 0.72) * 0.25;
      }

      // Connected hierarchical breeze sway: trunk -> boughs -> outer twigs -> leaves & blooms
      const wind = Math.sin(elapsed * 1.35) * 0.018 + Math.sin(elapsed * 2.7) * 0.008 + Math.sin(elapsed * 11) * gust * 0.055;
      const flutter = Math.sin(elapsed * 4.2) * 0.005 + Math.sin(elapsed * 13) * gust * 0.025;
      treeBody.rotation = wind * 0.22;
      crownRig.rotation = wind * 0.62;
      twigsLayer.rotation = wind * 0.24 + flutter * 0.5;
      tendrilsLayer.rotation = wind * 0.28 + flutter * 1.2;
      canopyBack.rotation = -wind * 0.05 + flutter * 0.35;
      canopyMid.rotation = wind * 0.06 + flutter * 0.55;
      canopyFront.rotation = wind * 0.14 + flutter * 0.85;
      canopySun.rotation = wind * 0.18 + flutter;
      blossoms.rotation = wind * 0.20 + flutter * 1.1;

      farForestLayer.x = Math.sin(elapsed * 0.85) * 0.7;
      for (const comp of companions) {
        comp.root.rotation = Math.sin(elapsed * 1.15 + comp.swayOffset) * comp.swayAmp + Math.sin(elapsed * 9 + comp.swayOffset) * gust * 0.04;
      }
      grassGraphics.forEach((g, idx) => {
        g.rotation = Math.sin(elapsed * 2.1 + idx * 0.8) * 0.06 + Math.sin(elapsed * 10 + idx) * gust * 0.14;
      });

      const activeBiome = state.biome ?? "hills";
      waterFxG.clear();
      if (activeBiome === "lake" || activeBiome === "beach") {
        const baseRipY = activeBiome === "lake" ? cachedMeadow.farY + 20 : cachedMeadow.farY + 22;
        const glintCol = palette.sunCore;
        for (let r = 0; r < 5; r++) {
          const rx = 50 + ((r * 67 + elapsed * (8 + r)) % 270);
          const ry = baseRipY + r * 6;
          waterFxG
            .ellipse(rx, ry, 7 + Math.sin(elapsed * 2 + r) * 2.5, 0.9)
            .fill({ color: glintCol, alpha: 0.22 });
        }
      } else if (activeBiome === "cliff") {
        const wispCol = palette.night ? 0x2c3759 : palette.cloud;
        for (let cIdx = 0; cIdx < 3; cIdx++) {
          const wx = ((elapsed * (4.5 + cIdx * 1.5) + cIdx * 130) % (W + 100)) - 50;
          waterFxG.ellipse(wx, 156 + cIdx * 6, 36, 7).fill({ color: wispCol, alpha: 0.35 });
        }
      } else if (activeBiome === "zen") {
        const glowPulse = 0.22 + 0.1 * Math.sin(elapsed * 2.4);
        waterFxG.circle(216, 169, 13).fill({ color: 0xfde68a, alpha: glowPulse });
      }

      const moteVisible = !state.withered;
      for (const m of motes) {
        m.g.visible = moteVisible;
        if (!moteVisible) continue;
        m.y -= m.vy * dt;
        if (m.y < 24) {
          m.y = 185;
          m.x = 32 + ((m.x + 73) % 286);
        }
        m.g.position.set(m.x + Math.sin(elapsed * 1.4 + m.phase) * m.amp, m.y);
        m.g.alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 + m.phase));
      }

      leaves.forEach((l, idx) => {
        if (!l.active) {
          l.g.visible = false;
          return;
        }
        l.g.visible = true;
        l.x += (l.vx + Math.sin(elapsed * 2.4 + l.spin) * 14) * dt;
        l.y += l.vy * dt;
        l.g.position.set(l.x, l.y);
        l.g.rotation = elapsed * 2.2 + l.spin;

        if (idx < 4) {
          l.g.alpha = state.withered ? 0.55 : 0.75;
          if (l.y > 205 || l.x > W + 15) {
            l.x = 110 + ((idx * 37 + Math.round(elapsed * 10)) % 120);
            l.y = 65 + (idx % 3) * 15;
          }
        } else {
          l.life -= dt * 0.45;
          l.g.alpha = Math.max(0, l.life);
          if (l.life <= 0 || l.y > 215) {
            l.active = false;
            l.g.visible = false;
          }
        }
      });
    }

    fitScene();
    syncStaticAndState();
    app.render();

    forceDraw = () => {
      if (reducedMotion.matches) {
        visualM = targetM;
        ghostLayer.alpha = targetGhostAlpha(state);
        syncStaticAndState();
        app.render();
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      fitScene();
      if (reducedMotion.matches) app.render();
    });
    resizeObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      lastDrawnStateKey = "";
      syncStaticAndState();
      if (reducedMotion.matches) app.render();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onVisibility = () => {
      if (!document.hidden) sampledHour = currentHour(state);
      if (reducedMotion.matches) {
        syncStaticAndState();
        app.render();
        return;
      }
      if (document.hidden) app.ticker.stop();
      else app.ticker.start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (ticker: { deltaMS: number }) => {
      stepAnimation(Math.min(ticker.deltaMS / 1000, 0.05));
    };
    if (!reducedMotion.matches) app.ticker.add(tick);

    cleanupFn = () => {
      forceDraw = null;
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (!reducedMotion.matches) app.ticker.remove(tick);
      app.destroy({ removeView: true }, { children: true });
    };
  }
}
