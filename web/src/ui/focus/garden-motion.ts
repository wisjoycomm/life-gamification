import { clamp, lerpColor, tintTreeColor, WITHERED_COLORS } from "./garden-palette";
import { POOL } from "./garden-desert";
import { homeScene, viewOf } from "./garden-place";
import { COLOR_SHOWS, computeCelestial, FORM_SHOWS, isMysterySeed, mulberry32, shownRarity } from "./garden-pcg";
import { H, HERO_X, HERO_Y, LOOSE_LEAVES, placeOf, W, type Garden } from "./garden-scene";
import { drawButterfly, drawFallingLeafShape, drawSparkleStar, softGlow } from "./garden-shapes";
import { wonderWorldPoint } from "./garden-wonder-shapes";
import { drawAnimatedWonders } from "./garden-wonders";
import { gustAt } from "./garden-wind";
import { ease } from "./tree-crown";
import { lightsOf, type TreeSelf } from "./tree-self";
import { fallingShapeOf } from "./tree-still";
import { isDry, isWindy } from "./weather";
import { evalAdornmentLifecycle, evalShakeDropChance, stepFallingBody } from "./wonder-loops";

const motionScaleOf = (garden: Garden) => (garden.reducedMotion.matches ? 0.85 : 1);

/** After dark the motes are fireflies. */
const isFireflyTime = (garden: Garden) => garden.currentCelestial.daylight < 0.35;
/** They need damp ground: in the desert they live only at the water. */
const tooDry = (garden: Garden) => garden.state.biome === "desert" && viewOf(placeOf(garden)).id !== "oasis";

/** Motes, leaves, birds and the butterfly in the colors of the palette. */
export function drawParticlesStyle(garden: Garden) {
  const { motes, leaves, butterflyG, birds } = garden;
  const p = garden.palette;
  const fireflies = isFireflyTime(garden);
  const col = fireflies ? 0xe4f77a : p.mote;
  for (const m of motes) {
    m.g.clear();
    for (let i = 0; i < 12; i++) m.g.circle(0, 0, (fireflies ? 7.5 : 3.6) * (1 - i / 12.5) * m.scale).fill({ color: col, alpha: fireflies ? 0.02 + i * 0.007 : 0.012 + i * 0.006 });
    m.g.circle(0, 0, (fireflies ? 1.1 : 0.7) * m.scale).fill({ color: fireflies ? 0xfbffd6 : 0xfffbe6, alpha: 0.95 });
  }

  // Leaves in the air must not tell the color of a tree that is still a seed.
  const tree = garden.cachedTree, known = garden.visualM >= COLOR_SHOWS, shape = known ? fallingShapeOf(tree) : "oak";
  const [leafCol, altCol] = (known ? [tree.colors.foliage[2], tree.colors.foliage[3]] : [p.foliageMid, p.foliageLight])
    .map((color, i) => lerpColor(color, [WITHERED_COLORS.leaf, WITHERED_COLORS.leafDark][i], garden.wilt));
  leaves.forEach((l, idx) => {
    l.g.clear();
    drawFallingLeafShape(l.g, shape, 0, 0, 2.8, 0, idx % 3 === 0 ? altCol : leafCol, altCol, 0.88);
  });

  butterflyG.clear();
  drawButterfly(butterflyG, p.butterfly);

  for (const b of birds) {
    b.g.clear();
    // Thin at the tips of its wings and thick at the body, as a gull far away.
    const s = b.scale;
    for (const side of [-1, 1]) b.g.moveTo(side * 4.7 * s, -2.1 * s).quadraticCurveTo(side * 2.4 * s, -3.5 * s, 0, -0.5 * s).lineTo(0, 0.5 * s).quadraticCurveTo(side * 2 * s, -2.1 * s, side * 4.7 * s, -2.1 * s).fill({ color: p.bird, alpha: 0.66 });
    b.g.ellipse(0, 0.1 * s, 0.6 * s, 0.8 * s).fill({ color: p.bird, alpha: 0.66 });
  }
}

/** While the tree withers its leaves come off one by one, in the brown they have by then. */
export function shedLeaves(garden: Garden, dt: number) {
  const { art, treeBody, dynamicFalls } = garden;
  // As many as the crown loses: most of them in the second half, none from a tree that recovers.
  const dries = garden.husk > 0 && garden.husk < 0.85;
  if (garden.reviving || garden.wilt < 0.35 || garden.wilt >= 1 && !dries || garden.visualM < 0.16 || garden.reducedMotion.matches) return;
  garden.toShed += dt * (garden.wilt >= 1 ? 4 : 9) * garden.visualM;
  for (; garden.toShed >= 1 && dynamicFalls.length < 110 && art.leaves.length > 0; garden.toShed--) {
    const roll = Math.random(), leaf = art.leaves[Math.floor(roll * art.leaves.length)], [x, y] = wonderWorldPoint(leaf.x, leaf.y, treeBody.rotation);
    const color = lerpColor(leaf.sprite.tint, WITHERED_COLORS.leaf, 0.4);
    dynamicFalls.push({
      kind: "leaf", shape: fallingShapeOf(garden.cachedTree), x, y, vx: garden.currentWindVal * 32 + (Math.random() - 0.5) * 10, vy: 0, rot: leaf.rot, vrot: Math.random() * 4 - 2,
      groundY: 2.5 + Math.random() * 11, size: (2.3 + Math.random()) * art.scale, primary: color, secondary: lerpColor(color, 0xfffbeb, 0.2), center: 0xfffbeb,
      phase: roll * 6, age: 0, settled: false, bounces: 0, decay: 0,
    });
  }
}

/** A tap on the tree shakes leaves, petals and fruit loose. */
export function dropFromShake(garden: Garden) {
  const { scene, art, treeBody, knockedAdornments, leaves } = garden;
  if (garden.pendingRustle) {
    const origin = garden.pendingRustle;
    garden.pendingRustle = null;
    garden.shakeStress = clamp(garden.shakeStress + 0.52, 0, 2.4);

    if (garden.wilt < 0.5 && art.leaves.length > 0 && garden.visualM >= 0.16) {
      const tapLocalX = origin.screenSpace
        ? (origin.normX * garden.viewW - scene.position.x) / Math.max(0.01, scene.scale.x) - HERO_X
        : 0;
      const tapLocalY = origin.screenSpace
        ? (origin.normY * garden.viewH - scene.position.y) / Math.max(0.01, scene.scale.y) - HERO_Y
        : -52 * art.scale;
      const tapRng = mulberry32(
        ((Math.round(garden.elapsed * 1000) ^ garden.cachedTree.seed ^ Math.round(tapLocalX * 17 + tapLocalY * 31)) >>> 0) || 1,
      );

      // Whole-canopy leaf & petal shedding: closer clusters drop much more densely, distant branches still shed lightly
      const leafMatches: Array<{ idx: number; prox: number; wx: number; wy: number }> = [];
      for (let i = 0; i < art.leaves.length; i++) {
        const leaf = art.leaves[i];
        if (leaf.left <= 0.25) continue;
        const [wx, wy] = wonderWorldPoint(leaf.x, leaf.y, treeBody.rotation);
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
        const leaf = art.leaves[hit.idx];
        leaf.left = Math.max(0.12, leaf.left - (0.28 + 0.45 * hit.prox));
        leaf.wait = 4 + ((hit.idx * 3) % 5);
        if (garden.dynamicFalls.length >= 110) garden.dynamicFalls.shift();
        garden.dynamicFalls.push({
          kind: "leaf",
          shape: fallingShapeOf(garden.cachedTree),
          x: hit.wx + (tapRng() - 0.5) * 3,
          y: hit.wy + (tapRng() - 0.5) * 3,
          vx: clamp((hit.wx - tapLocalX) * 0.14, -14, 14) + garden.currentWindVal * 32 + (tapRng() - 0.5) * 8,
          vy: -3 + tapRng() * 6,
          rot: leaf.rot,
          vrot: (hit.idx % 2 === 0 ? 1 : -1) * (1.8 + (k % 4) * 0.45),
          groundY: 2.5 + ((hit.idx * 7) % 10) * 1.1,
          size: (2.3 + (hit.idx % 3) * 0.45) * art.scale,
          primary: leaf.sprite.tint,
          secondary: lerpColor(leaf.sprite.tint, 0xfffbeb, 0.28),
          center: 0xfffbeb,
          phase: hit.idx * 1.13,
          age: 0,
          settled: false,
          bounces: 0,
          decay: 0,
        });
      }

      // Whole-canopy flower & fruit detachment right from exact branch coordinates
      if (garden.cachedTree.adornments.length > 0) {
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
          let liveScale = ease(ad.appearM, ad.appearM + 0.07, garden.visualM);
          let liveRot = ad.rot;
          let budMix = 0;
          if (postMatureNow) {
            const lc = evalAdornmentLifecycle(curLoopTime, i, garden.cachedTree.seed, ad.kind);
            if (!lc.onBranch || lc.scale <= 0.05 || lc.alpha <= 0.02) continue;
            liveScale = lc.scale;
            liveRot = ad.rot + lc.rotOffset;
            budMix = lc.budMix;
          }
          const place = art.placeOf(garden.cachedTree, ad);
          const [wx, wy] = wonderWorldPoint(place.x, place.y, treeBody.rotation);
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
            size: Math.max(1.8, ad.r * art.scale * chosen.scale),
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
    } else if (garden.visualM >= COLOR_SHOWS) {
      const tapSceneX = origin.normX * W;
      const tapSceneY = origin.normY * H;
      let spawned = 0;
      for (let i = LOOSE_LEAVES; i < leaves.length && spawned < 6; i++) {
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
  const { art, knockedAdornments } = garden;
  for (const leaf of art.leaves) {
    if (leaf.wait > 0) leaf.wait = Math.max(0, leaf.wait - loopDt);
    else if (leaf.left < 1) leaf.left = Math.min(1, leaf.left + loopDt / 22);
  }
  if (knockedAdornments.size > 0) {
    for (const [adIdx, rem] of knockedAdornments) {
      const nextRem = rem - loopDt;
      if (nextRem <= 0) {
        knockedAdornments.delete(adIdx);
        garden.refreshAdornments = true;
      } else {
        knockedAdornments.set(adIdx, nextRem);
      }
    }
  }
}

/** Returns the strength of the breeze, for all that sways with the tree. */
export function swayTree(garden: Garden, dt: number, speedMul: number) {
  const { treeBody, art } = garden;
  const windActive = isWindy(garden.state.weather);
  const motionScale = motionScaleOf(garden);

  // The whole tree bends from its foot, so that branches and leaves stay together.
  const windBoost = windActive ? 1.65 : garden.state.zenMode ? 0.78 : 1.05;
  const breezeWave = (0.82 + 0.48 * Math.sin(garden.elapsed * 0.58)) * windBoost * motionScale;
  const wind = (Math.sin(garden.elapsed * 1.45) * 0.036 + Math.sin(garden.elapsed * 2.8) * 0.014) * breezeWave + Math.sin(garden.elapsed * 11) * garden.gust * 0.05;
  garden.currentWindVal = wind;
  // A gust that runs over the grass takes the crown along, clump after clump.
  const foot = gustAt(HERO_X, HERO_Y, garden.elapsed);
  treeBody.rotation = wind * 0.34 + (foot - 0.3) * 0.011 * breezeWave;

  // On top of that each clump nods, its leaves tremble, and the twigs of a willow swing behind the wind.
  const nod = (0.3 + garden.gust * 0.7) * breezeWave;
  const pushes = art.clumps.map(({ view, x, y, r, feather }, i) => {
    const push = gustAt(HERO_X + x, HERO_Y, garden.elapsed - 0.15) * breezeWave;
    const swing = Math.sin(garden.elapsed * 1.7 + i * 1.9) * nod + push * (0.7 + Math.min(1.1, -y / 90));
    if (feather) {
      view.position.set(x, y);
      view.rotation = (swing * 0.9 + Math.sin(garden.elapsed * 2.3 + i) * nod * 0.5) / Math.max(18, r);
      return push;
    }
    view.position.set(x + swing, y + Math.cos(garden.elapsed * 1.3 + i * 2.3) * nod * 0.5 + push * 0.4);
    view.rotation = swing / Math.max(12, r) * 0.7;
    return push;
  });
  const tremble = 0.03 + Math.abs(wind) * 0.6;
  art.leaves.forEach(({ sprite, rot, clump }, i) => { sprite.rotation = rot + Math.sin(garden.elapsed * (2.9 + (i % 5) * 0.5) + i * 0.91) * (tremble + pushes[clump] * 0.09); });
  for (const { sprite, phase, length } of art.strands) {
    sprite.rotation = -wind * 1.5 - foot * 0.09 * breezeWave - Math.sin(garden.elapsed * 2.1 + phase) * (2.4 + garden.gust * 5) / Math.max(24, length);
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
    const hasWarmWonder = garden.cachedTree.wonders.some(
      (w) => w.kind === "fairy_house" || w.kind === "fairy_lanterns" || w.kind === "glow_mushrooms",
    );
    const lightCol = lerpColor(garden.currentCelestial.kind === "sun"
      ? lerpColor(garden.palette.sunCore, 0xffd6a5, garden.currentCelestial.twilight * 0.65)
      : (garden.palette.night ? 0xdbeafe : 0xe2e8f0), 0xd6d3cd, garden.wilt);
    // Under clouds the light has no color of its own.
    const cloudy = garden.air.gloom * 0.75;
    const ambientCol = lerpColor(lerpColor(0x9cb3d1, 0x6b7aa1, nightMix * 0.72), 0xa8a29e, garden.wilt);
    const rimCol = garden.currentCelestial.kind === "sun"
      ? lerpColor(garden.palette.sunHalo, 0xfef08a, 0.45)
      : 0xbfdbfe;
    treeLighting.update({
      lightDir: [lx, ly, 0.58],
      lightColor: lerpColor(lightCol, 0xb9c4d2, cloudy),
      ambientColor: ambientCol,
      rimColor: lerpColor(rimCol, 0xaab8ca, cloudy),
      nightFactor: nightMix,
      pointColor: 0xfde68a,
      pointStrength: nightMix * 0.16 + (hasWarmWonder ? 0.35 + nightMix * 0.32 : 0) * (1 - garden.wilt),
    });
  }
}

export function swayForestAndGrass(garden: Garden, breezeWave: number) {
  const { farForestLayer, backGrassField, frontGrassField } = garden;
  const windActive = isWindy(garden.state.weather);
  const motionScale = motionScaleOf(garden);

  farForestLayer.x = HERO_X + Math.sin(garden.elapsed * 0.85) * 0.7 * motionScale;
  for (const comp of garden.companions) {
    comp.sprite.rotation = Math.sin(garden.elapsed * 1.15 + comp.swayOffset) * comp.swayAmp * breezeWave + Math.sin(garden.elapsed * 9 + comp.swayOffset) * garden.gust * comp.swayAmp;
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

/** The way of a breath of wind: a long soft wave, and on some a curl at the end. Made once, as points around (0, 0). */
const BREATHS = Array.from({ length: 5 }, (_, i) => {
  const points: { x: number; y: number }[] = [];
  let x = 0, y = 0, turn = 0;
  for (let k = 0; k < 64; k++) {
    const curl = i % 2 === 0 ? Math.max(0, k - 46) : 0;
    turn = curl > 0 ? turn - 0.15 - curl * 0.014 : Math.sin(k * 0.13 + i * 1.7) * 0.34;
    const step = curl > 0 ? 3.4 - curl * 0.1 : 3.4;
    x += Math.cos(turn) * step;
    y += Math.sin(turn) * step;
    points.push({ x, y });
  }
  return points;
});

/** Thin strands of air. Each runs along its way with a pointed head and tail, and then another one starts elsewhere. */
export function drawBreeze(garden: Garden) {
  const { windRibbonsG, elapsed } = garden;
  const windActive = isWindy(garden.state.weather), motionScale = motionScaleOf(garden);
  windRibbonsG.clear();
  if (garden.wilt >= 1 || !windActive && garden.state.zenMode) return;
  const color = lerpColor(0xaec4ee, 0xffffff, garden.currentCelestial.daylight), long = 38;
  for (let i = 0; i < (windActive ? 5 : 3); i++) {
    const seconds = (windActive ? 5.2 : 8) + i * 1.3, run = elapsed / seconds + i * 0.37, turn = Math.floor(run);
    const roll = Math.sin(turn * 12.9898 + i * 78.233) * 43758.5453, place = roll - Math.floor(roll);
    const left = -70 + place * 210, top = 22 + ((i * 53 + turn * 31) % 140), points = BREATHS[(i + turn) % BREATHS.length];
    const head = (run - turn) * (points.length + long), strength = ((windActive ? 0.62 : 0.4) + garden.gust * 0.2) * motionScale * (1 - garden.wilt);
    // One ribbon, thin at both ends. Many short lines would show a bead at every joint.
    const upper: number[] = [], lower: number[] = [];
    for (let k = Math.max(0, Math.ceil(head - long)); k < Math.min(points.length, head); k++) {
      const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)], far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const thin = 0.08 + 0.5 * Math.sin(clamp((head - k) / long, 0, 1) * Math.PI) * Math.min(1, (points.length - k) / 8, (k + 1) / 8), x = left + points[k].x, y = top + points[k].y;
      const nx = (-(b.y - a.y) / far) * thin, ny = ((b.x - a.x) / far) * thin;
      upper.push(x + nx, y + ny);
      lower.unshift(x - nx, y - ny);
    }
    // It fades in and out, for the ribbon has one strength over its whole length.
    const fade = Math.min(1, head / long, (points.length + long - head) / long);
    if (upper.length > 4) windRibbonsG.poly([...upper, ...lower]).fill({ color, alpha: strength * 0.8 * fade });
  }
}

export function drawWaterGlints(garden: Garden) {
  const { waterFxG, elapsed, currentCelestial: { x: lightX, daylight }, cachedMeadow: { farY }, air } = garden;
  const place = placeOf(garden), view = viewOf(place), biome = homeScene(place), glint = garden.palette.sunCore;
  waterFxG.clear();
  if (view.id === "oasis") {
    for (let i = 0; i < 26; i++) {
      const life = elapsed * (0.5 + (i % 7) * 0.07) + i * 0.618, shine = Math.sin((life % 1) * Math.PI) ** 2, u = Math.sin(Math.floor(life) * 12.9898 + i * 78.233), v = Math.sin(i * 2.4) * Math.sqrt(1 - u * u);
      waterFxG.ellipse(HERO_X + u * POOL.wide * 0.84, POOL.y + v * POOL.high * 0.8, 1.9 * (0.4 + shine), 0.34).fill({ color: glint, alpha: shine * 0.8 * (1 - air.gloom * 0.75) });
    }
  }
  if (view.water || biome === "lake" || biome === "beach" || biome === "bay") {
    // Sparks come and go on the ripples, most of them under the sun or the moon.
    const [top, deep] = view.water ?? [farY + 13, biome === "beach" ? 22 : 26];
    for (let i = 0; i < 54; i++) {
      const life = elapsed * (0.5 + (i % 7) * 0.07) + i * 0.618, turn = Math.floor(life), shine = Math.sin((life - turn) * Math.PI) ** 2;
      const a = Math.sin(turn * 12.9898 + i * 78.233) * 43758.5453, b = a - Math.floor(a), c = (b * 97.13) % 1, t = (i * 0.381) % 1;
      const y = top + t * deep, x = i % 3 ? lightX + (b - c) * (30 + t * 40) : -80 + b * (W + 160);
      if (biome !== "beach" && biome !== "bay" && y > garden.shape.bank(x) - 2) continue;
      waterFxG.ellipse(x, y, (0.8 + t * 2.4) * (0.4 + shine), 0.2 + t * 0.35).fill({ color: glint, alpha: shine * (i % 3 ? 0.85 : 0.5) * (1 - air.gloom * 0.75) });
    }
  }
  if (biome === "beach") {
    // Three waves roll in. Each gets higher, breaks into foam at the sand and fades.
    for (let wave = 0; wave < 3; wave++) {
      const t = (elapsed * 0.075 + wave / 3) % 1, away = (1 - t) ** 1.5 * 17 - 1.5, strength = Math.min(1, t * 3) * Math.min(1, (1 - t) * 5) * (0.45 + 0.55 * daylight);
      for (let x = -160; x < W + 160; x += 9) {
        const yAt = (at: number) => garden.shape.tide(at) - away + Math.sin(at * 0.05 + wave * 2 + elapsed * 0.2) * (0.6 + away * 0.06), swell = 0.6 + 0.4 * Math.sin(x * 0.043 + wave * 3.1);
        waterFxG.moveTo(x, yAt(x)).lineTo(x + 9.3, yAt(x + 9.3)).stroke({ color: 0xffffff, width: (0.35 + t * 1.5) * swell, alpha: strength * 0.8 * swell })
          .moveTo(x, yAt(x) + 0.9 + t).lineTo(x + 9.3, yAt(x + 9.3) + 0.9 + t).stroke({ color: 0x2f8496, width: 0.5 + t * 0.8, alpha: strength * 0.24 });
      }
    }
  } else if (biome === "cliff") {
    // Shreds of cloud drift past below the ledge.
    const wisp = lerpColor(0x6f83b4, garden.palette.cloud, daylight);
    for (let i = 0; i < 6; i++) {
      const x = ((elapsed * (3.5 + i * 0.8) + i * 97) % (W + 300)) - 150, y = farY + 19 + (i * 7) % 26, wide = 30 + (i * 17) % 30;
      for (const part of [1, 0.8, 0.6, 0.42, 0.26]) waterFxG.ellipse(x + (1 - part) * 9, y - (1 - part) * 1.5, wide * part, wide * 0.15 * part).fill({ color: wisp, alpha: 0.09 });
    }
  } else if (biome === "zen") {
    const pulse = 0.8 + 0.2 * Math.sin(elapsed * 2.4) * Math.sin(elapsed * 0.9);
    for (const r of [16, 11, 7, 4]) waterFxG.circle(garden.shape.lanternX, 169, r).fill({ color: 0xfde68a, alpha: pulse * (0.05 + (1 - daylight) * 0.11) });
  }
}

export function moveParticles(garden: Garden, dt: number) {
  const { motes, leaves } = garden;
  const alive = 1 - garden.wilt, moteVisible = alive > 0 && isDry(garden.air);
  const fireflies = isFireflyTime(garden), none = fireflies && tooDry(garden);
  for (const [i, m] of motes.entries()) {
    m.g.visible = moteVisible && !none;
    if (!m.g.visible) continue;
    if (fireflies) {
      // They wander low over the grass and blink each in its own time.
      const t = garden.elapsed * (0.22 + (i % 3) * 0.05) + m.phase * 3;
      m.g.position.set(24 + ((i * 53) % 300) + Math.sin(t) * 26 + Math.sin(t * 2.3) * 7, 148 + ((i * 29) % 72) + Math.cos(t * 1.6) * 12);
      m.g.alpha = Math.max(0.05, Math.sin(garden.elapsed * (1.1 + (i % 4) * 0.2) + m.phase)) ** 0.6 * alive;
      continue;
    }
    m.y -= m.vy * dt;
    if (m.y < 24) {
      m.y = 185;
      m.x = 32 + ((m.x + 73) % 286);
    }
    m.g.position.set(m.x + Math.sin(garden.elapsed * 1.4 + m.phase) * m.amp, m.y);
    m.g.alpha = (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(garden.elapsed * 2.2 + m.phase))) * alive;
  }

  // The larger the crown, the more leaves come off. A seed has none to lose: only a strong wind brings some along.
  const { clumps } = garden.art, windActive = isWindy(garden.state.weather), wind = windActive ? 1.85 : garden.state.zenMode ? 0.55 : 1;
  const count = windActive ? LOOSE_LEAVES : garden.visualM < COLOR_SHOWS ? 0 : Math.ceil(6 * garden.visualM);
  leaves.forEach((l, i) => {
    const loose = i < LOOSE_LEAVES;
    if (!l.active && i < count && garden.elapsed > i * 1.4) {
      l.active = true;
      const clump = clumps[Math.floor(garden.elapsed * 7 + i * 5) % Math.max(1, clumps.length)];
      [l.x, l.y] = !clump || windActive && i % 2 === 1 ? [-10 + ((i * 37) % 140), 48 + (i % 4) * 18] : [HERO_X + clump.x + clump.r * Math.sin(garden.elapsed + i), HERO_Y + clump.y];
    }
    l.g.visible = l.active;
    if (!l.active) return;
    const flies = l.y < HERO_Y + 5 + ((i * 7) % 5) * 5;
    if (flies) {
      // It rocks like a small boat, and a gust carries it off.
      const gust = gustAt(l.x, l.y, garden.elapsed), rock = garden.elapsed * 2.4 + l.spin;
      l.x += (l.vx * wind * (0.45 + 1.5 * gust) + Math.sin(rock) * 16) * dt;
      l.y += l.vy * (0.75 + 0.5 * Math.abs(Math.cos(rock)) - 0.55 * gust) * dt;
      l.g.rotation = Math.sin(rock) * 0.9 + l.spin;
      l.g.scale.x = 0.35 + 0.65 * Math.abs(Math.cos(garden.elapsed * 1.7 + l.spin * 2));
    }
    l.g.position.set(l.x, l.y);
    // On the ground it fades, and the next one comes off.
    const stays = flies && i < count && l.x < W + 30;
    l.life = clamp(l.life + (stays ? dt : -0.45 * dt), 0, 1);
    l.g.alpha = l.life * (!loose ? 1 : 0.55 + (windActive ? 0.3 : 0.17) * alive);
    l.active = stays || l.life > 0;
  });
}

/** What floats around a rare tree with a self of its own. It falls, rises or circles, or does something between them. */
function drawAura(g: Garden["sparklesG"], self: TreeSelf, reach: number, scale: number, elapsed: number, strength: number) {
  const { aura } = self, lights = lightsOf(self), high = 104 * scale;
  for (let i = 0; i < aura.count; i++) {
    const roll = (i * 0.618) % 1, life = (elapsed * aura.speed * (0.7 + roll * 0.6) + roll) % 1, shown = Math.sin(life * Math.PI) * strength;
    if (shown < 0.03) continue;
    const turn = i * 2.4 + elapsed * aura.speed * 3.2, up = aura.rise < 0 ? 1 - life : life;
    const drift = { x: Math.sin(i * 12.9) * reach * 0.95, y: -6 - high * (0.5 + (up - 0.5) * (0.35 + 0.65 * Math.abs(aura.rise))) };
    const circle = { x: Math.cos(turn) * reach * (0.8 + roll * 0.3), y: -high * 0.55 + Math.sin(turn) * high * 0.24 };
    const x = drift.x + (circle.x - drift.x) * aura.swirl + Math.sin(elapsed * 0.9 + i * 1.7) * aura.sway, y = drift.y + (circle.y - drift.y) * aura.swirl;
    const color = lights[i % 3], size = aura.size * (0.75 + roll * 0.5);
    softGlow(g, x, y, 4.6 * size, color, shown * 0.55);
    // Each tree has its own share of petals, leaves, glints and plain lights.
    const form = (aura.form + roll * 0.4) % 1;
    if (form < 0.3) drawFallingLeafShape(g, "petal", x, y, 1.5 * size, elapsed * 0.8 + i, color, lights[(i + 1) % 3], shown * 0.9);
    else if (form < 0.55) drawFallingLeafShape(g, "willow", x, y, 1.6 * size, elapsed * 0.6 + i * 2, color, lights[(i + 1) % 3], shown * 0.9);
    else if (form < 0.75) drawSparkleStar(g, x, y, 1.9 * size, color, shown * 0.85);
    else g.circle(x, y, 0.62 * size).fill({ color: 0xfffdf2, alpha: shown * 0.95 });
  }
}

export function drawRaritySparkles(garden: Garden, dt: number) {
  const { sparklesG } = garden;
  if (garden.seedBurst > 0) garden.seedBurst = Math.max(0, garden.seedBurst - dt * 1.8);
  sparklesG.clear();
  // A rare form sparkles when it shows itself. A Mystery Seed is known to be one from the start.
  const rarity = shownRarity(garden.cachedTree, garden.visualM)?.rarity ?? (isMysterySeed(garden.cachedTree.seed) ? "Epic" : null);
  if (garden.wilt < 1 && (rarity !== null || garden.seedBurst > 0)) {
    const { scale: tScale, reach } = garden.art;
    if (garden.seedBurst > 0) {
      const burstR = 8 + (1 - garden.seedBurst) * 26;
      sparklesG.circle(0, -3, burstR).stroke({
        color: garden.palette.foliageLight,
        width: 1.5,
        alpha: garden.seedBurst * 0.72,
      });
    }
    if (rarity !== null) {
      const { self } = garden.cachedTree;
      const sparkleCount = Math.round((rarity === "Mythic" ? 14 : rarity === "Epic" ? 10 : 6) * (self?.aura.glitter ?? 1));
      if (self && garden.visualM >= FORM_SHOWS && !garden.reducedMotion.matches) drawAura(sparklesG, self, reach, tScale, garden.elapsed, (1 - garden.wilt) * ease(FORM_SHOWS, FORM_SHOWS + 0.12, garden.visualM));
      const sparkleColors = self ? lightsOf(self) : rarity === "Mythic"
        ? [0xfef08a, 0xfda4af, 0xffffff, 0xa7f3d0]
        : rarity === "Epic"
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
            sx = Math.sin(phase * 1.7 + garden.elapsed * 0.35) * reach * 0.9;
            sy = (-26 - ((i * 17) % 72)) * tScale + Math.cos(garden.elapsed * 1.2 + phase) * 5 - pulse * 3.5;
          }
        }
        const col = sparkleColors[i % sparkleColors.length];
        drawSparkleStar(sparklesG, sx, sy, (1.8 + (i % 3) * 0.6) * (0.65 + 0.55 * pulse), col, pulse * 0.92 * (1 - garden.wilt));
      }
    }
  }
}
