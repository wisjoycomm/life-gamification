/** Clouds, rain, mist and lightning over the garden, and how one weather turns into the next. */
import type { Texture } from "pixi.js";
import { clamp, lerpColor } from "./garden-palette";
import { mulberry32 } from "./garden-pcg";
import { H, HERO_X, HERO_Y, type Garden } from "./garden-scene";
import { AIR_PARTS, airOf } from "./weather";

export type Bolt = { far: number; age: number; branches: number[][] };

/** Streaks of rain that repeat without a seam. */
export function buildRainTexture(TextureCtor: typeof Texture): Texture | null {
  if (typeof document === "undefined") return null;
  const size = 512, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.width = canvas.height = size;
  const rng = mulberry32(77);
  for (let i = 0; i < 74; i++) {
    const x = 3 + rng() * (size - 6), y = rng() * size, long = 30 + rng() * 58, alpha = 0.35 + rng() * 0.65;
    // One that leaves at the bottom comes in again at the top.
    for (const top of [y, y - size]) {
      const fade = ctx.createLinearGradient(0, top, 0, top + long);
      fade.addColorStop(0, "rgba(255,255,255,0)");
      fade.addColorStop(0.85, `rgba(255,255,255,${alpha})`);
      fade.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = fade;
      ctx.fillRect(x, top, 1.3 + rng() * 0.9, long);
    }
  }
  const texture = TextureCtor.from(canvas);
  texture.source.scaleMode = "linear";
  return texture;
}

const DAY_CLOUD = [0x64748a, 0x7b8b9d, 0x97a4b0, 0xb0b9bf] as const, NIGHT_CLOUD = [0x0c1220, 0x131b2c, 0x1d2739, 0x283245] as const;
const DAY_DUST = [0xb98550, 0xcb975e, 0xdaab72, 0xe3b981] as const, NIGHT_DUST = [0x1d1512, 0x2a1e18, 0x382920, 0x443228] as const;

/** The colors of the sky under the clouds, and in the light of a flash. */
export function cloudySky(garden: Garden) {
  const { air: { gloom, sand, heat }, flash, currentCelestial: { daylight }, currentSkyStops: stops } = garden;
  if (gloom < 0.005 && flash <= 0 && sand < 0.005 && heat < 0.005) return stops;
  // Dust takes the color of the sand up into the sky, and heat bleaches it.
  return stops.map((pure, i) => lerpColor(lerpColor(pure, lerpColor(0x2b2230, 0xf7e6bd, daylight), heat * [0.3, 0.36, 0.44, 0.5][i] * (0.3 + 0.7 * daylight)), lerpColor(NIGHT_DUST[i], DAY_DUST[i], daylight), sand * [0.8, 0.86, 0.92, 0.96][i]))
    .map((clear, i) => lerpColor(lerpColor(clear, lerpColor(NIGHT_CLOUD[i], DAY_CLOUD[i], daylight), gloom * 0.9 * (1 - sand)), 0xdfe6ff, flash * 0.5)) as [number, number, number, number];
}

/** A crooked line down the sky with some arms. Points as x, y, x, y. */
function strike(): number[][] {
  const branches: number[][] = [];
  const grow = (x: number, y: number, to: number, lean: number, depth: number) => {
    const points = [x, y];
    while (y < to) {
      const step = 5 + Math.random() * 9;
      y += step;
      x += lean * step + (Math.random() - 0.5) * 15;
      points.push(x, y);
      if (depth < 2 && Math.random() < 0.16) grow(x, y, Math.min(to, y + 24 + Math.random() * 46), (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.7), depth + 1);
    }
    branches.unshift(points);
  };
  const side = Math.random() < 0.5 ? -1 : 1;
  grow(HERO_X + side * (40 + Math.random() * 130), -120, 122, (Math.random() - 0.5) * 0.5, 0);
  return branches;
}

export function moveWeather(garden: Garden, dt: number) {
  const { air, boltG, splashG, gloomSprite, flashSprite, rainSheets, hazeSprites, scene, elapsed, viewW, viewH } = garden;
  const wanted = airOf(garden.state.weather), still = garden.reducedMotion.matches, { daylight } = garden.currentCelestial;
  // Who opens the garden stands in the weather at once. Later it turns slowly: the clouds come before the rain.
  if (elapsed < 2) Object.assign(air, wanted);
  for (const key of AIR_PARTS) {
    const falls = key === "rain" || key === "snow" || key === "hail" || key === "petals";
    // A shower grows and eases off, each one in its own way.
    const wish = falls ? wanted[key] * (0.84 + 0.16 * Math.sin(elapsed * 0.07 + garden.shower) + 0.06 * Math.sin(elapsed * 0.19 + garden.shower * 3)) : wanted[key];
    const goal = falls && wish > air[key] && air.gloom < wanted.gloom * 0.6 ? air[key] : wish;
    air[key] += (goal - air[key]) * Math.min(1, dt * (falls ? 0.55 : 0.4));
    if (Math.abs(goal - air[key]) < 0.002) air[key] = goal;
  }

  gloomSprite.visible = air.gloom > 0.003;
  gloomSprite.width = flashSprite.width = viewW;
  gloomSprite.height = flashSprite.height = viewH;
  // Clouds full of snow are lighter than clouds full of rain.
  gloomSprite.tint = lerpColor(lerpColor(0x5b678c, 0x8796aa, daylight), 0xc3d0e2, Math.max(air.snow, garden.cover) * 0.75 * daylight);
  if (air.sand > 0) gloomSprite.tint = lerpColor(gloomSprite.tint as number, lerpColor(0x6b4a38, 0xd99c62, daylight), air.sand);
  gloomSprite.alpha = air.gloom * 0.62 * (1 - garden.flash * 0.7);

  // Three sheets of rain: the near one is larger and falls faster.
  const lean = garden.state.weather === "storm" ? 0.2 + garden.gust * 0.08 + Math.sin(elapsed * 0.4) * 0.05 : 0.07;
  garden.rainLean += (lean - garden.rainLean) * Math.min(1, dt * 1.5);
  const reach = Math.hypot(viewW, viewH) * 1.1;
  rainSheets.forEach((sheet, i) => {
    sheet.visible = air.rain > 0.01 || air.sand > 0.01;
    if (!sheet.visible) return;
    sheet.position.set(viewW / 2, viewH / 2);
    sheet.width = sheet.height = reach;
    if (air.sand > air.rain) {
      // The same streaks lie down and are sand that the wind drives over the land.
      sheet.rotation = -1.5 - i * 0.05 + Math.sin(elapsed * 0.3 + i) * 0.03;
      sheet.tilePosition.y += (300 + i * 260) * (0.5 + air.sand) * (still ? 0.25 : 1) * dt;
      sheet.tint = lerpColor(0x8a6a52, [0xf0cc94, 0xe2b376, 0xfbe3b6][i], daylight);
      sheet.alpha = (air.sand * air.sand * 0.5 + air.sand * 0.12) * (0.8 + 0.2 * Math.sin(elapsed * 0.7 + i * 2)) * [0.5, 0.6, 0.7][i];
      return;
    }
    sheet.rotation = garden.rainLean * (1 + i * 0.12);
    sheet.tilePosition.y += (430 + i * 230) * (0.8 + air.rain * 0.3) * (still ? 0.4 : 1) * dt;
    sheet.tint = lerpColor(0x9fb0d6, 0xf1f6fb, daylight);
    sheet.alpha = clamp(air.rain * 1.25 - i * 0.14, 0, 1) * [0.34, 0.42, 0.5][i];
  });

  // Banks of haze drift over the land.
  hazeSprites.forEach((bank, i) => {
    const thick = Math.max(air.haze, air.sand * 1.1, air.heat * 0.22);
    bank.visible = thick > 0.01;
    bank.position.set(HERO_X + Math.sin(elapsed * (0.035 + i * 0.009) * (1 + air.sand * 4) + i * 2.1) * (70 + i * 22) + (i % 2 ? 90 : -90), 88 + i * 21);
    bank.tint = lerpColor(lerpColor(0x8494b4, 0xf0f2f1, daylight), lerpColor(0x5d4636, 0xe0b27a, daylight), Math.max(air.sand, air.heat * 0.5) / Math.max(0.01, air.haze + air.sand + air.heat * 0.5));
    bank.alpha = thick * (0.5 + 0.12 * Math.sin(elapsed * 0.13 + i * 1.7)) * (0.55 + daylight * 0.45);
  });

  // Drops burst on the ground: a small ring and two beads.
  splashG.clear();
  if (air.rain > 0.05 && garden.cover < 0.6) {
    const left = -scene.x / scene.scale.x, wide = viewW / scene.scale.x, floor = Math.min(H + 120, (viewH - scene.y) / scene.scale.y), color = lerpColor(0x9fb0d6, 0xffffff, daylight);
    const count = Math.round(clamp(wide / 7, 26, 70) * air.rain);
    for (let i = 0; i < count; i++) {
      const life = elapsed * (still ? 1 : 2.4) + i * 0.618, turn = Math.floor(life), t = life - turn;
      const a = Math.sin(turn * 12.9898 + i * 78.233) * 43758.5453, b = a - Math.floor(a), c = (b * 97.13) % 1;
      const x = left + b * wide, near = c ** 0.8, y = HERO_Y - 7 + near * (floor - HERO_Y + 7), size = 0.8 + near * 1.3, fade = (1 - t) * 0.6;
      splashG.ellipse(x, y, size * (0.5 + t * 1.7), size * (0.2 + t * 0.6)).stroke({ color, width: 0.35, alpha: fade });
      for (const way of [-1, 1]) splashG.circle(x + way * size * t * 1.9, y - size * Math.sin(t * Math.PI) * 1.7, 0.26 + near * 0.16).fill({ color, alpha: fade });
    }
  }

  if (air.sand > 0.05) {
    // Grains run over the ground in thin lines.
    const left = -scene.x / scene.scale.x, wide = viewW / scene.scale.x, color = lerpColor(0x8b6f58, 0xfbe6bd, daylight);
    for (let i = 0; i < 70 * air.sand; i++) {
      const near = (i * 0.5698) % 1, t = (elapsed * (still ? 0.06 : 0.28 + near * 0.3) * (0.6 + air.sand * 0.6) + i * 0.7549) % 1, y = HERO_Y - 14 + near * 118 + Math.sin(t * 9 + i) * 1.5, long = (7 + near * 22) * (0.6 + air.sand * 0.6);
      splashG.moveTo(left + t * (wide + long) - long, y).quadraticCurveTo(left + t * (wide + long) - long / 2, y - 1 - near, left + t * (wide + long), y + Math.sin(i) * 0.8).stroke({ color, width: 0.35 + near * 0.5, alpha: 0.5 * Math.sin(t * Math.PI), cap: "round" });
    }
  }

  // Lightning. The sky lights up twice at most and never quite white: quick bright flashes can make people ill.
  boltG.clear();
  if (garden.state.weather === "storm" && air.gloom > 0.7) {
    garden.nextBolt -= dt;
    if (garden.nextBolt <= 0) {
      garden.nextBolt = 8 + Math.random() * 13;
      const far = Math.random();
      garden.bolt = { far, age: 0, branches: far < 0.62 && !still ? strike() : [] };
      if (far < 0.4) garden.gust = Math.max(garden.gust, 0.6);
      garden.callbacks.onLightning?.(far);
    }
  }
  const { bolt } = garden;
  garden.flash = 0;
  if (bolt) {
    bolt.age += dt;
    const t = bolt.age, strength = 1 - bolt.far * 0.55;
    garden.flash = strength * (still ? 0.35 * Math.sin(clamp(t / 1.2, 0, 1) * Math.PI) : Math.max(Math.exp(-t / 0.09), t > 0.34 ? 0.7 * Math.exp(-(t - 0.34) / 0.22) : 0));
    bolt.branches.forEach((points, i) => {
      const main = i === 0 ? 1 : 0.5, alpha = clamp(garden.flash * 1.6, 0, 1);
      for (const [width, color, part] of [[7, 0xa9b8ff, 0.12], [3.2, 0xc9d3ff, 0.28], [1.1, 0xffffff, 1]] as const) {
        boltG.moveTo(points[0], points[1]);
        for (let k = 2; k < points.length; k += 2) boltG.lineTo(points[k], points[k + 1]);
        boltG.stroke({ color, width: width * (0.45 + main * 0.55), alpha: alpha * part * (0.4 + main * 0.6), cap: "round", join: "round" });
      }
    });
    if (t > 1.6) garden.bolt = null;
  }
  flashSprite.visible = garden.flash > 0.004;
  flashSprite.alpha = garden.flash * 0.2;
}

/** Water that runs: down the brook of the hills and from the islands of the cliff. */
export function moveRunningWater(garden: Garden) {
  const { waterFxG, fallsG, brook, elapsed, currentCelestial: { daylight } } = garden, color = lerpColor(0xa9bbe6, 0xffffff, daylight), pace = garden.reducedMotion.matches ? 0.35 : 1;
  fallsG.clear();
  if (brook) {
    for (let i = 0; i < 26; i++) {
      const t = (elapsed * 0.085 * pace * (0.8 + (i % 5) * 0.1) + i * 0.381) % 1, { x, y, wide } = brook(t), side = (((i * 0.618) % 1) - 0.5) * 1.3;
      waterFxG.ellipse(x + side * wide, y, 0.35 + wide * 0.2, 0.18 + t * 0.2).fill({ color, alpha: Math.sin(t * Math.PI) * (0.35 + daylight * 0.35) });
    }
  }
  if (garden.state.biome !== "cliff") return;
  for (const { x, y } of garden.waterfalls) {
    const deep = 40;
    for (let i = 0; i < 28; i++) {
      const t = (elapsed * 0.62 * pace + i * 0.618) % 1, fall = t ** 1.5, dx = (((i * 0.381) % 1) - 0.5) * (4.6 + t * 3.6);
      fallsG.moveTo(x + dx, y + fall * deep).lineTo(x + dx * 1.04, y + Math.min(1, fall + 0.1 + t * 0.07) * deep).stroke({ color, width: 0.8, alpha: 0.75 * (1 - t) ** 0.6 * (0.5 + daylight * 0.5), cap: "round" });
    }
    // Spray where it comes apart in the air.
    for (let i = 0; i < 4; i++) {
      const t = (elapsed * 0.17 * pace + i / 4) % 1;
      fallsG.ellipse(x + Math.sin(i * 2.4 + elapsed * 0.3) * 4, y + deep - 6 + t * 7, 4 + t * 8, 1.6 + t * 2.6).fill({ color, alpha: 0.16 * Math.sin(t * Math.PI) });
    }
  }
}

/** Dust between the viewer and everything behind the tree, and the trembling air over hot ground that looks like water from far away. */
export function drawFarAir(garden: Garden) {
  const { waterFxG, air, elapsed, currentCelestial: { daylight }, currentSkyStops: stops } = garden, still = garden.reducedMotion.matches;
  if (air.sand > 0.05) {
    const dust = lerpColor(NIGHT_DUST[3], DAY_DUST[3], daylight), thick = air.sand ** 2;
    for (let i = 0; i < 9; i++) waterFxG.rect(HERO_X - 700, 40 + i * 12, 1400, 250 - i * 12).fill({ color: dust, alpha: 0.085 * thick + 0.02 * air.sand });
  }
  const shine = air.heat * daylight * (1 - air.gloom);
  if (shine > 0.02) for (let i = 0; i < 46; i++) {
    const wave = Math.sin(elapsed * (still ? 0.3 : 1.1 + (i % 5) * 0.23) + i * 2.1), far = (i * 0.5698) % 1, x = HERO_X + (((i * 0.7549) % 1) - 0.5) * 620;
    // Close to the middle line of each patch it is brightest.
    const patch = Math.max(0, Math.sin(x * 0.019 + 1)) ** 0.7;
    waterFxG.ellipse(x + wave * 2.5, 158 + far * 8 + wave * 0.3, (9 + 20 * ((i * 0.27) % 1)) * (0.5 + patch * 0.5), 0.3 + far * 0.5 + wave * 0.12).fill({ color: lerpColor(stops[1], 0xffffff, 0.4), alpha: shine * patch * (0.42 + 0.14 * wave) });
  }
}
