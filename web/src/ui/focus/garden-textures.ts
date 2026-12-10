import type { Texture } from "pixi.js";
import type { TreeSpecies } from "./garden-pcg";

export type GardenTextureAtlas = {
  foliage: Record<TreeSpecies, Texture>;
  blossomSpray: Texture;
  clouds: readonly [Texture, Texture, Texture];
  grain: Texture;
  bark: Texture;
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

function finalizeTexture(TextureCtor: typeof Texture, canvas: HTMLCanvasElement, repeat = false): Texture {
  const tex = TextureCtor.from(canvas);
  tex.source.scaleMode = "linear";
  tex.source.autoGenerateMipmaps = true;
  if (repeat) tex.source.style.addressMode = "repeat";
  return tex;
}

function paintLeafDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  shade: number,
  alpha: number,
) {
  const lum = Math.max(92, Math.min(255, Math.round(shade)));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = `rgb(${lum}, ${lum}, ${lum})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function buildFoliageTexture(TextureCtor: typeof Texture, species: TreeSpecies): Texture | null {
  const pxSize = 256;
  const size = 96;
  const pair = makeCanvas(pxSize, pxSize);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  ctx.scale(pxSize / size, pxSize / size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rng = makePrng(
    species === "oak" ? 101 : species === "blossom" ? 202 : species === "fruit" ? 303 : species === "willow" ? 404 : 505,
  );

  // Soft painterly under-wash so foliage silhouette holds volume without hard geometric rims
  const baseGrad = ctx.createRadialGradient(cx - 4, cy - 5, 4, cx, cy, 42);
  baseGrad.addColorStop(0, "rgba(225, 225, 225, 0.58)");
  baseGrad.addColorStop(0.65, "rgba(182, 182, 182, 0.34)");
  baseGrad.addColorStop(1, "rgba(145, 145, 145, 0)");
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fill();

  if (species === "willow") {
    // Graceful cascading lance-leaf droplets
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const dist = 4 + Math.pow(rng(), 0.72) * 28;
      const lx = cx + Math.cos(ang) * dist * 0.85;
      const ly = cy + Math.sin(ang) * dist * 1.15;
      const shade = 148 + ((cy + 26 - ly) / 56) * 102 + (rng() - 0.5) * 18;
      paintLeafDab(ctx, lx, ly, 4.2 + rng() * 2.5, 9.2 + rng() * 4.5, (rng() - 0.5) * 0.32, shade, 0.62 + rng() * 0.28);
    }
  } else if (species === "pine") {
    // Crisp layered evergreen needle-fan tufts radiating outward
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      const dist = 5 + rng() * 27;
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const shade = 145 + ((cy + 28 - ly) / 56) * 105 + (rng() - 0.5) * 16;
      paintLeafDab(ctx, lx, ly, 9.5 + rng() * 4, 2.4 + rng() * 1.2, ang, shade, 0.66 + rng() * 0.28);
    }
  } else if (species === "blossom") {
    // Airy sakura cloud-petal clusters leaving luminous breathing pockets
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const dist = 3 + Math.pow(rng(), 0.78) * 28;
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const shade = 170 + ((cy + 28 - ly) / 56) * 82 + (rng() - 0.5) * 18;
      paintLeafDab(ctx, lx, ly, 7.0 + rng() * 4.2, 5.2 + rng() * 3.0, ang + 0.5, shade, 0.58 + rng() * 0.30);
    }
  } else {
    // Broadleaf oak & orchard fruit clusters with crisp layered dabs
    const count = species === "oak" ? 28 : 26;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const dist = 3 + Math.pow(rng(), 0.72) * 29;
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const shade = 138 + ((cy + 28 - ly) / 56) * 112 + (rng() - 0.5) * 22;
      const rx = (species === "oak" ? 9.5 : 8.5) + rng() * 4.2;
      const ry = (species === "oak" ? 6.6 : 5.4) + rng() * 3.0;
      paintLeafDab(ctx, lx, ly, rx, ry, ang + (rng() - 0.5) * 0.7, shade, 0.64 + rng() * 0.30);
    }
  }

  return finalizeTexture(TextureCtor, canvas);
}

function buildBlossomSprayTexture(TextureCtor: typeof Texture): Texture | null {
  const pxSize = 128;
  const size = 64;
  const pair = makeCanvas(pxSize, pxSize);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  ctx.scale(pxSize / size, pxSize / size);
  const rng = makePrng(777);

  for (let cluster = 0; cluster < 4; cluster++) {
    const bx = 20 + (cluster % 2) * 22 + (rng() - 0.5) * 8;
    const by = 20 + Math.floor(cluster / 2) * 20 + (rng() - 0.5) * 8;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + cluster * 0.4;
      paintLeafDab(ctx, bx + Math.cos(a) * 5.2, by + Math.sin(a) * 5.2, 4.4, 3.2, a, 244 - cluster * 8, 0.86);
    }
    paintLeafDab(ctx, bx, by, 2.3, 2.3, 0, 255, 0.96);
  }
  return finalizeTexture(TextureCtor, canvas);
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

function buildBarkGrainTexture(TextureCtor: typeof Texture): Texture | null {
  const pxSize = 256;
  const size = 128;
  const pair = makeCanvas(pxSize, pxSize);
  if (!pair) return null;
  const [canvas, ctx] = pair;
  ctx.scale(pxSize / size, pxSize / size);
  const rng = makePrng(6161);

  // Neutral luminance wood base so tint matches every species bark color cleanly
  ctx.fillStyle = "rgb(230, 230, 230)";
  ctx.fillRect(0, 0, size, size);

  // Soft watercolor mottling blotches wrapped across tile borders
  for (let i = 0; i < 16; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const r = 14 + rng() * 20;
    const lum = 212 + Math.round(rng() * 32);
    for (const ox of [-size, 0, size]) {
      if (ox !== 0 && cx + ox < -r && cx + ox > size + r) continue;
      for (const oy of [-size, 0, size]) {
        if (oy !== 0 && cy + oy < -r && cy + oy > size + r) continue;
        const gx = cx + ox;
        const gy = cy + oy;
        const grad = ctx.createRadialGradient(gx, gy, r * 0.1, gx, gy, r);
        grad.addColorStop(0, `rgba(${lum}, ${lum}, ${lum}, 0.20)`);
        grad.addColorStop(1, `rgba(${lum}, ${lum}, ${lum}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Staggered organic bark grooves (broken curving segments instead of sharp full-height stripes)
  for (let i = 0; i < 18; i++) {
    const x0 = rng() * size;
    const y0 = rng() * size;
    const segLen = 28 + rng() * 34;
    const drift1 = (rng() - 0.5) * 6;
    const drift2 = (rng() - 0.5) * 6;
    const width = 1.4 + rng() * 1.0;
    const furrowLum = 182 + Math.round(rng() * 22);
    const furrowAlpha = 0.24 + rng() * 0.08;
    const rimLum = 242 + Math.round(rng() * 6);
    const rimAlpha = 0.10 + rng() * 0.04;

    for (const offsetY of [0, -size, size]) {
      const sy = y0 + offsetY;
      ctx.strokeStyle = `rgba(${furrowLum}, ${furrowLum}, ${furrowLum}, ${furrowAlpha.toFixed(2)})`;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, sy);
      ctx.bezierCurveTo(
        x0 + drift1,
        sy + segLen * 0.34,
        x0 + drift2,
        sy + segLen * 0.68,
        x0 + (drift1 + drift2) * 0.35,
        sy + segLen,
      );
      ctx.stroke();

      ctx.strokeStyle = `rgba(${rimLum}, ${rimLum}, ${rimLum}, ${rimAlpha.toFixed(2)})`;
      ctx.lineWidth = Math.max(0.8, width * 0.55);
      ctx.beginPath();
      ctx.moveTo(x0 + 1.5, sy);
      ctx.bezierCurveTo(
        x0 + 1.5 + drift1,
        sy + segLen * 0.34,
        x0 + 1.5 + drift2,
        sy + segLen * 0.68,
        x0 + 1.5 + (drift1 + drift2) * 0.35,
        sy + segLen,
      );
      ctx.stroke();
    }
  }

  // Subtle horizontal bark lenticel flecks & 2 soft knot whorls
  for (let i = 0; i < 18; i++) {
    const fx = rng() * size;
    const fy = rng() * size;
    const fw = 2.5 + rng() * 5.0;
    ctx.fillStyle = rng() > 0.5 ? "rgba(175, 175, 175, 0.14)" : "rgba(246, 246, 246, 0.14)";
    ctx.fillRect(fx, fy, fw, 0.9);
  }
  for (let k = 0; k < 2; k++) {
    const kx = 22 + rng() * (size - 44);
    const ky = 22 + rng() * (size - 44);
    ctx.strokeStyle = "rgba(170, 170, 170, 0.18)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 3.0, 5.8, (rng() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  return finalizeTexture(TextureCtor, canvas, true);
}

/** Generate cached offscreen painterly Canvas2D textures for foliage, blossoms, clouds, ground grain, and bark. */
export function createGardenTextureAtlas(pixi: { Texture: typeof Texture }): GardenTextureAtlas | null {
  const oak = buildFoliageTexture(pixi.Texture, "oak");
  const blossom = buildFoliageTexture(pixi.Texture, "blossom");
  const fruit = buildFoliageTexture(pixi.Texture, "fruit");
  const willow = buildFoliageTexture(pixi.Texture, "willow");
  const pine = buildFoliageTexture(pixi.Texture, "pine");
  const blossomSpray = buildBlossomSprayTexture(pixi.Texture);
  const c0 = buildWatercolorCloudTexture(pixi.Texture, 0);
  const c1 = buildWatercolorCloudTexture(pixi.Texture, 1);
  const c2 = buildWatercolorCloudTexture(pixi.Texture, 2);
  const grain = buildMeadowGrainTexture(pixi.Texture);
  const bark = buildBarkGrainTexture(pixi.Texture);

  if (!oak || !blossom || !fruit || !willow || !pine || !blossomSpray || !c0 || !c1 || !c2 || !grain || !bark) {
    for (const tex of [oak, blossom, fruit, willow, pine, blossomSpray, c0, c1, c2, grain, bark]) {
      tex?.destroy(true);
    }
    return null;
  }

  return {
    foliage: { oak, blossom, fruit, willow, pine },
    blossomSpray,
    clouds: [c0, c1, c2],
    grain,
    bark,
    destroy() {
      oak.destroy(true);
      blossom.destroy(true);
      fruit.destroy(true);
      willow.destroy(true);
      pine.destroy(true);
      blossomSpray.destroy(true);
      c0.destroy(true);
      c1.destroy(true);
      c2.destroy(true);
      grain.destroy(true);
      bark.destroy(true);
    },
  };
}
