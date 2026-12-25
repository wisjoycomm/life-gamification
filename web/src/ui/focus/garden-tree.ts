import { clamp, tintTreeColor, WITHERED_COLORS } from "./garden-palette";
import { computeCelestial } from "./garden-pcg";
import { HERO_X, type Garden } from "./garden-scene";
import { drawBranchBasePass, drawBranchDetailPass, drawFlower, drawFruit, drawRotatedDab, drawSeedVectorIcon } from "./garden-shapes";

/** The pale sketch of the tree that a seed will become. */
export function drawGhostPreview(garden: Garden) {
  const { ghostG } = garden;
  ghostG.clear();
  if (garden.state.withered) return;
  const tree = garden.cachedTree;
  const leafCol = tree.colors.foliage[1];
  const gs = 1.06;

  // Single-pass crown mist behind the sketch (never stacks opacity)
  if (tree.leaves.length > 0) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const leaf of tree.leaves) {
      if (leaf.x - leaf.rx < minX) minX = leaf.x - leaf.rx;
      if (leaf.x + leaf.rx > maxX) maxX = leaf.x + leaf.rx;
      if (leaf.y - leaf.ry < minY) minY = leaf.y - leaf.ry;
      if (leaf.y + leaf.ry > maxY) maxY = leaf.y + leaf.ry;
    }
    const cx = (minX + maxX) * 0.5 * gs;
    const cy = (minY + maxY) * 0.5 * gs;
    const rx = Math.max(18, (maxX - minX) * 0.5 * gs);
    const ry = Math.max(16, (maxY - minY) * 0.5 * gs);
    ghostG
      .ellipse(cx, cy, rx, ry)
      .fill({ color: leafCol, alpha: 0.24 })
      .ellipse(cx, cy, rx, ry)
      .stroke({ color: leafCol, width: 1, alpha: 0.42 });
  }

  // Delicate botanical blueprint sketch of the branches
  for (const seg of tree.branches) {
    if (seg.depth > 3) continue;
    ghostG
      .moveTo(seg.x0 * gs, seg.y0 * gs)
      .quadraticCurveTo(seg.cx * gs, seg.cy * gs, seg.x1 * gs, seg.y1 * gs)
      .stroke({ color: tree.colors.bark[2], width: Math.max(0.85, seg.w1 * 0.28), cap: "round", alpha: 0.72 });
  }

  if (tree.species === "willow") {
    for (const vine of tree.tendrils) {
      ghostG
        .moveTo(vine.x * gs, vine.y * gs)
        .lineTo(vine.x * gs, (vine.y + vine.length) * gs)
        .stroke({ color: leafCol, width: 0.85, cap: "round", alpha: 0.45 });
    }
  }
}

function drawCrown(garden: Garden, m: number) {
  const { Sprite } = garden.pixi;
  const { canopyFrontG, atlas, canopyFront, canopyBack, canopyMid, canopySun, canopyBackG, canopyMidG, canopySunG, blossomsG } = garden;
  const tree = garden.cachedTree;
  const treeScale = garden.currentTreeScale;
  const nightShade = garden.currentNightShade;
  const mistShift = garden.currentMistShift;
  const hiCol = garden.currentBarkHi;
  const withered = garden.state.withered;
  const deepCol = tintTreeColor(tree.colors.foliage[0], nightShade, mistShift);
  const midCol = tintTreeColor(tree.colors.foliage[1], nightShade, mistShift);
  const lightCol = tintTreeColor(tree.colors.foliage[2], nightShade, mistShift);
  const sunCol = tintTreeColor(tree.colors.foliage[3], nightShade, mistShift);
  const blossomCol = tintTreeColor(tree.colors.adornmentPrimary, nightShade, mistShift);

  if (withered) {
    // Sparse curled dry leaves on outer tips
    let drawn = 0;
    for (let i = tree.branches.length - 1; i >= 0 && drawn < 5; i--) {
      const b = tree.branches[i];
      if (b.depth >= 2) {
        drawRotatedDab(
          canopyFrontG,
          b.x1 * treeScale,
          b.y1 * treeScale,
          4.2,
          2.2,
          drawn * 0.8,
          drawn % 2 === 0 ? WITHERED_COLORS.leaf : WITHERED_COLORS.leafDark,
          0.92,
        );
        drawn++;
      }
    }
    return;
  }

  for (const leaf of tree.leaves) {
    if (m < leaf.appearM) continue;
    const pop = clamp((m - leaf.appearM) / 0.16, 0.25, 1);
    const lx = leaf.x * treeScale;
    const ly = leaf.y * treeScale;
    const rx = leaf.rx * treeScale * pop;
    const ry = leaf.ry * treeScale * pop;

    const targetColor = leaf.blossom
      ? blossomCol
      : leaf.shade === 0
        ? deepCol
        : leaf.shade === 1
          ? midCol
          : leaf.shade === 2
            ? lightCol
            : sunCol;
    const targetAlpha = leaf.blossom
      ? 0.88
      : leaf.shade === 0
        ? 0.96
        : leaf.shade === 1
          ? 0.95
          : leaf.shade === 2
            ? 0.94
            : 0.86;

    if (atlas) {
      const tex = leaf.blossom ? atlas.blossomSpray : atlas.foliage[tree.species];
      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.5);
      sp.position.set(lx, ly);
      sp.rotation = leaf.rot;
      const sx = (rx * 3.15) / Math.max(1, tex.width);
      const sy = (ry * 3.15) / Math.max(1, tex.height);
      sp.scale.set(sx, sy);
      sp.tint = targetColor;
      sp.alpha = targetAlpha;
      const parentContainer = leaf.blossom
        ? canopyFront
        : leaf.shade === 0
          ? canopyBack
          : leaf.shade === 1
            ? canopyMid
            : leaf.shade === 2
              ? canopyFront
              : canopySun;
      parentContainer.addChild(sp);
      garden.canopyLeafSprites.push({
        sprite: sp,
        baseColor: targetColor,
        baseAlpha: targetAlpha,
        baseScaleX: sx,
        baseScaleY: sy,
        baseX: lx,
        baseY: ly,
        baseRot: leaf.rot,
        appearM: leaf.appearM,
        isBlossom: Boolean(leaf.blossom),
        shedRecovery: 1,
        regrowDelay: 0,
      });
      continue;
    }

    if (leaf.blossom) {
      drawRotatedDab(canopyFrontG, lx, ly, rx * 0.86, ry * 0.86, leaf.rot, blossomCol, 0.86);
    } else if (leaf.shade === 0) {
      drawRotatedDab(canopyBackG, lx, ly, rx, ry, leaf.rot, deepCol, 0.96);
    } else if (leaf.shade === 1) {
      drawRotatedDab(canopyMidG, lx, ly, rx, ry, leaf.rot, midCol, 0.95);
    } else if (leaf.shade === 2) {
      drawRotatedDab(canopyFrontG, lx, ly, rx, ry, leaf.rot, lightCol, 0.94);
    } else {
      drawRotatedDab(canopySunG, lx, ly, rx * 0.9, ry * 0.85, leaf.rot, sunCol, 0.84);
    }
  }

  if (m < 0.995) {
    for (const ad of tree.adornments) {
      if (m < ad.appearM) continue;
      const pop = clamp((m - ad.appearM) / 0.16, 0.25, 1);
      const ax = ad.x * treeScale;
      const ay = ad.y * treeScale;
      const ar = ad.r * treeScale * pop;
      const colA = tintTreeColor(ad.color, nightShade, mistShift);
      const colB = tintTreeColor(ad.secondary, nightShade, mistShift);
      const colC = tintTreeColor(ad.center, nightShade, mistShift);
      if (ad.kind === "flower") {
        drawFlower(blossomsG, ax, ay, ar, ad.rot, colA, colB, colC, 0.96);
      } else {
        drawFruit(blossomsG, ax, ay, ar, colA, colB, colC, 0.98);
      }
    }
  }

  for (const orb of tree.glowOrbs) {
    if (m < orb.appearM) continue;
    const pop = clamp((m - orb.appearM) / 0.16, 0.25, 1);
    const ox = orb.x * treeScale;
    const oy = orb.y * treeScale;
    const r = orb.r * treeScale * pop;
    const col = tintTreeColor(orb.color, nightShade, mistShift);
    if (orb.stemLen && orb.stemLen > 0) {
      blossomsG
        .moveTo(ox, oy - orb.stemLen * treeScale * pop)
        .lineTo(ox, oy)
        .stroke({ color: hiCol, width: 0.9, cap: "round", alpha: 0.65 });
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

/** The tree of this session at growth `m` (0 to 1). Drawn again only when it has grown. */
export function drawHeroTree(garden: Garden, m: number) {
  const { Matrix } = garden.pixi;
  const {
    heroShadow, trunkBaseG, wondersGroundG, wondersTrunkG, boughsG, twigsG, tendrilsG, canopyBackG, canopyMidG,
    canopyFrontG, canopySunG, blossomsG, wondersCrownG, rootForegroundG, sparklesG, crownRig, twigsLayer, tendrilsLayer,
    canopyBack, canopyMid, canopyFront, canopySun, blossoms, atlas,
  } = garden;

  const p = garden.palette;
  const tree = garden.cachedTree;
  const withered = garden.state.withered;
  const celestial = computeCelestial(garden.sampledHour);
  const nightShade = (1 - celestial.daylight) * 0.42;
  const mistShift = p.night ? celestial.daylight * 0.08 : 0;

  const treeScale = withered ? 0.85 : 0.34 + Math.pow(clamp((m - 0.04) / 0.96, 0, 1), 0.72) * 0.68;
  const girthScale = withered ? 0.82 : 0.08 + Math.pow(m, 1.95) * 0.92;

  const shadowOffsetX = clamp((HERO_X - celestial.x) * 0.14, -20, 20);
  heroShadow.clear();
  const shadowW = withered ? 22 : 7 + Math.pow(m, 1.1) * 34;
  const shadowH = withered ? 5.2 : 2.6 + m * 3.8;
  heroShadow
    .ellipse(shadowOffsetX * 1.1, 2.8, shadowW * 1.24, shadowH * 1.18)
    .fill({ color: p.meadowShadow, alpha: 0.16 })
    .ellipse(shadowOffsetX * 0.72, 2.2, shadowW * 0.88, shadowH * 0.84)
    .fill({ color: p.meadowShadow, alpha: 0.26 })
    .ellipse(shadowOffsetX * 0.35, 1.8, shadowW * 0.54, shadowH * 0.50)
    .fill({ color: p.meadowShadow, alpha: 0.36 });

  for (const entry of garden.canopyLeafSprites) {
    entry.sprite.parent?.removeChild(entry.sprite);
    entry.sprite.destroy();
  }
  garden.canopyLeafSprites = [];

  trunkBaseG.clear();
  wondersGroundG.clear();
  wondersTrunkG.clear();
  boughsG.clear();
  twigsG.clear();
  tendrilsG.clear();
  canopyBackG.clear();
  canopyMidG.clear();
  canopyFrontG.clear();
  canopySunG.clear();
  blossomsG.clear();
  wondersCrownG.clear();
  rootForegroundG.clear();
  sparklesG.clear();

  const branchM = withered ? Math.max(0.75, m) : m;
  const trunkSegs = tree.branches.filter((seg) => seg.depth === 0);
  let pivotX = 0;
  let pivotY = -12 * treeScale;
  let pivotCount = 0;
  let sumPx = 0;
  let sumPy = 0;
  for (const trunkSeg of trunkSegs) {
    if (branchM > trunkSeg.startM) {
      const tTrunk = clamp((branchM - trunkSeg.startM) / (trunkSeg.endM - trunkSeg.startM), 0, 1);
      const qx0 = trunkSeg.x0 + (trunkSeg.cx - trunkSeg.x0) * tTrunk;
      const qy0 = trunkSeg.y0 + (trunkSeg.cy - trunkSeg.y0) * tTrunk;
      const qx1 = trunkSeg.cx + (trunkSeg.x1 - trunkSeg.cx) * tTrunk;
      const qy1 = trunkSeg.cy + (trunkSeg.y1 - trunkSeg.cy) * tTrunk;
      sumPx += (qx0 + (qx1 - qx0) * tTrunk) * treeScale;
      sumPy += (qy0 + (qy1 - qy0) * tTrunk) * treeScale;
      pivotCount++;
    }
  }
  if (pivotCount > 0) {
    pivotX = sumPx / pivotCount;
    pivotY = sumPy / pivotCount;
  }
  for (const layer of [crownRig, twigsLayer, tendrilsLayer, canopyBack, canopyMid, canopyFront, canopySun, blossoms]) {
    layer.position.set(pivotX, pivotY);
    layer.pivot.set(pivotX, pivotY);
  }

  const trunkCol = withered ? WITHERED_COLORS.trunk : tintTreeColor(tree.colors.bark[0], nightShade, mistShift);
  const shadowCol = withered ? WITHERED_COLORS.trunkShadow : tintTreeColor(tree.colors.bark[1], nightShade, mistShift);
  const hiCol = withered ? WITHERED_COLORS.trunkHighlight : tintTreeColor(tree.colors.bark[2], nightShade, mistShift);

  garden.currentCrownPivotX = pivotX;
  garden.currentCrownPivotY = pivotY;
  garden.currentBarkShadow = shadowCol;
  garden.currentBarkHi = hiCol;
  garden.currentTreeScale = treeScale;
  garden.currentNightFactor = 1 - celestial.daylight;
  garden.currentNightShade = nightShade;
  garden.currentMistShift = mistShift;
  const lightCol = tintTreeColor(tree.colors.foliage[2], nightShade, mistShift);
  const sunCol = tintTreeColor(tree.colors.foliage[3], nightShade, mistShift);

  // Stage 0: Planted species seed nestled in soil mound (absorbs as roots form)
  if (!withered && m < 0.22) {
    const seedAlpha = 1 - clamp((m - 0.12) / 0.10, 0, 1);
    if (tree.rarity !== null) {
      trunkBaseG
        .circle(0, -1, 8.5)
        .fill({ color: tree.rarity === "Mythic" ? 0xfde68a : 0xfbbf24, alpha: seedAlpha * 0.24 });
    }
    drawSeedVectorIcon(trunkBaseG, tree.species, 0, -1.2, 0.85, seedAlpha);
  }

  // Stage 0-1: Slender green sprout stem + twin cotyledon leaves
  if (!withered && m > 0.02 && m < 0.24) {
    const sproutGrow = clamp((m - 0.02) / 0.12, 0, 1);
    const sproutFade = 1 - clamp((m - 0.15) / 0.09, 0, 1);
    const h = sproutGrow * 14;
    trunkBaseG
      .moveTo(0, 0)
      .quadraticCurveTo(-1.2 * sproutGrow, -h * 0.55, 0, -h)
      .stroke({ color: p.foliageLight, width: 1.5, cap: "round", alpha: sproutFade });
    if (sproutGrow > 0.25) {
      const leafScale = clamp((sproutGrow - 0.25) / 0.75, 0.2, 1);
      drawRotatedDab(trunkBaseG, -4.0 * leafScale, -h - 1, 4.0 * leafScale, 2.0 * leafScale, -0.45, p.foliageSun, sproutFade);
      drawRotatedDab(trunkBaseG, 4.0 * leafScale, -h - 1, 4.0 * leafScale, 2.0 * leafScale, 0.45, p.foliageLight, sproutFade);
    }
  }

  const woodFillStyle = atlas
    ? {
        texture: atlas.bark,
        color: trunkCol,
        textureSpace: "global" as const,
        matrix: new Matrix().scale(0.28, 0.28),
      }
    : trunkCol;

  // Organic curving surface roots hugging the earth mound (with tiled bark grain)
  const rootScale = withered ? 1 : clamp((m - 0.26) / 0.40, 0, 1);
  if (rootScale > 0.02) {
    const rootSpan = trunkSegs.length >= 2 ? 1.24 : 1;
    const rootW = (tree.branches[0]?.w0 ?? 12) * 0.5 * girthScale * rootScale * rootSpan;
    const rootH = 12 * treeScale * rootScale;
    const leftReach = rootW * tree.rootLeft * 1.16;
    const rightReach = rootW * tree.rootRight * 1.16;
    trunkBaseG
      .moveTo(-leftReach, 3.6)
      .quadraticCurveTo(-rootW * 0.92, -rootH * 0.28, -rootW * 0.72, -rootH)
      .lineTo(rootW * 0.72, -rootH)
      .quadraticCurveTo(rootW * 0.92, -rootH * 0.28, rightReach, 3.6)
      .quadraticCurveTo(rootW * 0.45, 5.2, 0, 4.4)
      .quadraticCurveTo(-rootW * 0.45, 5.2, -leftReach, 3.6)
      .closePath()
      .fill(woodFillStyle);

    // Tapered surface root toes curving into soil
    const rootToes: [number, number, number][] = [
      [-leftReach * 0.82, -1.6, -leftReach * 1.24],
      [-rootW * 0.35, -0.5, -rootW * 0.85],
      [rootW * 0.35, -0.5, rootW * 0.85],
      [rightReach * 0.82, -1.6, rightReach * 1.24],
    ];
    for (const [sx, sy, ex] of rootToes) {
      trunkBaseG
        .moveTo(sx, sy)
        .quadraticCurveTo((sx + ex) * 0.5, 2.2, ex, 4.2)
        .stroke({ color: trunkCol, width: Math.max(1.4, 2.6 * rootScale * girthScale), cap: "round", alpha: 0.95 })
        .moveTo(sx, sy - 0.5)
        .quadraticCurveTo((sx + ex) * 0.5, 1.4, ex * 0.92, 3.3)
        .stroke({ color: hiCol, width: Math.max(0.7, 1.0 * rootScale * girthScale), cap: "round", alpha: 0.45 });
    }

    // Foreground soil rim & moss pillows in front of root collar so tree grows out of the earth
    const soilLip = tintTreeColor(p.mound, nightShade, mistShift);
    const mossMid = tintTreeColor(p.grass, nightShade, mistShift);
    const mossLight = tintTreeColor(p.foliageLight, nightShade, mistShift);
    const stoneCol = tintTreeColor(p.pebble, nightShade, mistShift);
    rootForegroundG
      .ellipse(0, 4.2, Math.max(8, (leftReach + rightReach) * 0.46), 2.8)
      .fill({ color: soilLip, alpha: 0.92 });
    if (!withered) {
      rootForegroundG
        .ellipse(-rootW * 0.72, 2.8, Math.max(2.6, rootW * 0.42), 1.8)
        .fill({ color: mossMid, alpha: 0.94 })
        .ellipse(rootW * 0.68, 3.0, Math.max(2.4, rootW * 0.38), 1.7)
        .fill({ color: mossLight, alpha: 0.92 })
        .ellipse(0, 3.8, Math.max(2.8, rootW * 0.44), 1.6)
        .fill({ color: mossMid, alpha: 0.90 });
    }
    rootForegroundG
      .ellipse(-rootW * 0.42, 4.4, 2.1, 1.1)
      .fill({ color: stoneCol, alpha: 0.88 })
      .ellipse(rootW * 0.48, 4.2, 1.7, 0.95)
      .fill({ color: stoneCol, alpha: 0.86 });
  }

  // Pass 1: Draw all trunk, boughs & twigs into one unified bark-textured silhouette (zero fork seams!)
  for (const seg of tree.branches) {
    if (branchM <= seg.startM) continue;
    const t = clamp((branchM - seg.startM) / (seg.endM - seg.startM), 0, 1);
    const segAngle = Math.atan2(seg.y1 - seg.y0, seg.x1 - seg.x0) + Math.PI * 0.5;
    const segFill = atlas
      ? {
          texture: atlas.bark,
          color: trunkCol,
          textureSpace: "global" as const,
          matrix: new Matrix().scale(0.28, 0.28).rotate(segAngle),
        }
      : trunkCol;
    drawBranchBasePass(trunkBaseG, seg, t, segFill, treeScale, girthScale);
  }

  // Pass 2: Draw interior cylindrical volume shading & species bark texture without slicing across branch joints
  for (const seg of tree.branches) {
    if (branchM <= seg.startM) continue;
    const t = clamp((branchM - seg.startM) / (seg.endM - seg.startM), 0, 1);
    drawBranchDetailPass(boughsG, seg, t, shadowCol, hiCol, true, treeScale, girthScale);
    if (!withered && seg.depth === 0 && m > 0.25 && t > 0.4) {
      const midX = ((seg.x0 + seg.cx * 2 + seg.x1) * 0.25) * treeScale;
      const midY = ((seg.y0 + seg.cy * 2 + seg.y1) * 0.25) * treeScale;
      const topX = seg.x1 * treeScale;
      const topY = seg.y1 * treeScale;
      if (tree.barkStyle === "lenticel") {
        for (let bIdx = 1; bIdx <= 4; bIdx++) {
          const frac = bIdx / 5;
          const bx = ((1 - frac) * seg.x0 + frac * (seg.cx * 0.6 + seg.x1 * 0.4)) * treeScale;
          const by = ((1 - frac) * seg.y0 + frac * seg.y1) * treeScale * t;
          const barW = (3.2 - frac * 0.9) * girthScale;
          boughsG
            .moveTo(bx - barW, by)
            .lineTo(bx + barW, by - 0.5)
            .stroke({ color: hiCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.52 });
        }
      } else if (tree.barkStyle === "scaly") {
        for (let bIdx = 1; bIdx <= 4; bIdx++) {
          const by = -5 - bIdx * 5.2 * treeScale;
          const bw = 2.6 * girthScale;
          boughsG
            .moveTo(-bw, by)
            .quadraticCurveTo(0, by + 1.8, bw, by)
            .stroke({ color: shadowCol, width: Math.max(0.9, 1.0 * girthScale), cap: "round", alpha: 0.42 });
        }
      } else if (tree.barkStyle === "gnarled") {
        boughsG
          .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 3)
          .quadraticCurveTo(midX + 1.8 * girthScale, midY, topX * 0.65, topY * t + 3)
          .stroke({ color: shadowCol, width: Math.max(1, 1.2 * girthScale), cap: "round", alpha: 0.42 });
      } else if (tree.barkStyle === "orchard") {
        boughsG
          .moveTo(midX - 1.5 * girthScale, seg.y0 * treeScale - 4)
          .quadraticCurveTo(midX - 0.8 * girthScale, midY, midX + 0.5 * girthScale, midY - 6 * treeScale)
          .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.42 });
      } else {
        boughsG
          .moveTo(midX - 2.4 * girthScale, seg.y0 * treeScale - 4)
          .quadraticCurveTo(midX - 1.5 * girthScale, midY, midX - 0.8 * girthScale, midY - 12 * treeScale)
          .stroke({ color: shadowCol, width: Math.max(1, 1.4 * girthScale), cap: "round", alpha: 0.46 })
          .moveTo(midX + 2.0 * girthScale, seg.y0 * treeScale - 6)
          .quadraticCurveTo(midX + 2.2 * girthScale, midY + 2, midX + 1.2 * girthScale, midY - 10 * treeScale)
          .stroke({ color: hiCol, width: Math.max(0.9, 1.1 * girthScale), cap: "round", alpha: 0.44 });
      }
    }
  }

  if (!withered && m > 0.62 && tree.aerialRoots.length > 0) {
    const rootDropScale = clamp((m - 0.62) / 0.30, 0, 1);
    for (const root of tree.aerialRoots) {
      const rx = root.x * treeScale;
      const ry = root.y * treeScale;
      const maxReach = Math.max(4, 1.2 - ry);
      const rLen = Math.min(root.len * treeScale, maxReach) * rootDropScale;
      boughsG
        .moveTo(rx, ry)
        .quadraticCurveTo(rx + 1.5, ry + rLen * 0.55, rx, ry + rLen)
        .stroke({ color: shadowCol, width: Math.max(1.0, 1.5 * girthScale), cap: "round", alpha: 0.72 });
    }
  }

  // Stage 2 bridge (0.14..0.46): delicate young shoots at sapling tips before crown canopy develops
  if (!withered && m > 0.14 && m < 0.46) {
    const budAlpha = clamp((m - 0.14) / 0.08, 0, 1) * (1 - clamp((m - 0.36) / 0.10, 0, 1));
    for (const seg of tree.branches) {
      if (seg.depth > 1 || m <= seg.startM) continue;
      const t = clamp((m - seg.startM) / (seg.endM - seg.startM), 0, 1);
      const qx0 = seg.x0 + (seg.cx - seg.x0) * t;
      const qy0 = seg.y0 + (seg.cy - seg.y0) * t;
      const qx1 = seg.cx + (seg.x1 - seg.cx) * t;
      const qy1 = seg.cy + (seg.y1 - seg.cy) * t;
      const bx = (qx0 + (qx1 - qx0) * t) * treeScale;
      const by = (qy0 + (qy1 - qy0) * t) * treeScale;
      const budScale = seg.depth === 0 ? 1.15 : 0.95;
      drawRotatedDab(canopyFrontG, bx - 3.0 * budScale, by - 1.2, 3.6 * budScale, 1.8 * budScale, -0.5, sunCol, budAlpha);
      drawRotatedDab(canopyFrontG, bx + 3.0 * budScale, by - 1.2, 3.6 * budScale, 1.8 * budScale, 0.5, lightCol, budAlpha);
      drawRotatedDab(canopyFrontG, bx, by - 3.0 * budScale, 2.8 * budScale, 1.6 * budScale, 0, sunCol, budAlpha * 0.9);
    }
  }

  drawCrown(garden, m);
}
