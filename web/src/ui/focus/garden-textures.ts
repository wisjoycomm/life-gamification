import type { Texture } from "pixi.js";

/** A cloud in two white pictures: all of it, and only what the sun reaches. Each gets a color of its own. */
export type CloudPicture = { body: Texture; lit: Texture };
export type GardenTextureAtlas = {
  clouds: readonly CloudPicture[];
  /** A round light that fades to its edge. */
  glow: Texture;
  /** A ray of light that starts narrow at the top and fades on all sides. */
  beam: Texture;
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

const smooth = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Soft noise from 0 to 1 in three sizes on top of each other. */
function makeNoise(rng: () => number) {
  const grid = Float32Array.from({ length: 4096 }, rng);
  const at = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (gx: number, gy: number) => grid[((gy & 63) << 6) | (gx & 63)];
    const top = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * sx, low = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * sx;
    return top + (low - top) * sy;
  };
  return (x: number, y: number) => at(x, y) * 0.56 + at(x * 2.1, y * 2.1) * 0.29 + at(x * 4.3, y * 4.3) * 0.15;
}

/** Takes the mean of the neighbours, twice. */
function soften(field: Float32Array, reach: number) {
  for (const step of [1, CLOUD_W, 1, CLOUD_W]) {
    const before = field.slice();
    for (let i = reach * step; i < field.length - reach * step; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += before[i + k * step];
      field[i] = sum / (reach * 2 + 1);
    }
  }
}

const CLOUD_W = 320, CLOUD_H = 160;

/** Heaps of balls on a flat foot, with noise at their edges. The light comes from above and a little from the left. */
function buildCloud(TextureCtor: typeof Texture, variant: number): CloudPicture | null {
  const pairs = [makeCanvas(CLOUD_W, CLOUD_H), makeCanvas(CLOUD_W, CLOUD_H)];
  if (!pairs[0] || !pairs[1]) return null;
  const rng = makePrng(900 + variant * 73), noise = makeNoise(rng);
  const flat = variant === 3, foot = CLOUD_H * 0.74;
  const count = flat ? 5 : 3;
  const towers = Array.from({ length: count }, (_, i) => ({ x: CLOUD_W * (0.24 + (0.52 * (i + 0.2 + rng() * 0.6)) / count), high: (flat ? 18 : 40) + rng() * (flat ? 12 : 46), wide: 34 + rng() * 26 }));
  const balls: [x: number, y: number, r: number][] = [];
  for (let i = 0; i < 46; i++) {
    const x = CLOUD_W * (0.13 + rng() * 0.74), side = 1 - Math.abs(x / CLOUD_W - 0.5) * 2;
    const high = 10 + side * 16 + towers.reduce((sum, tower) => sum + tower.high * Math.exp(-(((x - tower.x) / tower.wide) ** 2)), 0) * 0.8;
    const up = rng(), r = (13 + 17 * rng()) * (0.55 + side * 0.6) * (1 - up * 0.3);
    balls.push([x, foot - Math.max(0, high - r) * up - r * 0.35, r]);
  }
  const height = new Float32Array(CLOUD_W * CLOUD_H);
  for (let y = 0; y < CLOUD_H; y++) {
    for (let x = 0; x < CLOUD_W; x++) {
      const wx = x + (noise(x / 24, y / 24) - 0.5) * 26, wy = y + (noise(x / 24 + 31, y / 24 + 17) - 0.5) * 20;
      let top = 0;
      for (const [bx, by, r] of balls) {
        const left = r * r - (wx - bx) ** 2 - (wy - by) ** 2;
        if (left > 0) { const h = Math.sqrt(left) + r * 0.25; top = top > h ? top + h * h * 0.004 : h + top * top * 0.004; }
      }
      height[y * CLOUD_W + x] = top;
    }
  }
  soften(height, 2);
  const pictures = pairs.map((pair) => ({ canvas: pair![0], ctx: pair![1], data: pair![1].createImageData(CLOUD_W, CLOUD_H) }));
  for (let y = 1; y < CLOUD_H - 1; y++) {
    for (let x = 1; x < CLOUD_W - 1; x++) {
      const i = y * CLOUD_W + x, h = height[i];
      if (h <= 0) continue;
      const nx = (height[i - 1] - height[i + 1]) * 0.5, ny = (height[i - CLOUD_W] - height[i + CLOUD_W]) * 0.5;
      const facing = (-0.42 * nx - 0.8 * ny + 0.5) / Math.sqrt(nx * nx + ny * ny + 1);
      const ragged = (noise(x / 9 + 60, y / 9) - 0.5) * 16;
      const alpha = smooth(1, 17, h + ragged * 0.4) * smooth(foot + 16, foot - 12, y + ragged);
      const light = smooth(-0.1, 0.95, facing) * (0.35 + 0.65 * smooth(foot + 2, foot - 58, y)) + 0.12 * (noise(x / 26, y / 26) - 0.5);
      for (const [k, a] of [alpha, alpha * Math.max(0, Math.min(1, light))].entries()) {
        const { data } = pictures[k].data;
        data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
        data[i * 4 + 3] = Math.round(a * 255);
      }
    }
  }
  const [body, lit] = pictures.map(({ canvas, ctx, data }) => { ctx.putImageData(data, 0, 0); return finalizeTexture(TextureCtor, canvas); });
  return { body, lit };
}

function buildGlow(TextureCtor: typeof Texture): Texture | null {
  const pair = makeCanvas(128, 128);
  if (!pair) return null;
  const [canvas, ctx] = pair, light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) light.addColorStop(i / 10, `rgba(255, 255, 255, ${((1 - i / 10) ** 2.2).toFixed(3)})`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(TextureCtor, canvas);
}

function buildBeam(TextureCtor: typeof Texture): Texture | null {
  const w = 96, h = 256, pair = makeCanvas(w, h);
  if (!pair) return null;
  const [canvas, ctx] = pair, data = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const t = y / h, half = w * (0.12 + 0.36 * t), strength = smooth(0.04, 0.42, t) * (1 - t) ** 1.1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = 255;
      data.data[i + 3] = Math.round(255 * strength * smooth(1, 0, Math.abs(x - w / 2) / half));
    }
  }
  ctx.putImageData(data, 0, 0);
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

/** Paints the soft pictures of the garden once: clouds, lights and the grain of the ground. */
export function createGardenTextureAtlas(pixi: { Texture: typeof Texture }): GardenTextureAtlas | null {
  const clouds = [0, 1, 2, 3].flatMap((variant) => buildCloud(pixi.Texture, variant) ?? []);
  const glow = buildGlow(pixi.Texture), beam = buildBeam(pixi.Texture), grain = buildMeadowGrainTexture(pixi.Texture);
  const destroy = () => { for (const texture of [...clouds.flatMap(({ body, lit }) => [body, lit]), glow, beam, grain]) texture?.destroy(true); };
  if (clouds.length < 4 || !glow || !beam || !grain) {
    destroy();
    return null;
  }
  return { clouds, glow, beam, grain, destroy };
}
