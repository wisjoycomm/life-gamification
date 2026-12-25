import type { Graphics } from "pixi.js";
import type { TreeWonder } from "./garden-pcg";
import { evalBirdNestCycle, evalFairyHouseCycle, evalFairyLanternCycle, evalGlowMushroomsCycle, evalOwlHollowCycle, evalWindChimeCycle } from "./wonder-loops";

function rotateAround(px: number, py: number, ox: number, oy: number, angle: number): [number, number] {
  if (Math.abs(angle) < 1e-6) return [px, py];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = px - ox;
  const dy = py - oy;
  return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos];
}

export function wonderWorldPoint(
  attach: TreeWonder["attach"],
  lx: number,
  ly: number,
  pivotX: number,
  pivotY: number,
  trunkRot: number,
  crownRot: number,
): [number, number] {
  let px = lx;
  let py = ly;
  if (attach === "crown") {
    [px, py] = rotateAround(px, py, pivotX, pivotY, crownRot);
  }
  return rotateAround(px, py, 0, 0, trunkRot);
}

function drawTinyBird(
  g: Graphics,
  x: number,
  y: number,
  s: number,
  bodyCol: number,
  breastCol: number,
  facing: -1 | 1,
  wingAngle: number,
  chirpOpen: number,
  hasFood: boolean,
  alpha: number,
) {
  if (alpha <= 0.02) return;
  // Plump body & soft breast
  g.ellipse(x, y, 2.35 * s, 1.7 * s).fill({ color: bodyCol, alpha });
  g.ellipse(x + facing * 0.45 * s, y + 0.35 * s, 1.35 * s, 1.0 * s).fill({ color: breastCol, alpha: alpha * 0.9 });
  // Head & eye
  const hx = x + facing * 1.45 * s;
  const hy = y - 1.25 * s;
  g.circle(hx, hy, 1.32 * s).fill({ color: bodyCol, alpha });
  g.circle(hx + facing * 0.42 * s, hy - 0.18 * s, 0.38 * s).fill({ color: 0x1c1917, alpha });
  // Beak (opens slightly when chirping; holds warm berry when foraging back)
  const beakLen = 1.15 * s;
  const gap = chirpOpen * 0.55 * s;
  g.poly([
    hx + facing * 0.9 * s, hy - 0.15 * s - gap * 0.4,
    hx + facing * (0.9 * s + beakLen), hy - gap * 0.7,
    hx + facing * 0.9 * s, hy + 0.28 * s,
  ]).fill({ color: 0xf59e0b, alpha });
  if (gap > 0.12 * s) {
    g.poly([
      hx + facing * 0.9 * s, hy + 0.12 * s,
      hx + facing * (0.9 * s + beakLen * 0.9), hy + gap * 0.7,
      hx + facing * 0.9 * s, hy + 0.42 * s,
    ]).fill({ color: 0xd97706, alpha });
  }
  if (hasFood) {
    g.circle(hx + facing * (1.25 * s + beakLen * 0.6), hy + 0.2 * s, 0.72 * s).fill({ color: 0xfbbf24, alpha });
  }
  // Flapping wing + tail
  const liftY = -Math.sin(wingAngle) * 2.4 * s;
  g.moveTo(x - facing * 1.5 * s, y - 0.2 * s)
    .lineTo(x - facing * 3.1 * s, y - 1.0 * s)
    .stroke({ color: bodyCol, width: Math.max(0.9, 1.15 * s), cap: "round", alpha });
  g.moveTo(x - facing * 0.2 * s, y - 0.3 * s)
    .quadraticCurveTo(x - facing * 1.2 * s, y - 1.9 * s + liftY, x - facing * 2.6 * s, y - 0.8 * s + liftY)
    .stroke({ color: bodyCol, width: Math.max(1.0, 1.5 * s), cap: "round", alpha: alpha * 0.95 });
}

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
  pivotX: number,
  pivotY: number,
  trunkRot: number,
  crownRot: number,
) {
  const s = wonder.scale * pop;
  const x = wonder.x;
  const y = wonder.y;
  const [wx, wy] = wonderWorldPoint(wonder.attach, x, y, pivotX, pivotY, trunkRot, crownRot);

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
      anchorG.circle(mx, my - r * 0.8, r * (1.6 + loop.glowPulse * 0.35)).fill({ color: wonder.color, alpha: glowA });
      anchorG.rect(mx - r * 0.24, my - r * 0.9, r * 0.48, r * 0.95).fill({ color: 0xfef3c7, alpha: 0.95 });
      anchorG
        .moveTo(mx - r, my - r * 0.65)
        .quadraticCurveTo(mx, my - r * 1.9, mx + r, my - r * 0.65)
        .closePath()
        .fill({ color: wonder.color, alpha: 0.95 });
      anchorG.circle(mx - r * 0.35, my - r * 1.05, Math.max(0.55, r * 0.18)).fill({ color: 0xffffff, alpha: 0.9 });
      anchorG.circle(mx + r * 0.32, my - r * 0.92, Math.max(0.5, r * 0.15)).fill({ color: 0xffffff, alpha: 0.88 });
    }
    for (const sp of loop.spores) {
      if (sp.alpha <= 0.03) continue;
      actorG
        .circle(wx + sp.dx * s, wy + sp.dy * s, sp.r * 1.9 * s)
        .fill({ color: wonder.color, alpha: sp.alpha * 0.32 })
        .circle(wx + sp.dx * s, wy + sp.dy * s, sp.r * s)
        .fill({ color: wonder.accent, alpha: sp.alpha });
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
      anchorG.circle(x - dw * 0.46 + dw * 0.70 * hingeScale, y + dh * 0.13, 0.68 * s).fill({ color: 0xfacc15, alpha: 1 });
    }

    // Mossy roof trim & tiny stone doorstep
    anchorG
      .moveTo(x - dw * 0.68, y - dh * 0.23)
      .quadraticCurveTo(x, y - dh * 1.04, x + dw * 0.68, y - dh * 0.23)
      .stroke({ color: 0x4d7c0f, width: Math.max(1.2, 1.7 * s), cap: "round", alpha: 0.95 });
    anchorG.ellipse(x, y + dh * 0.48, dw * 0.54, 1.0 * s).fill({ color: 0x9c9588, alpha: 0.94 });

    // Warm flickering round fairy window & compact in-trunk bloom
    const winY = y - dh * 0.20;
    anchorG
      .circle(x, winY, 1.35 * s)
      .fill({ color: 0xfef08a, alpha: 0.86 + 0.14 * loop.hearthGlow })
      .circle(x, winY, 1.35 * s)
      .stroke({ color: 0x78350f, width: 0.6 * s, alpha: 0.9 });
    anchorG.circle(x, winY, 4.5 * s).fill({ color: wonder.color, alpha: (0.04 + nightFactor * 0.08) * loop.hearthGlow });
    anchorG.circle(x, winY, 2.6 * s).fill({ color: wonder.color, alpha: (0.10 + nightFactor * 0.14) * loop.hearthGlow });

    // Gentle curling chimney smoke puffs & emerging dancing fairy in world-aligned actorG
    for (const puff of loop.smokePuffs) {
      if (puff.alpha <= 0.02) continue;
      actorG.circle(wx + puff.dx * s, wy + puff.dy * s, puff.r * s).fill({ color: 0xfef3c7, alpha: puff.alpha });
    }
    if (loop.fairy.visible) {
      for (const tr of loop.fairy.trail) {
        actorG.circle(wx + tr.dx * s, wy + tr.dy * s, 0.9 * s).fill({ color: 0xfef08a, alpha: tr.alpha });
      }
      const fx = wx + loop.fairy.dx * s;
      const fy = wy + loop.fairy.dy * s;
      const flap = Math.abs(Math.sin(loop.fairy.wingPhase));
      actorG.circle(fx, fy, 4.4 * s).fill({ color: 0xfef08a, alpha: 0.24 * loop.fairy.glow });
      actorG
        .ellipse(fx - 1.5 * s, fy - 0.6 * s, (1.2 + flap * 0.9) * s, 0.95 * s)
        .fill({ color: 0xe0f2fe, alpha: 0.78 })
        .ellipse(fx + 1.5 * s, fy - 0.6 * s, (1.2 + flap * 0.9) * s, 0.95 * s)
        .fill({ color: 0xe0f2fe, alpha: 0.78 });
      actorG.circle(fx, fy, 1.35 * s).fill({ color: 0xffffff, alpha: 0.98 });
    }
    return;
  }

  if (wonder.kind === "owl_hollow") {
    const loop = evalOwlHollowCycle(timeSec, seedOffset);
    const r = 3.7 * s;
    anchorG.ellipse(x, y, r * 1.15, r * 1.35).fill({ color: barkShadow, alpha: 0.45 });
    anchorG
      .ellipse(x, y, r * 1.02, r * 1.22)
      .fill({ color: 0x1c1917, alpha: 0.94 })
      .stroke({ color: barkHi, width: 0.85 * s, alpha: 0.78 });

    if (loop.inHollow) {
      const tiltDx = Math.sin(loop.headTilt) * 0.7 * s;
      anchorG.circle(x, y + r * 0.24, r * 0.72).fill({ color: 0xa8a29e, alpha: 0.96 });
      anchorG
        .poly([x - r * 0.58 + tiltDx, y - r * 0.18, x - r * 0.74 + tiltDx, y - r * 0.62, x - r * 0.22 + tiltDx, y - r * 0.34])
        .fill({ color: 0x78716c, alpha: 0.95 });
      anchorG
        .poly([x + r * 0.58 + tiltDx, y - r * 0.18, x + r * 0.74 + tiltDx, y - r * 0.62, x + r * 0.22 + tiltDx, y - r * 0.34])
        .fill({ color: 0x78716c, alpha: 0.95 });
      const eyeRy = Math.max(0.22, loop.eyeOpen * 1.15) * s;
      anchorG.ellipse(x - r * 0.26 + tiltDx, y - r * 0.04, 1.15 * s, eyeRy).fill({ color: 0xfef08a, alpha: 1 });
      anchorG.ellipse(x + r * 0.26 + tiltDx, y - r * 0.04, 1.15 * s, eyeRy).fill({ color: 0xfef08a, alpha: 1 });
      if (loop.eyeOpen > 0.38) {
        anchorG.circle(x - r * 0.26 + tiltDx, y - r * 0.04, 0.52 * s).fill({ color: 0x1c1917, alpha: 1 });
        anchorG.circle(x + r * 0.26 + tiltDx, y - r * 0.04, 0.52 * s).fill({ color: 0x1c1917, alpha: 1 });
      }
      anchorG
        .poly([x - 0.65 * s + tiltDx, y + 0.55 * s, x + 0.65 * s + tiltDx, y + 0.55 * s, x + tiltDx, y + 1.55 * s])
        .fill({ color: 0xf59e0b, alpha: 1 });

      if (loop.hootRing > 0.02) {
        actorG
          .circle(wx, wy, (4.5 + loop.hootRing * 10) * s)
          .stroke({ color: 0xfef08a, width: 0.9 * s, alpha: (1 - loop.hootRing) * 0.52 });
      }
    } else if (loop.flyingOwl.visible && loop.flyingOwl.alpha > 0.02) {
      const ox = wx + loop.flyingOwl.dx * s;
      const oy = wy + loop.flyingOwl.dy * s;
      const wingLift = -Math.sin(loop.flyingOwl.wingAngle) * 4.2 * s;
      const oa = loop.flyingOwl.alpha;
      anchorG.circle(x, y - 0.1 * s, 0.6 * s).fill({ color: 0xfef08a, alpha: 0.14 });
      actorG
        .moveTo(ox, oy)
        .quadraticCurveTo(ox - 3.6 * s, oy - 2.6 * s + wingLift, ox - 7.2 * s, oy + wingLift * 0.7)
        .stroke({ color: 0x78716c, width: Math.max(1.4, 2.1 * s), cap: "round", alpha: oa })
        .moveTo(ox, oy)
        .quadraticCurveTo(ox + 3.6 * s, oy - 2.6 * s + wingLift, ox + 7.2 * s, oy + wingLift * 0.7)
        .stroke({ color: 0x78716c, width: Math.max(1.4, 2.1 * s), cap: "round", alpha: oa });
      actorG.ellipse(ox, oy, 2.8 * s, 2.1 * s).fill({ color: 0xa8a29e, alpha: oa });
      actorG.circle(ox + loop.flyingOwl.facing * 2.1 * s, oy - 1.2 * s, 1.8 * s).fill({ color: 0xa8a29e, alpha: oa });
      actorG.circle(ox + loop.flyingOwl.facing * 2.7 * s, oy - 1.4 * s, 0.62 * s).fill({ color: 0xfef08a, alpha: oa });
    }
    return;
  }

  if (wonder.kind === "bird_nest") {
    const loop = evalBirdNestCycle(timeSec, seedOffset);
    const nw = 6.8 * s;
    const nh = 3.6 * s;

    // 1) Animated eggs (warming gently -> rapid wiggle & shell crack -> hatch)
    for (let i = 0; i < loop.eggs.length; i++) {
      const egg = loop.eggs[i];
      if (!egg.visible) continue;
      const ex = x + (egg.xOff + egg.wiggle * 1.1) * s;
      const ey = y + (egg.yOff - Math.abs(egg.wiggle) * 0.5) * s;
      const col = i === 0 ? wonder.color : 0xbae6fd;
      anchorG.ellipse(ex, ey, 1.65 * s, 2.05 * s).fill({ color: col, alpha: 0.98 });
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
      const cs = s * (0.68 + ch.growth * 0.24);
      drawTinyBird(
        anchorG,
        x + ch.dx * s,
        y + (ch.dy - ch.hopY) * s,
        cs,
        i === 0 ? 0xfbbf24 : 0xfde68a,
        0xfffbeb,
        ch.facing,
        ch.wingAngle,
        ch.chirpOpen,
        false,
        ch.alpha,
      );
    }

    // 3) Woven twig bowl in front of eggs/nested feet
    anchorG
      .moveTo(x - nw, y - 1.4 * s)
      .quadraticCurveTo(x, y + nh * 1.45, x + nw, y - 1.4 * s)
      .quadraticCurveTo(x, y - 0.4 * s, x - nw, y - 1.4 * s)
      .closePath()
      .fill({ color: 0x78492a, alpha: 0.98 });
    anchorG
      .moveTo(x - nw * 0.95, y - 1.1 * s)
      .quadraticCurveTo(x, y + 0.9 * s, x + nw * 0.95, y - 1.1 * s)
      .stroke({ color: 0xb47b48, width: 1.0 * s, cap: "round", alpha: 0.85 });

    // 4) Mother songbird (either warming/rim on crown, or flying across sky in actorG)
    const mo = loop.mother;
    if (mo.alpha > 0.02) {
      if (mo.mode === "nest" || mo.mode === "rim") {
        drawTinyBird(
          anchorG,
          x + mo.dx * s,
          y + mo.dy * s,
          s * 1.05,
          wonder.accent,
          0xfef3c7,
          mo.headTurn >= 0 ? mo.facing : (-mo.facing as -1 | 1),
          mo.wingPhase,
          mo.hasFood ? 0.45 : 0.05,
          mo.hasFood,
          mo.alpha,
        );
      } else {
        drawTinyBird(
          actorG,
          wx + mo.dx * s,
          wy + mo.dy * s,
          s * 1.05,
          wonder.accent,
          0xfef3c7,
          mo.facing,
          mo.wingPhase,
          0.1,
          mo.hasFood,
          mo.alpha,
        );
      }
    }

    // 5) Fledging chicks flying off into the sky & tiny falling feather during empty phase
    for (let i = 0; i < loop.chicks.length; i++) {
      const ch = loop.chicks[i];
      if (!ch.visible || ch.inNest) continue;
      drawTinyBird(
        actorG,
        wx + ch.dx * s,
        wy + ch.dy * s,
        s * 0.88,
        i === 0 ? 0xfbbf24 : 0xfde68a,
        0xfffbeb,
        ch.facing,
        ch.wingAngle,
        ch.chirpOpen,
        false,
        ch.alpha,
      );
    }
    if (loop.strayFeather.visible && loop.strayFeather.alpha > 0.02) {
      const fx = wx + loop.strayFeather.dx * s;
      const fy = wy + loop.strayFeather.dy * s;
      const [fx2, fy2] = rotateAround(fx + 2.4 * s, fy + 0.5 * s, fx, fy, loop.strayFeather.rot);
      actorG
        .moveTo(fx, fy)
        .lineTo(fx2, fy2)
        .stroke({ color: 0xfde68a, width: Math.max(1.0, 1.3 * s), cap: "round", alpha: loop.strayFeather.alpha });
    }
    return;
  }

  if (wonder.kind === "wind_chime") {
    const loop = evalWindChimeCycle(timeSec, windVal, gustVal, seedOffset);
    const cord = 6.5 * s;
    const [bx, by] = rotateAround(x, y + cord, x, y, loop.bellAngle);
    const [bLeftX, bLeftY] = rotateAround(x - 3.3 * s, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [bRightX, bRightY] = rotateAround(x + 3.3 * s, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [bMidX, bMidY] = rotateAround(x, y + cord + 4.4 * s, x, y, loop.bellAngle);
    const [slipTopX, slipTopY] = rotateAround(bMidX, bMidY + 2.0 * s, bMidX, bMidY, loop.slipAngle);
    const [slipBotX, slipBotY] = rotateAround(bMidX, bMidY + 7.2 * s, bMidX, bMidY, loop.slipAngle);

    anchorG.moveTo(x, y).lineTo(bx, by).stroke({ color: 0xd6d3d1, width: 0.85 * s, alpha: 0.9 });
    anchorG
      .poly([bLeftX, bLeftY, bx - 2.6 * s, by + 0.3 * s, bx, by, bx + 2.6 * s, by + 0.3 * s, bRightX, bRightY])
      .fill({ color: wonder.color, alpha: 0.88 })
      .stroke({ color: 0xffffff, width: 0.75 * s, alpha: 0.75 });
    anchorG.moveTo(bMidX, bMidY).lineTo(slipTopX, slipTopY).stroke({ color: 0xd6d3d1, width: 0.7 * s, alpha: 0.9 });
    anchorG.moveTo(slipTopX, slipTopY).lineTo(slipBotX, slipBotY).stroke({ color: wonder.accent, width: Math.max(1.6, 2.2 * s), alpha: 0.92 });
    if (loop.ringPulse > 0.05) {
      const [ringX, ringY] = wonderWorldPoint(wonder.attach, bx, by + 2.2 * s, pivotX, pivotY, trunkRot, crownRot);
      actorG
        .circle(ringX, ringY, (4.2 + loop.ringPulse * 11) * s)
        .stroke({ color: wonder.color, width: 0.85 * s, alpha: (1 - loop.ringPulse) * 0.45 });
    }
    return;
  }

  // fairy_lanterns
  const loop = evalFairyLanternCycle(timeSec, windVal, gustVal, seedOffset);
  const drop = 7.2 * s;
  const [lx, ly] = rotateAround(x, y + drop, x, y, loop.swingAngle);
  anchorG
    .moveTo(x, y)
    .lineTo(lx, ly - 2.6 * s)
    .stroke({ color: 0x78716c, width: 0.85 * s, alpha: 0.85 });
  anchorG.circle(lx, ly, (5.8 + loop.flameFlicker * 0.8) * s).fill({ color: wonder.color, alpha: (0.20 + nightFactor * 0.24) * loop.flameFlicker });
  anchorG.circle(lx, ly, 3.2 * s).fill({ color: wonder.color, alpha: 0.55 });
  anchorG.ellipse(lx, ly, 1.9 * s, 2.4 * s).fill({ color: 0xfffbeb, alpha: 0.98 });
  anchorG.rect(lx - 2.0 * s, ly - 3.1 * s, 4.0 * s, 1.1 * s).fill({ color: 0x44403c, alpha: 0.95 });

  // Wandering glowing dewdrop orb around the canopy
  const ox = wx + loop.orb.dx * s;
  const oy = wy + loop.orb.dy * s;
  actorG.circle(ox, oy, 3.6 * s).fill({ color: wonder.accent, alpha: (0.20 + nightFactor * 0.22) * loop.orb.pulse });
  actorG.circle(ox, oy, 1.3 * s).fill({ color: 0xffffff, alpha: 0.95 });
}
