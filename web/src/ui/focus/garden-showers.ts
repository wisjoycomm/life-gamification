/** What falls from the sky or shines in it besides rain: snow, hail, petals, the rainbow and the northern lights. */
import type { Graphics, Sprite, Texture } from "pixi.js";
import { clamp, lerpColor } from "./garden-palette";
import { mulberry32 } from "./garden-pcg";
import { H, HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import { drawFallingLeafShape } from "./garden-shapes";
import { coverOf } from "./weather";

function paper(width: number, height: number) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.width = width;
  canvas.height = height;
  return ctx && { canvas, ctx };
}

/** Soft flakes, or hard grains with a short tail. The picture repeats without a seam. */
function grains(TextureCtor: typeof Texture, kind: "snow" | "hail"): Texture | null {
  const size = 512, sheet = paper(size, size), rng = mulberry32(kind === "snow" ? 91 : 17);
  if (!sheet) return null;
  const { canvas, ctx } = sheet;
  for (let i = 0; i < (kind === "snow" ? 120 : 60); i++) {
    const x = rng() * size, y = rng() * size, r = kind === "snow" ? 1.6 + rng() ** 2 * 5 : 2.2 + rng() * 2, alpha = 0.5 + rng() * 0.5;
    // What leaves at one edge comes in again at the other.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const cx = x + dx, cy = y + dy;
      if (cx < -40 || cy < -40 || cx > size + 40 || cy > size + 40) continue;
      if (kind === "hail") {
        const tail = ctx.createLinearGradient(0, cy - 30, 0, cy);
        tail.addColorStop(0, "rgba(255,255,255,0)");
        tail.addColorStop(1, `rgba(255,255,255,${alpha * 0.28})`);
        ctx.fillStyle = tail;
        ctx.fillRect(cx - r * 0.6, cy - 30, r * 1.2, 30);
      }
      const soft = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      soft.addColorStop(0, `rgba(255,255,255,${alpha})`);
      soft.addColorStop(kind === "hail" ? 0.8 : 0.45, `rgba(255,255,255,${alpha * 0.85})`);
      soft.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = soft;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return ready(TextureCtor, canvas);
}

/** One ray of the northern lights: sharp at its foot, and lost in the sky above. */
function ray(TextureCtor: typeof Texture): Texture | null {
  const sheet = paper(32, 256);
  if (!sheet) return null;
  const { canvas, ctx } = sheet;
  for (let x = 0; x < 32; x++) {
    const side = Math.sin(((x + 0.5) / 32) * Math.PI) ** 2, fade = ctx.createLinearGradient(0, 0, 0, 256);
    for (const [at, alpha] of [[0, 0], [0.3, 0.1], [0.62, 0.42], [0.86, 1], [0.93, 0.72], [1, 0]] as const) fade.addColorStop(at, `rgba(255,255,255,${alpha * side})`);
    ctx.fillStyle = fade;
    ctx.fillRect(x, 0, 1, 256);
  }
  return ready(TextureCtor, canvas);
}

function ready(TextureCtor: typeof Texture, canvas: HTMLCanvasElement) {
  const texture = TextureCtor.from(canvas);
  texture.source.scaleMode = "linear";
  return texture;
}

const CURTAINS = 3, RAYS = 64;

export function buildShowers({ Container, Graphics, Sprite, Texture, TilingSprite }: Pick<typeof import("pixi.js"), "Container" | "Graphics" | "Sprite" | "Texture" | "TilingSprite">) {
  const textures = [grains(Texture, "snow"), grains(Texture, "hail"), ray(Texture)] as const, [flakes, stones, light] = textures;
  const sheets = (texture: Texture | null, scales: readonly number[]) => scales.flatMap((scale, i) => {
    if (!texture) return [];
    const sheet = new TilingSprite({ texture, width: 1, height: 1 });
    sheet.tileScale.set(scale);
    sheet.tilePosition.set(i * 173, i * 91);
    sheet.visible = false;
    return [sheet];
  });
  const auroraLayer = new Container(), rays = Array.from({ length: light ? CURTAINS * RAYS : 0 }, () => {
    const sprite: Sprite = new Sprite(light!);
    sprite.anchor.set(0.5, 1);
    auroraLayer.addChild(sprite);
    return sprite;
  });
  const bowG = new Graphics(), petalsG = new Graphics();
  drawBow(bowG);
  bowG.visible = auroraLayer.visible = false;
  return {
    snowSheets: sheets(flakes, [0.24, 0.38, 0.58, 1.05]), hailSheets: sheets(stones, [0.32, 0.5]), auroraLayer, rays, bowG, petalsG,
    destroyShowers: () => { for (const texture of textures) texture?.destroy(true); },
  };
}

const BOW = [0xff5a5a, 0xff9a4a, 0xffe066, 0x6fdc7a, 0x56c4f0, 0x5b7cf0, 0xa86cf0] as const;

/** A rainbow around (0, 0), and the pale second one outside it, where the colors stand the other way round. */
function drawBow(g: Graphics) {
  const lines = 40;
  for (const [radius, wide, strength, way] of [[150, 17, 1, 1], [186, 20, 0.26, -1]] as const) {
    for (let i = 0; i < lines; i++) {
      const t = i / (lines - 1), at = (way > 0 ? t : 1 - t) * (BOW.length - 1), k = Math.min(BOW.length - 2, Math.floor(at));
      const r = radius - t * wide;
      g.moveTo(-r, 0).arc(0, 0, r, Math.PI, Math.PI * 2).stroke({ color: lerpColor(BOW[k], BOW[k + 1], at - k), width: wide / lines + 0.7, alpha: 0.44 * strength * Math.sin(t * Math.PI) ** 0.7 });
    }
  }
}

const PINK = [[0xffb7d0, 0xf07aa4], [0xffd9e6, 0xf598ba], [0xf894b8, 0xdd5f8e]] as const;

export function moveShowers(garden: Garden, dt: number) {
  const { air, elapsed, viewW, viewH, snowSheets, hailSheets, splashG, petalsG, bowG, auroraLayer, rays, scene } = garden;
  const { daylight, starAlpha, x: sunX } = garden.currentCelestial, still = garden.reducedMotion.matches, pace = still ? 0.4 : 1;

  // Snow lies on the land little by little, and melts a little slower than it came.
  const goal = coverOf(garden.state.weather), coming = air.snow > 0.1 || air.hail > 0.1;
  if (elapsed < 2) garden.cover = goal;
  else if (garden.cover < goal) garden.cover = coming ? Math.min(goal, garden.cover + dt * (garden.state.weather === "blizzard" ? 0.045 : 0.025)) : garden.cover;
  else garden.cover = Math.max(goal, garden.cover - dt * 0.022);

  // A storm drives the flakes before it. In calm air each sheet sways on its own.
  garden.snowDrive += ((garden.state.weather === "blizzard" ? 1 : 0) - garden.snowDrive) * Math.min(1, dt * 0.5);
  const drive = garden.snowDrive, blow = drive * (1 + 0.35 * Math.sin(elapsed * 0.5) + garden.gust * 0.5) + garden.gust * 0.25;
  const white = lerpColor(0xaebbd8, 0xffffff, daylight);
  snowSheets.forEach((sheet, i) => {
    sheet.visible = air.snow > 0.01;
    if (!sheet.visible) return;
    sheet.width = viewW;
    sheet.height = viewH;
    sheet.tilePosition.y += (20 + i * 17) * (1 + drive * 3.2) * pace * dt;
    sheet.tilePosition.x += (Math.sin(elapsed * (0.5 - i * 0.07) + i * 1.9) * (7 + i * 5) + blow * (210 + i * 130)) * pace * dt;
    sheet.tint = white;
    sheet.alpha = clamp(air.snow * 1.5 - i * 0.16, 0, 1) * [0.75, 0.9, 0.95, 0.6][i];
  });
  hailSheets.forEach((sheet, i) => {
    sheet.visible = air.hail > 0.01;
    if (!sheet.visible) return;
    sheet.width = viewW;
    sheet.height = viewH;
    sheet.tilePosition.y += (620 + i * 260) * pace * dt;
    sheet.tilePosition.x += (40 + i * 20) * pace * dt;
    sheet.tint = white;
    sheet.alpha = air.hail * [0.6, 0.85][i];
  });

  const left = -scene.x / scene.scale.x, wide = viewW / scene.scale.x, top = -scene.y / scene.scale.y, floor = Math.min(H + 120, (viewH - scene.y) / scene.scale.y);
  // Hail jumps up again from the ground.
  const hops = Math.round(clamp(wide / 8, 24, 60) * air.hail);
  for (let i = 0; i < hops; i++) {
    const life = elapsed * (still ? 0.8 : 1.9) + i * 0.618, turn = Math.floor(life), t = life - turn, roll = Math.sin(turn * 12.9898 + i * 41.7) * 43758.5453, b = roll - Math.floor(roll), c = (b * 91.7) % 1;
    const near = c ** 0.8, high = (5 + near * 9) * (t < 0.6 ? 4 * (t / 0.6) * (1 - t / 0.6) : 1.2 * ((t - 0.6) / 0.4) * (1 - (t - 0.6) / 0.4)), x = left + b * wide + (c - 0.5) * 16 * t, y = HERO_Y - 5 + near * (floor - HERO_Y + 5);
    splashG.circle(x, y - high, 0.55 + near * 0.75).fill({ color: white, alpha: Math.min(1, (1 - t) * 3) * 0.95 });
  }

  // Petals from trees somewhere behind the hills.
  petalsG.clear();
  const count = Math.round(clamp(wide / 5, 54, 110) * air.petals);
  for (let i = 0; i < count; i++) {
    const a = (i * 0.618) % 1, b = (i * 0.381 + 0.13) % 1, near = 0.55 + b * 0.75, life = elapsed * pace * (0.055 + b * 0.05) + a * 7, turn = Math.floor(life), t = life - turn, from = (a * 31 + turn * 0.377) % 1;
    const x = left - wide * 0.25 + from * wide * 1.3 + t * wide * 0.28 + Math.sin(elapsed * (0.7 + a) + i) * 9 + garden.gust * 14 * b, y = top - 10 + t * (floor - top + 20);
    const [inner, outer] = PINK[i % 3], night = (1 - daylight) * 0.4;
    drawFallingLeafShape(petalsG, "petal", x, y, 9 * near, elapsed * (0.6 + a) * (i % 2 ? 1 : -1) + i, lerpColor(inner, 0x3a3f6a, night), lerpColor(outer, 0x3a3f6a, night), Math.min(1, t * 9, (1 - t) * 9) * 0.95);
  }

  // The bow stands where the sun is not.
  bowG.visible = air.bow > 0.01;
  bowG.alpha = air.bow * (0.35 + 0.65 * daylight) * (0.85 + 0.15 * Math.sin(elapsed * 0.3));
  bowG.position.set(HERO_X + (sunX < HERO_X ? 46 : -46), 168);

  // Curtains of light wave over the stars, green at the foot and violet above.
  const shine = air.aurora * starAlpha;
  auroraLayer.visible = shine > 0.01;
  if (auroraLayer.visible) rays.forEach((sprite, i) => {
    const row = Math.floor(i / RAYS), u = (i % RAYS) / (RAYS - 1), time = elapsed * 0.16 * pace + row * 2.7;
    const fold = Math.sin(u * 7 + time * 1.3) * 15 + Math.sin(u * 15 - time * 2.1 + row) * 6, glow = 0.58 + 0.42 * Math.sin(u * 6 - time * 2.4 + row * 1.9), flicker = 0.75 + 0.25 * Math.sin(u * 41 + elapsed * 0.9 + row * 4);
    sprite.position.set(-170 + u * (W + 340) + fold * 1.4, [88, 34, -24][row] + Math.sin(u * 4.6 + time) * 20 + fold * 0.5);
    sprite.width = 26;
    sprite.height = 130 + 90 * glow * flicker + row * 18;
    sprite.tint = lerpColor(lerpColor(0x2bff7a, 0x2fe0b0, clamp(0.5 + 0.5 * Math.sin(u * 5 + time * 0.8 + row * 2), 0, 1)), 0xc054ff, row * 0.36);
    sprite.alpha = shine * glow * flicker * [0.8, 0.55, 0.45][row];
  });
}
