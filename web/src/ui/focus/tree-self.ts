/**
 * What makes a tree differ from all others of its kind. The kind (species, color, form, wonders) has a name and a place in the
 * collection; the self has neither, and is never the same twice. Everything here is a range and not a list, and every range
 * ends before the kind would be hard to recognize.
 */
import type { TreeColorVariant } from "./garden-pcg";

type Rng = () => number;

export type TreeSelf = {
  hue: number; /** Of the leaves. */ strong: number; light: number;
  /** A second color of the leaves: how far it is from the first, how much of it there is, and from which side it comes in. */
  second: { turn: number; amount: number; from: number; edge: number; soft: number; loose: number };
  bark: { hue: number; strong: number; light: number };
  /** Flowers or fruit: their color, how many, how large, and how much one differs from the next. */
  bears: { hue: number; strong: number; light: number; tint: number; many: number; size: number; mixed: number };
  /** The light of whatever glows on it. */
  glow: { hue: number; spread: number; strong: number };
  wonder: { hue: number; size: number };
  /** What floats around a rare tree. Each number is a place between two ways to move. */
  aura: { count: number; /** -1 falls, 1 rises. */ rise: number; /** 0 drifts, 1 goes around the tree. */ swirl: number; speed: number; size: number; sway: number; form: number; glitter: number };
};

/** The same seed always gives the same self. */
export function rollTreeSelf(rng: Rng): TreeSelf {
  const around = (most: number) => (rng() + rng() - 1) * most; // Small steps are more frequent than large ones.
  const between = (min: number, max: number) => min + rng() * (max - min);
  const side = rng() < 0.62 ? -1 : 1;
  return {
    hue: around(34), strong: between(0.9, 1.28), light: around(0.06),
    second: { turn: side * between(28, 88), amount: rng(), from: between(0, Math.PI * 2), edge: between(-0.15, 0.6), soft: between(0.2, 0.9), loose: between(0.1, 0.9) },
    bark: { hue: around(22), strong: between(0.7, 1.4), light: around(0.07) },
    bears: { hue: around(44), strong: between(0.82, 1.2), light: around(0.05), tint: between(0, Math.PI * 2), many: between(0.6, 1.5), size: between(0.84, 1.24), mixed: rng() ** 2 },
    glow: { hue: between(0, 360), spread: between(10, 90), strong: between(0.5, 1) },
    wonder: { hue: between(0, 360), size: between(0.86, 1.22) },
    aura: { count: Math.round(between(4, 13)), rise: between(-1, 1), swirl: rng(), speed: between(0.05, 0.16), size: between(0.7, 1.5), sway: between(2, 12), form: rng(), glitter: between(0.6, 1.5) },
  };
}

// ---- Color: OKLCH, where the same step looks the same on every color.

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function toLch(color: number): { l: number; c: number; h: number } {
  const [r, g, b] = [16, 8, 0].map((shift) => toLinear(((color >> shift) & 0xff) / 255));
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z, v = 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z;
  return { l: 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z, c: Math.hypot(a, v), h: (Math.atan2(v, a) * 180) / Math.PI };
}

/** A color that no screen can show gets paler until one can. */
export function fromLch(l: number, c: number, h: number): number {
  const light = Math.min(1, Math.max(0, l));
  for (let pale = Math.max(0, c); ; pale = pale < 0.004 ? 0 : pale * 0.94) {
    const a = pale * Math.cos((h * Math.PI) / 180), v = pale * Math.sin((h * Math.PI) / 180);
    const x = (light + 0.3963377774 * a + 0.2158037573 * v) ** 3, y = (light - 0.1055613458 * a - 0.0638541728 * v) ** 3, z = (light - 0.0894841775 * a - 1.291485548 * v) ** 3;
    const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
    if (pale > 0 && rgb.some((part) => part < -0.0005 || part > 1.0005)) continue;
    return rgb.reduce((color, part) => (color << 8) | Math.round(Math.min(1, Math.max(0, toSrgb(Math.max(0, part)))) * 255), 0);
  }
}

/** The same color, turned by `hue` degrees, `strong` times as strong and `light` lighter. */
export function shiftColor(color: number, { hue = 0, strong = 1, light = 0 }: { hue?: number; strong?: number; light?: number }): number {
  const { l, c, h } = toLch(color);
  return fromLch(l + light, c * strong, h + hue);
}

/** The colors of the kind as this one tree wears them. */
export function colorsOfSelf(colors: TreeColorVariant, self: TreeSelf): TreeColorVariant {
  const { bears, bark } = self, fruit = colors.adornmentKind === "fruit";
  // Fruit keeps near its color, or nobody would know an apple. White flowers take a breath of some color.
  const turn = fruit ? bears.hue * 0.45 : bears.hue, { l, c, h } = toLch(colors.adornmentPrimary);
  const primary = c < 0.05 && !fruit ? fromLch(l - 0.02 * bears.mixed, c + 0.05 * bears.strong * Math.abs(Math.sin(bears.tint)), (bears.tint * 180) / Math.PI) : fromLch(l + bears.light, c * bears.strong, h + turn);
  return {
    ...colors,
    bark: colors.bark.map((color) => shiftColor(color, bark)) as unknown as TreeColorVariant["bark"],
    // The shadow turns less than the light, so the steps between them differ too.
    foliage: colors.foliage.map((color, i) => shiftColor(color, { hue: self.hue * (0.7 + i * 0.13), strong: self.strong, light: self.light * (0.5 + i * 0.2) })) as unknown as TreeColorVariant["foliage"],
    adornmentPrimary: primary,
    adornmentSecondary: shiftColor(colors.adornmentSecondary, { hue: turn * 1.25, strong: bears.strong, light: bears.light * 0.5 }),
    adornmentCenter: shiftColor(colors.adornmentCenter, { hue: turn * 0.3 }),
  };
}

/** The leaves where the second color has come in, from shadow to light. */
export const secondLeaves = (foliage: readonly number[], { second }: TreeSelf) =>
  foliage.map((color, i) => shiftColor(color, { hue: second.turn * (0.75 + i * 0.1), strong: 1.06, light: 0.018 * i }));

/** How much of the second color a leaf has at `x`, `y` in the crown, both from -1 to 1. `dice` from 0 to 1 is the leaf's own. */
export function secondAt({ second }: TreeSelf, x: number, y: number, dice: number): number {
  const at = x * Math.cos(second.from) + y * Math.sin(second.from) + (dice - 0.5) * second.loose;
  const t = Math.min(1, Math.max(0, (at - second.edge + second.soft) / (2 * second.soft)));
  return second.amount * t * t * (3 - 2 * t);
}

/** Three lights that belong together. */
export const lightsOf = ({ glow }: TreeSelf) => [0, 1, -0.5].map((k) => fromLch(0.84 - Math.abs(k) * 0.05, 0.07 + 0.08 * glow.strong, glow.hue + k * glow.spread));
