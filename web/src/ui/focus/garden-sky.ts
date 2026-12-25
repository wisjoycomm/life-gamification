import { lerpColor, NIGHT_SKY_STOPS, sampleSky } from "./garden-palette";
import { computeMoonPhase, type CelestialState } from "./garden-pcg";
import { H, W, type Garden } from "./garden-scene";
import { drawMoonPhase, drawSparkleStar } from "./garden-shapes";

const STARS = [
  [34, 24, 1.1], [72, 42, 0.9], [118, 19, 1.3], [164, 34, 0.8],
  [214, 22, 1.1], [252, 46, 0.9], [308, 28, 1.2], [326, 62, 0.85],
  [48, 68, 0.8], [136, 58, 0.9],
] as const;

/** Sky, sun or moon and clouds. Returns the light the land is drawn in. */
export function drawSky(garden: Garden, celestial: CelestialState) {
  const { app, skyMesh, skyBg, starsG, sunBeams, sunHaloG, grainSprite } = garden;
  const p = garden.palette;
  const withered = garden.state.withered;

  let bandColors: [number, number, number, number];
  if (withered && !p.night) {
    bandColors = [0xe8e2d8, 0xe4ddd1, 0xdfd7ca, 0xd9d0c1];
  } else if (!p.night) {
    bandColors = [
      lerpColor(NIGHT_SKY_STOPS[0], p.sky[0], celestial.daylight),
      lerpColor(NIGHT_SKY_STOPS[1], p.sky[1], celestial.daylight),
      lerpColor(NIGHT_SKY_STOPS[2], p.sky[2], celestial.daylight),
      lerpColor(NIGHT_SKY_STOPS[3], p.sky[3], celestial.daylight),
    ];
    if (celestial.twilight > 0.01) {
      const tMix = celestial.twilight * 0.55;
      bandColors[2] = lerpColor(bandColors[2], 0xf3b896, tMix * 0.7);
      bandColors[3] = lerpColor(bandColors[3], 0xe89d84, tMix);
    }
  } else {
    const dayStops = p.daySky ?? p.sky;
    bandColors = [
      lerpColor(p.sky[0], dayStops[0], celestial.daylight),
      lerpColor(p.sky[1], dayStops[1], celestial.daylight),
      lerpColor(p.sky[2], dayStops[2], celestial.daylight),
      lerpColor(p.sky[3], dayStops[3], celestial.daylight),
    ];
    if (celestial.twilight > 0.01) {
      const tMix = celestial.twilight;
      bandColors[2] = lerpColor(bandColors[2], 0xc98b88, tMix * 0.45);
      bandColors[3] = lerpColor(bandColors[3], 0xd49684, tMix * 0.65);
    }
  }

  const darkMist = p.night ? celestial.daylight : 0;
  const mistCol = p.daySky?.[3] ?? 0xaab2c8;

  app.renderer.background.color = bandColors[0];
  garden.currentCelestial = celestial;
  garden.currentSkyStops = bandColors;
  garden.currentHaloColor = celestial.kind === "sun"
    ? lerpColor(p.sunHalo, 0xf59e6c, celestial.twilight * 0.65)
    : (p.night ? p.sunHalo : 0xcbd5e1);
  garden.currentHaloStrength = withered ? 0.08 : (celestial.kind === "sun" ? 0.42 : 0.24) * celestial.bodyAlpha;
  garden.currentHorizonColor = p.night
    ? lerpColor(bandColors[3], mistCol, 0.32)
    : lerpColor(bandColors[3], p.farHill, 0.35);
  garden.currentHorizonStrength = 0.18 + darkMist * 0.18 + celestial.twilight * 0.12;

  if (skyMesh) {
    skyMesh.update({
      stops: garden.currentSkyStops,
      lightX: celestial.x,
      lightY: celestial.y,
      haloColor: garden.currentHaloColor,
      haloStrength: garden.currentHaloStrength,
      horizonColor: garden.currentHorizonColor,
      horizonStrength: garden.currentHorizonStrength,
      nightFactor: 1 - celestial.daylight,
      time: garden.elapsed,
    });
  } else {
    skyBg.clear();
    skyBg.rect(-140, -360, W + 280, 345).fill(bandColors[0]);
    const steps = 24;
    const topY = -20;
    const stepH = (H + 40) / steps;
    for (let i = 0; i < steps; i++) {
      skyBg.rect(-140, topY + i * stepH, W + 280, stepH + 1).fill(sampleSky(bandColors, i / (steps - 1)));
    }
    if (darkMist > 0.05) {
      skyBg
        .ellipse(W * 0.25, 42, 130, 20)
        .fill({ color: mistCol, alpha: 0.14 * darkMist })
        .ellipse(W * 0.72, 68, 145, 22)
        .fill({ color: mistCol, alpha: 0.13 * darkMist })
        .ellipse(W * 0.5, 118, 210, 26)
        .fill({ color: mistCol, alpha: 0.14 * darkMist });
    }
  }

  starsG.clear();
  const starA = celestial.starAlpha;
  if (starA > 0.04) {
    STARS.forEach(([sx, sy, sr], idx) => {
      if (idx % 3 === 0) {
        drawSparkleStar(starsG, sx, sy, sr * 1.9, 0xfffcf2, 0.72 * starA);
      } else {
        starsG.circle(sx, sy, sr).fill({ color: 0xfffcf2, alpha: 0.78 * starA });
      }
    });
  }

  const cx = celestial.x;
  const cy = celestial.y;
  sunBeams.clear();
  if (!withered && celestial.kind === "sun") {
    const beamAlpha = (garden.state.running ? 0.14 : 0.08) * (p.night ? 0.65 : 1) * celestial.bodyAlpha;
    const beamColor = lerpColor(p.sunbeam, 0xf7b277, celestial.twilight * 0.6);
    sunBeams
      .poly([cx - 18, cy + 8, cx + 14, cy + 8, cx + 88, 200, cx - 22, 200])
      .fill({ color: beamColor, alpha: beamAlpha })
      .poly([cx + 12, cy + 6, cx + 34, cy + 6, cx + 135, 195, cx + 80, 195])
      .fill({ color: beamColor, alpha: beamAlpha * 0.7 });
  }

  sunHaloG.clear();
  if (!withered) {
    if (celestial.kind === "sun") {
      const sunCore = lerpColor(p.sunCore, 0xffe4a8, celestial.twilight * 0.55);
      const sunHalo = lerpColor(p.sunHalo, 0xf59e6c, celestial.twilight * 0.65);
      const sunAlpha = (p.night ? 0.72 : 0.90) * celestial.bodyAlpha;
      for (let step = 0; step < 6; step++) {
        const tStep = step / 5;
        const rad = 58 - tStep * 34;
        const col = step < 3 ? sunHalo : sunCore;
        sunHaloG.circle(cx, cy, rad).fill({ color: col, alpha: (p.night ? 0.036 : 0.048) * celestial.bodyAlpha });
      }
      sunHaloG.circle(cx, cy, 19).fill({ color: sunCore, alpha: sunAlpha });
      if (darkMist > 0.15) {
        sunHaloG.ellipse(cx + 8, cy + 5, 26, 7.5).fill({ color: mistCol, alpha: 0.48 * darkMist * celestial.bodyAlpha });
      }
    } else {
      const moonColor = p.night ? p.sunCore : 0xf7f2df;
      const moonHalo = p.night ? p.sunHalo : 0xcbd5e1;
      const moon = computeMoonPhase(new Date(), garden.state.moonPhaseOverride);
      drawMoonPhase(sunHaloG, cx, cy, 13.5, moon, moonColor, moonHalo, celestial.bodyAlpha);
    }
  } else {
    sunHaloG.circle(cx, cy, 26).fill({ color: p.sunCore, alpha: 0.22 });
  }

  const nightShade = !p.night ? (1 - celestial.daylight) * 0.45 : 0;
  const dayLift = p.night ? celestial.daylight * 0.42 : 0;
  const liftTarget = p.daySky?.[2] ?? 0x8d97ab;
  const tint = (col: number, strength = 1) => {
    if (dayLift > 0.01) return lerpColor(col, liftTarget, dayLift * strength);
    if (nightShade > 0.01) return lerpColor(col, 0x1c2538, nightShade * strength);
    return col;
  };

  for (const c of garden.clouds) {
    const dayCloud = lerpColor(mistCol, 0xe8edf5, 0.35);
    const cloudCol = p.night
      ? lerpColor(p.cloud, lerpColor(dayCloud, 0xb8c7df, 0.56), 0.54 + celestial.daylight * 0.42)
      : tint(p.cloud, 0.85);
    const litCloudCol = celestial.twilight > 0.05
      ? lerpColor(cloudCol, 0xfde2c8, celestial.twilight * 0.38)
      : cloudCol;
    const alpha = p.night
      ? 0.62 + celestial.daylight * 0.24
      : (withered ? 0.52 : 0.88) * (1 - nightShade * 0.28);
    if (c.sprite) {
      c.sprite.tint = litCloudCol;
      c.sprite.alpha = alpha;
      c.sprite.scale.set(0.64 * c.scale, 0.56 * c.scale);
      c.sprite.position.set(c.x, c.y);
    } else {
      c.g.clear();
      c.g
        .ellipse(0, 0, 24 * c.scale, 8.5 * c.scale)
        .fill({ color: litCloudCol, alpha })
        .ellipse(-11 * c.scale, -3.5 * c.scale, 13 * c.scale, 7 * c.scale)
        .fill({ color: litCloudCol, alpha })
        .ellipse(9 * c.scale, -4 * c.scale, 15 * c.scale, 8 * c.scale)
        .fill({ color: litCloudCol, alpha });
      if (c.lobes > 3) {
        c.g.ellipse(18 * c.scale, -1 * c.scale, 10 * c.scale, 5.5 * c.scale).fill({ color: litCloudCol, alpha });
      }
      c.g.position.set(c.x, c.y);
    }
  }

  if (grainSprite) {
    grainSprite.alpha = p.night ? 0.06 + celestial.daylight * 0.05 : 0.11;
  }
  return { bandColors, mistCol, darkMist, tint };
}

export type SkyLight = ReturnType<typeof drawSky>;
