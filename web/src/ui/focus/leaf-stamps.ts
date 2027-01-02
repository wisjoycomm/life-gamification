import type { Texture } from "pixi.js";
import type { TreeColorVariant, TreeSpecies } from "./garden-pcg";

export type LeafShape = "leaf" | "oval" | "lobed" | "maple" | "ginkgo" | "blossom" | "willow" | "needle" | "palm";

const SPECIES_LEAF: Record<TreeSpecies, LeafShape> = { oak: "lobed", blossom: "blossom", fruit: "oval", willow: "willow", pine: "needle", palm: "palm", coconut: "palm", banyan: "oval", acacia: "leaf", olive: "willow", maple: "maple", juniper: "needle" };
export const leafShapeOf = (species: TreeSpecies, colors: TreeColorVariant): LeafShape => colors.leaf ?? SPECIES_LEAF[species];

/** Grey pictures of leaves. A sprite gives them their color with its tint. */
export type LeafStamps = {
  /** Sprays of several leaves: what a crown is painted with. */
  sprays: readonly Texture[];
  /** One leaf with its stalk at the left edge and its tip at the right, for a plant with few leaves. */
  single: Texture;
  /** Willow twigs that hang from their top edge, from a short one to a long one. */
  strands: readonly Texture[];
};

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

/** A leaf from (0,0) to (1,0), or as much of it as lies on one side of the midrib. */
const OUTLINES: Record<Exclude<LeafShape, "blossom" | "needle">, (ctx: Ctx, side: 1 | -1) => void> = {
  leaf(ctx, side) {
    ctx.bezierCurveTo(0.2, side * 0.36, 0.66, side * 0.34, 1, 0);
  },
  oval(ctx, side) {
    ctx.bezierCurveTo(0.08, side * 0.46, 0.78, side * 0.5, 1, 0);
  },
  willow(ctx, side) {
    ctx.bezierCurveTo(0.24, side * 0.17, 0.66, side * 0.13, 1, 0);
  },
  palm(ctx, side) {
    ctx.bezierCurveTo(0.16, side * 0.085, 0.6, side * 0.075, 1, 0);
  },
  lobed(ctx, side) {
    ctx.quadraticCurveTo(0.1, side * 0.2, 0.24, side * 0.22);
    ctx.quadraticCurveTo(0.32, side * 0.08, 0.38, side * 0.18);
    ctx.quadraticCurveTo(0.46, side * 0.4, 0.58, side * 0.31);
    ctx.quadraticCurveTo(0.62, side * 0.14, 0.7, side * 0.19);
    ctx.quadraticCurveTo(0.86, side * 0.27, 1, 0);
  },
  maple(ctx, side) {
    ctx.lineTo(0.2, 0);
    ctx.lineTo(0.06, side * 0.34);
    ctx.lineTo(0.3, side * 0.27);
    ctx.lineTo(0.42, side * 0.6);
    ctx.lineTo(0.55, side * 0.28);
    ctx.lineTo(0.72, side * 0.3);
    ctx.lineTo(0.68, side * 0.15);
    ctx.lineTo(1, 0);
  },
  ginkgo(ctx, side) {
    ctx.lineTo(0.3, 0);
    ctx.quadraticCurveTo(0.42, side * 0.2, 0.52, side * 0.56);
    ctx.quadraticCurveTo(0.86, side * 0.56, 0.98, side * 0.12);
    ctx.lineTo(0.8, 0);
  },
};

const grey = (light: number) => {
  const v = Math.round(Math.max(0, Math.min(1, light)) * 255);
  return `rgb(${v}, ${v}, ${v})`;
};

/** One leaf like folded paper: one half catches less light than the other. */
function paintLeaf(ctx: Ctx, shape: Exclude<LeafShape, "blossom" | "needle">, x: number, y: number, length: number, angle: number, light: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(length, length);
  for (const side of [-1, 1] as const) {
    // It is darker at the stalk, where the next leaf covers it, and one half catches less light.
    const half = side < 0 ? light : light * 0.84, shine = ctx.createLinearGradient(0, 0, 1, 0);
    shine.addColorStop(0, grey(half * 0.7));
    shine.addColorStop(0.45, grey(half * 0.95));
    shine.addColorStop(1, grey(half * 1.04));
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    OUTLINES[shape](ctx, side);
    ctx.lineTo(1, side * -0.012); // The halves overlap a little, so that no seam shows between them.
    ctx.lineTo(0, side * -0.012);
    ctx.fill();
  }
  if (shape !== "willow" && shape !== "palm") {
    // The midrib shines, and the veins that leave it lie in fine shade.
    ctx.lineCap = "round";
    ctx.strokeStyle = grey(light * 0.72);
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    for (const [at, out] of [[0.26, 0.13], [0.44, 0.2], [0.62, 0.15]] as const) {
      for (const side of [-1, 1]) { ctx.moveTo(at, 0); ctx.quadraticCurveTo(at + 0.09, side * out * 0.4, at + 0.16, side * out); }
    }
    ctx.stroke();
    ctx.strokeStyle = grey(Math.min(1, light * 1.16));
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0.02, 0);
    ctx.lineTo(0.88, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function paintBloom(ctx: Ctx, x: number, y: number, r: number, turn: number, light: number) {
  for (let k = 0; k < 5; k++) {
    const angle = turn + (k * Math.PI * 2) / 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const petal = ctx.createLinearGradient(0, 0, r, 0);
    petal.addColorStop(0, grey(light * 0.76));
    petal.addColorStop(0.5, grey(light - (k % 2) * 0.04));
    petal.addColorStop(1, grey(light * 1.04));
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(r * 0.25, -r * 0.6, r * 0.95, -r * 0.55, r * 0.9, -r * 0.06);
    ctx.lineTo(r * 0.8, 0); // The notch at the tip of a cherry petal.
    ctx.lineTo(r * 0.9, r * 0.06);
    ctx.bezierCurveTo(r * 0.95, r * 0.55, r * 0.25, r * 0.6, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  // Fine threads around the heart of the flower.
  ctx.strokeStyle = grey(light * 0.68);
  ctx.lineWidth = r * 0.035;
  ctx.beginPath();
  for (let k = 0; k < 9; k++) { const a = turn + k * 0.7; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36); }
  ctx.stroke();
  ctx.fillStyle = grey(light * 0.8);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
}

/** A twig of needles that hangs down from (x, y). */
function paintNeedles(ctx: Ctx, x: number, y: number, length: number, rng: Rng) {
  ctx.lineCap = "round";
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 22; i++) {
      const at = i / 21, side = i % 2 ? 1 : -1;
      const sx = x, sy = y + at * length * 0.62;
      const spread = side * (0.95 - at * 0.62) + (rng() - 0.5) * 0.2;
      const reach = length * (0.46 - at * 0.08) * (pass ? 0.72 : 1);
      ctx.strokeStyle = grey(pass ? 0.92 + rng() * 0.08 : 0.68 + rng() * 0.14);
      ctx.lineWidth = length * (pass ? 0.034 : 0.05);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + Math.sin(spread) * reach * 0.7, sy + Math.cos(spread) * reach * 0.4, sx + Math.sin(spread) * reach, sy + Math.cos(spread) * reach);
      ctx.stroke();
    }
  }
}

function paintSpray(ctx: Ctx, size: number, shape: LeafShape, rng: Rng) {
  const mid = size / 2;
  if (shape === "needle") return paintNeedles(ctx, mid, size * 0.06, size * 0.9, rng);
  if (shape === "palm") {
    // Three narrow leaflets side by side: a feather is made of many of them.
    for (const [i, [foot, length]] of ([[0.07, 0.84], [0.0, 0.98], [0.1, 0.9]] as const).entries()) paintLeaf(ctx, shape, size * foot, mid + (i - 1) * size * 0.07, size * length, (i - 1) * 0.07 + (rng() - 0.5) * 0.04, 0.8 + i * 0.09);
    return;
  }
  if (shape === "blossom") {
    const blooms = [[0, 0], [1, 0.6], [1, 0.57], [1, 0.62], [1, 0.58], [1, 0.6]].map(([ring, far], i) => ({ ring, angle: i * 1.2566 + rng() * 0.5, far }));
    for (const { ring, angle, far } of [...blooms.slice(1), blooms[0]]) {
      const reach = ring ? mid * far : mid * 0.08;
      paintBloom(ctx, mid + Math.cos(angle) * reach, mid + Math.sin(angle) * reach, mid * (ring ? 0.4 : 0.44), rng() * 6, ring ? 0.9 + rng() * 0.08 : 1);
    }
    return;
  }
  if (shape === "willow") {
    for (let i = 0; i < 13; i++) {
      const x = size * (0.16 + 0.68 * ((i * 5) % 13) / 12), y = size * (0.08 + rng() * 0.34);
      paintLeaf(ctx, shape, x, y, size * (0.42 + rng() * 0.16), Math.PI / 2 + (x / size - 0.5) * -0.8 + (rng() - 0.5) * 0.3, 0.76 + rng() * 0.24);
    }
    return;
  }
  // A rosette: the outer leaves first, then a few smaller ones that hide where their stalks meet.
  for (const [count, from, length, light] of [[8, 0.12, 0.8, 0.8], [5, 0.02, 0.56, 0.93]] as const) {
    const turn = rng() * 6;
    for (let i = 0; i < count; i++) {
      const angle = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      paintLeaf(ctx, shape, mid + Math.cos(angle) * mid * from, mid + Math.sin(angle) * mid * from, mid * length * (0.88 + rng() * 0.2), angle + (rng() - 0.5) * 0.7, light + (rng() - 0.5) * 0.16);
    }
  }
}

function paintStrand(ctx: Ctx, width: number, height: number, rng: Rng) {
  const bend = (rng() - 0.5) * width * 0.3, mid = width / 2;
  const at = (t: number) => mid + Math.sin(t * Math.PI) * bend;
  ctx.strokeStyle = grey(0.62);
  ctx.lineWidth = width * 0.045;
  ctx.beginPath();
  ctx.moveTo(mid, 0);
  for (let i = 1; i <= 20; i++) ctx.lineTo(at(i / 20), (i / 20) * height * 0.95);
  ctx.stroke();
  const leaves = Math.round(height / 20);
  for (let i = 0; i < leaves; i++) {
    const t = i / (leaves - 1), side = i % 2 ? 1 : -1;
    // The tip of a twig is thin, so its last leaves are short.
    const length = width * (0.86 - 0.34 * t * t) * (0.88 + rng() * 0.2);
    paintLeaf(ctx, "willow", at(t), t * height * 0.9, length, Math.PI / 2 - side * (0.5 - 0.18 * t) + (rng() - 0.5) * 0.16, 0.74 + rng() * 0.26);
  }
}

/** Draws every kind of leaf once, when a tree first needs it. */
export function createLeafStamps(pixi: { Texture: typeof Texture }) {
  const made = new Map<LeafShape, LeafStamps>();
  const random = (seed: number): Rng => {
    let state = seed;
    return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  };
  const picture = (width: number, height: number, paint: (ctx: Ctx) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) paint(ctx);
    const texture = pixi.Texture.from(canvas);
    texture.source.scaleMode = "linear";
    texture.source.autoGenerateMipmaps = true;
    return texture;
  };
  return {
    of(shape: LeafShape): LeafStamps {
      let stamps = made.get(shape);
      if (!stamps) {
        const lone = shape === "blossom" || shape === "needle" ? "leaf" : shape;
        stamps = {
          sprays: [1, 2, 3].map((seed) => picture(128, 128, (ctx) => paintSpray(ctx, 128, shape, random(seed * 7919)))),
          single: picture(128, 128, (ctx) => paintLeaf(ctx, lone, 2, 64, 124, 0, 1)),
          strands: shape === "willow" ? [128, 224, 352, 512].map((height) => picture(64, height, (ctx) => paintStrand(ctx, 64, height, random(height * 7919)))) : [],
        };
        made.set(shape, stamps);
      }
      return stamps;
    },
    destroy() {
      for (const { sprays, single, strands } of made.values()) {
        for (const texture of [...sprays, single, ...strands]) texture.destroy(true);
      }
      made.clear();
    },
  };
}
export type LeafStampBook = ReturnType<typeof createLeafStamps>;
