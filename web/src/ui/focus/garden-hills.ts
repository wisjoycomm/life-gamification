import { clamp, lerpColor, sampleSky } from "./garden-palette";
import { BEACH_HEADLANDS, CLIFF_ISLETS, getHillCurves, mulberry32, sampleFarHillY, sampleMidHillY, type CelestialState, type GardenBiome } from "./garden-pcg";
import { HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import type { SkyLight } from "./garden-sky";
import type { Graphics } from "pixi.js";

/** Pines and round trees from `from` to `to`, standing on the line `yAt`. */
function treeline(g: Graphics, rng: () => number, { from, to, step, size, yAt, colors, alpha }: {
  from: number; to: number; step: number; size: number; yAt: (x: number) => number; colors: readonly [number, number]; alpha: number;
}) {
  for (let x = from; x <= to; x += step * (0.6 + rng() * 0.8)) {
    const h = size * (0.6 + rng() * 0.8), y = yAt(x) + 2, color = colors[rng() < 0.5 ? 0 : 1];
    if (rng() < 0.62) {
      for (let tier = 0; tier < 3; tier++) {
        const base = y - tier * h * 0.26, half = h * (0.34 - tier * 0.075);
        g.poly([x - half, base, x, base - h * 0.52, x + half, base]).fill({ color, alpha });
      }
    } else {
      g.circle(x, y - h * 0.44, h * 0.34).circle(x - h * 0.2, y - h * 0.26, h * 0.24).circle(x + h * 0.22, y - h * 0.28, h * 0.25).fill({ color, alpha });
    }
  }
}

/** A mountain range with soft rolling tops, so that it looks painted. */
function range(g: Graphics, yAt: (x: number) => number, color: number, alpha: number) {
  g.moveTo(-160, 240);
  for (let x = -160; x <= W + 160; x += 8) g.lineTo(x, yAt(x));
  g.lineTo(W + 160, 240).closePath().fill({ color, alpha });
}

/** Where the small cairns of the SOUL goals stand on the near range, the first ones beside the crown. */
const MILESTONE_X = [56, 296, 26, 326, 92, 262, 122] as const;

/** A goal of SOUL far away: a cairn with a pennant. A reached one glows. */
function drawMilestones(garden: Garden, yAt: (x: number) => number, light: SkyLight) {
  const { farHillsG } = garden;
  const { reached = 0, open = 0 } = garden.state.milestones ?? {};
  const stone = light.tint(0x6d7f78, 0.7);
  MILESTONE_X.slice(0, reached + open).forEach((x, i) => {
    const y = yAt(x) + 1, done = i < reached;
    if (done) farHillsG.circle(x, y - 10, 8).fill({ color: 0xfde68a, alpha: 0.28 }).circle(x, y - 10, 4).fill({ color: 0xfde68a, alpha: 0.45 });
    farHillsG
      .ellipse(x, y, 4.2, 2).ellipse(x, y - 2.4, 3, 1.6).fill(stone)
      .rect(x - 0.5, y - 14, 1, 12).fill(stone)
      .poly([x + 0.5, y - 14, x + 8, y - 11.6, x + 0.5, y - 9.4]).fill(done ? 0xd9822b : light.tint(0xf4ecd8, 0.5));
  });
}

function drawLake(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const curves = getHillCurves(garden.cachedMeadow.farY, garden.cachedMeadow.midY);
  const { tint, bandColors } = light;

  const ground = tint(p.meadow, 0.85);
  farHillsG
    .moveTo(-40, 240)
    .lineTo(-40, fy + 4)
    .lineTo(44, fy - 24)
    .lineTo(108, fy - 8)
    .lineTo(170, fy)
    .lineTo(234, fy - 26)
    .lineTo(306, fy - 9)
    .lineTo(W + 40, fy - 6)
    .lineTo(W + 40, 240)
    .closePath()
    .fill(tint(p.farHill))
    .moveTo(-40, fy + 4)
    .lineTo(44, fy - 24)
    .lineTo(108, fy - 8)
    .lineTo(170, fy)
    .lineTo(234, fy - 26)
    .lineTo(306, fy - 9)
    .lineTo(W + 40, fy - 6)
    .stroke({ color: tint(p.farTree), width: 1.2, alpha: p.night ? 0.72 : 0.55 });

  // Continuous far shoreline woodland treeline & tiny pine tips
  for (let px = -70; px <= W + 70; px += 12) {
    const ridgeY = fy - 4 - Math.sin(px * 0.032) * 10;
    const th = 5 + Math.abs(Math.sin(px * 0.17 + garden.state.seed)) * 7;
    farHillsG.poly([px - 4, ridgeY + 2, px, ridgeY - th, px + 4, ridgeY + 2]).fill({ color: tint(p.farTree), alpha: 0.72 });
  }

  const waterTop = fy + 11;
  const skySample = sampleSky(bandColors, 0.75);
  const lakeBase = p.night
    ? lerpColor(lerpColor(p.sky[2], 0x18344e, 0.55), lerpColor(0x638fa3, skySample, 0.45), celestial.daylight)
    : tint(lerpColor(0x69a7bf, skySample, 0.42), 0.7);
  const lakeDeep = lerpColor(lakeBase, 0x10273b, p.night ? 0.35 - celestial.daylight * 0.14 : 0.22);

  midHillsG
    .rect(-40, waterTop, W + 80, 240 - waterTop)
    .fill(lakeBase)
    .rect(-40, waterTop + 26, W + 80, 240 - waterTop - 26)
    .fill({ color: lakeDeep, alpha: 0.45 })
    .moveTo(-40, waterTop)
    .lineTo(W + 40, waterTop)
    .stroke({ color: tint(p.farTree), width: 1, alpha: 0.45 });

  // Rustic wooden dock / pier extending from the left shore + shoreline cattail reeds
  const dockCol = tint(p.mound, 0.85);
  midHillsG
    .rect(18, waterTop + 8, 52, 3.2).fill(dockCol)
    .rect(24, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85))
    .rect(42, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85))
    .rect(62, waterTop + 11, 2.5, 9).fill(tint(p.trunkShadow, 0.85));
  for (const [rx, ry] of [[292, 168], [297, 171], [303, 167], [38, 174], [43, 172]] as const) {
    midHillsG
      .moveTo(rx, ry + 7)
      .quadraticCurveTo(rx + 1.5, ry + 2, rx + 0.5, ry - 6)
      .stroke({ color: tint(p.grass, 0.75), width: 1.1, cap: "round", alpha: 0.86 })
      .ellipse(rx + 0.5, ry - 4.5, 1.1, 2.4).fill({ color: 0x6b4226, alpha: 0.92 });
  }

  const reflectCol = celestial.kind === "sun" ? p.sunCore : p.sunHalo;
  for (let row = 0; row < 6; row++) {
    const ry = waterTop + 7 + row * 7;
    const rw = 20 - row * 1.4;
    midHillsG.ellipse(celestial.x, ry, Math.max(8, rw), 1.4).fill({ color: reflectCol, alpha: 0.24 - row * 0.025 });
  }

  const lilyPads = [
    [134, 165, 6.2],
    [148, 170, 4.8],
    [224, 166, 5.8],
    [236, 172, 4.4],
  ] as const;
  for (const [lx, ly, lr] of lilyPads) {
    midHillsG
      .ellipse(lx, ly, lr, lr * 0.44)
      .fill({ color: tint(p.grass, 0.7), alpha: 0.88 })
      .circle(lx + 1, ly - 1.2, 1.5)
      .fill({ color: p.sakuraLight, alpha: 0.92 });
  }

  meadowG
    .moveTo(-40, 250)
    .lineTo(-40, curves.mid.left.y0 + 1)
    .quadraticCurveTo(curves.mid.left.cx - 8, curves.mid.left.cy + 14, 132, 178)
    .quadraticCurveTo(175, 181, 218, 178)
    .quadraticCurveTo(curves.mid.right.cx + 10, curves.mid.right.cy + 10, W + 40, curves.mid.right.y1 + 2)
    .lineTo(W + 40, 250)
    .closePath()
    .fill(tint(p.meadow, 0.85))
    .moveTo(-40, curves.mid.left.y0 + 1)
    .quadraticCurveTo(curves.mid.left.cx - 8, curves.mid.left.cy + 14, 132, 178)
    .quadraticCurveTo(175, 181, 218, 178)
    .quadraticCurveTo(curves.mid.right.cx + 10, curves.mid.right.cy + 10, W + 40, curves.mid.right.y1 + 2)
    .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.8 });
  return ground;
}

function drawZen(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const curves = getHillCurves(garden.cachedMeadow.farY, garden.cachedMeadow.midY);
  const { tint } = light;

  const ground = tint(p.meadow, 0.85);
  farHillsG
    .moveTo(curves.far.left.x0, 240)
    .lineTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .lineTo(curves.far.right.x1, 240)
    .closePath()
    .fill(tint(p.farHill))
    .moveTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .stroke({ color: tint(p.farTree), width: 1.1, alpha: 0.6 });

  const toriiBaseY = sampleFarHillY(56, fy) + 4;
  const toriiCol = tint(p.farTree, 0.85);
  farHillsG
    .rect(47, toriiBaseY - 19, 2.6, 19).fill({ color: toriiCol, alpha: 0.92 })
    .rect(62, toriiBaseY - 19, 2.6, 19).fill({ color: toriiCol, alpha: 0.92 })
    .rect(43, toriiBaseY - 19, 25.5, 2.6).fill({ color: toriiCol, alpha: 0.95 })
    .rect(45.5, toriiBaseY - 14.5, 20.5, 1.8).fill({ color: toriiCol, alpha: 0.9 });

  const sandBase = p.night ? lerpColor(0x242838, 0xbab3a6, celestial.daylight * 0.68) : tint(0xdfd6bf, 0.72);
  const rakeCol = p.night ? lerpColor(0x3b4259, 0x999184, celestial.daylight * 0.65) : tint(0xc4b79b, 0.72);
  const wallCol = tint(p.pebble, 0.8);
  midHillsG
    .rect(-40, 149, W + 80, 6).fill(wallCol)
    .rect(-40, 155, W + 80, 95).fill(sandBase);

  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const ry = 160 + rIdx * 5;
    midHillsG.moveTo(-20, ry).lineTo(W + 20, ry).stroke({ color: rakeCol, width: 0.9, alpha: 0.45 });
  }
  for (let arcR = 24; arcR <= 52; arcR += 9) {
    midHillsG.ellipse(HERO_X, HERO_Y + 1, arcR * 1.45, arcR * 0.36).stroke({ color: rakeCol, width: 0.9, alpha: 0.42 });
  }
  midHillsG
    .moveTo(-40, 154)
    .quadraticCurveTo(60, 158, 128, 178)
    .lineTo(-40, 188)
    .closePath()
    .fill(tint(p.meadow, 0.86))
    .moveTo(W + 40, 154)
    .quadraticCurveTo(290, 158, 222, 178)
    .lineTo(W + 40, 188)
    .closePath()
    .fill(tint(p.meadow, 0.86));

  meadowG
    .moveTo(-40, 250)
    .lineTo(-40, 183)
    .quadraticCurveTo(85, 176, 175, 180)
    .quadraticCurveTo(265, 184, W + 40, 176)
    .lineTo(W + 40, 250)
    .closePath()
    .fill(tint(p.meadow, 0.85))
    .moveTo(-40, 183)
    .quadraticCurveTo(85, 176, 175, 180)
    .quadraticCurveTo(265, 184, W + 40, 176)
    .stroke({ color: tint(p.meadowContour, 0.85), width: 1.3, alpha: 0.8 });

  meadowG
    .ellipse(116, 185, 12, 6.5).fill(tint(p.pebble, 0.78))
    .ellipse(126, 187, 7, 4.2).fill(tint(p.mound, 0.75))
    .ellipse(238, 186, 10, 5.5).fill(tint(p.pebble, 0.78));

  const lx = 216;
  const ly = 181;
  meadowG
    .rect(lx - 3, ly - 9, 6, 9).fill(tint(p.pebble, 0.82))
    .rect(lx - 4.5, ly - 15, 9, 6).fill(tint(p.moundHighlight, 0.8))
    .rect(lx - 2.2, ly - 13.5, 4.4, 3.2).fill({ color: 0xfde68a, alpha: 0.92 })
    .moveTo(lx - 7, ly - 15).lineTo(lx, ly - 20).lineTo(lx + 7, ly - 15).closePath().fill(tint(p.pebble, 0.78));

  const bambooCol = tint(p.grass, 0.82);
  for (const bx of [10, 17, 333, 340]) {
    meadowG.rect(bx, 118, 2.2, 86).fill({ color: bambooCol, alpha: 0.75 });
    for (let ny = 132; ny <= 188; ny += 18) {
      meadowG.rect(bx - 0.6, ny, 3.4, 1).fill({ color: tint(p.meadowShadow, 0.8), alpha: 0.8 });
    }
  }
  return ground;
}

function drawCliff(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const { tint } = light;

  const ground = tint(p.mound, 0.8);
  farHillsG
    .moveTo(-40, 240)
    .lineTo(-40, fy + 16)
    .lineTo(30, fy - 12)
    .lineTo(95, fy + 10)
    .lineTo(175, fy - 18)
    .lineTo(255, fy + 6)
    .lineTo(315, fy - 14)
    .lineTo(W + 40, fy + 12)
    .lineTo(W + 40, 240)
    .closePath()
    .fill({ color: tint(p.farHill), alpha: 0.58 });

  const rockDark = tint(p.mound, 0.8);
  const rockMid = tint(p.pebble, 0.82);
  const mossCap = tint(p.meadow, 0.88);
  for (const islet of CLIFF_ISLETS) {
    const topY = fy + islet.topOffset;
    const midX = (islet.xMin + islet.xMax) * 0.5;
    const w = islet.xMax - islet.xMin;
    farHillsG
      .moveTo(islet.xMin, topY + 2)
      .lineTo(islet.xMax, topY + 2)
      .lineTo(midX + w * 0.24, topY + 22)
      .lineTo(midX - w * 0.08, topY + 29)
      .lineTo(midX - w * 0.34, topY + 18)
      .closePath()
      .fill(rockDark)
      .moveTo(islet.xMin, topY + 2)
      .lineTo(midX, topY + 2)
      .lineTo(midX - w * 0.08, topY + 29)
      .lineTo(midX - w * 0.34, topY + 18)
      .closePath()
      .fill({ color: rockMid, alpha: 0.55 })
      .rect(islet.xMin - 1, topY - 1, w + 2, 5.5)
      .fill(mossCap);
  }

  const seaCloudCol = lerpColor(tint(p.cloud, 0.85), garden.currentHorizonColor, 0.45);
  midHillsG.rect(-40, 158, W + 80, 90).fill({ color: seaCloudCol, alpha: 0.34 });
  const puffs = mulberry32(((garden.state.seed ^ 0x3c6ef372) >>> 0) || 1);
  for (let x = -50; x <= W + 50; x += 20 + puffs() * 18) {
    const y = 154 + puffs() * 12, rx = 24 + puffs() * 22;
    for (const size of [1, 0.72, 0.46]) midHillsG.ellipse(x, y, rx * size, rx * size * 0.34).fill({ color: seaCloudCol, alpha: 0.2 });
  }

  meadowG
    .moveTo(-40, 250)
    .lineTo(-40, 173)
    .quadraticCurveTo(60, 169, 175, 174)
    .quadraticCurveTo(285, 177, W + 40, 171)
    .lineTo(W + 40, 250)
    .closePath()
    .fill(rockDark)
    .moveTo(-40, 186)
    .lineTo(-40, 172)
    .quadraticCurveTo(60, 168, 175, 173)
    .quadraticCurveTo(285, 176, W + 40, 170)
    .lineTo(W + 40, 184)
    .quadraticCurveTo(285, 188, 175, 185)
    .quadraticCurveTo(60, 182, -40, 186)
    .closePath()
    .fill(mossCap)
    .moveTo(-40, 172)
    .quadraticCurveTo(60, 168, 175, 173)
    .quadraticCurveTo(285, 176, W + 40, 170)
    .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.85 });
  // Layers in the rock under the grass.
  const strata = mulberry32(((garden.state.seed ^ 0x1b873593) >>> 0) || 1);
  for (let y = 193; y < 250; y += 11) {
    for (let x = -40 + strata() * 60; x < W + 40; x += 60 + strata() * 70) {
      meadowG.moveTo(x, y + strata() * 4).quadraticCurveTo(x + 14, y - 3 + strata() * 6, x + 24 + strata() * 14, y + strata() * 4)
        .stroke({ color: rockMid, width: 1.4, cap: "round", alpha: 0.34 });
    }
  }
  return ground;
}

function drawBeach(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const { tint, bandColors } = light;

  const horizonY = fy + 9;
  farHillsG
    .moveTo(-40, horizonY + 12)
    .lineTo(-40, fy + 2)
    .quadraticCurveTo(38, fy - 8, BEACH_HEADLANDS.left.xMax + 12, horizonY + 2)
    .lineTo(-40, horizonY + 12)
    .closePath()
    .fill(tint(p.farHill))
    .moveTo(BEACH_HEADLANDS.right.xMin - 12, horizonY + 2)
    .quadraticCurveTo(306, fy - 7, W + 40, fy + 3)
    .lineTo(W + 40, horizonY + 12)
    .closePath()
    .fill(tint(p.farHill));

  const seaCol = p.night
    ? lerpColor(lerpColor(p.sky[2], 0x16384d, 0.6), lerpColor(0x5289a3, sampleSky(bandColors, 0.72), 0.4), celestial.daylight)
    : tint(lerpColor(0x4ea3be, sampleSky(bandColors, 0.72), 0.38), 0.72);
  const surfCol = p.night ? lerpColor(0x1e4c63, 0x6eaeb0, celestial.daylight * 0.75) : tint(0x7bd3d0, 0.74);
  midHillsG
    .rect(-40, horizonY, W + 80, 240 - horizonY)
    .fill(seaCol)
    .rect(-40, 148, W + 80, 36)
    .fill({ color: surfCol, alpha: 0.6 })
    .moveTo(-40, horizonY)
    .lineTo(W + 40, horizonY)
    .stroke({ color: p.sunCore, width: 0.9, alpha: 0.35 });

  const reflectCol = celestial.kind === "sun" ? p.sunCore : p.sunHalo;
  for (let row = 0; row < 6; row++) {
    const ry = horizonY + 7 + row * 7.5;
    midHillsG.ellipse(celestial.x, ry, 24 - row * 2, 1.3).fill({ color: reflectCol, alpha: 0.25 - row * 0.025 });
  }

  // Distant coastal headland lighthouse silhouette + glowing warm beacon
  const lhX = 32;
  const lhY = fy - 4;
  farHillsG
    .poly([lhX - 3.2, lhY + 6, lhX - 1.8, lhY - 9, lhX + 1.8, lhY - 9, lhX + 3.2, lhY + 6])
    .fill({ color: tint(p.farTree, 0.85), alpha: 0.92 })
    .rect(lhX - 2.3, lhY - 12.5, 4.6, 3.6).fill({ color: tint(p.pebble, 0.85), alpha: 0.9 })
    .circle(lhX, lhY - 10.8, 1.7).fill({ color: 0xfef08a, alpha: 0.95 })
    .circle(lhX, lhY - 10.8, 5.2).fill({ color: 0xfde68a, alpha: 0.22 + (1 - celestial.daylight) * 0.24 });

  const sandCol = p.night ? lerpColor(0x453d38, 0xc9b997, celestial.daylight * 0.72) : tint(0xe6d2a4, 0.76);
  const ground = sandCol;
  const sandContour = p.night ? lerpColor(0x5c5147, 0xaa9977, celestial.daylight * 0.72) : tint(0xcbb27d, 0.8);
  const foamCol = p.night ? lerpColor(0x8da4b8, 0xf2eee4, celestial.daylight * 0.75) : 0xfffaf0;
  meadowG
    .moveTo(-40, 250)
    .lineTo(-40, 174)
    .quadraticCurveTo(70, 166, 175, 174)
    .quadraticCurveTo(280, 181, W + 40, 168)
    .lineTo(W + 40, 250)
    .closePath()
    .fill(sandCol)
    .moveTo(-40, 174)
    .quadraticCurveTo(70, 166, 175, 174)
    .quadraticCurveTo(280, 181, W + 40, 168)
    .stroke({ color: foamCol, width: 2.2, alpha: 0.72 })
    .moveTo(-40, 176)
    .quadraticCurveTo(70, 168, 175, 176)
    .quadraticCurveTo(280, 183, W + 40, 170)
    .stroke({ color: sandContour, width: 1.0, alpha: 0.65 });

  for (const [sx, sy] of [[96, 191], [142, 196], [238, 192], [278, 187]] as const) {
    meadowG.ellipse(sx, sy, 2.4, 1.6).fill({ color: foamCol, alpha: 0.78 });
  }
  return ground;
}

function drawRollingHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, midHillsG, meadowG } = garden;
  const p = garden.palette;
  const fy = garden.cachedMeadow.farY;
  const curves = getHillCurves(garden.cachedMeadow.farY, garden.cachedMeadow.midY);
  const { tint } = light;

  farHillsG
    .moveTo(curves.far.left.x0, 240)
    .lineTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .lineTo(curves.far.right.x1, 240)
    .closePath()
    .fill(tint(p.farHill))
    .moveTo(curves.far.left.x0, curves.far.left.y0)
    .quadraticCurveTo(curves.far.left.cx, curves.far.left.cy, curves.far.left.x1, curves.far.left.y1)
    .quadraticCurveTo(curves.far.right.cx, curves.far.right.cy, curves.far.right.x1, curves.far.right.y1)
    .stroke({ color: tint(p.farTree), width: 1.1, alpha: p.night ? 0.65 : 0.45 });

  const forestRng = mulberry32(((garden.state.seed ^ 0x45d9f3b) >>> 0) || 1);
  const ridgeCol = tint(p.farTree);
  const ridgeDark = lerpColor(ridgeCol, tint(p.farHill), 0.32);
  // A far wood along the ridge.
  treeline(farHillsG, forestRng, { from: -110, to: W + 110, step: 6, size: 9, yAt: (x) => sampleFarHillY(clamp(x, 0, W), fy), colors: [ridgeCol, ridgeDark], alpha: 0.82 });

  // Tiny distant hillside cottage silhouette perched gracefully on left meadow ridge
  const cotX = 52;
  const cotY = sampleFarHillY(cotX, fy) - 1;
  const wallC = tint(p.farTree, 0.85);
  farHillsG
    .rect(cotX - 5.5, cotY - 5, 11, 6.2).fill({ color: wallC, alpha: 0.9 })
    .poly([cotX - 7, cotY - 5, cotX, cotY - 10.5, cotX + 7, cotY - 5]).fill({ color: lerpColor(wallC, 0x3b2f2f, 0.35), alpha: 0.92 })
    .rect(cotX + 2.2, cotY - 10.2, 2.2, 4.2).fill({ color: wallC, alpha: 0.9 })
    .circle(cotX - 1.4, cotY - 2.3, 1.25).fill({ color: 0xfef08a, alpha: 0.65 + (1 - celestial.daylight) * 0.32 })
    .circle(cotX - 1.4, cotY - 2.3, 4.2).fill({ color: 0xfde68a, alpha: 0.14 + (1 - celestial.daylight) * 0.22 });

  midHillsG
    .moveTo(curves.mid.left.x0, 240)
    .lineTo(curves.mid.left.x0, curves.mid.left.y0)
    .quadraticCurveTo(curves.mid.left.cx, curves.mid.left.cy, curves.mid.left.x1, curves.mid.left.y1)
    .quadraticCurveTo(curves.mid.right.cx, curves.mid.right.cy, curves.mid.right.x1, curves.mid.right.y1)
    .lineTo(curves.mid.right.x1, 240)
    .closePath()
    .fill(tint(p.midHill))
    .moveTo(curves.mid.left.x0, curves.mid.left.y0)
    .quadraticCurveTo(curves.mid.left.cx, curves.mid.left.cy, curves.mid.left.x1, curves.mid.left.y1)
    .quadraticCurveTo(curves.mid.right.cx, curves.mid.right.cy, curves.mid.right.x1, curves.mid.right.y1)
    .stroke({ color: tint(p.midContour), width: 1.2, alpha: 0.65 });

  // Woods on both sides; the view behind the tree stays open.
  const midY = garden.cachedMeadow.midY;
  const woodCols = [tint(0x4f7a55), tint(0x66894f)] as const;
  for (const [from, to] of [[-70, 92], [262, W + 70]] as const) {
    treeline(midHillsG, forestRng, { from, to, step: 11, size: 17, yAt: (x) => sampleMidHillY(clamp(x, 0, W), midY), colors: woodCols, alpha: 0.92 });
  }

  // Soft layered midground shrub groves & mossy boulders on both flanks
  const midSlopeCol = tint(p.meadowShadow, 0.88);
  const shrubCol = tint(p.grass, 0.72);
  const rockCol = tint(p.pebble, 0.8);
  const fenceCol = tint(p.mound, 0.82);
  for (const [sx, sy, sr] of [[28, 166, 7.5], [40, 169, 5.5], [312, 164, 8], [326, 167, 6], [-24, 170, 9], [374, 168, 8.5]] as const) {
    midHillsG
      .ellipse(sx, sy, sr * 1.45, sr * 0.72).fill({ color: midSlopeCol, alpha: 0.72 })
      .ellipse(sx - sr * 0.35, sy - sr * 0.28, sr * 0.85, sr * 0.56).fill({ color: shrubCol, alpha: 0.68 });
  }
  // Gentle winding hillside footpath & rustic wooden fence posts curving behind the tree meadow
  midHillsG
    .moveTo(cotX + 3, 152)
    .quadraticCurveTo(84, 164, 118, 178)
    .stroke({ color: tint(p.moundHighlight, 0.65), width: 2.8, cap: "round", alpha: 0.32 });
  for (const fx of [246, 258, 270, 282]) {
    const fyPost = 166 + ((fx - 246) * 0.08);
    midHillsG.rect(fx, fyPost - 5.5, 1.5, 5.8).fill({ color: fenceCol, alpha: 0.72 });
  }
  midHillsG
    .moveTo(245, 163).lineTo(284, 165.8).stroke({ color: fenceCol, width: 0.9, alpha: 0.65 })
    .ellipse(98, 172, 5.2, 2.8).fill({ color: rockCol, alpha: 0.85 })
    .ellipse(104, 173.5, 3.2, 1.9).fill({ color: rockCol, alpha: 0.8 })
    .ellipse(254, 174, 4.4, 2.3).fill({ color: rockCol, alpha: 0.82 });

  meadowG
    .moveTo(curves.meadow.left.x0, 250)
    .lineTo(curves.meadow.left.x0, curves.meadow.left.y0)
    .quadraticCurveTo(curves.meadow.left.cx, curves.meadow.left.cy, curves.meadow.left.x1, curves.meadow.left.y1)
    .quadraticCurveTo(curves.meadow.right.cx, curves.meadow.right.cy, curves.meadow.right.x1, curves.meadow.right.y1)
    .lineTo(curves.meadow.right.x1, 250)
    .closePath()
    .fill(tint(p.meadow, 0.82))
    .moveTo(curves.meadow.left.x0, curves.meadow.left.y0)
    .quadraticCurveTo(curves.meadow.left.cx, curves.meadow.left.cy, curves.meadow.left.x1, curves.meadow.left.y1)
    .quadraticCurveTo(curves.meadow.right.cx, curves.meadow.right.cy, curves.meadow.right.x1, curves.meadow.right.y1)
    .stroke({ color: tint(p.meadowContour, 0.85), width: 1.4, alpha: 0.75 });
  return tint(p.meadow, 0.82);
}

const biomes: Record<GardenBiome, typeof drawLake> = { hills: drawRollingHills, lake: drawLake, zen: drawZen, cliff: drawCliff, beach: drawBeach };

/** The land behind the tree. Returns the color of the ground in front. */
export function drawHills(garden: Garden, celestial: CelestialState, light: SkyLight): number {
  const { farHillsG, horizonMistG, midHillsG, meadowG, waterFxG } = garden;
  const p = garden.palette;
  const { tint } = light;
  const fy = garden.cachedMeadow.farY;
  const biome = garden.state.biome ?? "hills";

  farHillsG.clear();
  horizonMistG.clear();
  midHillsG.clear();
  meadowG.clear();
  waterFxG.clear();

  // Two mountain ranges, the far one almost lost in the sky.
  const farRange = (x: number) => fy - 38 - 11 * Math.sin(x * 0.022 + 2.4) - 6 * Math.sin(x * 0.057) - 2.5 * Math.sin(x * 0.15);
  const nearRange = (x: number) => fy - 19 - 9 * Math.sin(x * 0.031 + 0.7) - 5 * Math.sin(x * 0.083 + 2.1) - 1.5 * Math.sin(x * 0.21);
  const faint = biome === "beach" ? 0.4 : 1;
  const rangeCol = tint(p.farHill, 0.85);
  range(farHillsG, farRange, lerpColor(rangeCol, garden.currentHorizonColor, 0.56), 0.85 * faint);
  horizonMistG.ellipse(W * 0.3, fy - 24, 190, 9).fill({ color: garden.currentHorizonColor, alpha: 0.22 });
  range(farHillsG, nearRange, lerpColor(rangeCol, garden.currentHorizonColor, 0.26), 0.92 * faint);
  drawMilestones(garden, nearRange, light);
  return biomes[biome](garden, celestial, light);
}
