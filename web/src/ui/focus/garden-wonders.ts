import { clamp, lerpColor, tintTreeColor } from "./garden-palette";
import type { Garden } from "./garden-scene";
import { drawFallingLeafShape } from "./garden-shapes";
import { drawAnimatedTreeWonder, wonderWorldPoint } from "./garden-wonder-shapes";
import { ease } from "./tree-crown";
import { isPalm } from "./tree-palm";
import { drawAdornment, drawOrbs, fallingShapeOf } from "./tree-still";
import { evalAdornmentLifecycle, evalLeafTurnover } from "./wonder-loops";

const SOIL = [0x5c4734, 0x453526, 0x3b2d20] as const;
type Colors = [color: number, second: number, middle: number];

/** Some leaves of a grown tree turn yellow, fall and come out again. So do those that were shaken off a tree of any age. */
function turnLeaves(garden: Garden, timeSec: number, windVal: number) {
  const { art, cachedTree: tree, treeBody, wonderActorsG } = garden;
  if (garden.wilt >= 1) return;
  const shade = (color: number) => tintTreeColor(color, garden.currentNightShade, garden.currentMistShift);
  const shape = fallingShapeOf(tree), fresh = shade(tree.colors.foliage[3]), dry = shape === "petal" ? fresh : lerpColor(fresh, shade(0xf0b440), 0.85);
  const seasons = garden.visualM >= 0.995 && tree.species !== "pine" && !isPalm(tree.species);

  art.leaves.forEach((leaf, i) => {
    const turn = seasons && i % 17 === 0 ? evalLeafTurnover(timeSec, i, tree.seed) : undefined;
    if (!turn && leaf.left === 1 && leaf.sprite.tint === leaf.color) return;
    const yellow = turn?.autumnMix ?? 0, young = Math.max(turn?.sproutMix ?? 0, clamp((1 - leaf.left) * 1.15, 0, 0.88));
    leaf.sprite.tint = yellow > 0.02 ? lerpColor(leaf.color, dry, yellow * 0.8) : young > 0.02 ? lerpColor(leaf.color, fresh, young * 0.72) : leaf.color;
    const size = Math.max(0.08, (turn?.scale ?? 1) * leaf.left);
    leaf.sprite.scale.set(leaf.scaleX * size, leaf.scaleY * size);
    leaf.sprite.alpha = 0.18 + leaf.left * 0.82;

    const drop = turn?.stage === "shed" ? turn.shedDrop : 0, alpha = (1 - clamp((drop - 0.55) / 0.45, 0, 1)) * 0.86;
    if (drop <= 0.01 || alpha <= 0.04 || leaf.left <= 0.45) return;
    const [x, y] = wonderWorldPoint(leaf.x, leaf.y, treeBody.rotation);
    const fallX = x + Math.sin(drop * Math.PI * 3 + i) * 7 + windVal * 60 * drop;
    drawFallingLeafShape(wonderActorsG, shape, fallX, Math.min(5.5, y + (26 + ((i * 7) % 18)) * drop), 2.5 * art.scale, drop * 5 + i, dry, fresh, alpha);
  });
}

/** Flowers and fruit open while the tree grows up. On a grown tree they ripen, fall, turn to soil and come again. */
function drawAdornments(garden: Garden, timeSec: number) {
  const { art, cachedTree: tree, knockedAdornments, blossomsG, treeBody, wonderActorsG, visualM: m } = garden;
  const grown = m >= 0.995;
  if (!garden.refreshAdornments && (garden.wilt >= 1 || !grown && knockedAdornments.size === 0)) return;
  garden.refreshAdornments = false;
  blossomsG.clear();
  if (garden.wilt >= 1) return;

  const shade = (color: number) => tintTreeColor(color, garden.currentNightShade, garden.currentMistShift);
  const bud = shade(0xa6d96a), { scale } = art;
  tree.adornments.forEach((item, i) => {
    const lasts = 0.1 + ((i * 7) % 10) * 0.05, open = ease(item.appearM, item.appearM + 0.07, m) * (1 - ease(lasts, lasts + 0.3, garden.wilt)), gone = knockedAdornments.get(i) ?? 0;
    if (open <= 0 || gone >= 4) return;
    const life = grown ? evalAdornmentLifecycle(timeSec, i, tree.seed, item.kind) : undefined;
    if (life && (life.stage === "rest" || life.alpha <= 0.02 || life.scale <= 0.05)) return;

    const { x, y } = art.placeOf(tree, item);
    const r = item.r * scale * open * (life?.scale ?? 1) * Math.max(0.2, 1 - gone / 4);
    const young = Math.max(life?.budMix ?? 0, gone / 4), old = life?.decayMix ?? 0, rot = item.rot + (life?.rotOffset ?? 0);
    let colors = [item.color, item.secondary, item.center].map(shade) as Colors;
    if (young > 0.02) colors = [lerpColor(colors[0], bud, young * 0.65), lerpColor(colors[1], bud, young * 0.55), colors[2]];
    else if (old > 0.02) colors = colors.map((color, k) => lerpColor(color, SOIL[k], old * 0.78)) as Colors;
    if (!life || life.onBranch) return drawAdornment(blossomsG, tree, x, y, r, rot, colors, life?.alpha ?? 1, shade);

    const [fromX, fromY] = wonderWorldPoint(x, y, treeBody.rotation), rest = 2 + (i % 5) * 1.3;
    const fallX = fromX + life.driftX * scale, fallY = fromY + (rest - fromY) * life.dropT - life.bounceY * scale;
    drawAdornment(wonderActorsG, tree, fallX, fallY, r, rot, colors, 0.96 * life.alpha, shade);
    if (life.stage === "decay" && old < 0.85) {
      wonderActorsG.circle(fallX + Math.sin(i + timeSec * 2) * 2, fallY - old * 11 * scale, 0.85).fill({ color: 0xd9f99d, alpha: (1 - old) * 0.45 });
    }
  });
  drawOrbs(blossomsG, tree, m, scale, garden.currentBarkShadow, shade, garden.currentNightFactor, 1 - garden.wilt);
}

function drawWonders(garden: Garden, timeSec: number, windVal: number, gustVal: number) {
  const { art: { scale }, cachedTree: tree, wondersGroundG, wondersTrunkG, wondersCrownG, wonderActorsG, treeBody } = garden;
  tree.wonders.forEach((wonder, i) => {
    const open = ease(wonder.appearM - 0.01, wonder.appearM + 0.12, garden.visualM) * (1 - ease(0.2, 0.8, garden.wilt));
    if (open <= 0) return;
    drawAnimatedTreeWonder(
      { ground: wondersGroundG, trunk: wondersTrunkG, crown: wondersCrownG }[wonder.attach], wonderActorsG,
      { ...wonder, x: wonder.x * scale, y: wonder.y * scale, scale: wonder.scale * scale }, open,
      garden.currentNightFactor, garden.currentBarkShadow, garden.currentBarkHi, timeSec, windVal, gustVal, (tree.seed % 97) + i * 1.37, treeBody.rotation,
    );
  });
}

/** What a tap shook off the tree. */
function drawFallingBodies(garden: Garden) {
  const { wonderActorsG, cachedTree: tree } = garden;
  for (const body of garden.dynamicFalls) {
    const { kind, x, y, decay } = body;
    const alpha = (1 - clamp((decay - 0.35) / 0.65, 0, 1)) * (kind === "leaf" ? 0.88 : 0.96);
    if (alpha <= 0.03) continue;
    const size = body.size * (1 - decay * 0.45);
    const colors = [body.primary, body.secondary, body.center].map((color, k) => decay > 0.05 ? lerpColor(color, SOIL[k], decay * 0.78) : color) as Colors;
    if (kind === "leaf") {
      drawFallingLeafShape(wonderActorsG, body.shape ?? tree.species, x, y, size, body.rot, colors[0], colors[1], alpha);
      continue;
    }
    if (kind === "fruit" && y > -22) {
      const near = clamp(1 - Math.max(0, body.groundY - y) / 22, 0.1, 1);
      wonderActorsG.ellipse(x, body.groundY + body.size * 0.55, body.size * 1.15, body.size * 0.4).fill({ color: 0x0f172a, alpha: near * (1 - decay) * 0.28 });
    }
    drawAdornment(wonderActorsG, tree, x, y, size, body.rot, colors, alpha, (color) => tintTreeColor(color, garden.currentNightShade, garden.currentMistShift));
    if (kind === "fruit" && body.settled && decay < 0.85) {
      wonderActorsG.circle(x + Math.sin(body.phase + garden.elapsed * 2) * 2, y - decay * 10 * garden.art.scale, 0.85).fill({ color: 0xd9f99d, alpha: (1 - decay) * 0.45 });
    }
  }
}

/** Everything on the tree that changes by itself, in every frame. */
export function drawAnimatedWonders(garden: Garden, timeSec: number, windVal: number, gustVal: number) {
  const { wondersGroundG, wondersTrunkG, wondersCrownG, wonderActorsG } = garden;
  for (const g of [wondersGroundG, wondersTrunkG, wondersCrownG, wonderActorsG]) g.clear();
  turnLeaves(garden, timeSec, windVal);
  drawAdornments(garden, timeSec);
  if (garden.wilt < 1) drawWonders(garden, timeSec, windVal, gustVal);
  drawFallingBodies(garden);
}
