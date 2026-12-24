import type { Application, Container, Graphics, Matrix, Sprite, Text, Texture } from "pixi.js";
import type { Lang } from "../../core-engine/text";
import {
  BEACH_HEADLANDS,
  CLIFF_ISLETS,
  computeCelestial,
  computeMoonPhase,
  GARDEN_BIOMES,
  generateForestSlots,
  generateMeadowLayout,
  generateProceduralTree,
  getHillCurves,
  getSpeciesGrowthMinutes,
  MAX_FOREST_TREES,
  mulberry32,
  RARITY_LABELS,
  sampleFarHillY,
  sampleMeadowY,
  TREE_SPECIES,
  type BranchSegment,
  type CelestialState,
  type GardenBiome,
  type MeadowLayout,
  type MoonPhaseState,
  type ProceduralTree,
  type TreeSpecies,
  type TreeWonder,
} from "./garden-pcg";
import { createGrassFieldMesh, type GrassClusterSpec, type GrassFieldMeshHandle } from "./grass-shader";
import { createGardenTextureAtlas, type GardenTextureAtlas } from "./garden-textures";
import { createAtmosphericSkyMesh, createTreeLightingFilter, type AtmosphericSkyHandle, type TreeLightingHandle } from "./garden-shaders";
import {
  evalAdornmentLifecycle,
  evalBirdNestCycle,
  evalFairyHouseCycle,
  evalFairyLanternCycle,
  evalGlowMushroomsCycle,
  evalLeafTurnover,
  evalOwlHollowCycle,
  evalShakeDropChance,
  evalWindChimeCycle,
  stepFallingBody,
  type FallingBody,
  type FallingLeafShape,
} from "./wonder-loops";

const trayText = {
  en: { seed: "Choose Seed", biome: "Garden Biome", reroll: "Reroll Seed", mystery: "Mystery", random: "Random", minutes: (count: number) => `${count}m` },
  vi: { seed: "Chọn hạt giống", biome: "Cảnh vườn", reroll: "Đổi hạt giống", mystery: "Bí ẩn", random: "Ngẫu nhiên", minutes: (count: number) => `${count} phút` },
};

export type GardenState = {
  lang: Lang;
  progress: number;
  grown: number;
  grownSeeds: readonly number[];
  grownSpecies?: readonly TreeSpecies[];
  seed: number;
  species: TreeSpecies | "auto";
  preferredSpecies?: TreeSpecies | "auto";
  variantIndex?: number;
  biome: GardenBiome;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  windActive?: boolean;
  target: "INT" | "PROF";
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
  loopSpeed?: number;
  loopTimeOverride?: number | null;
};

export type GardenController = {
  update: (next: GardenState) => void;
  rustle: (normX?: number, normY?: number, screenSpace?: boolean) => void;
  tap: (localX: number, localY: number) => boolean;
  hover: (localX: number, localY: number) => boolean;
  closePopup: () => boolean;
  destroy: () => void;
};

export type GardenSceneCallbacks = {
  onUnavailable?: () => void;
  onSelectSpecies?: (choice: TreeSpecies | "auto") => void;
  onRollSeed?: () => void;
  onSelectBiome?: (biome: GardenBiome) => void;
  onPopupChange?: (open: boolean) => void;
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

type CloudState = { g: Graphics; sprite: Sprite | null; x: number; y: number; speed: number; scale: number; lobes: number; idx: number };
type CanopySpriteEntry = {
  sprite: Sprite;
  baseColor: number;
  baseAlpha: number;
  baseScaleX: number;
  baseScaleY: number;
  baseX: number;
  baseY: number;
  baseRot: number;
  appearM: number;
  isBlossom: boolean;
  shedRecovery: number;
  regrowDelay: number;
};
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

type BranchRibbonSample = {
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  r: number;
};

function sampleBranchRibbon(
  seg: BranchSegment,
  t: number,
  posScale: number,
  girthScale: number,
): BranchRibbonSample[] {
  const sx0 = seg.x0 * posScale;
  const sy0 = seg.y0 * posScale;
  const scx = seg.cx * posScale;
  const scy = seg.cy * posScale;
  const sx1 = seg.x1 * posScale;
  const sy1 = seg.y1 * posScale;

  const steps = 8;
  const tipTaper = t < 1 ? 0.42 + 0.58 * t : 1;
  const rStart = seg.w0 * 0.5 * girthScale;
  const rEnd = (seg.w0 + (seg.w1 - seg.w0) * t) * 0.5 * girthScale * tipTaper;

  const samples: BranchRibbonSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const tt = t * u;
    const om = 1 - tt;
    const cx = om * om * sx0 + 2 * om * tt * scx + tt * tt * sx1;
    const cy = om * om * sy0 + 2 * om * tt * scy + tt * tt * sy1;

    const tx = 2 * om * (scx - sx0) + 2 * tt * (sx1 - scx) || (sx1 - sx0) || 0;
    const ty = 2 * om * (scy - sy0) + 2 * tt * (sy1 - scy) || (sy1 - sy0) || -1;
    const [nx, ny] = perp(tx, ty);

    // Smooth flared base collar where child limbs meet parent bark (eliminates pinched step seams)
    const collarBoost = seg.depth >= 1 && u < 0.28 ? 1 + 0.16 * Math.pow(1 - u / 0.28, 2) : 1;
    const r = (rStart + (rEnd - rStart) * u) * collarBoost;
    samples.push({ cx, cy, nx, ny, r });
  }
  return samples;
}

function drawBranchBasePass(
  g: Graphics,
  seg: BranchSegment,
  t: number,
  fillStyle: { texture: Texture; color: number; textureSpace: "global"; matrix: Matrix } | number,
  posScale = 1,
  girthScale = 1,
) {
  if (t <= 0.02) return;
  const samples = sampleBranchRibbon(seg, t, posScale, girthScale);
  const polyPts: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    polyPts.push(s.cx - s.nx * s.r, s.cy - s.ny * s.r);
  }
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    polyPts.push(s.cx + s.nx * s.r, s.cy + s.ny * s.r);
  }
  g.poly(polyPts).fill(fillStyle);
  const first = samples[0];
  const last = samples[samples.length - 1];
  g.circle(first.cx, first.cy, first.r * 0.96).fill(fillStyle);
  g.circle(last.cx, last.cy, Math.max(0.6, last.r)).fill(fillStyle);
}

function drawBranchDetailPass(
  g: Graphics,
  seg: BranchSegment,
  t: number,
  shadowCol: number,
  hiCol: number,
  highlight: boolean,
  posScale = 1,
  girthScale = 1,
) {
  if (t <= 0.06) return;
  const samples = sampleBranchRibbon(seg, t, posScale, girthScale);
  // Keep shading & crevices strictly inside branch interior (avoiding u = 0 & u = 1 fork seams)
  const startIdx = seg.depth >= 1 ? 1 : 0;
  const endIdx = samples.length - 1;
  if (endIdx <= startIdx) return;

  // Cylindrical shaded ridge on right edge
  if (seg.depth <= 2) {
    const s0 = samples[startIdx];
    g.moveTo(s0.cx + s0.nx * s0.r * 0.68, s0.cy + s0.ny * s0.r * 0.68);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const s = samples[i];
      g.lineTo(s.cx + s.nx * s.r * 0.68, s.cy + s.ny * s.r * 0.68);
    }
    const midR = samples[Math.floor((startIdx + endIdx) * 0.5)].r;
    g.stroke({ color: shadowCol, width: Math.max(0.85, midR * 0.42), cap: "round", alpha: 0.36 });
  }

  // Sunlit/moonlit warm rim ridge on left edge
  if (highlight && seg.depth <= 2) {
    const s0 = samples[startIdx];
    g.moveTo(s0.cx - s0.nx * s0.r * 0.66, s0.cy - s0.ny * s0.r * 0.66);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const s = samples[i];
      g.lineTo(s.cx - s.nx * s.r * 0.66, s.cy - s.ny * s.r * 0.66);
    }
    const midR = samples[Math.floor((startIdx + endIdx) * 0.5)].r;
    g.stroke({ color: hiCol, width: Math.max(0.75, midR * 0.28), cap: "round", alpha: 0.46 });
  }

  // Curving organic interior wood-grain strands on trunks & primary boughs
  if (seg.depth <= 1 && samples.length >= 6) {
    const offsets = seg.depth === 0 ? [-0.32, 0.22] : [0.0];
    for (const off of offsets) {
      const gStart = Math.max(startIdx, 1);
      const gEnd = Math.min(endIdx, samples.length - 2);
      if (gEnd <= gStart) continue;
      const pStart = samples[gStart];
      g.moveTo(pStart.cx + pStart.nx * pStart.r * off, pStart.cy + pStart.ny * pStart.r * off);
      for (let i = gStart + 1; i <= gEnd; i++) {
        const s = samples[i];
        const grainShift = off + Math.sin(i * 1.15 + seg.x1 * 0.1) * 0.08;
        g.lineTo(s.cx + s.nx * s.r * grainShift, s.cy + s.ny * s.r * grainShift);
      }
      g.stroke({
        color: off < 0 ? shadowCol : hiCol,
        width: Math.max(0.7, 0.9 * girthScale),
        cap: "round",
        alpha: 0.26,
      });
    }
  }
}

function drawSeedVectorIcon(
  g: Graphics,
  choice: TreeSpecies | "auto",
  cx: number,
  cy: number,
  s = 1,
  alpha = 1,
) {
  if (choice === "auto") {
    g.circle(cx, cy, 8.5 * s).fill({ color: 0x8b5cf6, alpha: alpha * 0.22 });
    g.circle(cx, cy, 6.2 * s).fill({ color: 0xfde68a, alpha: alpha * 0.28 });
    g.ellipse(cx, cy + 0.5 * s, 4.4 * s, 5.6 * s)
      .fill({ color: 0x6d28d9, alpha })
      .stroke({ color: 0xfde68a, width: 1.1 * s, alpha });
    // Tiny 4-point star sparkle in center of mystery seed
    g.poly([
      cx, cy - 3.2 * s,
      cx + 1.0 * s, cy - 0.5 * s,
      cx + 3.2 * s, cy + 0.3 * s,
      cx + 1.0 * s, cy + 1.1 * s,
      cx, cy + 3.8 * s,
      cx - 1.0 * s, cy + 1.1 * s,
      cx - 3.2 * s, cy + 0.3 * s,
      cx - 1.0 * s, cy - 0.5 * s,
    ]).fill({ color: 0xfef3c7, alpha });
    return;
  }

  if (choice === "oak") {
    // Stem + warm oak acorn + cross-textured cap
    g.moveTo(cx, cy - 4.5 * s)
      .lineTo(cx + 0.8 * s, cy - 7.4 * s)
      .stroke({ color: 0x5c4033, width: 1.4 * s, cap: "round", alpha });
    g.ellipse(cx, cy + 1.2 * s, 4.3 * s, 5.1 * s).fill({ color: 0xb47b48, alpha });
    g.ellipse(cx - 1.3 * s, cy + 0.4 * s, 1.3 * s, 2.2 * s).fill({ color: 0xdca56c, alpha: alpha * 0.7 });
    g.ellipse(cx, cy - 2.6 * s, 4.9 * s, 2.5 * s)
      .fill({ color: 0x5c4033, alpha })
      .stroke({ color: 0x3e2723, width: 0.7 * s, alpha: alpha * 0.65 });
    return;
  }

  if (choice === "blossom") {
    // Pale rose sakura pit with a tiny 5-petal bloom bud at top
    g.ellipse(cx, cy + 1.4 * s, 3.8 * s, 4.8 * s).fill({ color: 0xe69db0, alpha });
    g.ellipse(cx - 1.0 * s, cy + 0.8 * s, 1.1 * s, 2.3 * s).fill({ color: 0xfce7f3, alpha: alpha * 0.85 });
    drawFlower(g, cx + 2.2 * s, cy - 3.4 * s, 3.4 * s, 0.25, 0xf9a8d4, 0xfdf2f8, 0xfacc15, alpha);
    return;
  }

  if (choice === "fruit") {
    // Plump orchard pip with bright green sprout leaf
    g.moveTo(cx, cy - 3.6 * s)
      .lineTo(cx + 0.4 * s, cy - 6.8 * s)
      .stroke({ color: 0x5c4033, width: 1.3 * s, cap: "round", alpha });
    g.ellipse(cx + 3.0 * s, cy - 5.2 * s, 2.6 * s, 1.3 * s).fill({ color: 0x22c55e, alpha });
    g.circle(cx, cy + 1.4 * s, 4.9 * s).fill({ color: 0xe11d48, alpha });
    g.circle(cx - 1.5 * s, cy - 0.1 * s, 1.8 * s).fill({ color: 0xfda4af, alpha: alpha * 0.6 });
    return;
  }

  if (choice === "willow") {
    // Graceful sage teardrop catkin with twin wispy filaments
    g.moveTo(cx, cy - 5.4 * s)
      .quadraticCurveTo(cx + 4.4 * s, cy - 0.5 * s, cx, cy + 5.6 * s)
      .quadraticCurveTo(cx - 4.4 * s, cy - 0.5 * s, cx, cy - 5.4 * s)
      .closePath()
      .fill({ color: 0x3b8c66, alpha });
    g.moveTo(cx - 0.8 * s, cy - 2.6 * s)
      .quadraticCurveTo(cx - 1.8 * s, cy + 0.6 * s, cx - 0.4 * s, cy + 3.4 * s)
      .stroke({ color: 0xa7f3d0, width: 1.0 * s, cap: "round", alpha: alpha * 0.85 });
    g.moveTo(cx, cy + 5.2 * s)
      .quadraticCurveTo(cx + 2.4 * s, cy + 7.2 * s, cx + 1.2 * s, cy + 8.6 * s)
      .stroke({ color: 0x6ee7b7, width: 1.0 * s, cap: "round", alpha: alpha * 0.8 });
    return;
  }

  // Pine: tiered conifer cone with emerald needles
  g.moveTo(cx - 3.6 * s, cy - 3.6 * s)
    .lineTo(cx, cy - 7.4 * s)
    .lineTo(cx + 3.6 * s, cy - 3.6 * s)
    .stroke({ color: 0x15803d, width: 1.4 * s, cap: "round", alpha });
  for (let row = 0; row < 3; row++) {
    const ry = cy - 2.2 * s + row * 2.9 * s;
    const rw = (4.6 - row * 0.7) * s;
    g.ellipse(cx, ry, rw, 2.2 * s)
      .fill({ color: row % 2 === 0 ? 0x7c4a2d : 0x5c341e, alpha })
      .stroke({ color: 0xa1623b, width: 0.6 * s, alpha: alpha * 0.6 });
  }
}

function drawBiomeVectorIcon(
  g: Graphics,
  biome: GardenBiome,
  cx: number,
  cy: number,
  s = 1,
  alpha = 1,
) {
  if (biome === "hills") {
    g.circle(cx + 4.4 * s, cy - 4.4 * s, 2.3 * s).fill({ color: 0xf59e0b, alpha });
    g.moveTo(cx - 7.5 * s, cy + 5.2 * s)
      .quadraticCurveTo(cx - 2.2 * s, cy - 3.2 * s, cx + 2.8 * s, cy + 5.2 * s)
      .closePath()
      .fill({ color: 0x52796f, alpha });
    g.moveTo(cx - 1.5 * s, cy + 5.2 * s)
      .quadraticCurveTo(cx + 3.5 * s, cy - 1.6 * s, cx + 7.5 * s, cy + 5.2 * s)
      .closePath()
      .fill({ color: 0x84a98c, alpha });
    return;
  }

  if (biome === "lake") {
    g.poly([cx - 7 * s, cy + 0.5 * s, cx - 2 * s, cy - 6.2 * s, cx + 2.5 * s, cy + 0.5 * s])
      .fill({ color: 0x64748b, alpha });
    g.poly([cx - 1 * s, cy + 0.5 * s, cx + 3.5 * s, cy - 4.8 * s, cx + 7.2 * s, cy + 0.5 * s])
      .fill({ color: 0x475569, alpha });
    g.roundRect(cx - 7.4 * s, cy + 0.6 * s, 14.8 * s, 5.2 * s, 2 * s).fill({ color: 0x38bdf8, alpha: alpha * 0.85 });
    g.moveTo(cx - 4.5 * s, cy + 3.2 * s)
      .lineTo(cx + 4.5 * s, cy + 3.2 * s)
      .stroke({ color: 0xe0f2fe, width: 1.0 * s, cap: "round", alpha });
    return;
  }

  if (biome === "zen") {
    // Crimson/sage Torii gate + raked sand lines
    g.rect(cx - 4.2 * s, cy - 3.6 * s, 1.5 * s, 7.6 * s).fill({ color: 0xdc2626, alpha });
    g.rect(cx + 2.7 * s, cy - 3.6 * s, 1.5 * s, 7.6 * s).fill({ color: 0xdc2626, alpha });
    g.roundRect(cx - 6.8 * s, cy - 5.2 * s, 13.6 * s, 1.8 * s, 0.8 * s).fill({ color: 0xb91c1c, alpha });
    g.rect(cx - 5.2 * s, cy - 2.0 * s, 10.4 * s, 1.2 * s).fill({ color: 0xdc2626, alpha });
    g.moveTo(cx - 6.5 * s, cy + 5.4 * s)
      .lineTo(cx + 6.5 * s, cy + 5.4 * s)
      .stroke({ color: 0xb5a68a, width: 1.2 * s, cap: "round", alpha });
    return;
  }

  if (biome === "cliff") {
    g.poly([cx - 7.2 * s, cy + 5.2 * s, cx - 2.0 * s, cy - 6.2 * s, cx + 3.2 * s, cy - 2.0 * s, cx + 6.8 * s, cy + 5.2 * s])
      .fill({ color: 0x57534e, alpha });
    g.poly([cx - 2.0 * s, cy - 6.2 * s, cx + 0.5 * s, cy - 1.2 * s, cx - 3.8 * s, cy + 1.2 * s])
      .fill({ color: 0x84a98c, alpha: alpha * 0.9 });
    g.ellipse(cx + 2.2 * s, cy + 2.8 * s, 5.2 * s, 2.0 * s).fill({ color: 0xe2e8f0, alpha: alpha * 0.9 });
    return;
  }

  // Beach: sunny coast + sea wave + golden sand
  g.circle(cx + 4.2 * s, cy - 4.2 * s, 2.5 * s).fill({ color: 0xfacc15, alpha });
  g.moveTo(cx - 7.2 * s, cy + 1.8 * s)
    .quadraticCurveTo(cx - 1.5 * s, cy - 2.5 * s, cx + 7.2 * s, cy + 1.2 * s)
    .lineTo(cx + 7.2 * s, cy + 4.0 * s)
    .lineTo(cx - 7.2 * s, cy + 4.0 * s)
    .closePath()
    .fill({ color: 0x0ea5e9, alpha: alpha * 0.85 });
  g.moveTo(cx - 7.4 * s, cy + 3.4 * s)
    .quadraticCurveTo(cx, cy + 1.6 * s, cx + 7.4 * s, cy + 3.8 * s)
    .lineTo(cx + 7.4 * s, cy + 5.8 * s)
    .lineTo(cx - 7.4 * s, cy + 5.8 * s)
    .closePath()
    .fill({ color: 0xeab308, alpha });
}

function drawSparkleStar(g: Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  const arm = r;
  const waist = r * 0.26;
  g.circle(x, y, arm * 1.25).fill({ color, alpha: alpha * 0.22 });
  g.poly([
    x, y - arm,
    x + waist, y - waist,
    x + arm, y,
    x + waist, y + waist,
    x, y + arm,
    x - waist, y + waist,
    x - arm, y,
    x - waist, y - waist,
  ]).fill({ color, alpha });
  g.circle(x, y, Math.max(0.7, r * 0.28)).fill({ color: 0xffffff, alpha });
}

function rotateAround(px: number, py: number, ox: number, oy: number, angle: number): [number, number] {
  if (Math.abs(angle) < 1e-6) return [px, py];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = px - ox;
  const dy = py - oy;
  return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos];
}

function wonderWorldPoint(
  attach: TreeWonder["attach"],
  lx: number,
  ly: number,
  pivotX: number,
  pivotY: number,
  trunkRot: number,
  crownRot: number,
): [number, number] {
  let px = lx;
  let py = ly;
  if (attach === "crown") {
    [px, py] = rotateAround(px, py, pivotX, pivotY, crownRot);
  }
  return rotateAround(px, py, 0, 0, trunkRot);
}

function drawTinyBird(
  g: Graphics,
  x: number,
  y: number,
  s: number,
  bodyCol: number,
  breastCol: number,
  facing: -1 | 1,
  wingAngle: number,
  chirpOpen: number,
  hasFood: boolean,
  alpha: number,
) {
  if (alpha <= 0.02) return;
  // Plump body & soft breast
  g.ellipse(x, y, 2.35 * s, 1.7 * s).fill({ color: bodyCol, alpha });
  g.ellipse(x + facing * 0.45 * s, y + 0.35 * s, 1.35 * s, 1.0 * s).fill({ color: breastCol, alpha: alpha * 0.9 });
  // Head & eye
  const hx = x + facing * 1.45 * s;
  const hy = y - 1.25 * s;
  g.circle(hx, hy, 1.32 * s).fill({ color: bodyCol, alpha });
  g.circle(hx + facing * 0.42 * s, hy - 0.18 * s, 0.38 * s).fill({ color: 0x1c1917, alpha });
  // Beak (opens slightly when chirping; holds warm berry when foraging back)
  const beakLen = 1.15 * s;
  const gap = chirpOpen * 0.55 * s;
  g.poly([
    hx + facing * 0.9 * s, hy - 0.15 * s - gap * 0.4,
    hx + facing * (0.9 * s + beakLen), hy - gap * 0.7,
    hx + facing * 0.9 * s, hy + 0.28 * s,
  ]).fill({ color: 0xf59e0b, alpha });
  if (gap > 0.12 * s) {
    g.poly([
      hx + facing * 0.9 * s, hy + 0.12 * s,
      hx + facing * (0.9 * s + beakLen * 0.9), hy + gap * 0.7,
      hx + facing * 0.9 * s, hy + 0.42 * s,
    ]).fill({ color: 0xd97706, alpha });
  }
  if (hasFood) {
    g.circle(hx + facing * (1.25 * s + beakLen * 0.6), hy + 0.2 * s, 0.72 * s).fill({ color: 0xfbbf24, alpha });
  }
  // Flapping wing + tail
  const liftY = -Math.sin(wingAngle) * 2.4 * s;
  g.moveTo(x - facing * 1.5 * s, y - 0.2 * s)
    .lineTo(x - facing * 3.1 * s, y - 1.0 * s)
    .stroke({ color: bodyCol, width: Math.max(0.9, 1.15 * s), cap: "round", alpha });
  g.moveTo(x - facing * 0.2 * s, y - 0.3 * s)
    .quadraticCurveTo(x - facing * 1.2 * s, y - 1.9 * s + liftY, x - facing * 2.6 * s, y - 0.8 * s + liftY)
    .stroke({ color: bodyCol, width: Math.max(1.0, 1.5 * s), cap: "round", alpha: alpha * 0.95 });
}

function drawAnimatedTreeWonder(
  anchorG: Graphics,
  actorG: Graphics,
  wonder: TreeWonder,
  pop: number,
  nightFactor: number,
  barkShadow: number,
  barkHi: number,
  timeSec: number,
  windVal: number,
  gustVal: number,
  seedOffset: number,
  pivotX: number,
  pivotY: number,
  trunkRot: number,
  crownRot: number,
) {
  const s = wonder.scale * pop;
  const x = wonder.x;
  const y = wonder.y;
  const [wx, wy] = wonderWorldPoint(wonder.attach, x, y, pivotX, pivotY, trunkRot, crownRot);

  if (wonder.kind === "glow_mushrooms") {
    const loop = evalGlowMushroomsCycle(timeSec, seedOffset);
    const spots: [number, number, number][] = [
      [0, 0, 1.0],
      [-5.2 * s, 1.2 * s, 0.72],
      [4.6 * s, 1.5 * s, 0.65],
    ];
    for (const [dx, dy, ms] of spots) {
      const mx = x + dx;
      const my = y + dy;
      const r = 3.8 * s * ms;
      const glowA = (0.12 + nightFactor * 0.18) * loop.glowPulse;
      anchorG.circle(mx, my - r * 0.8, r * (1.6 + loop.glowPulse * 0.35)).fill({ color: wonder.color, alpha: glowA });
      anchorG.rect(mx - r * 0.24, my - r * 0.9, r * 0.48, r * 0.95).fill({ color: 0xfef3c7, alpha: 0.95 });
      anchorG
        .moveTo(mx - r, my - r * 0.65)
        .quadraticCurveTo(mx, my - r * 1.9, mx + r, my - r * 0.65)
        .closePath()
        .fill({ color: wonder.color, alpha: 0.95 });
      anchorG.circle(mx - r * 0.35, my - r * 1.05, Math.max(0.55, r * 0.18)).fill({ color: 0xffffff, alpha: 0.9 });
      anchorG.circle(mx + r * 0.32, my - r * 0.92, Math.max(0.5, r * 0.15)).fill({ color: 0xffffff, alpha: 0.88 });
    }
    for (const sp of loop.spores) {
      if (sp.alpha <= 0.03) continue;
      actorG
        .circle(wx + sp.dx * s, wy + sp.dy * s, sp.r * 1.9 * s)
        .fill({ color: wonder.color, alpha: sp.alpha * 0.32 })
        .circle(wx + sp.dx * s, wy + sp.dy * s, sp.r * s)
        .fill({ color: wonder.accent, alpha: sp.alpha });
    }
    return;
  }

  if (wonder.kind === "fairy_house") {
    const loop = evalFairyHouseCycle(timeSec, seedOffset);
    const dw = 5.0 * s;
    const dh = 6.6 * s;
    // Recessed dark bark doorway niche carved organically into lower trunk
    anchorG
      .moveTo(x - dw * 0.60, y + dh * 0.45)
      .lineTo(x - dw * 0.60, y - dh * 0.24)
      .quadraticCurveTo(x, y - dh * 0.92, x + dw * 0.60, y - dh * 0.24)
      .lineTo(x + dw * 0.60, y + dh * 0.45)
      .closePath()
      .fill({ color: barkShadow, alpha: 0.94 });

    // Glowing warm interior revealed when the tiny wooden door swings open
    if (loop.doorOpen > 0.02) {
      anchorG
        .moveTo(x - dw * 0.44, y + dh * 0.41)
        .lineTo(x - dw * 0.44, y - dh * 0.20)
        .quadraticCurveTo(x, y - dh * 0.72, x + dw * 0.44, y - dh * 0.20)
        .lineTo(x + dw * 0.44, y + dh * 0.41)
        .closePath()
        .fill({ color: 0xfde68a, alpha: loop.doorOpen * (0.65 + 0.25 * loop.hearthGlow) });
    }

    // Warm arched wooden fairy door hinged cleanly on left edge
    const hingeScale = 1 - loop.doorOpen * 0.78;
    const doorRight = x - dw * 0.46 + dw * 0.92 * hingeScale;
    const doorMid = x - dw * 0.46 + dw * 0.46 * hingeScale;
    anchorG
      .moveTo(x - dw * 0.46, y + dh * 0.42)
      .lineTo(x - dw * 0.46, y - dh * 0.21)
      .quadraticCurveTo(doorMid, y - dh * 0.75, doorRight, y - dh * 0.21)
      .lineTo(doorRight, y + dh * 0.42)
      .closePath()
      .fill({ color: 0x9a5b2c, alpha: 0.98 });
    if (hingeScale > 0.45) {
      anchorG
        .moveTo(x - dw * 0.14 * hingeScale, y - dh * 0.02)
        .lineTo(x - dw * 0.14 * hingeScale, y + dh * 0.40)
        .stroke({ color: 0x78350f, width: Math.max(0.45, 0.55 * s), alpha: 0.42 });
      anchorG.circle(x - dw * 0.46 + dw * 0.70 * hingeScale, y + dh * 0.13, 0.68 * s).fill({ color: 0xfacc15, alpha: 1 });
    }

    // Mossy roof trim & tiny stone doorstep
    anchorG
      .moveTo(x - dw * 0.68, y - dh * 0.23)
      .quadraticCurveTo(x, y - dh * 1.04, x + dw * 0.68, y - dh * 0.23)
      .stroke({ color: 0x4d7c0f, width: Math.max(1.2, 1.7 * s), cap: "round", alpha: 0.95 });
    anchorG.ellipse(x, y + dh * 0.48, dw * 0.54, 1.0 * s).fill({ color: 0x9c9588, alpha: 0.94 });

    // Warm flickering round fairy window & compact in-trunk bloom
    const winY = y - dh * 0.20;
    anchorG
      .circle(x, winY, 1.35 * s)
      .fill({ color: 0xfef08a, alpha: 0.86 + 0.14 * loop.hearthGlow })
      .circle(x, winY, 1.35 * s)
      .stroke({ color: 0x78350f, width: 0.6 * s, alpha: 0.9 });
    anchorG.circle(x, winY, 4.5 * s).fill({ color: wonder.color, alpha: (0.04 + nightFactor * 0.08) * loop.hearthGlow });
    anchorG.circle(x, winY, 2.6 * s).fill({ color: wonder.color, alpha: (0.10 + nightFactor * 0.14) * loop.hearthGlow });

    // Gentle curling chimney smoke puffs & emerging dancing fairy in world-aligned actorG
    for (const puff of loop.smokePuffs) {
      if (puff.alpha <= 0.02) continue;
      actorG.circle(wx + puff.dx * s, wy + puff.dy * s, puff.r * s).fill({ color: 0xfef3c7, alpha: puff.alpha });
    }
    if (loop.fairy.visible) {
      for (const tr of loop.fairy.trail) {
        actorG.circle(wx + tr.dx * s, wy + tr.dy * s, 0.9 * s).fill({ color: 0xfef08a, alpha: tr.alpha });
      }
      const fx = wx + loop.fairy.dx * s;
      const fy = wy + loop.fairy.dy * s;
      const flap = Math.abs(Math.sin(loop.fairy.wingPhase));
      actorG.circle(fx, fy, 4.4 * s).fill({ color: 0xfef08a, alpha: 0.24 * loop.fairy.glow });
      actorG
        .ellipse(fx - 1.5 * s, fy - 0.6 * s, (1.2 + flap * 0.9) * s, 0.95 * s)
        .fill({ color: 0xe0f2fe, alpha: 0.78 })
        .ellipse(fx + 1.5 * s, fy - 0.6 * s, (1.2 + flap * 0.9) * s, 0.95 * s)
        .fill({ color: 0xe0f2fe, alpha: 0.78 });
      actorG.circle(fx, fy, 1.35 * s).fill({ color: 0xffffff, alpha: 0.98 });
    }
    return;
  }

  if (wonder.kind === "owl_hollow") {
    const loop = evalOwlHollowCycle(timeSec, seedOffset);
    const r = 3.7 * s;
    anchorG.ellipse(x, y, r * 1.15, r * 1.35).fill({ color: barkShadow, alpha: 0.45 });
    anchorG
      .ellipse(x, y, r * 1.02, r * 1.22)
      .fill({ color: 0x1c1917, alpha: 0.94 })
      .stroke({ color: barkHi, width: 0.85 * s, alpha: 0.78 });

    if (loop.inHollow) {
      const tiltDx = Math.sin(loop.headTilt) * 0.7 * s;
      anchorG.circle(x, y + r * 0.24, r * 0.72).fill({ color: 0xa8a29e, alpha: 0.96 });
      anchorG
        .poly([x - r * 0.58 + tiltDx, y - r * 0.18, x - r * 0.74 + tiltDx, y - r * 0.62, x - r * 0.22 + tiltDx, y - r * 0.34])
        .fill({ color: 0x78716c, alpha: 0.95 });
      anchorG
        .poly([x + r * 0.58 + tiltDx, y - r * 0.18, x + r * 0.74 + tiltDx, y - r * 0.62, x + r * 0.22 + tiltDx, y - r * 0.34])
        .fill({ color: 0x78716c, alpha: 0.95 });
      const eyeRy = Math.max(0.22, loop.eyeOpen * 1.15) * s;
      anchorG.ellipse(x - r * 0.26 + tiltDx, y - r * 0.04, 1.15 * s, eyeRy).fill({ color: 0xfef08a, alpha: 1 });
      anchorG.ellipse(x + r * 0.26 + tiltDx, y - r * 0.04, 1.15 * s, eyeRy).fill({ color: 0xfef08a, alpha: 1 });
      if (loop.eyeOpen > 0.38) {
        anchorG.circle(x - r * 0.26 + tiltDx, y - r * 0.04, 0.52 * s).fill({ color: 0x1c1917, alpha: 1 });
        anchorG.circle(x + r * 0.26 + tiltDx, y - r * 0.04, 0.52 * s).fill({ color: 0x1c1917, alpha: 1 });
      }
      anchorG
        .poly([x - 0.65 * s + tiltDx, y + 0.55 * s, x + 0.65 * s + tiltDx, y + 0.55 * s, x + tiltDx, y + 1.55 * s])
        .fill({ color: 0xf59e0b, alpha: 1 });

      if (loop.hootRing > 0.02) {
        actorG
          .circle(wx, wy, (4.5 + loop.hootRing * 10) * s)
          .stroke({ color: 0xfef08a, width: 0.9 * s, alpha: (1 - loop.hootRing) * 0.52 });
      }
    } else if (loop.flyingOwl.visible && loop.flyingOwl.alpha > 0.02) {
      const ox = wx + loop.flyingOwl.dx * s;
      const oy = wy + loop.flyingOwl.dy * s;
      const wingLift = -Math.sin(loop.flyingOwl.wingAngle) * 4.2 * s;
      const oa = loop.flyingOwl.alpha;
      anchorG.circle(x, y - 0.1 * s, 0.6 * s).fill({ color: 0xfef08a, alpha: 0.14 });
      actorG
        .moveTo(ox, oy)
        .quadraticCurveTo(ox - 3.6 * s, oy - 2.6 * s + wingLift, ox - 7.2 * s, oy + wingLift * 0.7)
        .stroke({ color: 0x78716c, width: Math.max(1.4, 2.1 * s), cap: "round", alpha: oa })
        .moveTo(ox, oy)
        .quadraticCurveTo(ox + 3.6 * s, oy - 2.6 * s + wingLift, ox + 7.2 * s, oy + wingLift * 0.7)
        .stroke({ color: 0x78716c, width: Math.max(1.4, 2.1 * s), cap: "round", alpha: oa });
      actorG.ellipse(ox, oy, 2.8 * s, 2.1 * s).fill({ color: 0xa8a29e, alpha: oa });
      actorG.circle(ox + loop.flyingOwl.facing * 2.1 * s, oy - 1.2 * s, 1.8 * s).fill({ color: 0xa8a29e, alpha: oa });
      actorG.circle(ox + loop.flyingOwl.facing * 2.7 * s, oy - 1.4 * s, 0.62 * s).fill({ color: 0xfef08a, alpha: oa });
    }
    return;
  }

  if (wonder.kind === "bird_nest") {
    const loop = evalBirdNestCycle(timeSec, seedOffset);
    const nw = 6.8 * s;
    const nh = 3.6 * s;

    // 1) Animated eggs (warming gently -> rapid wiggle & shell crack -> hatch)
    for (let i = 0; i < loop.eggs.length; i++) {
      const egg = loop.eggs[i];
      if (!egg.visible) continue;
      const ex = x + (egg.xOff + egg.wiggle * 1.1) * s;
      const ey = y + (egg.yOff - Math.abs(egg.wiggle) * 0.5) * s;
      const col = i === 0 ? wonder.color : 0xbae6fd;
      anchorG.ellipse(ex, ey, 1.65 * s, 2.05 * s).fill({ color: col, alpha: 0.98 });
      if (egg.crack > 0.08) {
        anchorG
          .moveTo(ex - 0.8 * s, ey - 0.5 * s)
          .lineTo(ex, ey + 0.1 * s)
          .lineTo(ex + 0.9 * s, ey - 0.4 * s)
          .stroke({ color: 0x44403c, width: Math.max(0.55, 0.75 * s), alpha: Math.min(0.95, egg.crack * 1.2) });
      }
    }

    // 2) Chicks perched/hopping inside the woven nest
    for (let i = 0; i < loop.chicks.length; i++) {
      const ch = loop.chicks[i];
      if (!ch.visible || !ch.inNest) continue;
      const cs = s * (0.68 + ch.growth * 0.24);
      drawTinyBird(
        anchorG,
        x + ch.dx * s,
        y + (ch.dy - ch.hopY) * s,
        cs,
        i === 0 ? 0xfbbf24 : 0xfde68a,
        0xfffbeb,
        ch.facing,
        ch.wingAngle,
        ch.chirpOpen,
        false,
        ch.alpha,
      );
    }

    // 3) Woven twig bowl in front of eggs/nested feet
    anchorG
      .moveTo(x - nw, y - 1.4 * s)
      .quadraticCurveTo(x, y + nh * 1.45, x + nw, y - 1.4 * s)
      .quadraticCurveTo(x, y - 0.4 * s, x - nw, y - 1.4 * s)
      .closePath()
      .fill({ color: 0x78492a, alpha: 0.98 });
    anchorG
      .moveTo(x - nw * 0.95, y - 1.1 * s)
      .quadraticCurveTo(x, y + 0.9 * s, x + nw * 0.95, y - 1.1 * s)
      .stroke({ color: 0xb47b48, width: 1.0 * s, cap: "round", alpha: 0.85 });

    // 4) Mother songbird (either warming/rim on crown, or flying across sky in actorG)
    const mo = loop.mother;
    if (mo.alpha > 0.02) {
      if (mo.mode === "nest" || mo.mode === "rim") {
        drawTinyBird(
          anchorG,
          x + mo.dx * s,
          y + mo.dy * s,
          s * 1.05,
          wonder.accent,
          0xfef3c7,
          mo.headTurn >= 0 ? mo.facing : (-mo.facing as -1 | 1),
          mo.wingPhase,
          mo.hasFood ? 0.45 : 0.05,
          mo.hasFood,
          mo.alpha,
        );
      } else {
        drawTinyBird(
          actorG,
          wx + mo.dx * s,
          wy + mo.dy * s,
          s * 1.05,
          wonder.accent,
          0xfef3c7,
          mo.facing,
          mo.wingPhase,
          0.1,
          mo.hasFood,
          mo.alpha,
        );
      }
    }

    // 5) Fledging chicks flying off into the sky & tiny falling feather during empty phase
    for (let i = 0; i < loop.chicks.length; i++) {
      const ch = loop.chicks[i];
      if (!ch.visible || ch.inNest) continue;
      drawTinyBird(
        actorG,
        wx + ch.dx * s,
        wy + ch.dy * s,
        s * 0.88,
        i === 0 ? 0xfbbf24 : 0xfde68a,
        0xfffbeb,
        ch.facing,
        ch.wingAngle,
        ch.chirpOpen,
        false,
        ch.alpha,
      );
    }
    if (loop.strayFeather.visible && loop.strayFeather.alpha > 0.02) {
      const fx = wx + loop.strayFeather.dx * s;
      const fy = wy + loop.strayFeather.dy * s;
      const [fx2, fy2] = rotateAround(fx + 2.4 * s, fy + 0.5 * s, fx, fy, loop.strayFeather.rot);
      actorG
        .moveTo(fx, fy)
        .lineTo(fx2, fy2)
        .stroke({ color: 0xfde68a, width: Math.max(1.0, 1.3 * s), cap: "round", alpha: loop.strayFeather.alpha });
    }
    return;
  }

  if (wonder.kind === "wind_chime") {
    const loop = evalWindChimeCycle(timeSec, windVal, gustVal, seedOffset);
    const cord = 6.5 * s;
    const [bx, by] = rotateAround(x, y + cord, x, y, loop.bellAngle);
    const [bLeftX, bLeftY] = rotateAround(x - 3.3 * s, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [bRightX, bRightY] = rotateAround(x + 3.3 * s, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [bMidX, bMidY] = rotateAround(x, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [slipTopX, slipTopY] = rotateAround(bMidX, bMidY + 2.0 * s, bMidX, bMidY, loop.slipAngle);
    const [slipBotX, slipBotY] = rotateAround(bMidX, bMidY + 7.2 * s, bMidX, bMidY, loop.slipAngle);

    anchorG.moveTo(x, y).lineTo(bx, by).stroke({ color: 0xd6d3d1, width: 0.85 * s, alpha: 0.9 });
    anchorG
      .poly([bLeftX, bLeftY, bx - 2.6 * s, by + 0.3 * s, bx, by, bx + 2.6 * s, by + 0.3 * s, bRightX, bRightY])
      .fill({ color: wonder.color, alpha: 0.88 })
      .stroke({ color: 0xffffff, width: 0.75 * s, alpha: 0.75 });
    anchorG.moveTo(bMidX, bMidY).lineTo(slipTopX, slipTopY).stroke({ color: 0xd6d3d1, width: 0.7 * s, alpha: 0.9 });
    anchorG.moveTo(slipTopX, slipTopY).lineTo(slipBotX, slipBotY).stroke({ color: wonder.accent, width: Math.max(1.6, 2.2 * s), alpha: 0.92 });
    if (loop.ringPulse > 0.05) {
      const [ringX, ringY] = wonderWorldPoint(wonder.attach, bx, by + 2.2 * s, pivotX, pivotY, trunkRot, crownRot);
      actorG
        .circle(ringX, ringY, (4.2 + loop.ringPulse * 11) * s)
        .stroke({ color: wonder.color, width: 0.85 * s, alpha: (1 - loop.ringPulse) * 0.45 });
    }
    return;
  }

  // fairy_lanterns
  const loop = evalFairyLanternCycle(timeSec, windVal, gustVal, seedOffset);
  const drop = 7.2 * s;
  const [lx, ly] = rotateAround(x, y + drop, x, y, loop.swingAngle);
  anchorG
    .moveTo(x, y)
    .lineTo(lx, ly - 2.6 * s)
    .stroke({ color: 0x78716c, width: 0.85 * s, alpha: 0.85 });
  anchorG.circle(lx, ly, (5.8 + loop.flameFlicker * 0.8) * s).fill({ color: wonder.color, alpha: (0.20 + nightFactor * 0.24) * loop.flameFlicker });
  anchorG.circle(lx, ly, 3.2 * s).fill({ color: wonder.color, alpha: 0.55 });
  anchorG.ellipse(lx, ly, 1.9 * s, 2.4 * s).fill({ color: 0xfffbeb, alpha: 0.98 });
  anchorG.rect(lx - 2.0 * s, ly - 3.1 * s, 4.0 * s, 1.1 * s).fill({ color: 0x44403c, alpha: 0.95 });

  // Wandering glowing dewdrop orb around the canopy
  const ox = wx + loop.orb.dx * s;
  const oy = wy + loop.orb.dy * s;
  actorG.circle(ox, oy, 3.6 * s).fill({ color: wonder.accent, alpha: (0.20 + nightFactor * 0.22) * loop.orb.pulse });
  actorG.circle(ox, oy, 1.3 * s).fill({ color: 0xffffff, alpha: 0.95 });
}

function drawGrassBladeCluster(
  g: Graphics,
  x: number,
  y: number,
  scale: number,
  lean: number,
  bladeCount: number,
  baseCol: number,
  midCol: number,
  tipCol: number,
  alpha = 0.94,
) {
  for (let b = 0; b < bladeCount; b++) {
    const frac = bladeCount > 1 ? b / (bladeCount - 1) - 0.5 : 0;
    const bx = x + frac * 7.2 * scale;
    const h = (7.5 + ((b * 7) % 5) * 1.45 - Math.abs(frac) * 2.2) * scale;
    const bw = (1.35 + (b % 2) * 0.35) * scale;
    const curveLean = (lean * 6.5 + frac * 5.2) * scale;
    const col = b === 0 ? baseCol : b % 2 === 1 ? midCol : tipCol;
    g.moveTo(bx - bw, y + 1.2 * scale)
      .quadraticCurveTo(bx + curveLean * 0.45, y - h * 0.55, bx + curveLean, y - h)
      .quadraticCurveTo(bx + curveLean * 0.5 + bw * 0.65, y - h * 0.5, bx + bw, y + 1.2 * scale)
      .closePath()
      .fill({ color: col, alpha });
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

function drawFallingLeafShape(
  g: Graphics,
  shape: FallingLeafShape,
  x: number,
  y: number,
  size: number,
  rot: number,
  primary: number,
  secondary: number,
  alpha = 0.9,
) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pt = (lx: number, ly: number): [number, number] => [x + lx * c - ly * s, y + lx * s + ly * c];

  if (shape === "petal" || shape === "blossom") {
    const [cx1, cy1] = pt(-size * 0.25, -size * 0.12);
    const [cx2, cy2] = pt(size * 0.25, -size * 0.12);
    const [tx, ty] = pt(0, size * 0.55);
    const [nx, ny] = pt(0, -size * 0.45);
    g.poly([tx, ty, cx1, cy1, nx, ny, cx2, cy2]).fill({ color: primary, alpha });
    const [bx, by] = pt(0, size * 0.2);
    g.circle(bx, by, Math.max(0.55, size * 0.22)).fill({ color: secondary, alpha: alpha * 0.65 });
    return;
  }

  if (shape === "pine") {
    const [bx, by] = pt(0, size * 0.55);
    const [t1x, t1y] = pt(-size * 0.55, -size * 0.85);
    const [t2x, t2y] = pt(0, -size * 1.0);
    const [t3x, t3y] = pt(size * 0.52, -size * 0.82);
    g.moveTo(bx, by).lineTo(t1x, t1y)
      .moveTo(bx, by).lineTo(t2x, t2y)
      .moveTo(bx, by).lineTo(t3x, t3y)
      .stroke({ color: primary, width: Math.max(0.75, size * 0.24), cap: "round", alpha });
    return;
  }

  if (shape === "willow") {
    const L = size * 1.45;
    const W = size * 0.34;
    const [p0x, p0y] = pt(-L, 0);
    const [p1x, p1y] = pt(-L * 0.25, -W);
    const [p2x, p2y] = pt(L * 0.4, -W * 0.75);
    const [p3x, p3y] = pt(L, 0);
    const [p4x, p4y] = pt(L * 0.4, W * 0.75);
    const [p5x, p5y] = pt(-L * 0.25, W);
    g.poly([p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, p5x, p5y]).fill({ color: primary, alpha });
    g.moveTo(p0x, p0y).lineTo(p3x, p3y).stroke({ color: secondary, width: 0.55, alpha: alpha * 0.55 });
    return;
  }

  // Pointed orchard/oak leaf with subtle central vein
  const L = size * 1.08;
  const W = size * 0.58;
  const [p0x, p0y] = pt(-L, 0);
  const [p1x, p1y] = pt(-L * 0.35, -W * 0.9);
  const [p2x, p2y] = pt(L * 0.35, -W * 0.8);
  const [p3x, p3y] = pt(L, 0);
  const [p4x, p4y] = pt(L * 0.35, W * 0.8);
  const [p5x, p5y] = pt(-L * 0.35, W * 0.9);
  g.poly([p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, p5x, p5y]).fill({ color: primary, alpha });
  g.moveTo(p0x, p0y).lineTo(p3x, p3y).stroke({ color: secondary, width: 0.6, alpha: alpha * 0.48 });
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
  callbacksOrOnUnavailable?: (() => void) | GardenSceneCallbacks,
): GardenController {
  const callbacks: GardenSceneCallbacks = typeof callbacksOrOnUnavailable === "function"
    ? { onUnavailable: callbacksOrOnUnavailable }
    : (callbacksOrOnUnavailable ?? {});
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
  let lastHasSession = state.hasSession;
  let lastZenMode = Boolean(state.zenMode);
  let lastWindActive = Boolean(state.windActive);
  let gust = 0.35;
  let seedBurst = 0;
  let elapsed = 0;
  let loopElapsed = 0;
  let clockCheckAccum = 0;
  let sampledHour = currentHour(state);
  let cleanupFn: (() => void) | undefined;
  let pendingRustle: { normX: number; normY: number; screenSpace: boolean } | null = null;
  let forceDraw: (() => void) | null = null;
  let tapHandler: ((localX: number, localY: number) => boolean) | null = null;
  let hoverHandler: ((localX: number, localY: number) => boolean) | null = null;
  let closePopupHandler: (() => boolean) | null = null;

  void init().catch(() => {
    if (!disposed) callbacks.onUnavailable?.();
  });

  return {
    update(next) {
      state = { ...next };
      targetM = targetMaturity(state);
      sampledHour = currentHour(state);
      clockCheckAccum = 0;
      forceDraw?.();
    },
    rustle(normX = 0.5, normY = 0.42, screenSpace = true) {
      gust = Math.min(1.35, gust + 0.85);
      pendingRustle = { normX, normY, screenSpace };
      forceDraw?.();
    },
    tap(localX, localY) {
      return tapHandler ? tapHandler(localX, localY) : false;
    },
    hover(localX, localY) {
      return hoverHandler ? hoverHandler(localX, localY) : false;
    },
    closePopup() {
      return closePopupHandler ? closePopupHandler() : false;
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cleanupFn?.();
    },
  };

  async function init() {
    const { Application, Container, Filter, Geometry, Graphics, Matrix, Mesh, Shader, Sprite, Text, Texture, defaultFilterVert } = await import("pixi.js");
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    const initRect = host.getBoundingClientRect();
    const initW = Math.max(Math.round(initRect.width) || host.clientWidth || W, 1);
    const initH = Math.max(Math.round(initRect.height) || host.clientHeight || H, 1);
    const initDpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    await app.init({
      width: initW,
      height: initH,
      resolution: initDpr,
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 1,
      backgroundColor: palette.sky[0],
      autoStart: true,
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

    const atlas: GardenTextureAtlas | null = createGardenTextureAtlas({ Texture });
    const skyMesh: AtmosphericSkyHandle | null = createAtmosphericSkyMesh({ Geometry, Mesh, Shader });
    const treeLighting: TreeLightingHandle | null = createTreeLightingFilter({ Filter, defaultFilterVert }, initDpr);

    const skyLayer = new Container();
    const skyBg = new Graphics();
    const sunHaloG = new Graphics();
    const sunBeams = new Graphics();
    const starsG = new Graphics();
    const cloudsLayer = new Container();
    const birdsLayer = new Container();
    if (skyMesh) {
      skyBg.visible = false;
      skyLayer.addChild(skyMesh.mesh, skyBg, starsG, sunBeams, sunHaloG, cloudsLayer, birdsLayer);
    } else {
      skyLayer.addChild(skyBg, starsG, sunBeams, sunHaloG, cloudsLayer, birdsLayer);
    }

    const hillsLayer = new Container();
    const farHillsG = new Graphics();
    const horizonMistG = new Graphics();
    const farForestLayer = new Container();
    const farForestG = new Graphics();
    farForestLayer.addChild(farForestG);
    const midHillsG = new Graphics();
    const waterFxG = new Graphics();
    const companionsLayer = new Container();
    const meadowG = new Graphics();
    const grainSprite = atlas ? new Sprite(atlas.grain) : null;
    if (grainSprite) {
      grainSprite.position.set(-140, 168);
      grainSprite.width = W + 280;
      grainSprite.height = 510;
      grainSprite.alpha = 0.11;
    }
    const grassLayer = new Container();
    const backGrassG = new Graphics();
    grassLayer.addChild(backGrassG);
    if (grainSprite) {
      hillsLayer.addChild(farHillsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grainSprite, grassLayer);
    } else {
      hillsLayer.addChild(farHillsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grassLayer);
    }

    const heroTree = new Container();
    heroTree.position.set(HERO_X, HERO_Y);
    const ghostLayer = new Container();
    const ghostG = new Graphics();
    ghostLayer.addChild(ghostG);
    ghostLayer.alpha = targetGhostAlpha(state);
    const heroShadow = new Graphics();

    const treeBody = new Container();
    const trunkBaseG = new Graphics();
    const wondersGroundG = new Graphics();
    const wondersTrunkG = new Graphics();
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
    twigsLayer.addChild(twigsG);
    const canopyFront = new Container();
    const canopyFrontG = new Graphics();
    canopyFront.addChild(canopyFrontG);
    const canopySun = new Container();
    const canopySunG = new Graphics();
    canopySun.addChild(canopySunG);
    const blossoms = new Container();
    const blossomsG = new Graphics();
    blossoms.addChild(blossomsG);
    const wondersCrownG = new Graphics();
    const rootForegroundG = new Graphics();
    const sparklesG = new Graphics();
    const wonderActorsG = new Graphics();

    crownRig.addChild(canopyMid, tendrilsLayer, canopyFront, canopySun, blossoms, wondersCrownG);
    treeBody.addChild(canopyBack, trunkBaseG, boughsG, twigsLayer, wondersGroundG, wondersTrunkG, crownRig);
    if (treeLighting) treeBody.filters = [treeLighting.filter];
    heroTree.addChild(heroShadow, ghostLayer, treeBody, rootForegroundG, sparklesG, wonderActorsG);

    let currentCrownPivotX = 0;
    let currentCrownPivotY = -12;
    let currentBarkShadow = 0x452b20;
    let currentBarkHi = 0x7c533e;
    let currentTreeScale = 1;
    let currentNightFactor = 0;
    let currentWindVal = 0;

    const foregroundGrassLayer = new Container();
    const foregroundGrassG = new Graphics();

    const backGrassField: GrassFieldMeshHandle | null = createGrassFieldMesh({ Geometry, Mesh, Shader });
    const frontGrassField: GrassFieldMeshHandle | null = createGrassFieldMesh({ Geometry, Mesh, Shader });
    if (backGrassField) grassLayer.addChild(backGrassField.mesh);
    if (frontGrassField) foregroundGrassLayer.addChild(frontGrassField.mesh);
    foregroundGrassLayer.addChild(foregroundGrassG);

    const particlesLayer = new Container();
    const windRibbonsG = new Graphics();
    const butterflyG = new Graphics();
    particlesLayer.addChild(windRibbonsG, butterflyG);

    scene.addChild(skyLayer, hillsLayer, heroTree, foregroundGrassLayer, particlesLayer);

    const seedTrayLayer = new Container();
    const trayBgG = new Graphics();
    const popupHeaderText = new Text({
      style: {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: 12,
        fontWeight: "700",
        fill: 0x1c1917,
      },
    });
    const closeText = new Text({
      text: "\u00d7",
      style: {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: 14,
        fontWeight: "700",
        fill: 0x57534e,
      },
    });
    const rerollText = new Text({
      style: {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 10,
        fontWeight: "700",
        fill: 0x1c1917,
      },
    });
    const seedSlotTexts = ["auto", ...TREE_SPECIES].map(() => ({
      title: new Text({
        style: {
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: 10.5,
          fontWeight: "700",
          fill: 0x1c1917,
        },
      }),
      sub: new Text({
        style: {
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 8.5,
          fontWeight: "600",
          fill: 0x57534e,
        },
      }),
    }));
    const biomeSlotTexts = GARDEN_BIOMES.map(() => new Text({
      style: {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: 10.5,
        fontWeight: "700",
        fill: 0x1c1917,
      },
    }));
    seedTrayLayer.addChild(trayBgG, popupHeaderText, closeText, rerollText);
    for (const st of seedSlotTexts) seedTrayLayer.addChild(st.title, st.sub);
    for (const bt of biomeSlotTexts) seedTrayLayer.addChild(bt);
    app.stage.addChild(seedTrayLayer);

    type HitRect = { x: number; y: number; w: number; h: number };
    let clouds: CloudState[] = [];
    let canopyLeafSprites: CanopySpriteEntry[] = [];
    let shakeStress = 0;
    let dynamicFalls: FallingBody[] = [];
    const knockedAdornments = new Map<number, number>();
    let refreshPreMatureAdornments = false;
    let grassGraphics: Graphics[] = [];
    let currentNightShade = 0;
    let currentMistShift = 0;
    let currentCelestial = computeCelestial(sampledHour);
    let currentHaloColor = 0xf6deab;
    let currentHaloStrength = 0.36;
    let currentHorizonColor = 0xe4d6bc;
    let currentHorizonStrength = 0.16;
    let currentSkyStops: readonly [number, number, number, number] = [0x0f172a, 0x1e293b, 0x334155, 0x475569];
    let companions: Companion[] = [];
    let viewW = initW;
    let viewH = initH;
    let activePopup: "none" | "seed" | "biome" = "none";
    function setPopup(next: "none" | "seed" | "biome") {
      if (activePopup === next) return;
      activePopup = next;
      callbacks.onPopupChange?.(activePopup !== "none");
    }
    let hoveredTarget: TreeSpecies | "auto" | GardenBiome | "trigger-seed" | "trigger-biome" | "reroll" | "close" | null = null;
    let triggerSeedRect: HitRect | null = null;
    let triggerBiomeRect: HitRect | null = null;
    let popupRect: HitRect | null = null;
    let closeRect: HitRect | null = null;
    let rerollRect: HitRect | null = null;
    let slotRects: ({ id: TreeSpecies | "auto" } & HitRect)[] = [];
    let biomeRects: ({ id: GardenBiome } & HitRect)[] = [];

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

    const leaves: LeafParticle[] = Array.from({ length: 14 }, (_, i) => {
      const g = new Graphics();
      particlesLayer.addChild(g);
      const ambient = i < 8;
      return {
        g,
        x: 40 + i * 32,
        y: 50 + (i % 4) * 22,
        vx: 11 + (i % 3) * 5,
        vy: 12 + (i % 4) * 3.5,
        spin: i * 0.7,
        active: ambient,
        life: ambient ? 1 : 0,
      };
    });

    function pointInRect(x: number, y: number, r: HitRect | null): boolean {
      return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    }

    function drawSeedTray() {
      if (state.zenMode) setPopup("none");
      if (state.hasSession && activePopup === "seed") setPopup("none");
      seedTrayLayer.visible = !state.zenMode;
      if (state.zenMode) {
        triggerSeedRect = null;
        triggerBiomeRect = null;
        popupRect = null;
        closeRect = null;
        rerollRect = null;
        slotRects = [];
        biomeRects = [];
        return;
      }

      const activeChoice: TreeSpecies | "auto" = state.preferredSpecies ?? "auto";
      const activeBiome: GardenBiome = state.biome ?? "hills";
      const dark = palette.night;
      const isRare = cachedTree.rarity !== null;
      const t = trayText[state.lang];
      trayBgG.clear();

      if (activePopup === "none") {
        popupHeaderText.visible = false;
        closeText.visible = false;
        rerollText.visible = false;
        for (const st of seedSlotTexts) {
          st.title.visible = false;
          st.sub.visible = false;
        }
        for (const bt of biomeSlotTexts) bt.visible = false;
        popupRect = null;
        closeRect = null;
        rerollRect = null;
        slotRects = [];
        biomeRects = [];

        const btnSize = 38;
        const bx = viewW - 11 - btnSize;
        const bgCol = dark ? 0x0f172a : 0xfbf8f1;

        if (!state.hasSession) {
          const sy = 40;
          triggerSeedRect = { x: bx, y: sy, w: btnSize, h: btnSize };
          const seedHover = hoveredTarget === "trigger-seed";
          const seedBorder = isRare ? 0xf59e0b : seedHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2);
          trayBgG
            .roundRect(bx, sy, btnSize, btnSize, 12)
            .fill({ color: bgCol, alpha: seedHover ? 0.96 : 0.88 })
            .stroke({ color: seedBorder, width: isRare || seedHover ? 1.5 : 1.1, alpha: 0.95 });
          drawSeedVectorIcon(trayBgG, activeChoice, bx + btnSize * 0.5, sy + btnSize * 0.5, 1.08, 1);
          if (isRare) {
            drawSparkleStar(trayBgG, bx + btnSize - 7, sy + 7, 3.1, 0xf59e0b, 0.96);
          }
        } else {
          triggerSeedRect = null;
        }

        const by = state.hasSession ? 40 : 84;
        triggerBiomeRect = { x: bx, y: by, w: btnSize, h: btnSize };
        const biomeHover = hoveredTarget === "trigger-biome";
        const biomeBorder = biomeHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2);
        trayBgG
          .roundRect(bx, by, btnSize, btnSize, 12)
          .fill({ color: bgCol, alpha: biomeHover ? 0.96 : 0.88 })
          .stroke({ color: biomeBorder, width: biomeHover ? 1.5 : 1.1, alpha: 0.95 });
        drawBiomeVectorIcon(trayBgG, activeBiome, bx + btnSize * 0.5, by + btnSize * 0.5, 1.05, 1);
        return;
      }

      triggerSeedRect = null;
      triggerBiomeRect = null;
      popupHeaderText.visible = true;
      closeText.visible = true;

      // Dim scrim
      trayBgG.rect(0, 0, viewW, viewH).fill({ color: 0x0f172a, alpha: dark ? 0.52 : 0.36 });

      if (activePopup === "biome") {
        rerollText.visible = false;
        rerollRect = null;
        slotRects = [];
        for (const st of seedSlotTexts) {
          st.title.visible = false;
          st.sub.visible = false;
        }
        for (const bt of biomeSlotTexts) bt.visible = true;

        const popW = Math.min(Math.max(viewW - 24, 240), 340);
        const popH = Math.min(Math.max(viewH - 20, 186), 196);
        const popX = (viewW - popW) * 0.5;
        const popY = (viewH - popH) * 0.5;
        popupRect = { x: popX, y: popY, w: popW, h: popH };

        trayBgG
          .roundRect(popX, popY, popW, popH, 16)
          .fill({ color: dark ? 0x0f172a : 0xfbf8f1, alpha: 0.98 })
          .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1.4, alpha: 0.95 });

        const activeLabel = (GARDEN_BIOMES.find((item) => item.id === activeBiome) ?? GARDEN_BIOMES[0]).label[state.lang];
        popupHeaderText.text = `${t.biome} \u00b7 ${activeLabel}`;
        popupHeaderText.style.fill = dark ? 0xf1f5f9 : 0x1c1917;
        popupHeaderText.position.set(popX + 14, popY + 12);

        const closeSize = 24;
        const cx = popX + popW - closeSize - 10;
        const cy = popY + 9;
        closeRect = { x: cx, y: cy, w: closeSize, h: closeSize };
        const closeHover = hoveredTarget === "close";
        trayBgG
          .circle(cx + closeSize * 0.5, cy + closeSize * 0.5, closeSize * 0.5)
          .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: closeHover ? 1 : 0.85 })
          .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1, alpha: 0.9 });
        closeText.style.fill = dark ? 0xe2e8f0 : 0x44403c;
        closeText.position.set(cx + (closeSize - closeText.width) * 0.5, cy + (closeSize - closeText.height) * 0.5 - 0.5);

        const padX = 12;
        const gridX = popX + padX;
        const gridY = popY + 42;
        const gridW = popW - padX * 2;
        const gridH = popH - 56;
        const gap = 8;
        const tileW = (gridW - gap * 2) / 3;
        const tileH = (gridH - gap) / 2;
        const nextBiomeRects: ({ id: GardenBiome } & HitRect)[] = [];

        GARDEN_BIOMES.forEach((item, i) => {
          const row = i < 3 ? 0 : 1;
          const col = i < 3 ? i : i - 3;
          const rowStartX = row === 0 ? gridX : popX + (popW - (tileW * 2 + gap)) * 0.5;
          const bx = rowStartX + col * (tileW + gap);
          const by = gridY + row * (tileH + gap);
          nextBiomeRects.push({ id: item.id, x: bx, y: by, w: tileW, h: tileH });

          const selected = activeBiome === item.id;
          const hovered = hoveredTarget === item.id;
          const bgCol = selected
            ? (dark ? 0x1e293b : 0xffffff)
            : hovered
              ? (dark ? 0x1e293b : 0xf3eee3)
              : (dark ? 0x172033 : 0xf4efe4);
          const borderCol = selected
            ? 0x2d6a4f
            : hovered
              ? (dark ? 0x64748b : 0xa8a29e)
              : (dark ? 0x334155 : 0xe2dbce);

          trayBgG
            .roundRect(bx, by, tileW, tileH, 12)
            .fill({ color: bgCol, alpha: selected ? 1 : hovered ? 0.95 : 0.84 })
            .stroke({ color: borderCol, width: selected ? 1.6 : 1, alpha: 0.95 });

          drawBiomeVectorIcon(trayBgG, item.id, bx + tileW * 0.5, by + tileH * 0.36, 1.15, selected || hovered ? 1 : 0.86);

          const bt = biomeSlotTexts[i];
          bt.text = item.label[state.lang];
          bt.style.fill = selected
            ? (dark ? 0xa7f3d0 : 0x14532d)
            : (dark ? 0xe2e8f0 : 0x292524);
          bt.position.set(bx + (tileW - bt.width) * 0.5, by + tileH * 0.65);
        });
        biomeRects = nextBiomeRects;
        return;
      }

      biomeRects = [];
      for (const bt of biomeSlotTexts) bt.visible = false;
      rerollText.visible = true;
      for (const st of seedSlotTexts) {
        st.title.visible = true;
        st.sub.visible = true;
      }

      const popW = Math.min(Math.max(viewW - 28, 260), 360);
      const popH = Math.min(Math.max(viewH - 20, 206), 224);
      const popX = (viewW - popW) * 0.5;
      const popY = (viewH - popH) * 0.5;
      popupRect = { x: popX, y: popY, w: popW, h: popH };

      trayBgG
        .roundRect(popX, popY, popW, popH, 16)
        .fill({ color: dark ? 0x0f172a : 0xfbf8f1, alpha: 0.98 })
        .stroke({ color: isRare ? 0xf59e0b : (dark ? 0x475569 : 0xd6cfc2), width: 1.4, alpha: 0.95 });

      // Header title & close button
      const mins = t.minutes(getSpeciesGrowthMinutes(cachedTree.species));
      popupHeaderText.text = cachedTree.rarity
        ? `\u2726 ${RARITY_LABELS[cachedTree.rarity][state.lang]} \u00b7 ${cachedTree.label[state.lang]} (${mins})`
        : `${t.seed} \u00b7 ${cachedTree.label[state.lang]} (${mins})`;
      popupHeaderText.style.fill = isRare
        ? (dark ? 0xfde68a : 0x92400e)
        : (dark ? 0xf1f5f9 : 0x1c1917);
      popupHeaderText.position.set(popX + 14, popY + 12);

      const closeSize = 24;
      const cx = popX + popW - closeSize - 10;
      const cy = popY + 9;
      closeRect = { x: cx, y: cy, w: closeSize, h: closeSize };
      const closeHover = hoveredTarget === "close";
      trayBgG
        .circle(cx + closeSize * 0.5, cy + closeSize * 0.5, closeSize * 0.5)
        .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: closeHover ? 1 : 0.85 })
        .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1, alpha: 0.9 });
      closeText.style.fill = dark ? 0xe2e8f0 : 0x44403c;
      closeText.position.set(cx + (closeSize - closeText.width) * 0.5, cy + (closeSize - closeText.height) * 0.5 - 0.5);

      // 3x2 grid of seed tiles
      const seedSlots: readonly { id: TreeSpecies | "auto"; name: string; sub: string }[] = [
        { id: "auto", name: t.mystery, sub: t.random },
        ...TREE_SPECIES.map((sp) => ({ id: sp.id, name: sp.short[state.lang], sub: t.minutes(sp.growthMinutes) })),
      ];
      const padX = 12;
      const gridX = popX + padX;
      const gridY = popY + 38;
      const gridW = popW - padX * 2;
      const gridH = popH - 80;
      const gap = 7;
      const tileW = (gridW - gap * 2) / 3;
      const tileH = (gridH - gap) / 2;
      const nextRects: ({ id: TreeSpecies | "auto" } & HitRect)[] = [];

      for (let i = 0; i < seedSlots.length; i++) {
        const meta = seedSlots[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const sx = gridX + col * (tileW + gap);
        const sy = gridY + row * (tileH + gap);
        nextRects.push({ id: meta.id, x: sx, y: sy, w: tileW, h: tileH });

        const selected = activeChoice === meta.id;
        const hovered = hoveredTarget === meta.id;
        const accent = isRare && selected ? 0xd97706 : 0x2d6a4f;
        const bgCol = selected
          ? (dark ? 0x1e293b : 0xffffff)
          : hovered
            ? (dark ? 0x1e293b : 0xf3eee3)
            : (dark ? 0x172033 : 0xf4efe4);
        const borderCol = selected
          ? accent
          : hovered
            ? (dark ? 0x64748b : 0xa8a29e)
            : (dark ? 0x334155 : 0xe2dbce);

        trayBgG
          .roundRect(sx, sy, tileW, tileH, 11)
          .fill({ color: bgCol, alpha: selected ? 1 : hovered ? 0.95 : 0.84 })
          .stroke({ color: borderCol, width: selected ? 1.6 : 1, alpha: 0.95 });

        if (selected && isRare) {
          drawSparkleStar(trayBgG, sx + tileW - 8, sy + 8, 3.2, 0xf59e0b, 0.96);
        }

        drawSeedVectorIcon(trayBgG, meta.id, sx + tileW * 0.5, sy + tileH * 0.34, 1.0, selected || hovered ? 1 : 0.86);

        const texts = seedSlotTexts[i];
        texts.title.text = meta.name;
        texts.sub.text = meta.sub;
        texts.title.style.fill = selected
          ? (dark ? 0xfef3c7 : 0x14532d)
          : (dark ? 0xe2e8f0 : 0x292524);
        texts.sub.style.fill = selected
          ? (dark ? 0xfbbf24 : 0x15803d)
          : (dark ? 0x94a3b8 : 0x78716c);
        texts.title.position.set(sx + (tileW - texts.title.width) * 0.5, sy + tileH * 0.56);
        texts.sub.position.set(sx + (tileW - texts.sub.width) * 0.5, sy + tileH * 0.76);
      }
      slotRects = nextRects;

      // Footer reroll button
      const rw = 136;
      const rh = 26;
      const rx = popX + (popW - rw) * 0.5;
      const ry = popY + popH - rh - 9;
      rerollRect = { x: rx, y: ry, w: rw, h: rh };
      const rerollHover = hoveredTarget === "reroll";
      trayBgG
        .roundRect(rx, ry, rw, rh, 13)
        .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: rerollHover ? 1 : 0.9 })
        .stroke({ color: rerollHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2), width: 1.1, alpha: 0.95 });
      rerollText.text = `\u21bb ${t.reroll}`;
      rerollText.style.fill = dark ? 0xf1f5f9 : 0x1c1917;
      rerollText.position.set(rx + (rw - rerollText.width) * 0.5, ry + (rh - rerollText.height) * 0.5);
    }

    function fitScene() {
      const rect = host.getBoundingClientRect();
      const w = Math.max(Math.round(rect.width) || host.clientWidth || W, 1);
      const h = Math.max(Math.round(rect.height) || host.clientHeight || H, 1);
      const targetRes = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
      viewW = w;
      viewH = h;
      app.renderer.resize(w, h, targetRes);
      if (state.zenMode) {
        const minWidthCover = w / 420;
        const scale = Math.max(minWidthCover, w < h ? (w / W) * 1.12 : Math.min((h * 0.72) / H, w / W));
        scene.scale.set(scale);
        const heroAnchorY = h * (w < h ? 0.60 : 0.68);
        scene.position.set((w - W * scale) / 2, heroAnchorY - HERO_Y * scale);
      } else {
        const scale = Math.max(w / W, h / H);
        scene.scale.set(scale);
        scene.position.set((w - W * scale) / 2, (h - H * scale) / 2);
      }
      drawSeedTray();
    }

    function hitTargetAt(localX: number, localY: number): TreeSpecies | "auto" | GardenBiome | "trigger-seed" | "trigger-biome" | "reroll" | "close" | null {
      if (state.zenMode) return null;
      if (activePopup === "none") {
        if (!state.hasSession && pointInRect(localX, localY, triggerSeedRect)) return "trigger-seed";
        if (pointInRect(localX, localY, triggerBiomeRect)) return "trigger-biome";
        return null;
      }
      if (pointInRect(localX, localY, closeRect)) return "close";
      if (activePopup === "biome") {
        for (const rect of biomeRects) {
          if (pointInRect(localX, localY, rect)) return rect.id;
        }
        return null;
      }
      if (pointInRect(localX, localY, rerollRect)) return "reroll";
      for (const rect of slotRects) {
        if (pointInRect(localX, localY, rect)) return rect.id;
      }
      return null;
    }

    tapHandler = (localX, localY) => {
      if (state.zenMode) return false;
      if (activePopup === "none") {
        if (!state.hasSession && pointInRect(localX, localY, triggerSeedRect)) {
          setPopup("seed");
          drawSeedTray();
          if (reducedMotion.matches) app.render();
          return true;
        }
        if (pointInRect(localX, localY, triggerBiomeRect)) {
          setPopup("biome");
          drawSeedTray();
          if (reducedMotion.matches) app.render();
          return true;
        }
        return false;
      }

      if (pointInRect(localX, localY, closeRect) || !pointInRect(localX, localY, popupRect)) {
        setPopup("none");
        drawSeedTray();
        if (reducedMotion.matches) app.render();
        return true;
      }

      if (activePopup === "biome") {
        const hitBiome = biomeRects.find((rect) => pointInRect(localX, localY, rect));
        if (hitBiome) {
          callbacks.onSelectBiome?.(hitBiome.id);
          setPopup("none");
          drawSeedTray();
          forceDraw?.();
          return true;
        }
        return true;
      }

      if (pointInRect(localX, localY, rerollRect)) {
        seedBurst = 1;
        callbacks.onRollSeed?.();
        forceDraw?.();
        return true;
      }

      const hit = slotRects.find((rect) => pointInRect(localX, localY, rect));
      if (hit) {
        seedBurst = 1;
        const currentChoice = state.preferredSpecies ?? "auto";
        if (hit.id === currentChoice) {
          callbacks.onRollSeed?.();
        } else {
          callbacks.onSelectSpecies?.(hit.id);
        }
        setPopup("none");
        drawSeedTray();
        forceDraw?.();
        return true;
      }

      return true;
    };

    hoverHandler = (localX, localY) => {
      const nextHover = hitTargetAt(localX, localY);
      if (nextHover !== hoveredTarget) {
        hoveredTarget = nextHover;
        drawSeedTray();
        if (reducedMotion.matches) app.render();
      }
      return Boolean(nextHover);
    };

    closePopupHandler = () => {
      if (activePopup === "none") return false;
      setPopup("none");
      drawSeedTray();
      if (reducedMotion.matches) app.render();
      return true;
    };

    function ensurePCGForSeed() {
      const nextKey = `${state.seed}|${state.species}|${state.variantIndex ?? "auto"}`;
      if (cachedTreeKey !== nextKey) {
        cachedTreeKey = nextKey;
        cachedTree = generateProceduralTree(state.seed, {
          species: state.species === "auto" ? undefined : state.species,
          variantIndex: state.variantIndex,
        });
        cachedMeadow = generateMeadowLayout(state.seed);
        shakeStress = 0;
        dynamicFalls = [];
        knockedAdornments.clear();
        refreshPreMatureAdornments = false;

        for (const c of clouds) {
          c.g.destroy();
          c.sprite?.destroy();
        }
        cloudsLayer.removeChildren();
        clouds = cachedMeadow.clouds.map((cl, idx) => {
          const g = new Graphics();
          let sprite: Sprite | null = null;
          if (atlas) {
            sprite = new Sprite(atlas.clouds[idx % atlas.clouds.length]);
            sprite.anchor.set(0.5, 0.5);
            cloudsLayer.addChild(sprite);
          } else {
            cloudsLayer.addChild(g);
          }
          return { g, sprite, ...cl, idx };
        });

        for (const g of grassGraphics) g.destroy();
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
      currentCelestial = celestial;
      currentSkyStops = bandColors;
      currentHaloColor = celestial.kind === "sun"
        ? lerpColor(p.sunHalo, 0xf59e6c, celestial.twilight * 0.65)
        : (p.night ? p.sunHalo : 0xcbd5e1);
      currentHaloStrength = withered ? 0.08 : (celestial.kind === "sun" ? 0.42 : 0.24) * celestial.bodyAlpha;
      currentHorizonColor = p.night
        ? lerpColor(bandColors[3], mistCol, 0.32)
        : lerpColor(bandColors[3], p.farHill, 0.35);
      currentHorizonStrength = 0.18 + darkMist * 0.18 + celestial.twilight * 0.12;

      if (skyMesh) {
        skyMesh.update({
          stops: currentSkyStops,
          lightX: celestial.x,
          lightY: celestial.y,
          haloColor: currentHaloColor,
          haloStrength: currentHaloStrength,
          horizonColor: currentHorizonColor,
          horizonStrength: currentHorizonStrength,
          nightFactor: 1 - celestial.daylight,
          time: elapsed,
        });
      } else {
        skyBg.clear();
        skyBg.rect(-140, -360, W + 280, 345).fill(bandColors[0]);
        const steps = 24;
        const topY = -20;
        const stepH = (H + 40) / steps;
        for (let i = 0; i < steps; i++) {
          skyBg.rect(-140, topY + i * stepH, W + 280, stepH + 1).fill(sampleSky(bandColors, i / (steps - 1)));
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
      }

      starsG.clear();
      const starA = celestial.starAlpha;
      if (starA > 0.04) {
        STARS.forEach(([sx, sy, sr], idx) => {
          if (idx % 3 === 0) {
            drawSparkleStar(starsG, sx, sy, sr * 1.9, 0xfffcf2, 0.72 * starA);
          } else {
            starsG.circle(sx, sy, sr).fill({ color: 0xfffcf2, alpha: 0.78 * starA });
          }
        });
      }

      const cx = celestial.x;
      const cy = celestial.y;
      sunBeams.clear();
      if (!withered && celestial.kind === "sun") {
        const beamAlpha = (state.running ? 0.14 : 0.08) * (p.night ? 0.65 : 1) * celestial.bodyAlpha;
        const beamColor = lerpColor(p.sunbeam, 0xf7b277, celestial.twilight * 0.6);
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
        const dayCloud = lerpColor(mistCol, 0xe8edf5, 0.35);
        const cloudCol = p.night
          ? lerpColor(p.cloud, lerpColor(dayCloud, 0xb8c7df, 0.56), 0.54 + celestial.daylight * 0.42)
          : tint(p.cloud, 0.85);
        const litCloudCol = celestial.twilight > 0.05
          ? lerpColor(cloudCol, 0xfde2c8, celestial.twilight * 0.38)
          : cloudCol;
        const alpha = p.night
          ? 0.62 + celestial.daylight * 0.24
          : (withered ? 0.52 : 0.88) * (1 - nightShade * 0.28);
        if (c.sprite) {
          c.sprite.tint = litCloudCol;
          c.sprite.alpha = alpha;
          c.sprite.scale.set(0.64 * c.scale, 0.56 * c.scale);
          c.sprite.position.set(c.x, c.y);
        } else {
          c.g.clear();
          c.g
            .ellipse(0, 0, 24 * c.scale, 8.5 * c.scale)
            .fill({ color: litCloudCol, alpha })
            .ellipse(-11 * c.scale, -3.5 * c.scale, 13 * c.scale, 7 * c.scale)
            .fill({ color: litCloudCol, alpha })
            .ellipse(9 * c.scale, -4 * c.scale, 15 * c.scale, 8 * c.scale)
            .fill({ color: litCloudCol, alpha });
          if (c.lobes > 3) {
            c.g.ellipse(18 * c.scale, -1 * c.scale, 10 * c.scale, 5.5 * c.scale).fill({ color: litCloudCol, alpha });
          }
          c.g.position.set(c.x, c.y);
        }
      }

      if (grainSprite) {
        grainSprite.alpha = p.night ? 0.06 + celestial.daylight * 0.05 : 0.11;
      }

      const curves = getHillCurves(cachedMeadow.farY, cachedMeadow.midY);
      const fy = cachedMeadow.farY;
      const biome = state.biome ?? "hills";

      farHillsG.clear();
      horizonMistG.clear();
      midHillsG.clear();
      meadowG.clear();
      waterFxG.clear();

      let bottomFillColor = tint(p.meadow, 0.82);
      const farPeakCol = lerpColor(tint(p.farHill), currentHorizonColor, 0.36);
      // Distant alpine mountain silhouette behind all biomes (no flat empty skyline)
      farHillsG
        .moveTo(-160, 240)
        .lineTo(-160, fy - 4)
        .lineTo(-92, fy - 24)
        .lineTo(-28, fy - 8)
        .lineTo(36, fy - 30)
        .lineTo(104, fy - 12)
        .lineTo(166, fy - 22)
        .lineTo(238, fy - 34)
        .lineTo(312, fy - 13)
        .lineTo(384, fy - 28)
        .lineTo(458, fy - 10)
        .lineTo(W + 160, fy - 18)
        .lineTo(W + 160, 240)
        .closePath()
        .fill({ color: farPeakCol, alpha: biome === "beach" ? 0.24 : 0.48 });

      if (biome === "lake") {
        bottomFillColor = tint(p.meadow, 0.85);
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

        // Continuous far shoreline woodland treeline & tiny pine tips
        for (let px = -70; px <= W + 70; px += 12) {
          const ridgeY = fy - 4 - Math.sin(px * 0.032) * 10;
          const th = 5 + Math.abs(Math.sin(px * 0.17 + state.seed)) * 7;
          farHillsG.poly([px - 4, ridgeY + 2, px, ridgeY - th, px + 4, ridgeY + 2]).fill({ color: tint(p.farTree), alpha: 0.72 });
        }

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

        // Rustic wooden dock / pier extending from the left shore + shoreline cattail reeds
        const dockCol = tint(p.mound, 0.85);
        midHillsG
          .rect(18, waterTop + 8, 52, 3.2).fill(dockCol)
          .rect(24, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85))
          .rect(42, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85))
          .rect(62, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85));
        for (const [rx, ry] of [[292, 168], [297, 171], [303, 167], [38, 174], [43, 172]] as const) {
          midHillsG
            .moveTo(rx, ry + 7)
            .quadraticCurveTo(rx + 1.5, ry + 2, rx + 0.5, ry - 6)
            .stroke({ color: tint(p.grass, 0.75), width: 1.1, cap: "round", alpha: 0.86 })
            .ellipse(rx + 0.5, ry - 4.5, 1.1, 2.4).fill({ color: 0x6b4226, alpha: 0.92 });
        }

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
        bottomFillColor = tint(p.meadow, 0.85);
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
        bottomFillColor = tint(p.mound, 0.8);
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

        // Distant coastal headland lighthouse silhouette + glowing warm beacon
        const lhX = 32;
        const lhY = fy - 4;
        farHillsG
          .poly([lhX - 3.2, lhY + 6, lhX - 1.8, lhY - 9, lhX + 1.8, lhY - 9, lhX + 3.2, lhY + 6])
          .fill({ color: tint(p.farTree, 0.85), alpha: 0.92 })
          .rect(lhX - 2.3, lhY - 12.5, 4.6, 3.6).fill({ color: tint(p.pebble, 0.85), alpha: 0.9 })
          .circle(lhX, lhY - 10.8, 1.7).fill({ color: 0xfef08a, alpha: 0.95 })
          .circle(lhX, lhY - 10.8, 5.2).fill({ color: 0xfde68a, alpha: 0.22 + (1 - celestial.daylight) * 0.24 });

        const sandCol = p.night ? lerpColor(0x453d38, 0xc9b997, celestial.daylight * 0.72) : tint(0xe6d2a4, 0.76);
        bottomFillColor = sandCol;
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

        const forestRng = mulberry32(((state.seed ^ 0x45d9f3b) >>> 0) || 1);
        const ridgeCol = tint(p.farTree);
        const ridgeDark = lerpColor(ridgeCol, tint(p.farHill), 0.32);
        // Continuous organic distant forest treeline running softly along the ridge
        for (let tx = -110; tx <= W + 110; tx += 11) {
          const ty = sampleFarHillY(clamp(tx, 0, W), fy) + 1.5;
          const r = 4.2 + forestRng() * 4.5;
          farHillsG
            .ellipse(tx, ty, r * 1.18, r * 0.74)
            .fill({ color: forestRng() > 0.35 ? ridgeCol : ridgeDark, alpha: 0.68 });
        }

        // Tiny distant hillside cottage silhouette perched gracefully on left meadow ridge
        const cotX = 52;
        const cotY = sampleFarHillY(cotX, fy) - 1;
        const wallC = tint(p.farTree, 0.85);
        farHillsG
          .rect(cotX - 5.5, cotY - 5, 11, 6.2).fill({ color: wallC, alpha: 0.9 })
          .poly([cotX - 7, cotY - 5, cotX, cotY - 10.5, cotX + 7, cotY - 5]).fill({ color: lerpColor(wallC, 0x3b2f2f, 0.35), alpha: 0.92 })
          .rect(cotX + 2.2, cotY - 10.2, 2.2, 4.2).fill({ color: wallC, alpha: 0.9 })
          .circle(cotX - 1.4, cotY - 2.3, 1.25).fill({ color: 0xfef08a, alpha: 0.65 + (1 - celestial.daylight) * 0.32 })
          .circle(cotX - 1.4, cotY - 2.3, 4.2).fill({ color: 0xfde68a, alpha: 0.14 + (1 - celestial.daylight) * 0.22 });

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

        // Soft layered midground shrub groves & mossy boulders on both flanks
        const midSlopeCol = tint(p.meadowShadow, 0.88);
        const shrubCol = tint(p.grass, 0.72);
        const rockCol = tint(p.pebble, 0.8);
        const fenceCol = tint(p.mound, 0.82);
        for (const [sx, sy, sr] of [[28, 166, 7.5], [40, 169, 5.5], [312, 164, 8], [326, 167, 6], [-24, 170, 9], [374, 168, 8.5]] as const) {
          midHillsG
            .ellipse(sx, sy, sr * 1.45, sr * 0.72).fill({ color: midSlopeCol, alpha: 0.72 })
            .ellipse(sx - sr * 0.35, sy - sr * 0.28, sr * 0.85, sr * 0.56).fill({ color: shrubCol, alpha: 0.68 });
        }
        // Gentle winding hillside footpath & rustic wooden fence posts curving behind the tree meadow
        midHillsG
          .moveTo(cotX + 3, 152)
          .quadraticCurveTo(84, 164, 118, 178)
          .stroke({ color: tint(p.moundHighlight, 0.65), width: 2.8, cap: "round", alpha: 0.32 });
        for (const fx of [246, 258, 270, 282]) {
          const fyPost = 166 + ((fx - 246) * 0.08);
          midHillsG.rect(fx, fyPost - 5.5, 1.5, 5.8).fill({ color: fenceCol, alpha: 0.72 });
        }
        midHillsG
          .moveTo(245, 163).lineTo(284, 165.8).stroke({ color: fenceCol, width: 0.9, alpha: 0.65 })
          .ellipse(98, 172, 5.2, 2.8).fill({ color: rockCol, alpha: 0.85 })
          .ellipse(104, 173.5, 3.2, 1.9).fill({ color: rockCol, alpha: 0.8 })
          .ellipse(254, 174, 4.4, 2.3).fill({ color: rockCol, alpha: 0.82 });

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

      // Organic rolling meadow depth & soil grounding (replaces the old flat dark oval)
      const groundShade = biome === "beach"
        ? lerpColor(bottomFillColor, 0x9c8253, 0.22)
        : biome === "cliff"
          ? tint(p.pebble, 0.78)
          : tint(p.meadowShadow, 0.85);
      const groundGlow = biome === "beach"
        ? lerpColor(bottomFillColor, 0xfef3c7, 0.24)
        : tint(p.moundHighlight, 0.7);

      meadowG.rect(-140, 240, W + 280, 440).fill(bottomFillColor);

      // Gentle rolling ground bands & sun-dappled meadow washes (no hard horizontal stripe strokes)
      const contourBands = [
        [206, 8, groundShade, 0.12],
        [234, -9, groundGlow, 0.10],
        [268, 10, groundShade, 0.14],
        [312, -8, groundShade, 0.18],
        [358, 9, groundGlow, 0.08],
      ] as const;
      for (const [cyBand, curveBow, colBand, aBand] of contourBands) {
        meadowG
          .moveTo(-140, cyBand)
          .quadraticCurveTo(W * 0.5, cyBand + curveBow, W + 140, cyBand - curveBow * 0.4)
          .lineTo(W + 140, cyBand + 42)
          .lineTo(-140, cyBand + 42)
          .closePath()
          .fill({ color: colBand, alpha: aBand });
      }

      // Scattered mossy stones & leafy foreground meadow clusters for grounded richness
      const stoneMeadowCol = tint(p.pebble, 0.76);
      const bushMeadowCol = tint(p.meadowShadow, 0.86);
      for (const [mx, my, rx, ry] of [
        [-42, 224, 5.5, 2.6],
        [44, 214, 4.4, 2.1],
        [296, 218, 5.2, 2.5],
        [388, 242, 6.2, 2.8],
        [102, 266, 3.8, 1.8],
        [248, 282, 4.2, 2.0],
      ] as const) {
        meadowG
          .ellipse(mx, my + 0.8, rx * 1.35, ry * 1.15).fill({ color: bushMeadowCol, alpha: 0.34 })
          .ellipse(mx, my, rx, ry).fill({ color: stoneMeadowCol, alpha: 0.84 });
      }

      // Feathered multi-ring earth mound & warm soil bed under hero tree
      meadowG
        .ellipse(HERO_X, HERO_Y + 3.5, 42, 11)
        .fill({ color: groundShade, alpha: 0.24 })
        .ellipse(HERO_X, HERO_Y + 2.5, 30, 8.2)
        .fill({ color: tint(p.mound, 0.72), alpha: 0.78 })
        .ellipse(HERO_X - 3, HERO_Y + 1.2, 20, 4.8)
        .fill({ color: tint(p.moundHighlight, 0.7), alpha: 0.48 })
        .ellipse(HERO_X - 24, HERO_Y + 5.5, 4.5, 2.2)
        .fill(tint(p.pebble, 0.75))
        .ellipse(HERO_X + 22, HERO_Y + 6.5, 3.5, 1.8)
        .fill(tint(p.pebble, 0.75))
        .ellipse(HERO_X + 11, HERO_Y + 9.2, 2.6, 1.4)
        .fill(tint(p.pebble, 0.75));

      const accentFlower = state.target === "PROF" ? p.blossomProf : p.blossomInt;
      if (!withered) {
        for (const f of cachedMeadow.flowers) {
          meadowG
            .circle(f.x, f.y, 2.2 * f.s)
            .fill(f.kind === 0 ? p.flower : accentFlower)
            .circle(f.x, f.y, 0.9 * f.s)
            .fill(p.moundHighlight);
        }
      }

      const grassBaseCol = withered ? WITHERED_COLORS.leafDark : tint(p.grass, 0.85);
      const grassMidCol = withered ? WITHERED_COLORS.leaf : tint(p.foliageMid, 0.85);
      const grassTipCol = withered ? WITHERED_COLORS.leaf : tint(p.foliageLight, 0.85);

      // Back meadow tufts & core meadow tufts (rendered via pinned-root vertex shader when active)
      const backClusters: GrassClusterSpec[] = [];
      const frontClusters: GrassClusterSpec[] = [];
      const inRootClearing = (x: number, y: number): boolean => {
        const dx = (x - HERO_X) / 36;
        const dy = (y - (HERO_Y + 4)) / 15.5;
        return dx * dx + dy * dy < 1;
      };

      grassGraphics.forEach((g, idx) => {
        const tuft = cachedMeadow.grass[idx];
        g.clear();
        if (!tuft || inRootClearing(tuft.x, tuft.y)) return;
        if (backGrassField) {
          backClusters.push({
            x: tuft.x,
            y: tuft.y,
            scale: tuft.s * 0.92,
            lean: tuft.lean,
            bladeCount: 3,
            baseColor: grassBaseCol,
            midColor: grassMidCol,
            tipColor: grassTipCol,
            rootShadowColor: groundShade,
            alpha: 0.90,
          });
        } else {
          drawGrassBladeCluster(g, 0, 0, tuft.s * 0.92, tuft.lean, 3, grassBaseCol, grassMidCol, grassTipCol, 0.90);
          g.position.set(tuft.x, tuft.y);
        }
      });

      backGrassG.clear();
      foregroundGrassG.clear();
      const fieldRng = mulberry32(((state.seed ^ 0x6c078965) >>> 0) || 1);
      const isZenOrBeach = biome === "beach" || biome === "zen";

      // Back meadow tufts behind the hero tree (-75..425)
      const backCount = isZenOrBeach ? 18 : 34;
      for (let i = 0; i < backCount; i++) {
        const gx = -75 + (i / Math.max(1, backCount - 1)) * (W + 150) + (fieldRng() - 0.5) * 14;
        const baseY = biome === "beach" || biome === "cliff" ? 174 : sampleMeadowY(clamp(gx, 0, W));
        const gy = baseY + 2 + fieldRng() * 9;
        if (inRootClearing(gx, gy)) continue;
        const sc = 0.68 + fieldRng() * 0.28;
        const lean = (fieldRng() - 0.35) * 0.35;
        const blades = isZenOrBeach ? 3 : 4;
        if (backGrassField) {
          backClusters.push({
            x: gx,
            y: gy,
            scale: sc,
            lean,
            bladeCount: blades,
            baseColor: grassBaseCol,
            midColor: grassMidCol,
            tipColor: grassTipCol,
            rootShadowColor: groundShade,
            alpha: 0.78,
          });
        } else {
          drawGrassBladeCluster(backGrassG, gx, gy, sc, lean, blades, grassBaseCol, grassMidCol, grassTipCol, 0.78);
        }
      }

      // Outer meadow framing tufts well outside the root mound (leaving roots & soil clear)
      const outerRingOffsets = [-45, -38, 38, 46];
      for (const dx of outerRingOffsets) {
        const jitterX = dx + (fieldRng() - 0.5) * 2.5;
        const jitterY = HERO_Y + 5.5 + (fieldRng() - 0.5) * 2.4;
        const sc = 0.72 + fieldRng() * 0.22;
        const lean = (dx >= 0 ? 0.16 : -0.12) + (fieldRng() - 0.5) * 0.15;
        const blades = isZenOrBeach ? 3 : 4;
        if (frontGrassField) {
          frontClusters.push({
            x: HERO_X + jitterX,
            y: jitterY,
            scale: sc,
            lean,
            bladeCount: blades,
            baseColor: grassBaseCol,
            midColor: grassMidCol,
            tipColor: grassTipCol,
            rootShadowColor: groundShade,
            alpha: 0.88,
          });
        } else {
          drawGrassBladeCluster(
            foregroundGrassG,
            HERO_X + jitterX,
            jitterY,
            sc,
            lean,
            blades,
            grassBaseCol,
            grassMidCol,
            grassTipCol,
            0.88,
          );
        }
      }

      // Rich perspective-scaled foreground grass & wildflowers across y = 186..401 (eliminates blank middle & tall portrait gaps!)
      const fgCount = isZenOrBeach ? 40 : 96;
      for (let i = 0; i < fgCount; i++) {
        const depthT = Math.pow(fieldRng(), 0.85);
        const gy = 186 + depthT * 215;
        const gx = -95 + fieldRng() * (W + 190);
        if (inRootClearing(gx, gy)) continue;
        const perspectiveScale = 0.74 + depthT * 0.82;
        const blades = isZenOrBeach ? 3 : (depthT > 0.5 ? 5 : 4);
        const lean = 0.08 + (fieldRng() - 0.4) * 0.35;
        const clusterAlpha = 0.84 + depthT * 0.12;
        if (frontGrassField) {
          frontClusters.push({
            x: gx,
            y: gy,
            scale: perspectiveScale,
            lean,
            bladeCount: blades,
            baseColor: grassBaseCol,
            midColor: grassMidCol,
            tipColor: grassTipCol,
            rootShadowColor: groundShade,
            alpha: clusterAlpha,
          });
        } else {
          drawGrassBladeCluster(
            foregroundGrassG,
            gx,
            gy,
            perspectiveScale,
            lean,
            blades,
            grassBaseCol,
            grassMidCol,
            grassTipCol,
            clusterAlpha,
          );
        }

        // Occasional tiny wildflowers & clover blossoms across the sunlit foreground meadow
        if (!withered && !isZenOrBeach && fieldRng() < 0.28) {
          const fx = gx + (fieldRng() - 0.5) * 9 * perspectiveScale;
          const fyFlower = gy - (3.5 + fieldRng() * 4.5) * perspectiveScale;
          const fr = (1.6 + fieldRng() * 1.1) * perspectiveScale;
          const petalCol = fieldRng() < 0.62 ? p.flower : accentFlower;
          foregroundGrassG
            .circle(fx, fyFlower, fr)
            .fill({ color: petalCol, alpha: 0.94 })
            .circle(fx, fyFlower, fr * 0.42)
            .fill({ color: p.moundHighlight, alpha: 0.96 });
        }
      }

      backGrassField?.rebuild(backClusters);
      frontGrassField?.rebuild(frontClusters);

      // Soft feathered aerial-perspective valley mist between distant ridge and midground hills (no straight rect seams)
      const valleyMistCol = lerpColor(currentHorizonColor, mistCol, 0.35);
      horizonMistG
        .ellipse(W * 0.14, fy + 10, 145, 19)
        .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 })
        .ellipse(W * 0.52, fy + 13, 185, 22)
        .fill({ color: valleyMistCol, alpha: p.night ? 0.14 : 0.18 })
        .ellipse(W * 0.88, fy + 10, 145, 18)
        .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 });

      // Soft inverted sky/tree reflection shimmer for water biomes
      if (biome === "lake" || biome === "beach") {
        const reflTint = tintTreeColor(cachedTree.colors.foliage[0], (1 - celestial.daylight) * 0.35, darkMist * 0.1);
        midHillsG
          .ellipse(HERO_X + 2, fy + 26, 26, 5.5)
          .fill({ color: reflTint, alpha: 0.14 })
          .ellipse(HERO_X - 4, fy + 33, 18, 3.2)
          .fill({ color: reflTint, alpha: 0.10 });
      }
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
          drawBranchBasePass(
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
          );
        }
        for (const seg of tree.branches) {
          drawBranchDetailPass(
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
          drawBranchBasePass(g, seg, 1, trunkCol);
        }
        for (const seg of tree.branches) {
          drawBranchDetailPass(g, seg, 1, shadowCol, hiCol, false);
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

      const shadowOffsetX = clamp((HERO_X - celestial.x) * 0.14, -20, 20);
      heroShadow.clear();
      const shadowW = withered ? 22 : 7 + Math.pow(m, 1.1) * 34;
      const shadowH = withered ? 5.2 : 2.6 + m * 3.8;
      heroShadow
        .ellipse(shadowOffsetX * 1.1, 2.8, shadowW * 1.24, shadowH * 1.18)
        .fill({ color: p.meadowShadow, alpha: 0.16 })
        .ellipse(shadowOffsetX * 0.72, 2.2, shadowW * 0.88, shadowH * 0.84)
        .fill({ color: p.meadowShadow, alpha: 0.26 })
        .ellipse(shadowOffsetX * 0.35, 1.8, shadowW * 0.54, shadowH * 0.50)
        .fill({ color: p.meadowShadow, alpha: 0.36 });

      for (const entry of canopyLeafSprites) {
        entry.sprite.parent?.removeChild(entry.sprite);
        entry.sprite.destroy();
      }
      canopyLeafSprites = [];

      trunkBaseG.clear();
      wondersGroundG.clear();
      wondersTrunkG.clear();
      boughsG.clear();
      twigsG.clear();
      tendrilsG.clear();
      canopyBackG.clear();
      canopyMidG.clear();
      canopyFrontG.clear();
      canopySunG.clear();
      blossomsG.clear();
      wondersCrownG.clear();
      rootForegroundG.clear();
      sparklesG.clear();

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

      currentCrownPivotX = pivotX;
      currentCrownPivotY = pivotY;
      currentBarkShadow = shadowCol;
      currentBarkHi = hiCol;
      currentTreeScale = treeScale;
      currentNightFactor = 1 - celestial.daylight;
      currentNightShade = nightShade;
      currentMistShift = mistShift;
      const deepCol = tintTreeColor(tree.colors.foliage[0], nightShade, mistShift);
      const midCol = tintTreeColor(tree.colors.foliage[1], nightShade, mistShift);
      const lightCol = tintTreeColor(tree.colors.foliage[2], nightShade, mistShift);
      const sunCol = tintTreeColor(tree.colors.foliage[3], nightShade, mistShift);
      const blossomCol = tintTreeColor(tree.colors.adornmentPrimary, nightShade, mistShift);

      // Stage 0: Planted species seed nestled in soil mound (absorbs as roots form)
      if (!withered && m < 0.22) {
        const seedAlpha = 1 - clamp((m - 0.12) / 0.10, 0, 1);
        if (tree.rarity !== null) {
          trunkBaseG
            .circle(0, -1, 8.5)
            .fill({ color: tree.rarity === "Mythic" ? 0xfde68a : 0xfbbf24, alpha: seedAlpha * 0.24 });
        }
        drawSeedVectorIcon(trunkBaseG, tree.species, 0, -1.2, 0.85, seedAlpha);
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

      const woodFillStyle = atlas
        ? {
            texture: atlas.bark,
            color: trunkCol,
            textureSpace: "global" as const,
            matrix: new Matrix().scale(0.28, 0.28),
          }
        : trunkCol;

      // Organic curving surface roots hugging the earth mound (with tiled bark grain)
      const rootScale = withered ? 1 : clamp((m - 0.26) / 0.40, 0, 1);
      if (rootScale > 0.02) {
        const rootSpan = trunkSegs.length >= 2 ? 1.24 : 1;
        const rootW = (tree.branches[0]?.w0 ?? 12) * 0.5 * girthScale * rootScale * rootSpan;
        const rootH = 12 * treeScale * rootScale;
        const leftReach = rootW * tree.rootLeft * 1.16;
        const rightReach = rootW * tree.rootRight * 1.16;
        trunkBaseG
          .moveTo(-leftReach, 3.6)
          .quadraticCurveTo(-rootW * 0.92, -rootH * 0.28, -rootW * 0.72, -rootH)
          .lineTo(rootW * 0.72, -rootH)
          .quadraticCurveTo(rootW * 0.92, -rootH * 0.28, rightReach, 3.6)
          .quadraticCurveTo(rootW * 0.45, 5.2, 0, 4.4)
          .quadraticCurveTo(-rootW * 0.45, 5.2, -leftReach, 3.6)
          .closePath()
          .fill(woodFillStyle);

        // Tapered surface root toes curving into soil
        const rootToes: [number, number, number][] = [
          [-leftReach * 0.82, -1.6, -leftReach * 1.24],
          [-rootW * 0.35, -0.5, -rootW * 0.85],
          [rootW * 0.35, -0.5, rootW * 0.85],
          [rightReach * 0.82, -1.6, rightReach * 1.24],
        ];
        for (const [sx, sy, ex] of rootToes) {
          trunkBaseG
            .moveTo(sx, sy)
            .quadraticCurveTo((sx + ex) * 0.5, 2.2, ex, 4.2)
            .stroke({ color: trunkCol, width: Math.max(1.4, 2.6 * rootScale * girthScale), cap: "round", alpha: 0.95 })
            .moveTo(sx, sy - 0.5)
            .quadraticCurveTo((sx + ex) * 0.5, 1.4, ex * 0.92, 3.3)
            .stroke({ color: hiCol, width: Math.max(0.7, 1.0 * rootScale * girthScale), cap: "round", alpha: 0.45 });
        }

        // Foreground soil rim & moss pillows in front of root collar so tree grows out of the earth
        const soilLip = tintTreeColor(p.mound, nightShade, mistShift);
        const mossMid = tintTreeColor(p.grass, nightShade, mistShift);
        const mossLight = tintTreeColor(p.foliageLight, nightShade, mistShift);
        const stoneCol = tintTreeColor(p.pebble, nightShade, mistShift);
        rootForegroundG
          .ellipse(0, 4.2, Math.max(8, (leftReach + rightReach) * 0.46), 2.8)
          .fill({ color: soilLip, alpha: 0.92 });
        if (!withered) {
          rootForegroundG
            .ellipse(-rootW * 0.72, 2.8, Math.max(2.6, rootW * 0.42), 1.8)
            .fill({ color: mossMid, alpha: 0.94 })
            .ellipse(rootW * 0.68, 3.0, Math.max(2.4, rootW * 0.38), 1.7)
            .fill({ color: mossLight, alpha: 0.92 })
            .ellipse(0, 3.8, Math.max(2.8, rootW * 0.44), 1.6)
            .fill({ color: mossMid, alpha: 0.90 });
        }
        rootForegroundG
          .ellipse(-rootW * 0.42, 4.4, 2.1, 1.1)
          .fill({ color: stoneCol, alpha: 0.88 })
          .ellipse(rootW * 0.48, 4.2, 1.7, 0.95)
          .fill({ color: stoneCol, alpha: 0.86 });
      }

      // Pass 1: Draw all trunk, boughs & twigs into one unified bark-textured silhouette (zero fork seams!)
      for (const seg of tree.branches) {
        if (branchM <= seg.startM) continue;
        const t = clamp((branchM - seg.startM) / (seg.endM - seg.startM), 0, 1);
        const segAngle = Math.atan2(seg.y1 - seg.y0, seg.x1 - seg.x0) + Math.PI * 0.5;
        const segFill = atlas
          ? {
              texture: atlas.bark,
              color: trunkCol,
              textureSpace: "global" as const,
              matrix: new Matrix().scale(0.28, 0.28).rotate(segAngle),
            }
          : trunkCol;
        drawBranchBasePass(trunkBaseG, seg, t, segFill, treeScale, girthScale);
      }

      // Pass 2: Draw interior cylindrical volume shading & species bark texture without slicing across branch joints
      for (const seg of tree.branches) {
        if (branchM <= seg.startM) continue;
        const t = clamp((branchM - seg.startM) / (seg.endM - seg.startM), 0, 1);
        drawBranchDetailPass(boughsG, seg, t, shadowCol, hiCol, true, treeScale, girthScale);
        if (!withered && seg.depth === 0 && m > 0.25 && t > 0.4) {
          const midX = ((seg.x0 + seg.cx * 2 + seg.x1) * 0.25) * treeScale;
          const midY = ((seg.y0 + seg.cy * 2 + seg.y1) * 0.25) * treeScale;
          const topX = seg.x1 * treeScale;
          const topY = seg.y1 * treeScale;
          if (tree.barkStyle === "lenticel") {
            for (let bIdx = 1; bIdx <= 4; bIdx++) {
              const frac = bIdx / 5;
              const bx = ((1 - frac) * seg.x0 + frac * (seg.cx * 0.6 + seg.x1 * 0.4)) * treeScale;
              const by = ((1 - frac) * seg.y0 + frac * seg.y1) * treeScale * t;
              const barW = (3.2 - frac * 0.9) * girthScale;
              boughsG
                .moveTo(bx - barW, by)
                .lineTo(bx + barW, by - 0.5)
                .stroke({ color: hiCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.52 });
            }
          } else if (tree.barkStyle === "scaly") {
            for (let bIdx = 1; bIdx <= 4; bIdx++) {
              const by = -5 - bIdx * 5.2 * treeScale;
              const bw = 2.6 * girthScale;
              boughsG
                .moveTo(-bw, by)
                .quadraticCurveTo(0, by + 1.8, bw, by)
                .stroke({ color: shadowCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.42 });
            }
          } else if (tree.barkStyle === "gnarled") {
            boughsG
              .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 3)
              .quadraticCurveTo(midX + 1.8 * girthScale, midY, topX * 0.65, topY * t + 3)
              .stroke({ color: shadowCol, width: Math.max(1, 1.2 * girthScale), cap: "round", alpha: 0.42 });
          } else if (tree.barkStyle === "orchard") {
            boughsG
              .moveTo(midX - 1.5 * girthScale, seg.y0 * treeScale - 4)
              .quadraticCurveTo(midX - 0.8 * girthScale, midY, midX + 0.5 * girthScale, midY - 6 * treeScale)
              .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.42 });
          } else {
            boughsG
              .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 4)
              .quadraticCurveTo(midX - 1.5 * girthScale, midY, midX - 0.8 * girthScale, midY - 12 * treeScale)
              .stroke({ color: shadowCol, width: Math.max(1, 1.4 * girthScale), cap: "round", alpha: 0.46 })
              .moveTo(midX + 2.0 * girthScale, seg.y0 * treeScale - 6)
              .quadraticCurveTo(midX + 2.2 * girthScale, midY + 2, midX + 1.2 * girthScale, midY - 10 * treeScale)
              .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.44 });
          }
        }
      }

      if (!withered && m > 0.62 && tree.aerialRoots.length > 0) {
        const rootDropScale = clamp((m - 0.62) / 0.30, 0, 1);
        for (const root of tree.aerialRoots) {
          const rx = root.x * treeScale;
          const ry = root.y * treeScale;
          const maxReach = Math.max(4, 1.2 - ry);
          const rLen = Math.min(root.len * treeScale, maxReach) * rootDropScale;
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

      for (const leaf of tree.leaves) {
        if (m < leaf.appearM) continue;
        const pop = clamp((m - leaf.appearM) / 0.16, 0.25, 1);
        const lx = leaf.x * treeScale;
        const ly = leaf.y * treeScale;
        const rx = leaf.rx * treeScale * pop;
        const ry = leaf.ry * treeScale * pop;

        const targetColor = leaf.blossom
          ? blossomCol
          : leaf.shade === 0
            ? deepCol
            : leaf.shade === 1
              ? midCol
              : leaf.shade === 2
                ? lightCol
                : sunCol;
        const targetAlpha = leaf.blossom
          ? 0.88
          : leaf.shade === 0
            ? 0.96
            : leaf.shade === 1
              ? 0.95
              : leaf.shade === 2
                ? 0.94
                : 0.86;

        if (atlas) {
          const tex = leaf.blossom ? atlas.blossomSpray : atlas.foliage[tree.species];
          const sp = new Sprite(tex);
          sp.anchor.set(0.5, 0.5);
          sp.position.set(lx, ly);
          sp.rotation = leaf.rot;
          const sx = (rx * 3.15) / Math.max(1, tex.width);
          const sy = (ry * 3.15) / Math.max(1, tex.height);
          sp.scale.set(sx, sy);
          sp.tint = targetColor;
          sp.alpha = targetAlpha;
          const parentContainer = leaf.blossom
            ? canopyFront
            : leaf.shade === 0
              ? canopyBack
              : leaf.shade === 1
                ? canopyMid
                : leaf.shade === 2
                  ? canopyFront
                  : canopySun;
          parentContainer.addChild(sp);
          canopyLeafSprites.push({
            sprite: sp,
            baseColor: targetColor,
            baseAlpha: targetAlpha,
            baseScaleX: sx,
            baseScaleY: sy,
            baseX: lx,
            baseY: ly,
            baseRot: leaf.rot,
            appearM: leaf.appearM,
            isBlossom: Boolean(leaf.blossom),
            shedRecovery: 1,
            regrowDelay: 0,
          });
          continue;
        }

        if (leaf.blossom) {
          drawRotatedDab(canopyFrontG, lx, ly, rx * 0.86, ry * 0.86, leaf.rot, blossomCol, 0.86);
        } else if (leaf.shade === 0) {
          drawRotatedDab(canopyBackG, lx, ly, rx, ry, leaf.rot, deepCol, 0.96);
        } else if (leaf.shade === 1) {
          drawRotatedDab(canopyMidG, lx, ly, rx, ry, leaf.rot, midCol, 0.95);
        } else if (leaf.shade === 2) {
          drawRotatedDab(canopyFrontG, lx, ly, rx, ry, leaf.rot, lightCol, 0.94);
        } else {
          drawRotatedDab(canopySunG, lx, ly, rx * 0.9, ry * 0.85, leaf.rot, sunCol, 0.84);
        }
      }

      if (m < 0.995) {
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

    function drawAnimatedWonders(timeSec: number, windVal: number, gustVal: number) {
      wondersGroundG.clear();
      wondersTrunkG.clear();
      wondersCrownG.clear();
      wonderActorsG.clear();
      tendrilsG.clear();

      // Root-pinned willow tendrils: top stays locked to branch point, mid & tip drape naturally in wind
      if (!state.withered && cachedTree.tendrils.length > 0) {
        const vineMidCol = tintTreeColor(cachedTree.colors.foliage[1], currentNightShade, currentMistShift);
        const vineLightCol = tintTreeColor(cachedTree.colors.foliage[2], currentNightShade, currentMistShift);
        const postMatureTurn = visualM >= 0.995;
        for (let vi = 0; vi < cachedTree.tendrils.length; vi++) {
          const vine = cachedTree.tendrils[vi];
          if (visualM < vine.appearM) continue;
          const vt = clamp((visualM - vine.appearM) / 0.22, 0, 1);
          const vx = vine.x * currentTreeScale;
          const vy = vine.y * currentTreeScale;
          const len = vine.length * currentTreeScale * vt;
          const swayTip = windVal * 95 + Math.sin(elapsed * 2.1 + vine.phase) * (2.6 + gustVal * 5);
          const cpx = vx + swayTip * 0.42;
          const cpy = vy + len * 0.56;
          const ex = vx + swayTip;
          const ey = vy + len - Math.abs(swayTip) * 0.14;
          const leafCol = postMatureTurn && vi % 7 === 0
            ? tintTreeColor(0xe5a238, currentNightShade, currentMistShift)
            : vineLightCol;

          tendrilsG
            .moveTo(vx, vy)
            .quadraticCurveTo(cpx, cpy, ex, ey)
            .stroke({ color: vineMidCol, width: 1.25, cap: "round", alpha: 0.85 });

          for (let sIdx = 0; sIdx < 4; sIdx++) {
            const st = 0.22 + sIdx * 0.23;
            const u = 1 - st;
            const lx = u * u * vx + 2 * u * st * cpx + st * st * ex;
            const ly = u * u * vy + 2 * u * st * cpy + st * st * ey;
            const side = sIdx % 2 === 0 ? -1 : 1;
            drawRotatedDab(tendrilsG, lx + side * 1.4, ly, 1.35, 3.0, side * 0.35 + swayTip * 0.04, leafCol, 0.86);
          }
        }
      }
      const postMature = visualM >= 0.995 && !state.withered;
      const amberLeaf = tintTreeColor(0xe5a238, currentNightShade, currentMistShift);
      const youngSprout = tintTreeColor(0xa6d96a, currentNightShade, currentMistShift);

      // Update canopy cluster scale, alpha, and spring sprout regrowth tint across all stages
      if (!state.withered && canopyLeafSprites.length > 0) {
        const tree = cachedTree;
        for (let i = 0; i < canopyLeafSprites.length; i++) {
          const entry = canopyLeafSprites[i];
          const shedScale = entry.shedRecovery;
          const shedSproutMix = shedScale < 0.96 ? clamp((1 - shedScale) * 1.15, 0, 0.88) : 0;
          if (postMature) {
            const turn = evalLeafTurnover(timeSec, i, tree.seed);
            let nextTint = entry.baseColor;
            if (turn.autumnMix > 0.02) {
              nextTint = lerpColor(nextTint, amberLeaf, turn.autumnMix * 0.82);
            } else if (turn.sproutMix > 0.02 || shedSproutMix > 0.02) {
              nextTint = lerpColor(nextTint, youngSprout, Math.max(turn.sproutMix * 0.72, shedSproutMix * 0.72));
            }
            entry.sprite.tint = nextTint;
            const totalScale = Math.max(0.08, turn.scale * shedScale);
            entry.sprite.scale.set(entry.baseScaleX * totalScale, entry.baseScaleY * totalScale);
            entry.sprite.alpha = entry.baseAlpha * clamp(0.18 + shedScale * 0.82, 0.18, 1);
            if (turn.stage === "shed" && turn.shedDrop > 0.01 && i % 2 === 0 && shedScale > 0.45) {
              const [wx, wy] = wonderWorldPoint(
                "crown",
                entry.baseX,
                entry.baseY,
                currentCrownPivotX,
                currentCrownPivotY,
                treeBody.rotation,
                crownRig.rotation,
              );
              const dropDist = (26 + ((i * 7) % 18)) * turn.shedDrop;
              const lx = wx + Math.sin(turn.shedDrop * Math.PI * 3 + i) * 7 + windVal * 60 * turn.shedDrop;
              const ly = Math.min(5.5, wy + dropDist);
              const fadeOut = clamp((turn.shedDrop - 0.55) / 0.45, 0, 1);
              const alpha = (1 - fadeOut) * 0.86;
              if (alpha > 0.04) {
                drawFallingLeafShape(
                  wonderActorsG,
                  entry.isBlossom ? "petal" : tree.species,
                  lx,
                  ly,
                  2.5 * currentTreeScale,
                  turn.shedDrop * 5 + i,
                  amberLeaf,
                  youngSprout,
                  alpha,
                );
              }
            }
          } else {
            entry.sprite.tint = shedSproutMix > 0.02
              ? lerpColor(entry.baseColor, youngSprout, shedSproutMix * 0.72)
              : entry.baseColor;
            entry.sprite.scale.set(entry.baseScaleX * shedScale, entry.baseScaleY * shedScale);
            entry.sprite.alpha = entry.baseAlpha * clamp(0.18 + shedScale * 0.82, 0.18, 1);
          }
        }
      }

      if (postMature || (!state.withered && (knockedAdornments.size > 0 || refreshPreMatureAdornments))) {
        refreshPreMatureAdornments = false;
        // Redraw blossomsG adornments dynamically (preserving glowOrbs cleanly!)
        blossomsG.clear();
        const tree = cachedTree;

        // Flower/fruit bud -> ripe -> mass-based drop & bounce -> soil decay -> rebirth
        for (let i = 0; i < tree.adornments.length; i++) {
          const ad = tree.adornments[i];
          if (visualM < ad.appearM) continue;
          const knockRem = knockedAdornments.get(i);
          if (knockRem !== undefined && knockRem >= 4) continue;
          const regrowFactor = knockRem !== undefined ? clamp(1 - knockRem / 4, 0.2, 1) : 1;
          const regrowBudMix = knockRem !== undefined ? 1 - regrowFactor : 0;

          if (!postMature) {
            const pop = clamp((visualM - ad.appearM) / 0.16, 0.25, 1) * regrowFactor;
            const ax = ad.x * currentTreeScale;
            const ay = ad.y * currentTreeScale;
            const ar = ad.r * currentTreeScale * pop;
            let colA = tintTreeColor(ad.color, currentNightShade, currentMistShift);
            let colB = tintTreeColor(ad.secondary, currentNightShade, currentMistShift);
            const colC = tintTreeColor(ad.center, currentNightShade, currentMistShift);
            if (regrowBudMix > 0.02) {
              colA = lerpColor(colA, youngSprout, regrowBudMix * 0.65);
              colB = lerpColor(colB, youngSprout, regrowBudMix * 0.55);
            }
            if (ad.kind === "flower") {
              drawFlower(blossomsG, ax, ay, ar, ad.rot, colA, colB, colC, 0.96);
            } else {
              drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98);
            }
            continue;
          }

          const lc = evalAdornmentLifecycle(timeSec, i, tree.seed, ad.kind);
          if (lc.stage === "rest" || lc.alpha <= 0.02 || lc.scale <= 0.05) continue;
          const ax = ad.x * currentTreeScale;
          const ay = ad.y * currentTreeScale;
          const ar = ad.r * currentTreeScale * lc.scale * regrowFactor;
          let colA = tintTreeColor(ad.color, currentNightShade, currentMistShift);
          let colB = tintTreeColor(ad.secondary, currentNightShade, currentMistShift);
          let colC = tintTreeColor(ad.center, currentNightShade, currentMistShift);
          const budBlend = Math.max(lc.budMix, regrowBudMix);
          if (budBlend > 0.02) {
            colA = lerpColor(colA, youngSprout, budBlend * 0.65);
            colB = lerpColor(colB, youngSprout, budBlend * 0.55);
          } else if (lc.decayMix > 0.02) {
            colA = lerpColor(colA, 0x5c4734, lc.decayMix * 0.78);
            colB = lerpColor(colB, 0x453526, lc.decayMix * 0.78);
            colC = lerpColor(colC, 0x3b2d20, lc.decayMix * 0.78);
          }

          if (lc.onBranch) {
            if (ad.kind === "flower") {
              drawFlower(blossomsG, ax, ay, ar, ad.rot + lc.rotOffset, colA, colB, colC, 0.96 * lc.alpha);
            } else {
              drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98 * lc.alpha);
            }
          } else {
            const [wx, wy] = wonderWorldPoint(
              "crown",
              ax,
              ay,
              currentCrownPivotX,
              currentCrownPivotY,
              treeBody.rotation,
              crownRig.rotation,
            );
            const restY = 2.0 + (i % 5) * 1.3;
            const px = wx + lc.driftX * currentTreeScale;
            const py = wy + (restY - wy) * lc.dropT - lc.bounceY * currentTreeScale;
            if (ad.kind === "flower") {
              drawFlower(wonderActorsG, px, py, ar, ad.rot + lc.rotOffset, colA, colB, colC, 0.95 * lc.alpha);
            } else {
              drawFruit(wonderActorsG, px, py, ar, colA, colB, colC, 0.96 * lc.alpha);
            }
            if (lc.stage === "decay" && lc.decayMix < 0.85) {
              const sporeY = py - lc.decayMix * 11 * currentTreeScale;
              wonderActorsG.circle(px + Math.sin(i + timeSec * 2) * 2, sporeY, 0.85).fill({
                color: 0xd9f99d,
                alpha: (1 - lc.decayMix) * 0.45,
              });
            }
          }
        }

        // Re-render glowOrbs on canopy cleanly
        for (const orb of tree.glowOrbs) {
          if (visualM < orb.appearM) continue;
          const pop = clamp((visualM - orb.appearM) / 0.16, 0.25, 1);
          const ox = orb.x * currentTreeScale;
          const oy = orb.y * currentTreeScale;
          const r = orb.r * currentTreeScale * pop;
          const col = tintTreeColor(orb.color, currentNightShade, currentMistShift);
          if (orb.stemLen && orb.stemLen > 0) {
            blossomsG
              .moveTo(ox, oy - orb.stemLen * currentTreeScale * pop)
              .lineTo(ox, oy)
              .stroke({ color: currentBarkHi, width: 0.9, cap: "round", alpha: 0.65 });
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

      if (state.withered) return;
      const m = visualM;
      for (let i = 0; i < cachedTree.wonders.length; i++) {
        const wonder = cachedTree.wonders[i];
        if (m < wonder.appearM) continue;
        const pop = clamp((m - wonder.appearM) / 0.16, 0.25, 1);
        const scaledWonder: TreeWonder = {
          ...wonder,
          x: wonder.x * currentTreeScale,
          y: wonder.y * currentTreeScale,
          scale: wonder.scale * currentTreeScale,
        };
        const anchorG = wonder.attach === "ground"
          ? wondersGroundG
          : wonder.attach === "trunk"
            ? wondersTrunkG
            : wondersCrownG;
        drawAnimatedTreeWonder(
          anchorG,
          wonderActorsG,
          scaledWonder,
          pop,
          currentNightFactor,
          currentBarkShadow,
          currentBarkHi,
          timeSec,
          windVal,
          gustVal,
          (cachedTree.seed % 97) + i * 1.37,
          currentCrownPivotX,
          currentCrownPivotY,
          treeBody.rotation,
          crownRig.rotation,
        );
      }

      // Draw interactive mass-physics falling leaves, blossoms, and heavy fruits
      for (const b of dynamicFalls) {
        const decayEase = b.decay > 0.35 ? clamp((b.decay - 0.35) / 0.65, 0, 1) : 0;
        const alpha = (1 - decayEase) * (b.kind === "fruit" ? 0.98 : b.kind === "flower" ? 0.95 : 0.88);
        if (alpha <= 0.03) continue;
        const sizeScale = 1 - b.decay * 0.45;
        let colA = b.primary;
        let colB = b.secondary;
        let colC = b.center;
        if (b.decay > 0.05) {
          colA = lerpColor(colA, 0x5c4734, b.decay * 0.78);
          colB = lerpColor(colB, 0x453526, b.decay * 0.78);
          colC = lerpColor(colC, 0x3b2d20, b.decay * 0.78);
        }

        if (b.kind === "leaf") {
          drawFallingLeafShape(
            wonderActorsG,
            b.shape ?? cachedTree.species,
            b.x,
            b.y,
            b.size * sizeScale,
            b.rot,
            colA,
            colB,
            alpha,
          );
        } else if (b.kind === "flower") {
          drawFlower(wonderActorsG, b.x, b.y, b.size * sizeScale, b.rot, colA, colB, colC, alpha);
        } else {
          if (b.y > -22) {
            const groundDist = Math.max(0, b.groundY - b.y);
            const shadowAlpha = clamp(1 - groundDist / 22, 0.1, 1) * (1 - b.decay) * 0.28;
            wonderActorsG.ellipse(b.x, b.groundY + b.size * 0.55, b.size * 1.15, b.size * 0.4).fill({
              color: 0x0f172a,
              alpha: shadowAlpha,
            });
          }
          drawFruit(wonderActorsG, b.x, b.y, b.size * sizeScale, colA, colB, colC, alpha);
          if (b.settled && b.decay < 0.85) {
            const sporeY = b.y - b.decay * 10 * currentTreeScale;
            wonderActorsG.circle(b.x + Math.sin(b.phase + elapsed * 2) * 2, sporeY, 0.85).fill({
              color: 0xd9f99d,
              alpha: (1 - b.decay) * 0.45,
            });
          }
        }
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
        drawFallingLeafShape(
          l.g,
          isSakura ? "petal" : cachedTree.species,
          0,
          0,
          2.8,
          0,
          idx % 3 === 0 ? altCol : leafCol,
          altCol,
          0.88,
        );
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
      const stateKey = `${state.lang}|${themeTag}|${biome}|${minuteBucket}|${moonBucket}|${state.seed}|${state.species}|${state.preferredSpecies ?? "auto"}|${state.variantIndex ?? "auto"}|${state.withered}|${state.running}|${state.hasSession}|${Boolean(state.zenMode)}|${Boolean(state.windActive)}|${state.target}|${state.grown}|${state.grownSeeds.join(",")}|${(state.grownSpecies ?? []).join(",")}`;
      if (stateKey !== lastDrawnStateKey) {
        palette = nextPalette;
        if (lastWindActive !== Boolean(state.windActive)) {
          const turnedOn = !lastWindActive && Boolean(state.windActive);
          lastWindActive = Boolean(state.windActive);
          if (turnedOn) gust = Math.max(gust, 0.85);
        }
        if (lastHasSession !== state.hasSession || lastZenMode !== Boolean(state.zenMode)) {
          const enteredZen = !lastZenMode && Boolean(state.zenMode);
          lastHasSession = state.hasSession;
          lastZenMode = Boolean(state.zenMode);
          if (enteredZen) gust = Math.max(gust, 0.75);
          fitScene();
        }
        const celestial = computeCelestial(sampledHour);
        drawSkyAndBackdrop(celestial);
        rebuildCompanions(celestial);
        drawGhostPreview();
        drawParticlesStyle();
        drawSeedTray();
        lastDrawnStateKey = stateKey;
        lastDrawnM = -1;
      }
      if (Math.abs(visualM - lastDrawnM) > 0.004 || lastDrawnM < 0) {
        drawHeroTree(visualM);
        const loopTime = typeof state.loopTimeOverride === "number" && Number.isFinite(state.loopTimeOverride)
          ? state.loopTimeOverride
          : loopElapsed;
        drawAnimatedWonders(loopTime, currentWindVal, gust);
        lastDrawnM = visualM;
      }
    }

    function stepAnimation(dt: number) {
      elapsed += dt;
      const speedMul = clamp(state.loopSpeed ?? 1, 0.25, 30);
      const loopDt = dt * speedMul;
      loopElapsed += loopDt;
      shakeStress = Math.max(0, shakeStress - dt * 0.42);
      clockCheckAccum += dt;
      if (clockCheckAccum >= 15) {
        clockCheckAccum = 0;
        sampledHour = currentHour(state);
      }
      gust = Math.max(0, gust - dt * 1.25);

      if (pendingRustle) {
        const origin = pendingRustle;
        pendingRustle = null;
        shakeStress = clamp(shakeStress + 0.52, 0, 2.4);

        if (!state.withered && canopyLeafSprites.length > 0 && visualM >= 0.2) {
          const tapLocalX = origin.screenSpace
            ? (origin.normX * viewW - scene.position.x) / Math.max(0.01, scene.scale.x) - HERO_X
            : 0;
          const tapLocalY = origin.screenSpace
            ? (origin.normY * viewH - scene.position.y) / Math.max(0.01, scene.scale.y) - HERO_Y
            : -52 * currentTreeScale;
          const tapRng = mulberry32(
            ((Math.round(elapsed * 1000) ^ cachedTree.seed ^ Math.round(tapLocalX * 17 + tapLocalY * 31)) >>> 0) || 1,
          );

          // Whole-canopy leaf & petal shedding: closer clusters drop much more densely, distant branches still shed lightly
          const leafMatches: Array<{ idx: number; prox: number; wx: number; wy: number }> = [];
          for (let i = 0; i < canopyLeafSprites.length; i++) {
            const entry = canopyLeafSprites[i];
            if (entry.shedRecovery <= 0.25 || visualM < entry.appearM) continue;
            const [wx, wy] = wonderWorldPoint(
              "crown",
              entry.baseX,
              entry.baseY,
              currentCrownPivotX,
              currentCrownPivotY,
              treeBody.rotation,
              crownRig.rotation,
            );
            const dist = Math.hypot(wx - tapLocalX, wy - tapLocalY);
            const prox = Math.exp(-(dist * dist) / (2 * 30 * 30));
            const chance = evalShakeDropChance(dist, shakeStress, "leaf");
            if (tapRng() < chance) {
              leafMatches.push({ idx: i, prox, wx, wy });
            }
          }
          if (leafMatches.length > 20) {
            leafMatches.sort((a, b) => (b.prox + tapRng() * 0.35) - (a.prox + tapRng() * 0.35));
            leafMatches.length = 20;
          }
          for (let k = 0; k < leafMatches.length; k++) {
            const hit = leafMatches[k];
            const entry = canopyLeafSprites[hit.idx];
            entry.shedRecovery = Math.max(0.12, entry.shedRecovery - (0.28 + 0.45 * hit.prox));
            entry.regrowDelay = 4 + ((hit.idx * 3) % 5);
            if (dynamicFalls.length >= 110) dynamicFalls.shift();
            const liveTint = typeof entry.sprite.tint === "number" ? entry.sprite.tint : entry.baseColor;
            const leafCol = entry.isBlossom
              ? tintTreeColor(cachedTree.colors.adornmentPrimary, currentNightShade, currentMistShift)
              : liveTint;
            const veinCol = lerpColor(leafCol, 0xfffbeb, 0.28);
            const leafShape: FallingLeafShape = entry.isBlossom ? "petal" : cachedTree.species;
            dynamicFalls.push({
              kind: entry.isBlossom ? "flower" : "leaf",
              shape: leafShape,
              x: hit.wx + (tapRng() - 0.5) * 3,
              y: hit.wy + (tapRng() - 0.5) * 3,
              vx: clamp((hit.wx - tapLocalX) * 0.14, -14, 14) + currentWindVal * 32 + (tapRng() - 0.5) * 8,
              vy: -3 + tapRng() * 6,
              rot: entry.baseRot,
              vrot: (hit.idx % 2 === 0 ? 1 : -1) * (1.8 + (k % 4) * 0.45),
              groundY: 2.5 + ((hit.idx * 7) % 10) * 1.1,
              size: (2.3 + (hit.idx % 3) * 0.45) * currentTreeScale,
              primary: leafCol,
              secondary: veinCol,
              center: 0xfffbeb,
              phase: hit.idx * 1.13,
              age: 0,
              settled: false,
              bounces: 0,
              decay: 0,
            });
          }

          // Whole-canopy flower & fruit detachment right from exact branch coordinates
          if (visualM >= 0.45 && cachedTree.adornments.length > 0) {
            const postMatureNow = visualM >= 0.995;
            const curLoopTime = typeof state.loopTimeOverride === "number" && Number.isFinite(state.loopTimeOverride)
              ? state.loopTimeOverride
              : loopElapsed;
            const youngSprout = tintTreeColor(0xa6d96a, currentNightShade, currentMistShift);
            type AdCandidate = {
              i: number;
              dist: number;
              prox: number;
              wx: number;
              wy: number;
              scale: number;
              rot: number;
              budMix: number;
            };
            const adMatches: AdCandidate[] = [];
            let closestAd: AdCandidate | null = null;

            for (let i = 0; i < cachedTree.adornments.length; i++) {
              const ad = cachedTree.adornments[i];
              if (knockedAdornments.has(i) || visualM < ad.appearM) continue;
              let liveScale = clamp((visualM - ad.appearM) / 0.16, 0.25, 1);
              let liveRot = ad.rot;
              let budMix = 0;
              if (postMatureNow) {
                const lc = evalAdornmentLifecycle(curLoopTime, i, cachedTree.seed, ad.kind);
                if (!lc.onBranch || lc.scale <= 0.05 || lc.alpha <= 0.02) continue;
                liveScale = lc.scale;
                liveRot = ad.rot + lc.rotOffset;
                budMix = lc.budMix;
              }
              const [wx, wy] = wonderWorldPoint(
                "crown",
                ad.x * currentTreeScale,
                ad.y * currentTreeScale,
                currentCrownPivotX,
                currentCrownPivotY,
                treeBody.rotation,
                crownRig.rotation,
              );
              const dist = Math.hypot(wx - tapLocalX, wy - tapLocalY);
              const prox = Math.exp(-(dist * dist) / (2 * 26 * 26));
              const cand: AdCandidate = { i, dist, prox, wx, wy, scale: liveScale, rot: liveRot, budMix };
              if (!closestAd || dist < closestAd.dist) closestAd = cand;
              if (tapRng() < evalShakeDropChance(dist, shakeStress, ad.kind)) {
                adMatches.push(cand);
              }
            }

            if (adMatches.length === 0 && closestAd && (closestAd.dist < 48 || !origin.screenSpace)) {
              adMatches.push(closestAd);
            }
            const maxAdDrops = Math.min(6, 2 + Math.round(shakeStress * 2));
            if (adMatches.length > maxAdDrops) {
              adMatches.sort((a, b) => (b.prox + tapRng() * 0.35) - (a.prox + tapRng() * 0.35));
              adMatches.length = maxAdDrops;
            }

            for (let k = 0; k < adMatches.length; k++) {
              const chosen = adMatches[k];
              const ad = cachedTree.adornments[chosen.i];
              knockedAdornments.set(chosen.i, 24 + (chosen.i % 4) * 3);
              if (dynamicFalls.length >= 110) dynamicFalls.shift();
              let colA = tintTreeColor(ad.color, currentNightShade, currentMistShift);
              let colB = tintTreeColor(ad.secondary, currentNightShade, currentMistShift);
              const colC = tintTreeColor(ad.center, currentNightShade, currentMistShift);
              if (chosen.budMix > 0.02) {
                colA = lerpColor(colA, youngSprout, chosen.budMix * 0.65);
                colB = lerpColor(colB, youngSprout, chosen.budMix * 0.55);
              }
              const swayDir = chosen.i % 2 === 0 ? 1 : -1;
              dynamicFalls.push({
                kind: ad.kind,
                x: chosen.wx,
                y: chosen.wy,
                vx: clamp((chosen.wx - tapLocalX) * 0.08, -8, 8) + currentWindVal * (ad.kind === "fruit" ? 4 : 18),
                vy: ad.kind === "fruit" ? 6 : -2,
                rot: chosen.rot,
                vrot: swayDir * (ad.kind === "fruit" ? 1.1 : 2.6),
                groundY: 2.5 + ((chosen.i * 5) % 9) * 1.1,
                size: Math.max(1.8, ad.r * currentTreeScale * chosen.scale),
                primary: colA,
                secondary: colB,
                center: colC,
                phase: chosen.i * 1.71,
                age: 0,
                settled: false,
                bounces: 0,
                decay: 0,
              });
            }
          }
        } else {
          const tapSceneX = origin.normX * W;
          const tapSceneY = origin.normY * H;
          let spawned = 0;
          for (let i = 8; i < leaves.length && spawned < 6; i++) {
            const leaf = leaves[i];
            if (!leaf.active) {
              leaf.active = true;
              leaf.life = 1;
              leaf.x = clamp(tapSceneX + (spawned - 2.5) * 14, 75, 275);
              leaf.y = clamp(tapSceneY + ((spawned % 3) - 1) * 12, 40, 145);
              leaf.vx = 18 + (spawned % 3) * 9;
              leaf.vy = 16 + (spawned % 2) * 8;
              spawned++;
            }
          }
        }
      }

      // Canopy regrowth & knocked fruit/flower recovery scaled by loop speed
      for (let i = 0; i < canopyLeafSprites.length; i++) {
        const entry = canopyLeafSprites[i];
        if (entry.regrowDelay > 0) {
          entry.regrowDelay = Math.max(0, entry.regrowDelay - loopDt);
        } else if (entry.shedRecovery < 1) {
          entry.shedRecovery = Math.min(1, entry.shedRecovery + loopDt / 22);
        }
      }
      if (knockedAdornments.size > 0) {
        for (const [adIdx, rem] of knockedAdornments) {
          const nextRem = rem - loopDt;
          if (nextRem <= 0) {
            knockedAdornments.delete(adIdx);
            refreshPreMatureAdornments = true;
          } else {
            knockedAdornments.set(adIdx, nextRem);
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

      const windActive = Boolean(state.windActive);
      const motionScale = reducedMotion.matches ? 0.85 : 1;

      clouds.forEach((c, idx) => {
        c.x += c.speed * (1.45 + (windActive ? 0.85 : 0)) * motionScale * dt;
        if (c.x > W + 120) c.x = -120;
        const cy = c.y + Math.sin(elapsed * 0.45 + idx * 1.9) * 1.6;
        if (c.sprite) c.sprite.position.set(c.x, cy);
        else c.g.position.set(c.x, cy);
      });

      if (skyMesh) {
        skyMesh.update({
          stops: currentSkyStops,
          lightX: currentCelestial.x,
          lightY: currentCelestial.y,
          haloColor: currentHaloColor,
          haloStrength: currentHaloStrength,
          horizonColor: currentHorizonColor,
          horizonStrength: currentHorizonStrength,
          nightFactor: 1 - currentCelestial.daylight,
          time: elapsed,
        });
      }

      // Gliding distant birds (transform-only wing flap)
      for (const b of birds) {
        b.x += b.speed * (1.15 + (windActive ? 0.45 : 0)) * motionScale * dt;
        if (b.x > W + 110) b.x = -110;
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

      // Cohesive skeleton sway: unified hierarchy pivot so branches, twigs, and leaves stay 100% connected
      const windBoost = windActive ? 1.65 : state.zenMode ? 0.78 : 1.05;
      const breezeWave = (0.82 + 0.48 * Math.sin(elapsed * 0.58)) * windBoost * motionScale;
      const wind = (Math.sin(elapsed * 1.45) * 0.036 + Math.sin(elapsed * 2.8) * 0.014) * breezeWave + Math.sin(elapsed * 11) * gust * 0.05;
      currentWindVal = wind;
      treeBody.rotation = wind * 0.34;
      crownRig.rotation = 0;
      twigsLayer.rotation = 0;
      tendrilsLayer.rotation = 0;
      canopyBack.rotation = 0;
      canopyMid.rotation = 0;
      canopyFront.rotation = 0;
      canopySun.rotation = 0;
      blossoms.rotation = 0;

      // Local per-cluster rustle around each sprite's own anchor without detaching from branches
      for (let i = 0; i < canopyLeafSprites.length; i++) {
        const entry = canopyLeafSprites[i];
        entry.sprite.rotation = entry.baseRot + Math.sin(elapsed * 2.9 + i * 0.91) * (0.04 + Math.abs(wind) * 0.75);
      }

      const loopTime = typeof state.loopTimeOverride === "number" && Number.isFinite(state.loopTimeOverride)
        ? state.loopTimeOverride
        : loopElapsed;
      for (let i = dynamicFalls.length - 1; i >= 0; i--) {
        if (!stepFallingBody(dynamicFalls[i], dt, wind / 0.06, speedMul)) {
          dynamicFalls.splice(i, 1);
        }
      }
      drawAnimatedWonders(loopTime, wind, gust);

      if (treeLighting) {
        const lx = clamp((currentCelestial.x - HERO_X) / 145, -0.82, 0.82);
        const ly = clamp((currentCelestial.y - (HERO_Y - 48)) / 145, -0.92, -0.22);
        const nightMix = 1 - currentCelestial.daylight;
        const hasWarmWonder = !state.withered && cachedTree.wonders.some(
          (w) => w.kind === "fairy_house" || w.kind === "fairy_lanterns" || w.kind === "glow_mushrooms",
        );
        const lightCol = state.withered
          ? 0xd6d3cd
          : currentCelestial.kind === "sun"
            ? lerpColor(palette.sunCore, 0xffd6a5, currentCelestial.twilight * 0.65)
            : (palette.night ? 0xdbeafe : 0xe2e8f0);
        const ambientCol = state.withered
          ? 0xa8a29e
          : lerpColor(0x9cb3d1, 0x6b7aa1, nightMix * 0.72);
        const rimCol = currentCelestial.kind === "sun"
          ? lerpColor(palette.sunHalo, 0xfef08a, 0.45)
          : 0xbfdbfe;
        treeLighting.update({
          lightDir: [lx, ly, 0.58],
          lightColor: lightCol,
          ambientColor: ambientCol,
          rimColor: rimCol,
          nightFactor: nightMix,
          pointColor: 0xfde68a,
          pointStrength: hasWarmWonder ? 0.35 + nightMix * 0.48 : nightMix * 0.16,
        });
      }

      farForestLayer.x = Math.sin(elapsed * 0.85) * 0.7 * motionScale;
      for (const comp of companions) {
        comp.root.rotation = Math.sin(elapsed * 1.15 + comp.swayOffset) * comp.swayAmp * breezeWave + Math.sin(elapsed * 9 + comp.swayOffset) * gust * 0.04;
      }

      // Pinned-root vertex-shader wind bend (only stems & tips sway; roots stay fixed on ground)
      const grassStrength = (windActive ? 1.25 : state.zenMode ? 0.45 : 0.82) * (1 + gust * 0.6) * motionScale;
      const daylightMix = computeCelestial(sampledHour).daylight;
      const sheenRgb: readonly [number, number, number] = [
        0.78 + daylightMix * 0.22,
        0.92 + daylightMix * 0.04,
        0.96 - daylightMix * 0.18,
      ];
      if (backGrassField) backGrassField.update(elapsed, grassStrength * 0.78, sheenRgb);
      if (frontGrassField) frontGrassField.update(elapsed + 0.35, grassStrength, sheenRgb);
      if (!backGrassField) {
        grassGraphics.forEach((g, idx) => {
          g.rotation = Math.sin(elapsed * 2.2 + idx * 0.8) * 0.085 * breezeWave + Math.sin(elapsed * 10 + idx) * gust * 0.14;
        });
      }

      // Flowing translucent breeze ribbons drifting smoothly across sky & canopy
      windRibbonsG.clear();
      if (!state.withered && (windActive || !state.zenMode)) {
        const ribbonCol = palette.night ? 0xe2e8f0 : 0xfffdf8;
        const ribbonCount = windActive ? 5 : 3;
        const speedMul = windActive ? 1.18 : 0.75;
        for (let i = 0; i < ribbonCount; i++) {
          const cycle = ((elapsed * (0.16 + i * 0.025) * speedMul + i * 0.23) % 1);
          const rx = -80 + cycle * (W + 160);
          const baseY = 46 + i * 26 + Math.sin(elapsed * 0.95 + i * 1.5) * 6;
          const len = 46 + (i % 3) * 14;
          const fade = Math.sin(cycle * Math.PI);
          const baseAlpha = fade * ((windActive ? 0.24 : 0.12) + 0.14 * Math.sin(elapsed * 0.6 + i) ** 2 + gust * 0.10) * motionScale;
          if (baseAlpha <= 0.015) continue;
          // Soft outer breeze halo + crisp inner wind strand
          windRibbonsG
            .moveTo(rx - len * 0.5, baseY + 3)
            .quadraticCurveTo(rx, baseY - 7, rx + len * 0.5, baseY + 1)
            .stroke({ color: ribbonCol, width: 2.8, cap: "round", alpha: Math.min(0.28, baseAlpha * 0.52) })
            .moveTo(rx - len * 0.5, baseY + 3)
            .quadraticCurveTo(rx, baseY - 7, rx + len * 0.5, baseY + 1)
            .stroke({ color: ribbonCol, width: 1.4, cap: "round", alpha: Math.min(0.55, baseAlpha) });
          if (i % 2 === 0) {
            windRibbonsG
              .moveTo(rx + len * 0.18, baseY - 2)
              .quadraticCurveTo(rx + len * 0.48, baseY - 8, rx + len * 0.36, baseY - 12)
              .stroke({ color: ribbonCol, width: 1.1, cap: "round", alpha: Math.min(0.42, baseAlpha * 0.85) });
          }
        }
      }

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

      const leafWindMul = state.windActive ? 1.85 : state.zenMode ? 0.55 : 1.0;
      leaves.forEach((l, idx) => {
        if (idx >= 6 && idx < 8) {
          l.active = Boolean(state.windActive);
        }
        if (!l.active) {
          l.g.visible = false;
          return;
        }
        l.g.visible = true;
        l.x += (l.vx * leafWindMul + Math.sin(elapsed * 2.4 + l.spin) * 14) * dt;
        l.y += l.vy * dt;
        l.g.position.set(l.x, l.y);
        l.g.rotation = elapsed * 2.2 + l.spin;

        if (idx < 8) {
          l.g.alpha = state.withered ? 0.55 : state.windActive ? 0.85 : 0.72;
          if (l.y > 220 || l.x > W + 30) {
            l.x = state.windActive ? -10 + ((idx * 37) % 140) : 70 + ((idx * 41 + Math.round(elapsed * 10)) % 180);
            l.y = 48 + (idx % 4) * 18;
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

      if (seedBurst > 0) seedBurst = Math.max(0, seedBurst - dt * 1.8);
      sparklesG.clear();
      if (!state.withered && (cachedTree.rarity !== null || seedBurst > 0)) {
        const tScale = 0.34 + Math.pow(clamp((visualM - 0.04) / 0.96, 0, 1), 0.72) * 0.68;
        if (seedBurst > 0) {
          const burstR = 8 + (1 - seedBurst) * 26;
          sparklesG.circle(0, -3, burstR).stroke({
            color: cachedTree.rarity ? 0xf59e0b : palette.foliageLight,
            width: 1.5,
            alpha: seedBurst * 0.72,
          });
        }
        if (cachedTree.rarity !== null) {
          const sparkleCount = cachedTree.rarity === "Mythic" ? 14 : cachedTree.rarity === "Epic" ? 10 : 6;
          const sparkleColors = cachedTree.rarity === "Mythic"
            ? [0xfef08a, 0xfda4af, 0xffffff, 0xa7f3d0]
            : cachedTree.rarity === "Epic"
              ? [0xe9d5ff, 0xfef08a, 0x67e8f9]
              : [0xfef08a, 0xfffbeb, 0xfde68a];
          for (let i = 0; i < sparkleCount; i++) {
            const phase = i * 1.37 + cachedTree.seed * 0.01;
            const pulse = Math.max(0, Math.sin(elapsed * (2.4 + (i % 3) * 0.7) + phase));
            if (pulse < 0.08) continue;
            let sx: number;
            let sy: number;
            if (visualM < 0.08) {
              const ang = (i / sparkleCount) * Math.PI * 2 + elapsed * 0.6;
              const rad = 10 + (i % 3) * 5;
              sx = Math.cos(ang) * rad;
              sy = -5 + Math.sin(ang) * rad * 0.65 - pulse * 5;
            } else {
              const wonderAnchor = cachedTree.wonders[i % Math.max(1, cachedTree.wonders.length)];
              if (wonderAnchor && visualM >= wonderAnchor.appearM && i % 2 === 0) {
                sx = wonderAnchor.x * tScale + Math.sin(elapsed * 1.4 + phase) * 8;
                sy = wonderAnchor.y * tScale - 4 + Math.cos(elapsed * 1.7 + phase) * 6 - pulse * 3.5;
              } else {
                sx = Math.sin(phase * 1.7 + elapsed * 0.35) * 48 * tScale;
                sy = (-26 - ((i * 17) % 72)) * tScale + Math.cos(elapsed * 1.2 + phase) * 5 - pulse * 3.5;
              }
            }
            const col = sparkleColors[i % sparkleColors.length];
            drawSparkleStar(sparklesG, sx, sy, (1.8 + (i % 3) * 0.6) * (0.65 + 0.55 * pulse), col, pulse * 0.92);
          }
        }
      }
    }

    fitScene();
    syncStaticAndState();
    app.render();

    forceDraw = () => {
      syncStaticAndState();
      if (document.hidden) app.render();
    };

    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        fitScene();
        if (document.hidden) app.render();
      });
    });
    resizeObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      lastDrawnStateKey = "";
      syncStaticAndState();
      if (document.hidden) app.render();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onVisibility = () => {
      if (!document.hidden) sampledHour = currentHour(state);
      if (document.hidden) app.ticker.stop();
      else app.ticker.start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (ticker: { deltaMS: number }) => {
      stepAnimation(Math.min(ticker.deltaMS / 1000, 0.05));
    };
    app.ticker.add(tick);
    if (!document.hidden && !app.ticker.started) app.ticker.start();

    cleanupFn = () => {
      forceDraw = null;
      tapHandler = null;
      hoverHandler = null;
      closePopupHandler = null;
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      app.ticker.remove(tick);
      for (const entry of canopyLeafSprites) entry.sprite.destroy();
      canopyLeafSprites = [];
      backGrassField?.destroy();
      frontGrassField?.destroy();
      skyMesh?.destroy();
      treeLighting?.destroy();
      atlas?.destroy();
      app.destroy({ removeView: true }, { children: true });
    };
  }
}
