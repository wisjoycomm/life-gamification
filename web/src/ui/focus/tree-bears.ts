/** What a tree bears: every kind has flowers, fruit or cones of its own. All are drawn in the frame of (x, y) with the size r = 1. */
import type { Graphics } from "pixi.js";
import { lerpColor } from "./garden-palette";

/** `size` and `many` are for one item and for the whole tree, next to the usual ones of the species. */
const BEARS = {
  // Fruit
  acorn: { size: 1.35, many: 1.3 }, keys: { size: 1.7, many: 1.3 }, smallKeys: { size: 1, many: 1.4 }, ginkgo: { size: 1.2, many: 1.5 },
  fig: { size: 1.35, many: 1.5 }, apple: { size: 1.15, many: 0.9 }, mandarin: { size: 1.1, many: 1 },
  lemon: { size: 1.1, many: 1 }, peach: { size: 1.2, many: 0.9 }, plum: { size: 0.95, many: 1.15 },
  pear: { size: 1.2, many: 0.9 }, starfruit: { size: 1.4, many: 0.9 }, dates: { size: 1, many: 1 }, coconut: { size: 1.35, many: 0.8 },
  olives: { size: 1, many: 1.3 }, berries: { size: 1, many: 1.5 },
  // Flowers
  oakStar: { size: 1.35, many: 1.5 }, cherry: { size: 1, many: 1.1 }, wisteria: { size: 1.15, many: 0.75 },
  flame: { size: 1.15, many: 1 }, cassia: { size: 1.1, many: 0.8 }, bells: { size: 1.1, many: 0.95 },
  magnolia: { size: 1.45, many: 0.72 }, lotus: { size: 1.25, many: 0.85 }, catkin: { size: 1.3, many: 1.8 },
  pussy: { size: 1.25, many: 1.8 }, plume: { size: 1.7, many: 1.4 }, puff: { size: 0.95, many: 1.7 },
  // Cones
  barrel: { size: 1.05, many: 1.2 }, longCone: { size: 1, many: 1.3 }, rosette: { size: 1.45, many: 1.7 },
  globes: { size: 1.2, many: 1.6 }, crystal: { size: 1.2, many: 1.2 },
} as const;
export type Bears = keyof typeof BEARS;
export const bearsOf = (bears: Bears) => BEARS[bears];

const dark = (color: number, by = 0.35) => lerpColor(color, 0x2a1a24, by);

type Frame = { g: Graphics; a: number; r: number; color: number; second: number; middle: number; leaf: number; wood: number; shade: (color: number) => number };
type Draw = (frame: Frame) => void;

const stalk = ({ g, a, r, wood }: Frame, from: number, to: number, x = 0) =>
  g.moveTo(x, from).lineTo(0, to).stroke({ color: wood, width: Math.max(0.5, r * 0.17), alpha: a, cap: "round" });
/** A pointed leaf or petal from (x, y), `long` in the direction `turn`. */
function blade(g: Graphics, x: number, y: number, long: number, wide: number, turn: number, color: number, alpha: number) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (along: number, aside: number) => [x + c * along - s * aside, y + s * along + c * aside] as const;
  g.moveTo(x, y).quadraticCurveTo(...at(long * 0.45, wide), ...at(long, 0)).quadraticCurveTo(...at(long * 0.45, -wide), x, y).closePath().fill({ color, alpha });
}
/** Two wings with a seed each: the propellers of a maple. */
const keys: Draw = ({ g, a, wood, r, color, second }) => {
  g.moveTo(0, -1.1).lineTo(0, -0.25).stroke({ color: wood, width: Math.max(0.4, r * 0.1), alpha: a });
  for (const side of [-1, 1]) {
    g.moveTo(side * 0.1, -0.3).bezierCurveTo(side * 0.9, -0.5, side * 1.6, 0.4, side * 1.35, 1.1).bezierCurveTo(side * 0.95, 0.95, side * 0.6, 0.35, side * 0.1, 0.12).closePath().fill({ color: side < 0 ? second : color, alpha: a })
      .moveTo(side * 0.3, -0.1).quadraticCurveTo(side * 0.95, 0.1, side * 1.22, 0.85).stroke({ color: dark(color), width: Math.max(0.3, r * 0.06), alpha: a * 0.6 })
      .ellipse(side * 0.24, -0.08, 0.3, 0.25).fill({ color: dark(color, 0.4), alpha: a });
  }
};
const petals = (g: Graphics, count: number, long: number, wide: number, colorOf: (i: number) => number, alpha: number, from = 0) => {
  for (let i = 0; i < count; i++) blade(g, 0, 0, long, wide, from + (i * Math.PI * 2) / count, colorOf(i), alpha);
};
/** The light on a round fruit, from the upper left. */
const gloss = ({ g, a, second, middle }: Frame, x: number, y: number, r: number) =>
  g.circle(x - r * 0.2, y - r * 0.16, r * 0.66).fill({ color: second, alpha: a * 0.42 }).ellipse(x - r * 0.36, y - r * 0.4, r * 0.24, r * 0.16).fill({ color: middle, alpha: a * 0.9 });

/** One acorn with its scaly cap. */
function acorn({ g, a, shade, color, second }: Frame, x: number, y: number, s: number) {
  g.moveTo(x - s * 0.62, y).bezierCurveTo(x - s * 0.66, y + s * 0.9, x - s * 0.2, y + s * 1.2, x, y + s * 1.5).bezierCurveTo(x + s * 0.2, y + s * 1.2, x + s * 0.66, y + s * 0.9, x + s * 0.62, y).closePath().fill({ color, alpha: a })
    .ellipse(x - s * 0.24, y + s * 0.55, s * 0.16, s * 0.42).fill({ color: second, alpha: a * 0.75 })
    .ellipse(x, y - s * 0.06, s * 0.78, s * 0.42).fill({ color: shade(0x6d4c2f), alpha: a }).ellipse(x - s * 0.12, y - s * 0.18, s * 0.5, s * 0.2).fill({ color: shade(0x9a7348), alpha: a });
}

/** Small flowers along a stem that hangs down, wide at the top. */
function cluster({ g, a, leaf, r, color, second, middle }: Frame, rows: number, long: number, wide: number) {
  g.moveTo(0, -0.6).lineTo(0, long).stroke({ color: leaf, width: Math.max(0.4, r * 0.1), alpha: a * 0.8 });
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), y = t * long, half = wide * (1 - t * 0.82), s = 0.42 * (1 - t * 0.5);
    for (const side of [-1, 1]) g.ellipse(side * half * 0.62, y + (side > 0 ? 0.12 : 0), s * 1.1, s * 0.9).fill({ color: (i + (side > 0 ? 1 : 0)) % 2 ? color : second, alpha: a });
    if (i % 2 === 0) g.circle(0, y + 0.1, s * 0.55).fill({ color: middle, alpha: a * 0.9 });
  }
}

function catkin({ g, a, color, second }: Frame, x: number, long: number, wide: number, lean: number) {
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    g.ellipse(x + lean * t * t, -0.4 + t * long, wide * (0.72 + 0.4 * Math.sin(t * Math.PI)), long * 0.17).fill({ color: i % 2 ? second : color, alpha: a });
  }
}

/** A cone with scales in rows, those of the next row between them. */
function cone({ g, a, color }: Frame, rows: readonly number[], step: number, top: number) {
  const wood = lerpColor(color, 0x9a6a3e, 0.62), gap = lerpColor(color, 0x3c2516, 0.78), high = (rows.length - 1) * step;
  g.ellipse(0, top + high / 2, Math.max(...rows) * 1.2, high / 2 + step * 0.95).fill({ color: gap, alpha: a });
  rows.forEach((half, row) => {
    const count = row % 2 ? 3 : 2;
    for (let k = 0; k < count; k++) g.ellipse(half * (((k + 0.5) / count) * 2 - 1), top + row * step, (half / count) * 0.95, step * 0.52).fill({ color: lerpColor(wood, 0xe0ab72, k === 0 ? 0.42 : 0.1), alpha: a });
  });
}

const DRAW: Record<Bears, Draw> = {
  acorn(f) {
    stalk(f, -1.3, -0.4, 0.2);
    blade(f.g, 0, -0.9, 1.5, 0.42, -0.5, f.leaf, f.a);
    acorn(f, -0.5, -0.2, 0.72);
    acorn({ ...f, color: lerpColor(f.color, 0x7f9a3f, 0.45) }, 0.55, 0.05, 0.62);
  },
  keys, smallKeys: keys,
  ginkgo(f) {
    for (const [x, y] of [[-0.55, 0.55], [0.5, 0.9]] as const) {
      f.g.moveTo(0, -1.2).lineTo(x, y - 0.5).stroke({ color: f.shade(0x8c8a3e), width: Math.max(0.4, f.r * 0.1), alpha: f.a }).ellipse(x, y, 0.55, 0.62).fill({ color: lerpColor(f.color, 0xd98a2b, 0.3), alpha: f.a });
      gloss(f, x, y, 0.55);
    }
  },
  fig(f) {
    for (const [x, y, s] of [[-0.6, 0.2, 0.62], [0.55, 0.1, 0.58], [0, 0.72, 0.66]] as const) {
      f.g.moveTo(x, y - s * 1.15).bezierCurveTo(x + s * 0.5, y - s * 0.7, x + s, y - s * 0.2, x + s * 0.85, y + s * 0.4).bezierCurveTo(x + s * 0.6, y + s, x - s * 0.6, y + s, x - s * 0.85, y + s * 0.4).bezierCurveTo(x - s, y - s * 0.2, x - s * 0.5, y - s * 0.7, x, y - s * 1.15).closePath().fill({ color: f.color, alpha: f.a });
      gloss(f, x, y + s * 0.15, s * 0.7);
      f.g.circle(x, y + s * 0.78, s * 0.14).fill({ color: dark(f.color), alpha: f.a });
    }
    blade(f.g, 0, -0.5, 1.4, 0.45, -2.5, f.leaf, f.a);
  },
  apple(f) {
    const { g, a, color } = f;
    stalk(f, -1.55, -0.65, 0.22);
    // Two shoulders and a waist, and a paler cheek on the shaded side.
    g.moveTo(0, -0.68).bezierCurveTo(0.55, -1.2, 1.18, -0.62, 1.02, 0.12).bezierCurveTo(0.9, 0.8, 0.45, 1.12, 0, 0.92).bezierCurveTo(-0.45, 1.12, -0.9, 0.8, -1.02, 0.12).bezierCurveTo(-1.18, -0.62, -0.55, -1.2, 0, -0.68).closePath().fill({ color, alpha: a })
      .ellipse(0.42, 0.4, 0.4, 0.42).fill({ color: f.shade(0xf2b84b), alpha: a * 0.24 });
    gloss(f, -0.08, 0, 0.8);
    g.ellipse(0, -0.64, 0.3, 0.12).fill({ color: dark(color, 0.45), alpha: a * 0.75 });
    blade(g, 0.12, -1.1, 1.15, 0.36, -0.35, f.leaf, a);
  },
  mandarin(f) {
    const { g, a, color } = f;
    g.ellipse(0, 0, 1.12, 0.92).fill({ color, alpha: a });
    gloss(f, 0, 0, 0.88);
    for (const [x, y] of [[0.42, 0.3], [0.62, -0.14], [0.05, 0.52], [-0.45, 0.4]] as const) g.circle(x, y, 0.08).fill({ color: dark(color, 0.25), alpha: a * 0.6 });
    for (const turn of [-2.7, -0.45]) blade(g, 0, -0.8, 1.15, 0.36, turn, f.leaf, a);
    g.ellipse(0, -0.8, 0.26, 0.13).fill({ color: f.shade(0x5f8f3f), alpha: a });
  },
  lemon(f) {
    const { g, a, color } = f;
    stalk(f, -1.6, -1.05);
    // Pointed at both ends.
    g.moveTo(0, -1.2).bezierCurveTo(0.3, -0.98, 0.88, -0.8, 0.86, 0).bezierCurveTo(0.86, 0.74, 0.36, 0.95, 0.16, 1.32).quadraticCurveTo(0, 1.48, -0.16, 1.32).bezierCurveTo(-0.36, 0.95, -0.86, 0.74, -0.86, 0).bezierCurveTo(-0.88, -0.8, -0.3, -0.98, 0, -1.2).closePath().fill({ color, alpha: a })
      .ellipse(0.42, 0.3, 0.3, 0.55).fill({ color: dark(color, 0.2), alpha: a * 0.28 });
    gloss(f, -0.06, 0, 0.76);
    blade(g, 0, -1.2, 1.3, 0.4, -0.3, f.leaf, a);
  },
  peach(f) {
    const { g, a, color, second } = f;
    for (const turn of [-2.75, -0.4]) blade(g, 0, -0.75, 1.45, 0.3, turn, f.leaf, a);
    // A soft heart with a blush, a fold and a small tip.
    g.moveTo(0, -0.78).bezierCurveTo(0.7, -1.18, 1.25, -0.4, 0.98, 0.3).bezierCurveTo(0.78, 0.82, 0.26, 0.94, 0.04, 1.22).bezierCurveTo(-0.26, 0.94, -0.78, 0.82, -0.98, 0.3).bezierCurveTo(-1.25, -0.4, -0.7, -1.18, 0, -0.78).closePath().fill({ color: second, alpha: a })
      .ellipse(0.36, 0.1, 0.58, 0.66).fill({ color, alpha: a * 0.62 }).ellipse(0.48, 0.12, 0.36, 0.46).fill({ color, alpha: a * 0.6 })
      .moveTo(0, -0.74).bezierCurveTo(0.34, -0.3, 0.3, 0.5, 0.04, 1.12).stroke({ color: dark(color, 0.25), width: Math.max(0.35, f.r * 0.1), alpha: a * 0.6 })
      .ellipse(-0.44, -0.4, 0.22, 0.15).fill({ color: f.middle, alpha: a * 0.8 });
  },
  plum(f) {
    const { g, a, color, second } = f;
    // Two on one twig, with pale bloom on the skin.
    for (const [x, y, s] of [[-0.62, 0.45, 0.82], [0.68, 0.7, 0.76]] as const) {
      g.moveTo(0, -1.5).quadraticCurveTo(x * 0.9, -0.9, x, y - s).stroke({ color: f.shade(0x5f7f3a), width: Math.max(0.45, f.r * 0.13), alpha: a })
        .ellipse(x, y, s * 0.86, s * 1.08).fill({ color, alpha: a })
        .moveTo(x + s * 0.1, y - s).quadraticCurveTo(x + s * 0.56, y, x + s * 0.1, y + s).stroke({ color: dark(color), width: Math.max(0.3, f.r * 0.08), alpha: a * 0.65 })
        .ellipse(x - s * 0.24, y - s * 0.2, s * 0.44, s * 0.62).fill({ color: second, alpha: a * 0.45 }).ellipse(x - s * 0.36, y - s * 0.46, s * 0.16, s * 0.2).fill({ color: f.middle, alpha: a * 0.85 });
    }
    blade(g, 0, -1.4, 1.4, 0.4, -0.25, f.leaf, a);
  },
  pear(f) {
    const { g, a, color, second } = f;
    stalk(f, -1.95, -1.2, 0.26);
    g.moveTo(0, -1.3).bezierCurveTo(0.5, -1.3, 0.46, -0.62, 0.66, -0.24).bezierCurveTo(1.2, 0.3, 0.96, 1.22, 0, 1.2).bezierCurveTo(-0.96, 1.22, -1.2, 0.3, -0.66, -0.24).bezierCurveTo(-0.46, -0.62, -0.5, -1.3, 0, -1.3).closePath().fill({ color, alpha: a })
      .ellipse(-0.2, 0.36, 0.56, 0.62).fill({ color: second, alpha: a * 0.6 }).ellipse(-0.12, -0.72, 0.2, 0.42).fill({ color: second, alpha: a * 0.6 })
      .ellipse(0.52, 0.5, 0.3, 0.42).fill({ color: f.shade(0xd9704a), alpha: a * 0.3 }).ellipse(-0.42, 0.14, 0.16, 0.24).fill({ color: f.middle, alpha: a * 0.85 });
    blade(g, 0.1, -1.55, 1.25, 0.38, -0.2, f.leaf, a);
  },
  starfruit(f) {
    const { g, a, color, second, middle } = f;
    g.circle(0, 0, 1.5).fill({ color, alpha: a * 0.16 });
    stalk(f, -1.6, -0.9);
    const star = (s: number) => Array.from({ length: 10 }, (_, i) => { const t = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? s * 0.52 : s; return [Math.cos(t) * d, Math.sin(t) * d]; }).flat();
    g.poly(star(1.2)).fill({ color, alpha: a }).stroke({ color, width: f.r * 0.22, join: "round", alpha: a }).poly(star(0.74)).fill({ color: second, alpha: a * 0.9 }).circle(0, 0, 0.2).fill({ color: middle, alpha: a });
  },

  oakStar({ g, a, color, second, middle }) {
    g.circle(0, 0, 1.25).fill({ color, alpha: a * 0.16 });
    petals(g, 6, 1.15, 0.3, (i) => (i % 2 ? second : color), a);
    g.circle(0, 0, 0.26).fill({ color: middle, alpha: a });
  },
  cherry({ g, a, r, color, second, middle }) {
    // Five round petals with a notch, darker toward the middle, and fine stamens.
    for (let i = 0; i < 5; i++) {
      const t = (i * Math.PI * 2) / 5, c = Math.cos(t), s = Math.sin(t), at = (along: number, aside: number) => [c * along - s * aside, s * along + c * aside] as const;
      g.moveTo(0, 0).bezierCurveTo(...at(0.3, 0.62), ...at(0.95, 0.6), ...at(1.08, 0.2)).lineTo(...at(0.88, 0)).lineTo(...at(1.08, -0.2)).bezierCurveTo(...at(0.95, -0.6), ...at(0.3, -0.62), 0, 0).closePath().fill({ color: i % 2 ? lerpColor(color, second, 0.35) : color, alpha: a });
      g.moveTo(0, 0).lineTo(...at(0.5, 0.12)).stroke({ color: dark(second, 0.18), width: Math.max(0.3, r * 0.07), alpha: a * 0.7 });
    }
    g.circle(0, 0, 0.26).fill({ color: dark(second, 0.12), alpha: a }).circle(0, 0, 0.13).fill({ color: middle, alpha: a });
  },
  wisteria: (f) => cluster(f, 8, 3.5, 0.95),
  cassia(f) {
    cluster(f, 7, 3.2, 1.15);
    for (const [x, y] of [[-0.95, 0.35], [0.9, 0.95], [-0.6, 1.6]] as const) f.g.circle(x, y, 0.22).fill({ color: f.middle, alpha: f.a * 0.85 });
  },
  flame({ g, a, r, color, second, middle }) {
    // Petals like spoons, one of them pale and spotted, and long stamens.
    for (let i = 0; i < 5; i++) {
      const t = (i * Math.PI * 2) / 5, c = Math.cos(t), s = Math.sin(t), petal = i ? (i % 2 ? color : second) : middle;
      g.moveTo(0, 0).lineTo(c * 0.7, s * 0.7).stroke({ color: petal, width: r * 0.24, alpha: a }).circle(c * 0.86, s * 0.86, 0.42).fill({ color: petal, alpha: a });
    }
    for (const t of [0.5, 0.9, 1.3]) g.moveTo(0, 0).lineTo(Math.cos(t) * 1.25, Math.sin(t) * 1.25).stroke({ color: dark(second, 0.2), width: Math.max(0.3, r * 0.07), alpha: a });
  },
  bells({ g, a, leaf, r, color, second, middle }) {
    // Trumpets that hang from one stem.
    for (const [x, y, turn] of [[-0.75, 0.2, 0.42], [0.72, 0.35, -0.42], [0, 1, 0]] as const) {
      const c = Math.cos(turn), s = Math.sin(turn), at = (px: number, py: number) => [x + c * px - s * py, y + s * px + c * py] as const;
      g.moveTo(0, -1).lineTo(...at(0, -0.6)).stroke({ color: leaf, width: Math.max(0.3, r * 0.09), alpha: a })
        .moveTo(...at(-0.14, -0.65)).quadraticCurveTo(...at(-0.3, 0.1), ...at(-0.6, 0.5)).quadraticCurveTo(...at(0, 0.78), ...at(0.6, 0.5)).quadraticCurveTo(...at(0.3, 0.1), ...at(0.14, -0.65)).closePath().fill({ color: turn > 0 ? color : second, alpha: a });
      g.circle(...at(0, 0.44), 0.2).fill({ color: lerpColor(middle, second, 0.3), alpha: a * 0.95 });
    }
  },
  magnolia({ g, a, shade, color, second, middle }) {
    // A large cup that opens upward.
    for (const [turn, long, tone] of [[-2.75, 1.15, 1], [-0.39, 1.15, 1], [-2.2, 1.35, 0.5], [-0.94, 1.35, 0.5], [-1.57, 1.4, 0]] as const) blade(g, 0, 0.6, long, 0.62, turn, lerpColor(color, second, tone), a);
    g.ellipse(0, 0.32, 0.2, 0.32).fill({ color: middle, alpha: a * 0.85 });
    for (const turn of [-2.35, -0.8]) blade(g, 0, 0.66, 0.92, 0.42, turn, lerpColor(color, second, 0.25), a);
    g.ellipse(0, 0.66, 0.2, 0.14).fill({ color: shade(0x7a8f4a), alpha: a });
  },
  lotus({ g, a, color, second, middle }) {
    g.circle(0, 0, 1.5).fill({ color, alpha: a * 0.16 });
    petals(g, 8, 1.25, 0.32, () => color, a * 0.92);
    petals(g, 8, 0.85, 0.26, () => second, a, Math.PI / 8);
    g.circle(0, 0, 0.26).fill({ color: middle, alpha: a });
  },
  catkin(f) {
    blade(f.g, 0, -0.5, 1.2, 0.28, -0.4, f.leaf, f.a);
    catkin(f, -0.3, 2.1, 0.3, -0.25);
    catkin(f, 0.42, 1.6, 0.27, 0.25);
  },
  pussy(f) {
    // Soft buds in two rows on a red twig.
    f.g.moveTo(0, -1.2).lineTo(0, 1.8).stroke({ color: f.shade(0x8a5548), width: Math.max(0.4, f.r * 0.11), alpha: f.a });
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1, y = -0.8 + i * 0.62;
      f.g.ellipse(side * 0.34, y, 0.33, 0.44).fill({ color: i % 2 ? f.second : f.color, alpha: f.a }).ellipse(side * 0.26, y - 0.14, 0.13, 0.18).fill({ color: 0xffffff, alpha: f.a * 0.6 });
    }
  },
  puff({ g, a, color, second, middle }) {
    // A ball of fine threads.
    g.circle(0, 0, 1.05).fill({ color, alpha: a * 0.3 }).circle(0, 0, 0.72).fill({ color, alpha: a * 0.85 });
    for (let i = 0; i < 12; i++) { const t = (i * Math.PI) / 6; g.circle(Math.cos(t) * 0.86, Math.sin(t) * 0.86, 0.17).fill({ color: i % 2 ? second : color, alpha: a }); }
    g.circle(-0.18, -0.2, 0.36).fill({ color: second, alpha: a * 0.9 }).circle(0.16, 0.18, 0.16).fill({ color: middle, alpha: a });
  },
  plume({ g, a, color, second, middle }) {
    // A feather of fire with an eye.
    g.circle(0, 0.7, 1.35).fill({ color, alpha: a * 0.15 });
    blade(g, 0, -1.1, 2.9, 0.72, Math.PI / 2, color, a);
    blade(g, 0, -0.9, 2.4, 0.44, Math.PI / 2, middle, a);
    g.circle(0, 0.62, 0.32).fill({ color: second, alpha: a }).circle(0, 0.62, 0.17).fill({ color: middle, alpha: a });
  },

  coconut({ g, a, r, color, second, middle, shade }) {
    // Nuts close together on a short stem, the near ones in front.
    g.moveTo(0, -0.9).quadraticCurveTo(0.1, -0.3, 0, 0.4).stroke({ color: shade(0xa9863f), width: Math.max(0.5, r * 0.24), alpha: a, cap: "round" });
    for (const [i, [x, y, s]] of ([[-0.75, 0.25, 0.68], [0.78, 0.3, 0.66], [0.02, 0.1, 0.62], [-0.38, 0.95, 0.76], [0.48, 1, 0.74]] as const).entries()) {
      const tone = i < 3 ? dark(color, 0.2) : color;
      g.ellipse(x, y, s * 0.9, s).fill({ color: dark(color, 0.42), alpha: a }).ellipse(x - s * 0.05, y - s * 0.05, s * 0.82, s * 0.92).fill({ color: tone, alpha: a })
        .ellipse(x - s * 0.24, y - s * 0.26, s * 0.4, s * 0.48).fill({ color: second, alpha: a * 0.6 }).ellipse(x - s * 0.32, y - s * 0.38, s * 0.14, s * 0.2).fill({ color: middle, alpha: a * 0.75 })
        .ellipse(x, y - s * 0.86, s * 0.34, s * 0.16).fill({ color: shade(0x8c7136), alpha: a });
    }
  },
  dates({ g, a, r, color, second, middle, shade }) {
    // A bow of thin orange stems with the dates in rows, longest in the middle.
    const stem = shade(0xd99a3c);
    g.moveTo(0, -0.5).quadraticCurveTo(0.1, 0.1, 0, 0.9).stroke({ color: stem, width: Math.max(0.5, r * 0.22), alpha: a, cap: "round" });
    for (let k = 0; k < 7; k++) {
      const turn = (k - 3) / 3, long = 2.9 - 1.15 * turn * turn, x = turn * 1.25;
      g.moveTo(0, 0.5).quadraticCurveTo(x * 0.9, 0.75, x, 0.5 + long * 0.9).stroke({ color: stem, width: Math.max(0.3, r * 0.07), alpha: a * 0.9 });
    }
    for (let row = 0; row < 6; row++) for (let k = 0; k < 7; k++) {
      const turn = ((k + (row % 2) * 0.5) - 3.1) / 3.1, long = 2.9 - 1.15 * turn * turn, t = (row + 1.4) / 6.6, x = turn * 1.25 * Math.min(1, 0.45 + t), y = 0.62 + long * 0.94 * t;
      g.ellipse(x, y, 0.235, 0.33).fill({ color: (row * 3 + k) % 4 === 0 ? second : (row + k) % 3 === 0 ? dark(color, 0.22) : color, alpha: a }).ellipse(x - 0.07, y - 0.1, 0.07, 0.12).fill({ color: middle, alpha: a * 0.6 });
    }
  },

  // The cones of a cedar stand on the branch, those of a spruce are long and hang.
  barrel: (f) => cone(f, [0.42, 0.7, 0.8, 0.78, 0.6], 0.42, -1.5),
  longCone: (f) => cone(f, [0.4, 0.56, 0.6, 0.56, 0.5, 0.4, 0.22], 0.46, 0),
  rosette({ g, a, color, second }) {
    const wood = lerpColor(color, 0x6b3f24, 0.62);
    petals(g, 7, 0.95, 0.4, (i) => (i % 2 ? wood : lerpColor(wood, second, 0.3)), a);
    petals(g, 5, 0.6, 0.3, () => lerpColor(wood, second, 0.55), a, 0.4);
    g.circle(0, 0, 0.17).fill({ color: dark(wood, 0.4), alpha: a });
  },
  olives(f) {
    for (const [x, y, s] of [[-0.5, 0.25, 0.56], [0.52, 0.7, 0.6]] as const) {
      stalk(f, -1.1, y - s * 1.1, x * 0.7);
      f.g.ellipse(x, y, s * 0.8, s * 1.12).fill({ color: f.color, alpha: f.a }).ellipse(x - s * 0.2, y - s * 0.22, s * 0.42, s * 0.64).fill({ color: f.second, alpha: f.a * 0.6 }).ellipse(x - s * 0.28, y - s * 0.5, s * 0.16, s * 0.2).fill({ color: f.middle, alpha: f.a * 0.9 });
    }
    blade(f.g, 0, -0.9, 1.5, 0.28, -0.5, f.leaf, f.a);
  },
  berries({ g, a, color, second, middle }) {
    // Blue, with a bloom like dust on them.
    for (const [x, y, s] of [[-0.6, -0.1, 0.5], [0.55, -0.25, 0.46], [0.02, 0.6, 0.54]] as const) {
      g.circle(x, y, s).fill({ color, alpha: a }).circle(x - s * 0.16, y - s * 0.18, s * 0.66).fill({ color: second, alpha: a * 0.55 }).circle(x - s * 0.34, y - s * 0.38, s * 0.2).fill({ color: middle, alpha: a * 0.85 });
    }
  },
  globes({ g, a, r, color, second }) {
    // Small balls of thick plates.
    for (const [x, y, s] of [[-0.55, 0.1, 0.64], [0.6, 0.35, 0.58]] as const) {
      g.circle(x, y, s).fill({ color: lerpColor(color, 0x6b7a55, 0.4), alpha: a }).circle(x - s * 0.24, y - s * 0.24, s * 0.5).fill({ color: second, alpha: a * 0.5 });
      for (const t of [0.4, 2.5, 4.6]) g.moveTo(x, y).lineTo(x + Math.cos(t) * s, y + Math.sin(t) * s).stroke({ color: dark(color, 0.55), width: Math.max(0.35, r * 0.1), alpha: a * 0.75 });
    }
  },
  crystal({ g, a, color, second, middle }) {
    g.circle(0, 0.5, 1.4).fill({ color, alpha: a * 0.18 });
    for (const [x, long, wide] of [[-0.55, 1.3, 0.3], [0.55, 1.5, 0.3], [0, 2.1, 0.4]] as const) {
      g.poly([x, -0.6, x + wide, -0.2, x + wide * 0.8, long * 0.7 - 0.4, x, long - 0.4, x - wide * 0.8, long * 0.7 - 0.4, x - wide, -0.2]).fill({ color, alpha: a })
        .poly([x, -0.6, x - wide, -0.2, x - wide * 0.8, long * 0.7 - 0.4, x, long - 0.4]).fill({ color: second, alpha: a }).circle(x - wide * 0.3, 0, 0.09).fill({ color: middle, alpha: a });
    }
  },
};

export function drawBears(g: Graphics, bears: Bears, x: number, y: number, r: number, rot: number, [color, second, middle]: readonly [number, number, number], alpha: number, leaf: number, wood: number, shade: Frame["shade"]) {
  if (r <= 0.05) return;
  // What hangs points down and only sways; a flower may look anywhere, and a cup or a cone that stands points up.
  const free = bears === "oakStar" || bears === "cherry" || bears === "flame" || bears === "lotus" || bears === "rosette";
  // Pixi puts each step on top of those before it, so the place comes last.
  g.save().scaleTransform(r, r).rotateTransform(free ? rot : Math.sin(rot) * 0.26).translateTransform(x, y);
  DRAW[bears]({ g, a: alpha, r, color, second, middle, leaf, wood, shade });
  g.restore();
}
