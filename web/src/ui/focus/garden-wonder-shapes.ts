import type { Graphics } from "pixi.js";
import { drawBirdAt, drawOwlInHole, type BirdPose } from "./bird-art";
import { lerpColor } from "./garden-palette";
import type { TreeWonder } from "./garden-pcg";
import { drawPaperLantern, softGlow } from "./garden-shapes";
import { evalBirdNestCycle, evalFairyHouseCycle, evalFairyLanternCycle, evalGlowMushroomsCycle, evalOwlHollowCycle, evalWindChimeCycle } from "./wonder-loops";

function rotateAround(px: number, py: number, ox: number, oy: number, angle: number): [number, number] {
  if (Math.abs(angle) < 1e-6) return [px, py];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = px - ox;
  const dy = py - oy;
  return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos];
}

/** Where a point of the tree is while the wind bends it. */
export const wonderWorldPoint = (x: number, y: number, trunkRot: number) => rotateAround(x, y, 0, 0, trunkRot);

/** Its foot at `x`, `y`: a bent stem, gills in the shade, and a cap that the light comes through. */
function drawMushroom(g: Graphics, x: number, y: number, r: number, lean: number, cap: number, stem: number, lit: number) {
  const hx = x + lean * r * 2, hy = y - r * 0.8;
  g.moveTo(x - r * 0.3, y + r * 0.06).quadraticCurveTo(x - r * 0.12, y - r * 0.5, hx - r * 0.18, hy).lineTo(hx + r * 0.18, hy).quadraticCurveTo(x + r * 0.2, y - r * 0.5, x + r * 0.28, y + r * 0.06).quadraticCurveTo(x, y + r * 0.2, x - r * 0.3, y + r * 0.06).fill(stem);
  g.moveTo(hx + r * 0.02, hy).quadraticCurveTo(x + r * 0.1, y - r * 0.4, x + r * 0.08, y + r * 0.1).lineTo(x + r * 0.28, y + r * 0.06).quadraticCurveTo(x + r * 0.2, y - r * 0.5, hx + r * 0.18, hy).fill({ color: 0x6b4a30, alpha: 0.26 });
  g.ellipse(hx, hy, r * 0.96, r * 0.2).fill(lerpColor(stem, 0x6b4a30, 0.45));
  for (let i = -3; i <= 3; i++) g.moveTo(hx + i * r * 0.07, hy - r * 0.04).lineTo(hx + i * r * 0.26, hy + r * 0.13).stroke({ color: stem, width: r * 0.05, alpha: 0.55 });
  const dome = (k: number, color: number, alpha: number, dx = 0) => g.moveTo(hx - r * k + dx, hy + r * 0.03).bezierCurveTo(hx - r * 0.96 * k + dx, hy - r * 0.95 * k, hx + r * 0.96 * k + dx, hy - r * 0.95 * k, hx + r * k + dx, hy + r * 0.03).quadraticCurveTo(hx + dx, hy - r * 0.24 * k, hx - r * k + dx, hy + r * 0.03).fill({ color, alpha });
  dome(1.04, lerpColor(cap, 0x4a2c1c, 0.34), 1);
  dome(0.92, cap, 0.9, -r * 0.05);
  dome(0.62, lerpColor(cap, 0xfff6dc, 0.5), 0.34 + lit * 0.4, -r * 0.14);
  for (const [dx, dy, k] of [[-0.42, -0.36, 0.11], [0.02, -0.54, 0.13], [0.44, -0.3, 0.1], [-0.12, -0.26, 0.07], [0.68, -0.12, 0.06]]) g.ellipse(hx + dx * r, hy + dy * r, r * k * 1.15, r * k * 0.8).fill({ color: 0xfff6e2, alpha: 0.82 });
}

/** Who nests in the tree. */
const PARENTS = ["robin", "sparrow", "bulbul"] as const;

export function drawAnimatedTreeWonder(
  anchorG: Graphics,
  actorG: Graphics,
  wonder: TreeWonder,
  pop: number,
  nightFactor: number,
  barkShadow: number,
  barkHi: number,
  timeSec: number,
  windVal: number,
  gustVal: number,
  seedOffset: number,
  trunkRot: number,
) {
  const s = wonder.scale * pop;
  const x = wonder.x;
  const y = wonder.y;
  const [wx, wy] = wonderWorldPoint(x, y, trunkRot);
  const shade = (color: number) => lerpColor(color, 0x1c2538, nightFactor * 0.3);

  if (wonder.kind === "glow_mushrooms") {
    const loop = evalGlowMushroomsCycle(timeSec, seedOffset);
    const spots: [number, number, number][] = [
      [0, 0, 1.0],
      [-5.2 * s, 1.2 * s, 0.72],
      [4.6 * s, 1.5 * s, 0.65],
    ];
    for (const [dx, dy, ms] of spots) {
      const mx = x + dx;
      const my = y + dy;
      const r = 3.8 * s * ms;
      const glowA = (0.12 + nightFactor * 0.18) * loop.glowPulse;
      softGlow(anchorG, mx, my - r * 0.9, r * (2.5 + loop.glowPulse * 0.5), wonder.color, glowA * 2.2);
      drawMushroom(anchorG, mx, my, r, dx < 0 ? -0.16 : dx > 0 ? 0.14 : 0.03, shade(wonder.color), shade(0xf2e4c4), nightFactor * loop.glowPulse);
    }
    for (const sp of loop.spores) {
      if (sp.alpha <= 0.03) continue;
      softGlow(actorG, wx + sp.dx * s, wy + sp.dy * s, sp.r * 2.4 * s, wonder.accent, sp.alpha * 0.8);
      actorG.circle(wx + sp.dx * s, wy + sp.dy * s, sp.r * 0.3 * s).fill({ color: 0xfffdf0, alpha: sp.alpha });
    }
    return;
  }

  if (wonder.kind === "fairy_house") {
    const loop = evalFairyHouseCycle(timeSec, seedOffset);
    const dw = 5.0 * s;
    const dh = 6.6 * s;
    // Recessed dark bark doorway niche carved organically into lower trunk
    anchorG
      .moveTo(x - dw * 0.60, y + dh * 0.45)
      .lineTo(x - dw * 0.60, y - dh * 0.24)
      .quadraticCurveTo(x, y - dh * 0.92, x + dw * 0.60, y - dh * 0.24)
      .lineTo(x + dw * 0.60, y + dh * 0.45)
      .closePath()
      .fill({ color: barkShadow, alpha: 0.94 });

    // Glowing warm interior revealed when the tiny wooden door swings open
    if (loop.doorOpen > 0.02) {
      anchorG
        .moveTo(x - dw * 0.44, y + dh * 0.41)
        .lineTo(x - dw * 0.44, y - dh * 0.20)
        .quadraticCurveTo(x, y - dh * 0.72, x + dw * 0.44, y - dh * 0.20)
        .lineTo(x + dw * 0.44, y + dh * 0.41)
        .closePath()
        .fill({ color: 0xfde68a, alpha: loop.doorOpen * (0.65 + 0.25 * loop.hearthGlow) });
    }

    // Warm arched wooden fairy door hinged cleanly on left edge
    const hingeScale = 1 - loop.doorOpen * 0.78;
    const doorRight = x - dw * 0.46 + dw * 0.92 * hingeScale;
    const doorMid = x - dw * 0.46 + dw * 0.46 * hingeScale;
    anchorG
      .moveTo(x - dw * 0.46, y + dh * 0.42)
      .lineTo(x - dw * 0.46, y - dh * 0.21)
      .quadraticCurveTo(doorMid, y - dh * 0.75, doorRight, y - dh * 0.21)
      .lineTo(doorRight, y + dh * 0.42)
      .closePath()
      .fill({ color: 0x9a5b2c, alpha: 0.98 });
    if (hingeScale > 0.45) {
      anchorG
        .moveTo(x - dw * 0.14 * hingeScale, y - dh * 0.02)
        .lineTo(x - dw * 0.14 * hingeScale, y + dh * 0.40)
        .stroke({ color: 0x78350f, width: Math.max(0.45, 0.55 * s), alpha: 0.42 });
      anchorG.circle(x - dw * 0.46 + dw * 0.70 * hingeScale, y + dh * 0.13, 0.36 * s).fill({ color: 0xe0b04a, alpha: 1 });
    }

    // Mossy roof trim & tiny stone doorstep
    anchorG
      .moveTo(x - dw * 0.68, y - dh * 0.23)
      .quadraticCurveTo(x, y - dh * 1.04, x + dw * 0.68, y - dh * 0.23)
      .stroke({ color: shade(0x4f6b2c), width: Math.max(1.2, 1.7 * s), cap: "round", alpha: 0.95 });
    // The moss grows in cushions.
    for (let i = 0; i < 9; i++) {
      const k = i / 8, mx = x + (k * 2 - 1) * dw * 0.68, my = y - dh * (0.23 + 0.81 * 2 * k * (1 - k));
      anchorG.ellipse(mx, my - 0.3 * s, (0.95 + (i % 3) * 0.2) * s, (0.75 + (i % 2) * 0.2) * s).fill({ color: shade([0x6b8a3a, 0x557534, 0x87a24a][i % 3]), alpha: 0.9 });
    }
    anchorG.ellipse(x, y + dh * 0.48, dw * 0.54, 1.0 * s).fill({ color: 0x9c9588, alpha: 0.94 });

    // Warm flickering round fairy window & compact in-trunk bloom
    const winY = y - dh * 0.20;
    anchorG
      .circle(x, winY, 1.35 * s)
      .fill({ color: 0xfef08a, alpha: 0.86 + 0.14 * loop.hearthGlow })
      .circle(x, winY, 1.35 * s)
      .stroke({ color: 0x78350f, width: 0.6 * s, alpha: 0.9 });
    softGlow(anchorG, x, winY, 7 * s, wonder.color, (0.2 + nightFactor * 0.42) * loop.hearthGlow);

    // Gentle curling chimney smoke puffs & emerging dancing fairy in world-aligned actorG
    for (const puff of loop.smokePuffs) {
      if (puff.alpha <= 0.02) continue;
      softGlow(actorG, wx + puff.dx * s, wy + puff.dy * s, puff.r * 1.9 * s, 0xf4eee0, puff.alpha * 1.1);
    }
    if (loop.fairy.visible) {
      for (const tr of loop.fairy.trail) {
        softGlow(actorG, wx + tr.dx * s, wy + tr.dy * s, 1.5 * s, 0xfff0a8, tr.alpha);
      }
      const fx = wx + loop.fairy.dx * s;
      const fy = wy + loop.fairy.dy * s;
      const flap = Math.abs(Math.sin(loop.fairy.wingPhase));
      softGlow(actorG, fx, fy, 6 * s, 0xfff0a8, 0.7 * loop.fairy.glow);
      // Four clear wings and a small light between them.
      for (const side of [-1, 1]) for (const [far, up, alpha] of [[2.7 + flap * 0.9, -1.9, 0.72], [1.9 + flap * 0.6, 1.3, 0.55]]) {
        const tipX = fx + side * far * s, tipY = fy + up * s;
        actorG.moveTo(fx, fy).quadraticCurveTo(fx + side * 0.7 * s, fy + up * 1.35 * s, tipX, tipY).quadraticCurveTo(fx + side * far * 0.8 * s, fy + up * 0.25 * s, fx, fy).fill({ color: 0xe6f4f8, alpha });
      }
      actorG.ellipse(fx, fy + 0.3 * s, 0.42 * s, 1.1 * s).circle(fx, fy - 0.9 * s, 0.5 * s).fill({ color: 0xfffdf0, alpha: 0.96 });
    }
    return;
  }

  if (wonder.kind === "owl_hollow") {
    const loop = evalOwlHollowCycle(timeSec, seedOffset);
    const rx = 4.1 * s, ry = 4.9 * s;
    // The bark has grown around the hole in folds: dark above, where it is deep, and light on the lower lip.
    for (let i = 0; i < 4; i++) anchorG.ellipse(x, y, rx * (1.34 - i * 0.09), ry * (1.3 - i * 0.08)).fill({ color: i % 2 ? barkHi : barkShadow, alpha: 0.2 + i * 0.05 });
    anchorG.ellipse(x, y, rx, ry).fill({ color: 0x1a120c, alpha: 0.96 });
    anchorG.ellipse(x, y + ry * 0.3, rx * 0.72, ry * 0.5).fill({ color: barkShadow, alpha: 0.3 });
    const act = loop.stage === "hoot" ? "sing" as const : "look" as const;
    if (loop.inHollow) {
      drawOwlInHole(anchorG, x, y, rx, ry, { beat: null, act, t: loop.eyeOpen < 0.45 ? 0 : 1, seed: 0 }, Math.sin(timeSec * 0.55 + seedOffset) * 0.8, shade);
    } else if (loop.flyingOwl.visible && loop.flyingOwl.alpha > 0.02) {
      const { dx, dy, facing, alpha } = loop.flyingOwl;
      drawBirdAt(actorG, "owl", { beat: timeSec * 1.7, glide: 0, act: null, t: timeSec, seed: seedOffset }, { x: wx + dx * s, y: wy + (dy + 3) * s, scale: 0.46 * s, facing, alpha, shade });
    }
    anchorG.moveTo(x - rx * 0.98, y - ry * 0.3).bezierCurveTo(x - rx * 0.9, y - ry * 1.16, x + rx * 0.9, y - ry * 1.16, x + rx * 0.98, y - ry * 0.3).stroke({ color: barkShadow, width: 0.9 * s, cap: "round", alpha: 0.9 });
    anchorG.moveTo(x - rx * 0.94, y + ry * 0.42).bezierCurveTo(x - rx * 0.6, y + ry * 1.16, x + rx * 0.6, y + ry * 1.16, x + rx * 0.94, y + ry * 0.42).stroke({ color: barkHi, width: 0.9 * s, cap: "round", alpha: 0.85 });
    return;
  }

  if (wonder.kind === "bird_nest") {
    const loop = evalBirdNestCycle(timeSec, seedOffset);
    const nw = 6.8 * s;
    const nh = 3.6 * s;
    const guest = PARENTS[Math.floor(Math.abs(seedOffset)) % PARENTS.length];

    // 1) Animated eggs (warming gently -> rapid wiggle & shell crack -> hatch)
    for (let i = 0; i < loop.eggs.length; i++) {
      const egg = loop.eggs[i];
      if (!egg.visible) continue;
      const ex = x + (egg.xOff + egg.wiggle * 1.1) * s;
      const ey = y + (egg.yOff - Math.abs(egg.wiggle) * 0.5) * s;
      anchorG.ellipse(ex, ey, 1.5 * s, 1.95 * s).fill(shade(0xbcd6d8)).ellipse(ex - 0.4 * s, ey - 0.6 * s, 0.75 * s, 0.95 * s).fill({ color: shade(0xe6f1ee), alpha: 0.6 });
      for (const [dx, dy] of [[0.5, -0.9], [-0.5, 0.2], [0.7, 0.3], [0, -1.3]]) anchorG.circle(ex + dx * s, ey + dy * s, 0.19 * s).fill({ color: shade(0x7c6450), alpha: 0.7 });
      if (egg.crack > 0.08) {
        anchorG
          .moveTo(ex - 0.8 * s, ey - 0.5 * s)
          .lineTo(ex, ey + 0.1 * s)
          .lineTo(ex + 0.9 * s, ey - 0.4 * s)
          .stroke({ color: 0x44403c, width: Math.max(0.55, 0.75 * s), alpha: Math.min(0.95, egg.crack * 1.2) });
      }
    }

    // 2) Chicks perched/hopping inside the woven nest
    for (let i = 0; i < loop.chicks.length; i++) {
      const ch = loop.chicks[i];
      if (!ch.visible || !ch.inNest) continue;
      drawBirdAt(anchorG, guest, { beat: null, act: null, t: timeSec + i * 1.3, seed: i, chick: true, gape: ch.chirpOpen * 1.6 }, { x: x + ch.dx * s, y: y + (ch.dy - ch.hopY * 0.6 + 2.4) * s, scale: s * (0.2 + ch.growth * 0.14), facing: ch.facing, alpha: ch.alpha, shade });
    }
    const mo = loop.mother, mother = (g: Graphics, at: { x: number; y: number }, pose: Partial<BirdPose>, facing: -1 | 1) => drawBirdAt(g, guest, { beat: null, act: "look", t: timeSec, seed: seedOffset, berry: mo.hasFood, ...pose }, { ...at, scale: s * 0.44, facing, alpha: mo.alpha, shade });
    const turned = mo.headTurn >= 0 ? mo.facing : (-mo.facing as -1 | 1);
    // While she warms the eggs, the rim of the nest hides her feet.
    if (mo.alpha > 0.02 && mo.mode === "nest") mother(anchorG, { x: x + mo.dx * s, y: y + (mo.dy + 2.6) * s }, {}, turned);

    // 3) Woven twig bowl in front of eggs/nested feet
    anchorG.moveTo(x - nw, y - 1.4 * s).bezierCurveTo(x - nw * 0.8, y + nh * 1.05, x + nw * 0.8, y + nh * 1.05, x + nw, y - 1.4 * s).quadraticCurveTo(x, y - 0.4 * s, x - nw, y - 1.4 * s).closePath().fill({ color: shade(0x5e3f27), alpha: 0.98 });
    for (let i = 0; i < 15; i++) {
      // Each twig follows the bowl; some stick out of it.
      const k = (i * 7 % 15) / 15, half = nw * (1.04 - k * k * 0.46), ty = y + (-1.3 + k * 3.3) * s, lean = Math.sin(i * 2.7) * 0.7 * s, side = Math.sin(i * 4.1) * nw * 0.14;
      anchorG.moveTo(x - half + side, ty - lean - 0.5 * s).quadraticCurveTo(x + side, ty + 1.5 * s, x + half + side, ty + lean - 0.5 * s).stroke({ color: shade([0x8a6036, 0xb58c56, 0x6f4b2c, 0xd0ac74][i % 4]), width: (0.42 + (i % 3) * 0.14) * s, cap: "round", alpha: 0.92 });
    }

    // 4) Mother songbird (either warming/rim on crown, or flying across sky in actorG)
    if (mo.alpha > 0.02 && mo.mode === "rim") mother(anchorG, { x: x + mo.dx * s, y: y + (mo.dy + 1.9) * s }, {}, turned);
    else if (mo.alpha > 0.02 && mo.mode !== "nest") mother(actorG, { x: wx + mo.dx * s, y: wy + (mo.dy + 2.8) * s }, { beat: timeSec * 3.3, act: null }, mo.facing);

    // 5) Fledging chicks flying off into the sky & tiny falling feather during empty phase
    for (let i = 0; i < loop.chicks.length; i++) {
      const ch = loop.chicks[i];
      if (!ch.visible || ch.inNest) continue;
      drawBirdAt(actorG, guest, { beat: timeSec * 3.9 + i * 0.4, act: null, t: timeSec, seed: i, chick: true }, { x: wx + ch.dx * s, y: wy + (ch.dy + 2.2) * s, scale: s * 0.34, facing: ch.facing, alpha: ch.alpha, shade });
    }
    if (loop.strayFeather.visible && loop.strayFeather.alpha > 0.02) {
      const fx = wx + loop.strayFeather.dx * s;
      const fy = wy + loop.strayFeather.dy * s;
      const [fx2, fy2] = rotateAround(fx + 2.4 * s, fy + 0.5 * s, fx, fy, loop.strayFeather.rot);
      actorG
        .moveTo(fx, fy)
        .lineTo(fx2, fy2)
        .stroke({ color: shade(0xd8c7a6), width: Math.max(0.6, 0.8 * s), cap: "round", alpha: loop.strayFeather.alpha });
    }
    return;
  }

  if (wonder.kind === "wind_chime") {
    const loop = evalWindChimeCycle(timeSec, windVal, gustVal, seedOffset);
    const cord = 6.5 * s;
    const [bx, by] = rotateAround(x, y + cord, x, y, loop.bellAngle);
    // A bell of blown glass, as the ones that hang at a Japanese porch in summer, with a slip of paper for the wind.
    const at = (dx: number, dy: number) => rotateAround(x + dx * s, y + cord + dy * s, x, y, loop.bellAngle);
    const line = shade(0xb9ad98), glass = shade(wonder.color), [midX, midY] = at(0, 4.9);
    const slip = (dx: number, dy: number) => rotateAround(midX + dx * s, midY + dy * s, midX, midY, loop.slipAngle);
    anchorG.moveTo(x, y).lineTo(bx, by).stroke({ color: line, width: 0.45 * s, alpha: 0.9 });
    const bell = (k: number) => anchorG.moveTo(...at(-2.5 * k, 5)).bezierCurveTo(...at(-4.1 * k, 2.6), ...at(-2.6 * k, 0.1), ...at(0, 0)).bezierCurveTo(...at(2.6 * k, 0.1), ...at(4.1 * k, 2.6), ...at(2.5 * k, 5)).quadraticCurveTo(...at(0, 5.7), ...at(-2.5 * k, 5));
    bell(1).fill({ color: glass, alpha: 0.46 });
    bell(0.8).fill({ color: shade(0xf3fbf8), alpha: 0.24 });
    // A flower painted on the glass, the rim, and the light from the sky.
    for (let i = 0; i < 5; i++) { const a = i * 1.257 - 0.5; anchorG.circle(...at(0.5 + Math.cos(a) * 0.72, 3.2 + Math.sin(a) * 0.66), 0.5 * s).fill({ color: shade(wonder.accent), alpha: 0.72 }); }
    anchorG.moveTo(...at(-2.5, 5)).quadraticCurveTo(...at(0, 5.7), ...at(2.5, 5)).stroke({ color: shade(0xf3fbf8), width: 0.34 * s, cap: "round", alpha: 0.8 });
    anchorG.moveTo(...at(-2.4, 3)).quadraticCurveTo(...at(-2.3, 1.3), ...at(-1.1, 0.8)).stroke({ color: 0xffffff, width: 0.5 * s, cap: "round", alpha: 0.62 });
    anchorG.moveTo(...at(0, 1.2)).lineTo(midX, midY).lineTo(...slip(0, 2)).stroke({ color: line, width: 0.35 * s, alpha: 0.9 });
    anchorG.poly([...slip(-1, 2), ...slip(1, 2), ...slip(1, 7.4), ...slip(-1, 7.4)]).fill(shade(0xf3e8d0));
    anchorG.poly([...slip(-1, 5.9), ...slip(1, 5.3), ...slip(1, 7.4), ...slip(-1, 7.4)]).fill({ color: shade(wonder.accent), alpha: 0.6 });
    if (loop.ringPulse > 0.05) {
      const [ringX, ringY] = wonderWorldPoint(bx, by + 2.2 * s, trunkRot);
      actorG
        .circle(ringX, ringY, (4.2 + loop.ringPulse * 11) * s)
        .stroke({ color: 0xf3fbf8, width: 0.35 * s, alpha: (1 - loop.ringPulse) * 0.16 });
    }
    return;
  }

  // fairy_lanterns
  const loop = evalFairyLanternCycle(timeSec, windVal, gustVal, seedOffset);
  const drop = 7.2 * s;
  const [lx, ly] = rotateAround(x, y + drop, x, y, loop.swingAngle);
  anchorG.moveTo(x, y).lineTo(lx, ly - 3 * s).stroke({ color: shade(0x6b5a48), width: 0.45 * s, alpha: 0.9 });
  softGlow(anchorG, lx, ly, (9 + loop.flameFlicker) * s, wonder.color, (0.5 + nightFactor * 0.45) * loop.flameFlicker);
  drawPaperLantern(anchorG, lx, ly, 2.7 * s, lerpColor(wonder.color, 0xf0a840, 0.5));

  // Wandering glowing dewdrop orb around the canopy
  const ox = wx + loop.orb.dx * s;
  const oy = wy + loop.orb.dy * s;
  softGlow(actorG, ox, oy, 5.4 * s, wonder.accent, (0.45 + nightFactor * 0.4) * loop.orb.pulse);
  softGlow(actorG, ox, oy, 1.7 * s, 0xfffdf0, 1);
}
