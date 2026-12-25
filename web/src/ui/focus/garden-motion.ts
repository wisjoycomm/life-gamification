import { clamp, lerpColor, tintTreeColor, WITHERED_COLORS } from "./garden-palette";
import { computeCelestial, mulberry32 } from "./garden-pcg";
import { H, HERO_X, HERO_Y, W, type Garden } from "./garden-scene";
import { drawFallingLeafShape, drawSparkleStar } from "./garden-shapes";
import { wonderWorldPoint } from "./garden-wonder-shapes";
import { drawAnimatedWonders } from "./garden-wonders";
import { evalAdornmentLifecycle, evalShakeDropChance, stepFallingBody, type FallingLeafShape } from "./wonder-loops";

const motionScaleOf = (garden: Garden) => (garden.reducedMotion.matches ? 0.85 : 1);

/** Motes, leaves, birds and the butterfly in the colors of the theme. */
export function drawParticlesStyle(garden: Garden) {
  const { motes, leaves, butterflyG, birds } = garden;
  const p = garden.palette;
  const col = garden.state.withered ? WITHERED_COLORS.leaf : p.mote;
  for (const m of motes) {
    m.g.clear();
    m.g
      .circle(0, 0, 3.2 * m.scale)
      .fill({ color: col, alpha: p.night ? 0.25 : 0.16 })
      .circle(0, 0, 1.3 * m.scale)
      .fill({ color: col, alpha: 0.9 });
  }

  const isSakura = garden.cachedTree.species === "blossom";
  const leafCol = garden.state.withered ? WITHERED_COLORS.leaf : isSakura ? garden.cachedTree.colors.adornmentSecondary : garden.cachedTree.colors.foliage[2];
  const altCol = garden.state.withered ? WITHERED_COLORS.leafDark : garden.cachedTree.colors.adornmentPrimary;
  leaves.forEach((l, idx) => {
    l.g.clear();
    drawFallingLeafShape(
      l.g,
      isSakura ? "petal" : garden.cachedTree.species,
      0,
      0,
      2.8,
      0,
      idx % 3 === 0 ? altCol : leafCol,
      altCol,
      0.88,
    );
  });

  butterflyG.clear();
  butterflyG
    .ellipse(-2.5, -1.5, 2.6, 1.8)
    .fill({ color: p.butterfly, alpha: 0.95 })
    .ellipse(2.5, -1.5, 2.6, 1.8)
    .fill({ color: p.butterfly, alpha: 0.95 })
    .ellipse(-1.8, 1.4, 1.9, 1.4)
    .fill({ color: p.flower, alpha: 0.9 })
    .ellipse(1.8, 1.4, 1.9, 1.4)
    .fill({ color: p.flower, alpha: 0.9 });

  for (const b of birds) {
    b.g.clear();
    b.g
      .moveTo(-4.5 * b.scale, -2.4 * b.scale)
      .quadraticCurveTo(-2.2 * b.scale, -3.2 * b.scale, 0, 0)
      .quadraticCurveTo(2.2 * b.scale, -3.2 * b.scale, 4.5 * b.scale, -2.4 * b.scale)
      .stroke({ color: p.bird, width: 1.2, cap: "round", alpha: 0.72 });
  }
}

/** A tap on the tree shakes leaves, petals and fruit loose. */
export function dropFromShake(garden: Garden) {
  const { scene, treeBody, crownRig, knockedAdornments, leaves } = garden;
  if (garden.pendingRustle) {
    const origin = garden.pendingRustle;
    garden.pendingRustle = null;
    garden.shakeStress = clamp(garden.shakeStress + 0.52, 0, 2.4);

    if (!garden.state.withered && garden.canopyLeafSprites.length > 0 && garden.visualM >= 0.2) {
      const tapLocalX = origin.screenSpace
        ? (origin.normX * garden.viewW - scene.position.x) / Math.max(0.01, scene.scale.x) - HERO_X
        : 0;
      const tapLocalY = origin.screenSpace
        ? (origin.normY * garden.viewH - scene.position.y) / Math.max(0.01, scene.scale.y) - HERO_Y
        : -52 * garden.currentTreeScale;
      const tapRng = mulberry32(
        ((Math.round(garden.elapsed * 1000) ^ garden.cachedTree.seed ^ Math.round(tapLocalX * 17 + tapLocalY * 31)) >>> 0) || 1,
      );

      // Whole-canopy leaf & petal shedding: closer clusters drop much more densely, distant branches still shed lightly
      const leafMatches: Array<{ idx: number; prox: number; wx: number; wy: number }> = [];
      for (let i = 0; i < garden.canopyLeafSprites.length; i++) {
        const entry = garden.canopyLeafSprites[i];
        if (entry.shedRecovery <= 0.25 || garden.visualM < entry.appearM) continue;
        const [wx, wy] = wonderWorldPoint(
          "crown",
          entry.baseX,
          entry.baseY,
          garden.currentCrownPivotX,
          garden.currentCrownPivotY,
          treeBody.rotation,
          crownRig.rotation,
        );
        const dist = Math.hypot(wx - tapLocalX, wy - tapLocalY);
        const prox = Math.exp(-(dist * dist) / (2 * 30 * 30));
        const chance = evalShakeDropChance(dist, garden.shakeStress, "leaf");
        if (tapRng() < chance) {
          leafMatches.push({ idx: i, prox, wx, wy });
        }
      }
      if (leafMatches.length > 20) {
        leafMatches.sort((a, b) => (b.prox + tapRng() * 0.35) - (a.prox + tapRng() * 0.35));
        leafMatches.length = 20;
      }
      for (let k = 0; k < leafMatches.length; k++) {
        const hit = leafMatches[k];
        const entry = garden.canopyLeafSprites[hit.idx];
        entry.shedRecovery = Math.max(0.12, entry.shedRecovery - (0.28 + 0.45 * hit.prox));
        entry.regrowDelay = 4 + ((hit.idx * 3) % 5);
        if (garden.dynamicFalls.length >= 110) garden.dynamicFalls.shift();
        const liveTint = typeof entry.sprite.tint === "number" ? entry.sprite.tint : entry.baseColor;
        const leafCol = entry.isBlossom
          ? tintTreeColor(garden.cachedTree.colors.adornmentPrimary, garden.currentNightShade, garden.currentMistShift)
          : liveTint;
        const veinCol = lerpColor(leafCol, 0xfffbeb, 0.28);
        const leafShape: FallingLeafShape = entry.isBlossom ? "petal" : garden.cachedTree.species;
        garden.dynamicFalls.push({
          kind: entry.isBlossom ? "flower" : "leaf",
          shape: leafShape,
          x: hit.wx + (tapRng() - 0.5) * 3,
          y: hit.wy + (tapRng() - 0.5) * 3,
          vx: clamp((hit.wx - tapLocalX) * 0.14, -14, 14) + garden.currentWindVal * 32 + (tapRng() - 0.5) * 8,
          vy: -3 + tapRng() * 6,
          rot: entry.baseRot,
          vrot: (hit.idx % 2 === 0 ? 1 : -1) * (1.8 + (k % 4) * 0.45),
          groundY: 2.5 + ((hit.idx * 7) % 10) * 1.1,
          size: (2.3 + (hit.idx % 3) * 0.45) * garden.currentTreeScale,
          primary: leafCol,
          secondary: veinCol,
          center: 0xfffbeb,
          phase: hit.idx * 1.13,
          age: 0,
          settled: false,
          bounces: 0,
          decay: 0,
        });
      }

      // Whole-canopy flower & fruit detachment right from exact branch coordinates
      if (garden.visualM >= 0.45 && garden.cachedTree.adornments.length > 0) {
        const postMatureNow = garden.visualM >= 0.995;
        const curLoopTime = typeof garden.state.loopTimeOverride === "number" && Number.isFinite(garden.state.loopTimeOverride)
          ? garden.state.loopTimeOverride
          : garden.loopElapsed;
        const youngSprout = tintTreeColor(0xa6d96a, garden.currentNightShade, garden.currentMistShift);
        type AdCandidate = {
          i: number;
          dist: number;
          prox: number;
          wx: number;
          wy: number;
          scale: number;
          rot: number;
          budMix: number;
        };
        const adMatches: AdCandidate[] = [];
        let closestAd: AdCandidate | null = null;

        for (let i = 0; i < garden.cachedTree.adornments.length; i++) {
          const ad = garden.cachedTree.adornments[i];
          if (knockedAdornments.has(i) || garden.visualM < ad.appearM) continue;
          let liveScale = clamp((garden.visualM - ad.appearM) / 0.16, 0.25, 1);
          let liveRot = ad.rot;
          let budMix = 0;
          if (postMatureNow) {
            const lc = evalAdornmentLifecycle(curLoopTime, i, garden.cachedTree.seed, ad.kind);
            if (!lc.onBranch || lc.scale <= 0.05 || lc.alpha <= 0.02) continue;
            liveScale = lc.scale;
            liveRot = ad.rot + lc.rotOffset;
            budMix = lc.budMix;
          }
          const [wx, wy] = wonderWorldPoint(
            "crown",
            ad.x * garden.currentTreeScale,
            ad.y * garden.currentTreeScale,
            garden.currentCrownPivotX,
            garden.currentCrownPivotY,
            treeBody.rotation,
            crownRig.rotation,
          );
          const dist = Math.hypot(wx - tapLocalX, wy - tapLocalY);
          const prox = Math.exp(-(dist * dist) / (2 * 26 * 26));
          const cand: AdCandidate = { i, dist, prox, wx, wy, scale: liveScale, rot: liveRot, budMix };
          if (!closestAd || dist < closestAd.dist) closestAd = cand;
          if (tapRng() < evalShakeDropChance(dist, garden.shakeStress, ad.kind)) {
            adMatches.push(cand);
          }
        }

        if (adMatches.length === 0 && closestAd && (closestAd.dist < 48 || !origin.screenSpace)) {
          adMatches.push(closestAd);
        }
        const maxAdDrops = Math.min(6, 2 + Math.round(garden.shakeStress * 2));
        if (adMatches.length > maxAdDrops) {
          adMatches.sort((a, b) => (b.prox + tapRng() * 0.35) - (a.prox + tapRng() * 0.35));
          adMatches.length = maxAdDrops;
        }

        for (let k = 0; k < adMatches.length; k++) {
          const chosen = adMatches[k];
          const ad = garden.cachedTree.adornments[chosen.i];
          knockedAdornments.set(chosen.i, 24 + (chosen.i % 4) * 3);
          if (garden.dynamicFalls.length >= 110) garden.dynamicFalls.shift();
          let colA = tintTreeColor(ad.color, garden.currentNightShade, garden.currentMistShift);
          let colB = tintTreeColor(ad.secondary, garden.currentNightShade, garden.currentMistShift);
          const colC = tintTreeColor(ad.center, garden.currentNightShade, garden.currentMistShift);
          if (chosen.budMix > 0.02) {
            colA = lerpColor(colA, youngSprout, chosen.budMix * 0.65);
            colB = lerpColor(colB, youngSprout, chosen.budMix * 0.55);
          }
          const swayDir = chosen.i % 2 === 0 ? 1 : -1;
          garden.dynamicFalls.push({
            kind: ad.kind,
            x: chosen.wx,
            y: chosen.wy,
            vx: clamp((chosen.wx - tapLocalX) * 0.08, -8, 8) + garden.currentWindVal * (ad.kind === "fruit" ? 4 : 18),
            vy: ad.kind === "fruit" ? 6 : -2,
            rot: chosen.rot,
            vrot: swayDir * (ad.kind === "fruit" ? 1.1 : 2.6),
            groundY: 2.5 + ((chosen.i * 5) % 9) * 1.1,
            size: Math.max(1.8, ad.r * garden.currentTreeScale * chosen.scale),
            primary: colA,
            secondary: colB,
            center: colC,
            phase: chosen.i * 1.71,
            age: 0,
            settled: false,
            bounces: 0,
            decay: 0,
          });
        }
      }
    } else {
      const tapSceneX = origin.normX * W;
      const tapSceneY = origin.normY * H;
      let spawned = 0;
      for (let i = 8; i < leaves.length && spawned < 6; i++) {
        const leaf = leaves[i];
        if (!leaf.active) {
          leaf.active = true;
          leaf.life = 1;
          leaf.x = clamp(tapSceneX + (spawned - 2.5) * 14, 75, 275);
          leaf.y = clamp(tapSceneY + ((spawned % 3) - 1) * 12, 40, 145);
          leaf.vx = 18 + (spawned % 3) * 9;
          leaf.vy = 16 + (spawned % 2) * 8;
          spawned++;
        }
      }
    }
  }
}

/** Lost leaves and fruit come back. */
export function regrow(garden: Garden, loopDt: number) {
  const { knockedAdornments } = garden;
  // Canopy regrowth & knocked fruit/flower recovery scaled by loop speed
  for (let i = 0; i < garden.canopyLeafSprites.length; i++) {
    const entry = garden.canopyLeafSprites[i];
    if (entry.regrowDelay > 0) {
      entry.regrowDelay = Math.max(0, entry.regrowDelay - loopDt);
    } else if (entry.shedRecovery < 1) {
      entry.shedRecovery = Math.min(1, entry.shedRecovery + loopDt / 22);
    }
  }
  if (knockedAdornments.size > 0) {
    for (const [adIdx, rem] of knockedAdornments) {
      const nextRem = rem - loopDt;
      if (nextRem <= 0) {
        knockedAdornments.delete(adIdx);
        garden.refreshPreMatureAdornments = true;
      } else {
        knockedAdornments.set(adIdx, nextRem);
      }
    }
  }
}

export function moveSky(garden: Garden, dt: number) {
  const { skyMesh, birds, butterflyG } = garden;
  const windActive = Boolean(garden.state.windActive);
  const motionScale = motionScaleOf(garden);

  garden.clouds.forEach((c, idx) => {
    c.x += c.speed * (1.45 + (windActive ? 0.85 : 0)) * motionScale * dt;
    if (c.x > W + 120) c.x = -120;
    const cy = c.y + Math.sin(garden.elapsed * 0.45 + idx * 1.9) * 1.6;
    if (c.sprite) c.sprite.position.set(c.x, cy);
    else c.g.position.set(c.x, cy);
  });

  if (skyMesh) {
    skyMesh.update({
      stops: garden.currentSkyStops,
      lightX: garden.currentCelestial.x,
      lightY: garden.currentCelestial.y,
      haloColor: garden.currentHaloColor,
      haloStrength: garden.currentHaloStrength,
      horizonColor: garden.currentHorizonColor,
      horizonStrength: garden.currentHorizonStrength,
      nightFactor: 1 - garden.currentCelestial.daylight,
      time: garden.elapsed,
    });
  }

  // Gliding distant birds (transform-only wing flap)
  for (const b of birds) {
    b.x += b.speed * (1.15 + (windActive ? 0.45 : 0)) * motionScale * dt;
    if (b.x > W + 110) b.x = -110;
    const by = b.y + Math.sin(garden.elapsed * 1.1 + b.phase) * 3;
    b.g.position.set(b.x, by);
    b.g.scale.y = Math.sin(garden.elapsed * 5.2 + b.phase);
  }

  // Meadow butterfly (Lissajous flight)
  butterflyG.visible = !garden.state.withered;
  if (!garden.state.withered) {
    const bx = HERO_X + Math.sin(garden.elapsed * 0.72) * 62 + Math.cos(garden.elapsed * 1.45) * 14;
    const by = 164 + Math.sin(garden.elapsed * 1.35) * 14 + Math.cos(garden.elapsed * 2.1) * 5;
    butterflyG.position.set(bx, by);
    butterflyG.scale.x = 0.35 + Math.abs(Math.sin(garden.elapsed * 12)) * 0.65;
    butterflyG.rotation = Math.cos(garden.elapsed * 0.72) * 0.25;
  }
}

/** Returns the strength of the breeze, for all that sways with the tree. */
export function swayTree(garden: Garden, dt: number, speedMul: number) {
  const { treeBody, crownRig, twigsLayer, tendrilsLayer, canopyBack, canopyMid, canopyFront, canopySun, blossoms } = garden;
  const windActive = Boolean(garden.state.windActive);
  const motionScale = motionScaleOf(garden);

  // Cohesive skeleton sway: unified hierarchy pivot so branches, twigs, and leaves stay 100% connected
  const windBoost = windActive ? 1.65 : garden.state.zenMode ? 0.78 : 1.05;
  const breezeWave = (0.82 + 0.48 * Math.sin(garden.elapsed * 0.58)) * windBoost * motionScale;
  const wind = (Math.sin(garden.elapsed * 1.45) * 0.036 + Math.sin(garden.elapsed * 2.8) * 0.014) * breezeWave + Math.sin(garden.elapsed * 11) * garden.gust * 0.05;
  garden.currentWindVal = wind;
  treeBody.rotation = wind * 0.34;
  crownRig.rotation = 0;
  twigsLayer.rotation = 0;
  tendrilsLayer.rotation = 0;
  canopyBack.rotation = 0;
  canopyMid.rotation = 0;
  canopyFront.rotation = 0;
  canopySun.rotation = 0;
  blossoms.rotation = 0;

  // Local per-cluster rustle around each sprite's own anchor without detaching from branches
  for (let i = 0; i < garden.canopyLeafSprites.length; i++) {
    const entry = garden.canopyLeafSprites[i];
    entry.sprite.rotation = entry.baseRot + Math.sin(garden.elapsed * 2.9 + i * 0.91) * (0.04 + Math.abs(wind) * 0.75);
  }

  const loopTime = typeof garden.state.loopTimeOverride === "number" && Number.isFinite(garden.state.loopTimeOverride)
    ? garden.state.loopTimeOverride
    : garden.loopElapsed;
  for (let i = garden.dynamicFalls.length - 1; i >= 0; i--) {
    if (!stepFallingBody(garden.dynamicFalls[i], dt, wind / 0.06, speedMul)) {
      garden.dynamicFalls.splice(i, 1);
    }
  }
  drawAnimatedWonders(garden, loopTime, wind, garden.gust);
  return breezeWave;
}

export function lightTree(garden: Garden) {
  const { treeLighting } = garden;
  if (treeLighting) {
    const lx = clamp((garden.currentCelestial.x - HERO_X) / 145, -0.82, 0.82);
    const ly = clamp((garden.currentCelestial.y - (HERO_Y - 48)) / 145, -0.92, -0.22);
    const nightMix = 1 - garden.currentCelestial.daylight;
    const hasWarmWonder = !garden.state.withered && garden.cachedTree.wonders.some(
      (w) => w.kind === "fairy_house" || w.kind === "fairy_lanterns" || w.kind === "glow_mushrooms",
    );
    const lightCol = garden.state.withered
      ? 0xd6d3cd
      : garden.currentCelestial.kind === "sun"
        ? lerpColor(garden.palette.sunCore, 0xffd6a5, garden.currentCelestial.twilight * 0.65)
        : (garden.palette.night ? 0xdbeafe : 0xe2e8f0);
    const ambientCol = garden.state.withered
      ? 0xa8a29e
      : lerpColor(0x9cb3d1, 0x6b7aa1, nightMix * 0.72);
    const rimCol = garden.currentCelestial.kind === "sun"
      ? lerpColor(garden.palette.sunHalo, 0xfef08a, 0.45)
      : 0xbfdbfe;
    treeLighting.update({
      lightDir: [lx, ly, 0.58],
      lightColor: lightCol,
      ambientColor: ambientCol,
      rimColor: rimCol,
      nightFactor: nightMix,
      pointColor: 0xfde68a,
      pointStrength: hasWarmWonder ? 0.35 + nightMix * 0.48 : nightMix * 0.16,
    });
  }
}

export function swayForestAndGrass(garden: Garden, breezeWave: number) {
  const { farForestLayer, backGrassField, frontGrassField } = garden;
  const windActive = Boolean(garden.state.windActive);
  const motionScale = motionScaleOf(garden);

  farForestLayer.x = Math.sin(garden.elapsed * 0.85) * 0.7 * motionScale;
  for (const comp of garden.companions) {
    comp.root.rotation = Math.sin(garden.elapsed * 1.15 + comp.swayOffset) * comp.swayAmp * breezeWave + Math.sin(garden.elapsed * 9 + comp.swayOffset) * garden.gust * 0.04;
  }

  // Pinned-root vertex-shader wind bend (only stems & tips sway; roots stay fixed on ground)
  const grassStrength = (windActive ? 1.25 : garden.state.zenMode ? 0.45 : 0.82) * (1 + garden.gust * 0.6) * motionScale;
  const daylightMix = computeCelestial(garden.sampledHour).daylight;
  const sheenRgb: readonly [number, number, number] = [
    0.78 + daylightMix * 0.22,
    0.92 + daylightMix * 0.04,
    0.96 - daylightMix * 0.18,
  ];
  if (backGrassField) backGrassField.update(garden.elapsed, grassStrength * 0.78, sheenRgb);
  if (frontGrassField) frontGrassField.update(garden.elapsed + 0.35, grassStrength, sheenRgb);
  if (!backGrassField) {
    garden.grassGraphics.forEach((g, idx) => {
      g.rotation = Math.sin(garden.elapsed * 2.2 + idx * 0.8) * 0.085 * breezeWave + Math.sin(garden.elapsed * 10 + idx) * garden.gust * 0.14;
    });
  }
}

export function drawBreeze(garden: Garden) {
  const { windRibbonsG } = garden;
  const windActive = Boolean(garden.state.windActive);
  const motionScale = motionScaleOf(garden);

  // Flowing translucent breeze ribbons drifting smoothly across sky & canopy
  windRibbonsG.clear();
  if (!garden.state.withered && (windActive || !garden.state.zenMode)) {
    const ribbonCol = garden.palette.night ? 0xe2e8f0 : 0xfffdf8;
    const ribbonCount = windActive ? 5 : 3;
    const speedMul = windActive ? 1.18 : 0.75;
    for (let i = 0; i < ribbonCount; i++) {
      const cycle = ((garden.elapsed * (0.16 + i * 0.025) * speedMul + i * 0.23) % 1);
      const rx = -80 + cycle * (W + 160);
      const baseY = 46 + i * 26 + Math.sin(garden.elapsed * 0.95 + i * 1.5) * 6;
      const len = 46 + (i % 3) * 14;
      const fade = Math.sin(cycle * Math.PI);
      const baseAlpha = fade * ((windActive ? 0.24 : 0.12) + 0.14 * Math.sin(garden.elapsed * 0.6 + i) ** 2 + garden.gust * 0.10) * motionScale;
      if (baseAlpha <= 0.015) continue;
      // Soft outer breeze halo + crisp inner wind strand
      windRibbonsG
        .moveTo(rx - len * 0.5, baseY + 3)
        .quadraticCurveTo(rx, baseY - 7, rx + len * 0.5, baseY + 1)
        .stroke({ color: ribbonCol, width: 2.8, cap: "round", alpha: Math.min(0.28, baseAlpha * 0.52) })
        .moveTo(rx - len * 0.5, baseY + 3)
        .quadraticCurveTo(rx, baseY - 7, rx + len * 0.5, baseY + 1)
        .stroke({ color: ribbonCol, width: 1.4, cap: "round", alpha: Math.min(0.55, baseAlpha) });
      if (i % 2 === 0) {
        windRibbonsG
          .moveTo(rx + len * 0.18, baseY - 2)
          .quadraticCurveTo(rx + len * 0.48, baseY - 8, rx + len * 0.36, baseY - 12)
          .stroke({ color: ribbonCol, width: 1.1, cap: "round", alpha: Math.min(0.42, baseAlpha * 0.85) });
      }
    }
  }
}

export function drawWaterGlints(garden: Garden) {
  const { waterFxG } = garden;
  const activeBiome = garden.state.biome ?? "hills";
  waterFxG.clear();
  if (activeBiome === "lake" || activeBiome === "beach") {
    const baseRipY = activeBiome === "lake" ? garden.cachedMeadow.farY + 20 : garden.cachedMeadow.farY + 22;
    const glintCol = garden.palette.sunCore;
    for (let r = 0; r < 5; r++) {
      const rx = 50 + ((r * 67 + garden.elapsed * (8 + r)) % 270);
      const ry = baseRipY + r * 6;
      waterFxG
        .ellipse(rx, ry, 7 + Math.sin(garden.elapsed * 2 + r) * 2.5, 0.9)
        .fill({ color: glintCol, alpha: 0.22 });
    }
  } else if (activeBiome === "cliff") {
    const wispCol = garden.palette.night ? 0x2c3759 : garden.palette.cloud;
    for (let cIdx = 0; cIdx < 3; cIdx++) {
      const wx = ((garden.elapsed * (4.5 + cIdx * 1.5) + cIdx * 130) % (W + 100)) - 50;
      waterFxG.ellipse(wx, 156 + cIdx * 6, 36, 7).fill({ color: wispCol, alpha: 0.35 });
    }
  } else if (activeBiome === "zen") {
    const glowPulse = 0.22 + 0.1 * Math.sin(garden.elapsed * 2.4);
    waterFxG.circle(216, 169, 13).fill({ color: 0xfde68a, alpha: glowPulse });
  }
}

export function moveParticles(garden: Garden, dt: number) {
  const { motes, leaves } = garden;
  const moteVisible = !garden.state.withered;
  for (const m of motes) {
    m.g.visible = moteVisible;
    if (!moteVisible) continue;
    m.y -= m.vy * dt;
    if (m.y < 24) {
      m.y = 185;
      m.x = 32 + ((m.x + 73) % 286);
    }
    m.g.position.set(m.x + Math.sin(garden.elapsed * 1.4 + m.phase) * m.amp, m.y);
    m.g.alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(garden.elapsed * 2.2 + m.phase));
  }

  const leafWindMul = garden.state.windActive ? 1.85 : garden.state.zenMode ? 0.55 : 1.0;
  leaves.forEach((l, idx) => {
    if (idx >= 6 && idx < 8) {
      l.active = Boolean(garden.state.windActive);
    }
    if (!l.active) {
      l.g.visible = false;
      return;
    }
    l.g.visible = true;
    l.x += (l.vx * leafWindMul + Math.sin(garden.elapsed * 2.4 + l.spin) * 14) * dt;
    l.y += l.vy * dt;
    l.g.position.set(l.x, l.y);
    l.g.rotation = garden.elapsed * 2.2 + l.spin;

    if (idx < 8) {
      l.g.alpha = garden.state.withered ? 0.55 : garden.state.windActive ? 0.85 : 0.72;
      if (l.y > 220 || l.x > W + 30) {
        l.x = garden.state.windActive ? -10 + ((idx * 37) % 140) : 70 + ((idx * 41 + Math.round(garden.elapsed * 10)) % 180);
        l.y = 48 + (idx % 4) * 18;
      }
    } else {
      l.life -= dt * 0.45;
      l.g.alpha = Math.max(0, l.life);
      if (l.life <= 0 || l.y > 215) {
        l.active = false;
        l.g.visible = false;
      }
    }
  });
}

export function drawRaritySparkles(garden: Garden, dt: number) {
  const { sparklesG } = garden;
  if (garden.seedBurst > 0) garden.seedBurst = Math.max(0, garden.seedBurst - dt * 1.8);
  sparklesG.clear();
  if (!garden.state.withered && (garden.cachedTree.rarity !== null || garden.seedBurst > 0)) {
    const tScale = 0.34 + Math.pow(clamp((garden.visualM - 0.04) / 0.96, 0, 1), 0.72) * 0.68;
    if (garden.seedBurst > 0) {
      const burstR = 8 + (1 - garden.seedBurst) * 26;
      sparklesG.circle(0, -3, burstR).stroke({
        color: garden.cachedTree.rarity ? 0xf59e0b : garden.palette.foliageLight,
        width: 1.5,
        alpha: garden.seedBurst * 0.72,
      });
    }
    if (garden.cachedTree.rarity !== null) {
      const sparkleCount = garden.cachedTree.rarity === "Mythic" ? 14 : garden.cachedTree.rarity === "Epic" ? 10 : 6;
      const sparkleColors = garden.cachedTree.rarity === "Mythic"
        ? [0xfef08a, 0xfda4af, 0xffffff, 0xa7f3d0]
        : garden.cachedTree.rarity === "Epic"
          ? [0xe9d5ff, 0xfef08a, 0x67e8f9]
          : [0xfef08a, 0xfffbeb, 0xfde68a];
      for (let i = 0; i < sparkleCount; i++) {
        const phase = i * 1.37 + garden.cachedTree.seed * 0.01;
        const pulse = Math.max(0, Math.sin(garden.elapsed * (2.4 + (i % 3) * 0.7) + phase));
        if (pulse < 0.08) continue;
        let sx: number;
        let sy: number;
        if (garden.visualM < 0.08) {
          const ang = (i / sparkleCount) * Math.PI * 2 + garden.elapsed * 0.6;
          const rad = 10 + (i % 3) * 5;
          sx = Math.cos(ang) * rad;
          sy = -5 + Math.sin(ang) * rad * 0.65 - pulse * 5;
        } else {
          const wonderAnchor = garden.cachedTree.wonders[i % Math.max(1, garden.cachedTree.wonders.length)];
          if (wonderAnchor && garden.visualM >= wonderAnchor.appearM && i % 2 === 0) {
            sx = wonderAnchor.x * tScale + Math.sin(garden.elapsed * 1.4 + phase) * 8;
            sy = wonderAnchor.y * tScale - 4 + Math.cos(garden.elapsed * 1.7 + phase) * 6 - pulse * 3.5;
          } else {
            sx = Math.sin(phase * 1.7 + garden.elapsed * 0.35) * 48 * tScale;
            sy = (-26 - ((i * 17) % 72)) * tScale + Math.cos(garden.elapsed * 1.2 + phase) * 5 - pulse * 3.5;
          }
        }
        const col = sparkleColors[i % sparkleColors.length];
        drawSparkleStar(sparklesG, sx, sy, (1.8 + (i % 3) * 0.6) * (0.65 + 0.55 * pulse), col, pulse * 0.92);
      }
    }
  }
}
