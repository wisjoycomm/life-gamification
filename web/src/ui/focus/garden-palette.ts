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
  /** Base, middle and tip of the grass: in shade, plain and in the sun. */
  blades: readonly (readonly [number, number, number])[];
};

export const PALETTE: Palette = {
  night: false,
  sky: [0x4f98c9, 0x83bddb, 0xc3e1df, 0xfbecc9],
  sunCore: 0xfffcf2,
  sunHalo: 0xffe3a3,
  sunbeam: 0xfff8e6,
  cloud: 0xfff6e6,
  farHill: 0x97b2a6,
  farTree: 0x6b8d7e,
  midHill: 0x86a468,
  midContour: 0x67884f,
  meadow: 0x86a451,
  meadowShadow: 0x52753a,
  meadowContour: 0x486734,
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
  grass: 0x47703c,
  flower: 0xfffaf0,
  blades: [[0x2c5133, 0x3b6639, 0x598343], [0x3b6639, 0x56823f, 0x88aa4c], [0x56823f, 0x7ea04a, 0xc6c968]],
};

export const WITHERED_COLORS = {
  skyTint: 0xe2dcd2,
  trunk: 0x54453a,
  trunkShadow: 0x382d25,
  trunkHighlight: 0x6d5b4d,
  leaf: 0x9c7244,
  leafDark: 0x735130,
};

export const NIGHT_SKY_STOPS: readonly [number, number, number, number] = [0x0a1030, 0x141d4a, 0x263669, 0x4b5f96];
/** The sky while the sun rises or sets. */
export const DAWN_SKY: readonly [number, number, number, number] = [0x3f5292, 0x8b72a8, 0xf0a08c, 0xffd394];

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

/** Snow on the land. What is light lies on top and gets white, what is dark lies under it and shows through. */
export function snowed(color: number, cover: number): number {
  if (cover <= 0) return color;
  const light = (((color >> 16) & 0xff) * 0.3 + ((color >> 8) & 0xff) * 0.59 + (color & 0xff) * 0.11) / 255;
  return lerpColor(color, lerpColor(0xa9bcd9, 0xf7fbff, clamp(light * 1.9, 0, 1)), cover * clamp(0.34 + light * 1.4, 0, 0.96));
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
