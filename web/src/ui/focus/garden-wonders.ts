import { clamp, lerpColor, tintTreeColor } from "./garden-palette";
import type { TreeWonder } from "./garden-pcg";
import type { Garden } from "./garden-scene";
import { drawFallingLeafShape, drawFlower, drawFruit, drawRotatedDab } from "./garden-shapes";
import { drawAnimatedTreeWonder, wonderWorldPoint } from "./garden-wonder-shapes";
import { evalAdornmentLifecycle, evalLeafTurnover } from "./wonder-loops";

function drawTendrils(garden: Garden, windVal: number, gustVal: number) {
  const { tendrilsG } = garden;
  // Root-pinned willow tendrils: top stays locked to branch point, mid & tip drape naturally in wind
  if (!garden.state.withered && garden.cachedTree.tendrils.length > 0) {
    const vineMidCol = tintTreeColor(garden.cachedTree.colors.foliage[1], garden.currentNightShade, garden.currentMistShift);
    const vineLightCol = tintTreeColor(garden.cachedTree.colors.foliage[2], garden.currentNightShade, garden.currentMistShift);
    const postMatureTurn = garden.visualM >= 0.995;
    for (let vi = 0; vi < garden.cachedTree.tendrils.length; vi++) {
      const vine = garden.cachedTree.tendrils[vi];
      if (garden.visualM < vine.appearM) continue;
      const vt = clamp((garden.visualM - vine.appearM) / 0.22, 0, 1);
      const vx = vine.x * garden.currentTreeScale;
      const vy = vine.y * garden.currentTreeScale;
      const len = vine.length * garden.currentTreeScale * vt;
      const swayTip = windVal * 95 + Math.sin(garden.elapsed * 2.1 + vine.phase) * (2.6 + gustVal * 5);
      const cpx = vx + swayTip * 0.42;
      const cpy = vy + len * 0.56;
      const ex = vx + swayTip;
      const ey = vy + len - Math.abs(swayTip) * 0.14;
      const leafCol = postMatureTurn && vi % 7 === 0
        ? tintTreeColor(0xe5a238, garden.currentNightShade, garden.currentMistShift)
        : vineLightCol;

      tendrilsG
        .moveTo(vx, vy)
        .quadraticCurveTo(cpx, cpy, ex, ey)
        .stroke({ color: vineMidCol, width: 1.25, cap: "round", alpha: 0.85 });

      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const st = 0.22 + sIdx * 0.23;
        const u = 1 - st;
        const lx = u * u * vx + 2 * u * st * cpx + st * st * ex;
        const ly = u * u * vy + 2 * u * st * cpy + st * st * ey;
        const side = sIdx % 2 === 0 ? -1 : 1;
        drawRotatedDab(tendrilsG, lx + side * 1.4, ly, 1.35, 3.0, side * 0.35 + swayTip * 0.04, leafCol, 0.86);
      }
    }
  }
}

function turnLeaves(garden: Garden, timeSec: number, windVal: number) {
  const { treeBody, crownRig, wonderActorsG } = garden;
  const postMature = garden.visualM >= 0.995 && !garden.state.withered;
  const amberLeaf = tintTreeColor(0xe5a238, garden.currentNightShade, garden.currentMistShift);
  const youngSprout = tintTreeColor(0xa6d96a, garden.currentNightShade, garden.currentMistShift);

  // Update canopy cluster scale, alpha, and spring sprout regrowth tint across all stages
  if (!garden.state.withered && garden.canopyLeafSprites.length > 0) {
    const tree = garden.cachedTree;
    for (let i = 0; i < garden.canopyLeafSprites.length; i++) {
      const entry = garden.canopyLeafSprites[i];
      const shedScale = entry.shedRecovery;
      const shedSproutMix = shedScale < 0.96 ? clamp((1 - shedScale) * 1.15, 0, 0.88) : 0;
      if (postMature) {
        const turn = evalLeafTurnover(timeSec, i, tree.seed);
        let nextTint = entry.baseColor;
        if (turn.autumnMix > 0.02) {
          nextTint = lerpColor(nextTint, amberLeaf, turn.autumnMix * 0.82);
        } else if (turn.sproutMix > 0.02 || shedSproutMix > 0.02) {
          nextTint = lerpColor(nextTint, youngSprout, Math.max(turn.sproutMix * 0.72, shedSproutMix * 0.72));
        }
        entry.sprite.tint = nextTint;
        const totalScale = Math.max(0.08, turn.scale * shedScale);
        entry.sprite.scale.set(entry.baseScaleX * totalScale, entry.baseScaleY * totalScale);
        entry.sprite.alpha = entry.baseAlpha * clamp(0.18 + shedScale * 0.82, 0.18, 1);
        if (turn.stage === "shed" && turn.shedDrop > 0.01 && i % 2 === 0 && shedScale > 0.45) {
          const [wx, wy] = wonderWorldPoint(
            "crown",
            entry.baseX,
            entry.baseY,
            garden.currentCrownPivotX,
            garden.currentCrownPivotY,
            treeBody.rotation,
            crownRig.rotation,
          );
          const dropDist = (26 + ((i * 7) % 18)) * turn.shedDrop;
          const lx = wx + Math.sin(turn.shedDrop * Math.PI * 3 + i) * 7 + windVal * 60 * turn.shedDrop;
          const ly = Math.min(5.5, wy + dropDist);
          const fadeOut = clamp((turn.shedDrop - 0.55) / 0.45, 0, 1);
          const alpha = (1 - fadeOut) * 0.86;
          if (alpha > 0.04) {
            drawFallingLeafShape(
              wonderActorsG,
              entry.isBlossom ? "petal" : tree.species,
              lx,
              ly,
              2.5 * garden.currentTreeScale,
              turn.shedDrop * 5 + i,
              amberLeaf,
              youngSprout,
              alpha,
            );
          }
        }
      } else {
        entry.sprite.tint = shedSproutMix > 0.02
          ? lerpColor(entry.baseColor, youngSprout, shedSproutMix * 0.72)
          : entry.baseColor;
        entry.sprite.scale.set(entry.baseScaleX * shedScale, entry.baseScaleY * shedScale);
        entry.sprite.alpha = entry.baseAlpha * clamp(0.18 + shedScale * 0.82, 0.18, 1);
      }
    }
  }
}

function drawAdornments(garden: Garden, timeSec: number) {
  const { knockedAdornments, blossomsG, treeBody, crownRig, wonderActorsG } = garden;
  const postMature = garden.visualM >= 0.995 && !garden.state.withered;
  const youngSprout = tintTreeColor(0xa6d96a, garden.currentNightShade, garden.currentMistShift);

  if (postMature || (!garden.state.withered && (knockedAdornments.size > 0 || garden.refreshPreMatureAdornments))) {
    garden.refreshPreMatureAdornments = false;
    // Redraw blossomsG adornments dynamically (preserving glowOrbs cleanly!)
    blossomsG.clear();
    const tree = garden.cachedTree;

    // Flower/fruit bud -> ripe -> mass-based drop & bounce -> soil decay -> rebirth
    for (let i = 0; i < tree.adornments.length; i++) {
      const ad = tree.adornments[i];
      if (garden.visualM < ad.appearM) continue;
      const knockRem = knockedAdornments.get(i);
      if (knockRem !== undefined && knockRem >= 4) continue;
      const regrowFactor = knockRem !== undefined ? clamp(1 - knockRem / 4, 0.2, 1) : 1;
      const regrowBudMix = knockRem !== undefined ? 1 - regrowFactor : 0;

      if (!postMature) {
        const pop = clamp((garden.visualM - ad.appearM) / 0.16, 0.25, 1) * regrowFactor;
        const ax = ad.x * garden.currentTreeScale;
        const ay = ad.y * garden.currentTreeScale;
        const ar = ad.r * garden.currentTreeScale * pop;
        let colA = tintTreeColor(ad.color, garden.currentNightShade, garden.currentMistShift);
        let colB = tintTreeColor(ad.secondary, garden.currentNightShade, garden.currentMistShift);
        const colC = tintTreeColor(ad.center, garden.currentNightShade, garden.currentMistShift);
        if (regrowBudMix > 0.02) {
          colA = lerpColor(colA, youngSprout, regrowBudMix * 0.65);
          colB = lerpColor(colB, youngSprout, regrowBudMix * 0.55);
        }
        if (ad.kind === "flower") {
          drawFlower(blossomsG, ax, ay, ar, ad.rot, colA, colB, colC, 0.96);
        } else {
          drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98);
        }
        continue;
      }

      const lc = evalAdornmentLifecycle(timeSec, i, tree.seed, ad.kind);
      if (lc.stage === "rest" || lc.alpha <= 0.02 || lc.scale <= 0.05) continue;
      const ax = ad.x * garden.currentTreeScale;
      const ay = ad.y * garden.currentTreeScale;
      const ar = ad.r * garden.currentTreeScale * lc.scale * regrowFactor;
      let colA = tintTreeColor(ad.color, garden.currentNightShade, garden.currentMistShift);
      let colB = tintTreeColor(ad.secondary, garden.currentNightShade, garden.currentMistShift);
      let colC = tintTreeColor(ad.center, garden.currentNightShade, garden.currentMistShift);
      const budBlend = Math.max(lc.budMix, regrowBudMix);
      if (budBlend > 0.02) {
        colA = lerpColor(colA, youngSprout, budBlend * 0.65);
        colB = lerpColor(colB, youngSprout, budBlend * 0.55);
      } else if (lc.decayMix > 0.02) {
        colA = lerpColor(colA, 0x5c4734, lc.decayMix * 0.78);
        colB = lerpColor(colB, 0x453526, lc.decayMix * 0.78);
        colC = lerpColor(colC, 0x3b2d20, lc.decayMix * 0.78);
      }

      if (lc.onBranch) {
        if (ad.kind === "flower") {
          drawFlower(blossomsG, ax, ay, ar, ad.rot + lc.rotOffset, colA, colB, colC, 0.96 * lc.alpha);
        } else {
          drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98 * lc.alpha);
        }
      } else {
        const [wx, wy] = wonderWorldPoint(
          "crown",
          ax,
          ay,
          garden.currentCrownPivotX,
          garden.currentCrownPivotY,
          treeBody.rotation,
          crownRig.rotation,
        );
        const restY = 2.0 + (i % 5) * 1.3;
        const px = wx + lc.driftX * garden.currentTreeScale;
        const py = wy + (restY - wy) * lc.dropT - lc.bounceY * garden.currentTreeScale;
        if (ad.kind === "flower") {
          drawFlower(wonderActorsG, px, py, ar, ad.rot + lc.rotOffset, colA, colB, colC, 0.95 * lc.alpha);
        } else {
          drawFruit(wonderActorsG, px, py, ar, colA, colB, colC, 0.96 * lc.alpha);
        }
        if (lc.stage === "decay" && lc.decayMix < 0.85) {
          const sporeY = py - lc.decayMix * 11 * garden.currentTreeScale;
          wonderActorsG.circle(px + Math.sin(i + timeSec * 2) * 2, sporeY, 0.85).fill({
            color: 0xd9f99d,
            alpha: (1 - lc.decayMix) * 0.45,
          });
        }
      }
    }

    // Re-render glowOrbs on canopy cleanly
    for (const orb of tree.glowOrbs) {
      if (garden.visualM < orb.appearM) continue;
      const pop = clamp((garden.visualM - orb.appearM) / 0.16, 0.25, 1);
      const ox = orb.x * garden.currentTreeScale;
      const oy = orb.y * garden.currentTreeScale;
      const r = orb.r * garden.currentTreeScale * pop;
      const col = tintTreeColor(orb.color, garden.currentNightShade, garden.currentMistShift);
      if (orb.stemLen && orb.stemLen > 0) {
        blossomsG
          .moveTo(ox, oy - orb.stemLen * garden.currentTreeScale * pop)
          .lineTo(ox, oy)
          .stroke({ color: garden.currentBarkHi, width: 0.9, cap: "round", alpha: 0.65 });
      }
      blossomsG
        .circle(ox, oy, r * 2.4)
        .fill({ color: col, alpha: 0.20 })
        .circle(ox, oy, r * 1.45)
        .fill({ color: col, alpha: 0.45 })
        .circle(ox, oy, Math.max(1.1, r * 0.72))
        .fill({ color: 0xfffbeb, alpha: 0.95 });
    }
  }
}

function drawWonders(garden: Garden, timeSec: number, windVal: number, gustVal: number) {
  const { wondersGroundG, wondersTrunkG, wondersCrownG, wonderActorsG, treeBody, crownRig } = garden;
  const m = garden.visualM;
  for (let i = 0; i < garden.cachedTree.wonders.length; i++) {
    const wonder = garden.cachedTree.wonders[i];
    if (m < wonder.appearM) continue;
    const pop = clamp((m - wonder.appearM) / 0.16, 0.25, 1);
    const scaledWonder: TreeWonder = {
      ...wonder,
      x: wonder.x * garden.currentTreeScale,
      y: wonder.y * garden.currentTreeScale,
      scale: wonder.scale * garden.currentTreeScale,
    };
    const anchorG = wonder.attach === "ground"
      ? wondersGroundG
      : wonder.attach === "trunk"
        ? wondersTrunkG
        : wondersCrownG;
    drawAnimatedTreeWonder(
      anchorG,
      wonderActorsG,
      scaledWonder,
      pop,
      garden.currentNightFactor,
      garden.currentBarkShadow,
      garden.currentBarkHi,
      timeSec,
      windVal,
      gustVal,
      (garden.cachedTree.seed % 97) + i * 1.37,
      garden.currentCrownPivotX,
      garden.currentCrownPivotY,
      treeBody.rotation,
      crownRig.rotation,
    );
  }
}

function drawFallingBodies(garden: Garden) {
  const { wonderActorsG } = garden;
  // Draw interactive mass-physics falling leaves, blossoms, and heavy fruits
  for (const b of garden.dynamicFalls) {
    const decayEase = b.decay > 0.35 ? clamp((b.decay - 0.35) / 0.65, 0, 1) : 0;
    const alpha = (1 - decayEase) * (b.kind === "fruit" ? 0.98 : b.kind === "flower" ? 0.95 : 0.88);
    if (alpha <= 0.03) continue;
    const sizeScale = 1 - b.decay * 0.45;
    let colA = b.primary;
    let colB = b.secondary;
    let colC = b.center;
    if (b.decay > 0.05) {
      colA = lerpColor(colA, 0x5c4734, b.decay * 0.78);
      colB = lerpColor(colB, 0x453526, b.decay * 0.78);
      colC = lerpColor(colC, 0x3b2d20, b.decay * 0.78);
    }

    if (b.kind === "leaf") {
      drawFallingLeafShape(
        wonderActorsG,
        b.shape ?? garden.cachedTree.species,
        b.x,
        b.y,
        b.size * sizeScale,
        b.rot,
        colA,
        colB,
        alpha,
      );
    } else if (b.kind === "flower") {
      drawFlower(wonderActorsG, b.x, b.y, b.size * sizeScale, b.rot, colA, colB, colC, alpha);
    } else {
      if (b.y > -22) {
        const groundDist = Math.max(0, b.groundY - b.y);
        const shadowAlpha = clamp(1 - groundDist / 22, 0.1, 1) * (1 - b.decay) * 0.28;
        wonderActorsG.ellipse(b.x, b.groundY + b.size * 0.55, b.size * 1.15, b.size * 0.4).fill({
          color: 0x0f172a,
          alpha: shadowAlpha,
        });
      }
      drawFruit(wonderActorsG, b.x, b.y, b.size * sizeScale, colA, colB, colC, alpha);
      if (b.settled && b.decay < 0.85) {
        const sporeY = b.y - b.decay * 10 * garden.currentTreeScale;
        wonderActorsG.circle(b.x + Math.sin(b.phase + garden.elapsed * 2) * 2, sporeY, 0.85).fill({
          color: 0xd9f99d,
          alpha: (1 - b.decay) * 0.45,
        });
      }
    }
  }
}

/** Everything on the tree that moves by itself, drawn anew in every frame. */
export function drawAnimatedWonders(garden: Garden, timeSec: number, windVal: number, gustVal: number) {
  const { wondersGroundG, wondersTrunkG, wondersCrownG, wonderActorsG, tendrilsG } = garden;
  wondersGroundG.clear();
  wondersTrunkG.clear();
  wondersCrownG.clear();
  wonderActorsG.clear();
  tendrilsG.clear();

  drawTendrils(garden, windVal, gustVal);
  turnLeaves(garden, timeSec, windVal);
  drawAdornments(garden, timeSec);
  if (garden.state.withered) return;
  drawWonders(garden, timeSec, windVal, gustVal);
  drawFallingBodies(garden);
}
