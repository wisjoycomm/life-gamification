import type { Texture } from "pixi.js";

export type GardenTextureAtlas = {
  clouds: readonly [Texture, Texture, Texture];
  grain: Texture;
  destroy: () => void;
};

function makePrng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return [canvas, ctx];
}

function finalizeTexture(TextureCtor: typeof Texture, canvas: HTMLCanvasElement): Texture {
  const tex = TextureCtor.from(canvas);
  tex.source.scaleMode = "linear";
  tex.source.autoGenerateMipmaps = true;
  return tex;
}

function buildWatercolorCloudTexture(TextureCtor: typeof Texture, variant: number): Texture | null {
  const w = 192;
  const h = 96;
  const pair = makeCanvas(w, h);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const rng = makePrng(900 + variant * 73);

  const puffs: [number, number, number, number][] = variant === 0
    ? [[96, 54, 58, 22], [62, 56, 36, 18], [132, 55, 40, 19], [86, 40, 34, 21], [116, 43, 30, 18]]
    : variant === 1
      ? [[94, 56, 66, 20], [52, 58, 34, 15], [142, 57, 36, 16], [76, 42, 32, 19], [108, 38, 34, 21], [134, 48, 24, 15]]
      : [[96, 54, 52, 19], [66, 52, 32, 18], [126, 52, 34, 18], [94, 40, 28, 17]];

  // Soft misty base shadow underside
  for (const [px, py, rx, ry] of puffs) {
    const grad = ctx.createRadialGradient(px, py + 5, 3, px, py + 4, rx);
    grad.addColorStop(0, "rgba(216, 224, 236, 0.62)");
    grad.addColorStop(0.65, "rgba(210, 218, 232, 0.32)");
    grad.addColorStop(1, "rgba(210, 218, 232, 0)");
    ctx.save();
    ctx.translate(px, py + 4);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft Ghibli sunlit upper cloud billowing body
  for (const [px, py, rx, ry] of puffs) {
    const jx = (rng() - 0.5) * 4;
    const jy = (rng() - 0.5) * 3;
    const grad = ctx.createRadialGradient(px + jx - rx * 0.14, py + jy - ry * 0.28, 4, px + jx, py + jy, rx);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    grad.addColorStop(0.58, "rgba(248, 251, 255, 0.80)");
    grad.addColorStop(0.86, "rgba(235, 242, 250, 0.36)");
    grad.addColorStop(1, "rgba(235, 242, 250, 0)");
    ctx.save();
    ctx.translate(px + jx, py + jy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalizeTexture(TextureCtor, canvas);
}

function buildMeadowGrainTexture(TextureCtor: typeof Texture): Texture | null {
  const size = 128;
  const pair = makeCanvas(size, size);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  const rng = makePrng(4242);

  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.2 + rng() * 3.8;
    const light = rng() > 0.45;
    ctx.fillStyle = light ? "rgba(255, 252, 236, 0.10)" : "rgba(38, 46, 36, 0.08)";
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.6, r * 0.7, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(TextureCtor, canvas);
}

/** Generate cached offscreen painterly Canvas2D textures for clouds and ground grain. */
export function createGardenTextureAtlas(pixi: { Texture: typeof Texture }): GardenTextureAtlas | null {
  const c0 = buildWatercolorCloudTexture(pixi.Texture, 0);
  const c1 = buildWatercolorCloudTexture(pixi.Texture, 1);
  const c2 = buildWatercolorCloudTexture(pixi.Texture, 2);
  const grain = buildMeadowGrainTexture(pixi.Texture);

  if (!c0 || !c1 || !c2 || !grain) {
    for (const tex of [c0, c1, c2, grain]) tex?.destroy(true);
    return null;
  }

  return {
    clouds: [c0, c1, c2],
    grain,
    destroy() {
      c0.destroy(true);
      c1.destroy(true);
      c2.destroy(true);
      grain.destroy(true);
    },
  };
}
