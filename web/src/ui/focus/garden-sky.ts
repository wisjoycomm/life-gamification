import type { Container, Sprite } from "pixi.js";
import { clamp, DAWN_SKY, lerpColor, NIGHT_SKY_STOPS, paletteOf, sampleSky, snowed } from "./garden-palette";
import { computeMoonPhase, type CelestialState } from "./garden-pcg";
import { H, HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import { drawMoonPhase, drawSparkleStar } from "./garden-shapes";
import { cloudySky } from "./garden-weather";
import { isDry, isWindy } from "./weather";

/** The few large stars. The small ones are part of the sky shader. */
const BRIGHT_STARS = [[34, 24, 1.1], [164, 6, 0.8], [308, 28, 1.2], [92, -58, 1], [246, -96, 1.2], [20, -128, 0.9]] as const;
const HAZE = 0xaab2c8;
const DRY_SKY = [0xd3cdc4, 0xdcd4c8, 0xe2d9ca, 0xe3d7c1] as const;

export type Cloud = { view: Container; body: Sprite; lit: Sprite; x: number; y: number; speed: number; scale: number; depth: number; /** The colors in clear weather. */ shade: number; light: number };

/** Sky, sun or moon and clouds. Returns the light the land is drawn in. */
export function drawSky(garden: Garden, celestial: CelestialState) {
  const { app, skyMesh, skyBg, starsG, moonG, grainSprite } = garden;
  const { daylight, twilight, starAlpha, bodyAlpha, kind, x: cx, y: cy } = celestial;
  const p = garden.palette = paletteOf(garden.state.biome);
  const { wilt } = garden, toDry = (color: number, dead: number) => color + (dead - color) * wilt;

  // Night turns to day, and in between the low sun paints the sky.
  const glowing = twilight ** 0.8 * 0.92;
  const bandColors = p.sky.map((day, i) => {
    const color = lerpColor(lerpColor(NIGHT_SKY_STOPS[i], day, daylight), DAWN_SKY[i], glowing);
    return lerpColor(color, DRY_SKY[i], (0.2 + daylight * 0.55) * wilt);
  }) as [number, number, number, number];

  // The air of the desert is full of fine dust: its sky is paler, and warm over the ground.
  if (garden.state.biome === "desert") for (const [i, warm] of [0xa9c3cf, 0xc9cdbf, 0xe9d3a8, 0xf3cf98].entries()) bandColors[i] = lerpColor(bandColors[i], warm, [0.16, 0.3, 0.46, 0.55][i] * daylight * (1 - twilight * 0.7));
  app.renderer.background.color = bandColors[0];
  garden.currentCelestial = celestial;
  garden.currentSkyStops = bandColors;
  garden.currentHaloColor = kind === "sun" ? lerpColor(p.sunHalo, 0xffa35c, twilight * 0.8) : 0xb9cdf5;
  garden.currentHaloStrength = toDry((kind === "sun" ? 0.72 + twilight * 0.25 : 0.4) * bodyAlpha, 0.2);
  garden.currentHorizonColor = lerpColor(bandColors[3], p.farHill, 0.22 * daylight);
  garden.currentHorizonStrength = 0.2 + twilight * 0.12;
  garden.currentCirrusColor = lerpColor(lerpColor(0x5b6aa0, 0xffffff, daylight), 0xffb9a0, twilight * 0.75);
  garden.currentCirrus = toDry(0.16 + daylight * 0.42 + twilight * 0.2, 0.2);

  if (!skyMesh) {
    skyBg.clear();
    skyBg.rect(-420, -480, W + 840, 465).fill(bandColors[0]);
    const steps = 24, stepH = (H + 40) / steps;
    for (let i = 0; i < steps; i++) skyBg.rect(-420, -20 + i * stepH, W + 840, stepH + 1).fill(sampleSky(bandColors, i / (steps - 1)));
  }

  starsG.clear();
  if (starAlpha > 0.04) for (const [x, y, size] of BRIGHT_STARS) drawSparkleStar(starsG, x, y, size * 1.9, 0xfffcf2, 0.72 * starAlpha);

  moonG.clear();
  if (wilt < 1 && kind === "moon") drawMoonPhase(moonG, cx, cy, 13.5, computeMoonPhase(new Date(), garden.state.moonPhaseOverride), 0xf7f2df, 0xcbd5e1, bodyAlpha * (1 - wilt));
  else if (!skyMesh) moonG.circle(cx, cy, 13).fill({ color: p.sunCore, alpha: toDry(0.95, 0.3) });

  // A low sun is warm on the land, and the night is blue.
  const nightShade = (1 - daylight) * 0.6;
  const { cover } = garden;
  const tint = (plain: number, strength = 1) => {
    const color = snowed(plain, cover), warm = twilight > 0.01 ? lerpColor(color, 0xf0905e, twilight * 0.2 * strength) : color;
    return nightShade > 0.01 ? lerpColor(warm, 0x17234a, nightShade * strength) : warm;
  };

  const shaded = lerpColor(lerpColor(0x28345f, 0xa9c0d8, daylight), 0x9a7ba6, twilight * 0.8);
  const sunny = lerpColor(lerpColor(0x7f90c4, 0xfffdf6, daylight), 0xffc79a, twilight * 0.9);
  for (const cloud of garden.clouds) {
    const { view, body, lit, depth } = cloud;
    // The far ones are almost lost in the haze over the hills.
    const haze = [0.5, 0.2, 0][depth];
    body.tint = cloud.shade = lerpColor(shaded, bandColors[3], haze);
    lit.tint = cloud.light = lerpColor(sunny, bandColors[3], haze * 0.6);
    view.alpha = toDry(0.62 + daylight * 0.33, 0.45) * [0.85, 0.95, 1][depth];
  }

  drawBeams(garden, celestial);
  if (grainSprite) grainSprite.alpha = 0.11;
  return { bandColors, mistCol: HAZE, darkMist: 0, tint };
}

/** A star that falls to the lower right, from `x`, `y`. `flight` goes from 0 to 1. */
function fallingStar(g: Garden["meteorG"], x: number, y: number, flight: number, size: number, alpha: number) {
  const hx = x + flight * 80 * size, hy = y + flight * 34 * size;
  for (let i = 0; i < 8; i++) {
    g.moveTo(hx - i * 4.2 * size, hy - i * 1.8 * size).lineTo(hx - (i + 1) * 4.2 * size, hy - (i + 1) * 1.8 * size)
      .stroke({ color: 0xfffbea, width: (1.5 - i * 0.16) * size, alpha: Math.sin(flight * Math.PI) * (1 - i / 8) * alpha, cap: "butt" });
  }
}

/** Points the rays from the sun over the meadow. */
function drawBeams(garden: Garden, { kind, twilight }: CelestialState) {
  const color = lerpColor(garden.palette.sunbeam, 0xffb070, twilight * 0.7);
  garden.beams.forEach((beam, i) => {
    beam.visible = kind === "sun" && garden.wilt < 1;
    beam.tint = color;
    beam.scale.set([0.62, 0.44, 0.8, 0.5, 0.36][i], [1.25, 1.1, 1.2, 1.3, 1.05][i]);
  });
}

/** Everything in the sky that moves: clouds, birds, rays, the shadows of the clouds and now and then a falling star. */
export function moveSky(garden: Garden, dt: number) {
  const { skyMesh, birds, butterflyG, beams, cloudShadows, meteorG, starsG, moonG, skyLayer, elapsed, air, flash } = garden, open = 1 - air.gloom;
  const { x: sunX, y: sunY, kind, daylight, twilight, bodyAlpha, starAlpha } = garden.currentCelestial;
  const windActive = isWindy(garden.state.weather), motion = garden.reducedMotion.matches ? 0.35 : 1;
  const push = (1.15 + (windActive ? 1.1 : 0) + garden.gust * 0.8) * motion;

  garden.clouds.forEach((cloud, i) => {
    cloud.x += cloud.speed * push * dt;
    const edge = 130 + 80 * cloud.scale;
    if (cloud.x > W + edge) cloud.x = -edge;
    cloud.view.position.set(cloud.x, cloud.y + Math.sin(elapsed * 0.16 + i * 1.9) * 1.8 * motion);
    // It swells and thins out a little on its way.
    const breath = Math.sin(elapsed * 0.09 + i * 2.4) * 0.03 * motion;
    const swell = cloud.scale * (1 + air.gloom * 0.4);
    cloud.view.scale.set(swell * (1 + breath), swell * (1 - breath));
    // In flying sand they are gone.
    cloud.body.alpha = cloud.lit.alpha = 1 - 0.95 * air.sand;
    // Clouds that bring rain are gray, and lightning shines through them.
    const { daylight: day } = garden.currentCelestial;
    cloud.body.tint = lerpColor(lerpColor(cloud.shade, lerpColor(0x161d2e, 0x5f6d80, day), air.gloom * 0.85), 0xcdd6ff, flash * 0.7);
    cloud.lit.tint = lerpColor(lerpColor(cloud.light, lerpColor(0x2b3549, 0x9aa7b5, day), air.gloom * 0.85), 0xffffff, flash * 0.7);
  });

  skyMesh?.update({
    stops: cloudySky(garden), lightX: sunX, lightY: sunY,
    haloColor: garden.currentHaloColor, haloStrength: garden.currentHaloStrength * open ** 1.5,
    horizonColor: lerpColor(garden.currentHorizonColor, lerpColor(0x232c3f, 0xa9b3bb, daylight), air.gloom * 0.8), horizonStrength: garden.currentHorizonStrength,
    nightFactor: clamp(1 - daylight - twilight * 0.35, 0, 1) * (1 - air.gloom * 0.95), sun: kind === "sun" ? open ** 2 + (0.45 - open ** 2) * garden.wilt : 0,
    cirrusColor: garden.currentCirrusColor, cirrus: garden.currentCirrus * open, time: elapsed * motion,
  });

  starsG.alpha = moonG.alpha = open ** 1.5;

  // The rays start at the sun, which moves less than the land when the picture zooms.
  const fromX = skyLayer.x + (sunX - skyLayer.pivot.x) * skyLayer.scale.x, fromY = skyLayer.y + (sunY - skyLayer.pivot.y) * skyLayer.scale.y;
  const lean = Math.atan2(HERO_X - fromX, 150) * 0.5, strength = (garden.state.running ? 0.3 : 0.24) * (1 - garden.wilt) * bodyAlpha * (0.75 + twilight * 0.5) * open ** 2;
  beams.forEach((beam, i) => {
    beam.position.set(fromX, fromY);
    beam.rotation = -lean + (i - 2) * 0.24 + Math.sin(elapsed * 0.07 + i * 1.7) * 0.05 * motion;
    beam.alpha = strength * (0.55 + 0.45 * Math.sin(elapsed * (0.17 + i * 0.03) + i * 2.1));
  });

  // The shadow of a cloud wanders over the grass.
  cloudShadows.forEach((shadow, i) => {
    const way = W + 640;
    shadow.position.set(((elapsed * (7 + i * 2) * push + i * 340) % way) - 320, HERO_Y + 24 + i * 34);
    shadow.alpha = 0.26 * daylight * open * (1 - 0.6 * garden.wilt);
  });

  // Every twenty seconds or so a star falls, and on some nights many do.
  meteorG.clear();
  const clearNight = starAlpha * open;
  if (clearNight > 0.6 && garden.wilt < 1 && !garden.reducedMotion.matches) {
    const flight = ((elapsed + garden.cachedTree.seed % 13) % 19) / 0.9, turn = Math.floor(elapsed / 19);
    if (flight < 1) fallingStar(meteorG, 60 + ((turn * 97) % 200), -60 + ((turn * 53) % 90), flight, 1, starAlpha);
  }
  if (clearNight > 0.3) {
    const many = Math.round(11 * air.meteors * (garden.reducedMotion.matches ? 0.3 : 1));
    for (let i = 0; i < many; i++) {
      const wait = 2.3 + (i * 0.618 % 1) * 3.4, run = elapsed / wait + i * 0.381, turn = Math.floor(run), flight = (run - turn) * wait / (0.7 + (i % 3) * 0.25);
      if (flight < 1) fallingStar(meteorG, -60 + ((turn * 131 + i * 67) % 380), -190 + ((turn * 71 + i * 43) % 230), flight, 0.7 + ((turn * 7 + i) % 5) * 0.28, clearNight * air.meteors);
    }
  }

  // Birds glide far away.
  for (const bird of birds) {
    bird.x += bird.speed * (1.15 + (windActive ? 0.45 : 0)) * motion * dt;
    if (bird.x > W + 110) bird.x = -110;
    bird.g.position.set(bird.x, bird.y + Math.sin(elapsed * 1.1 + bird.phase) * 3);
    // A few strokes of the wings, then a while on still ones.
    const flap = clamp(Math.sin(elapsed * 0.7 + bird.phase) * 2, 0, 1);
    bird.g.scale.y = 0.75 + Math.sin(elapsed * 8 + bird.phase) * 0.75 * flap;
    bird.g.visible = daylight > 0.3 && isDry(air);
  }

  butterflyG.visible = garden.wilt < 1 && daylight > 0.3 && isDry(air);
  butterflyG.alpha = 1 - garden.wilt;
  if (butterflyG.visible) {
    butterflyG.position.set(HERO_X + Math.sin(elapsed * 0.72) * 62 + Math.cos(elapsed * 1.45) * 14, 164 + Math.sin(elapsed * 1.35) * 14 + Math.cos(elapsed * 2.1) * 5);
    butterflyG.scale.set(0.78 * (0.3 + Math.abs(Math.sin(elapsed * 12)) * 0.7), 0.78);
    butterflyG.rotation = Math.cos(elapsed * 0.72) * 0.25;
  }
}

export type SkyLight = ReturnType<typeof drawSky>;
