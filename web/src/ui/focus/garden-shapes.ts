import type { Graphics } from "pixi.js";
import { lerpColor } from "./garden-palette";
import type { MoonPhaseState, TreeSpecies } from "./garden-pcg";
import type { FallingLeafShape } from "./wonder-loops";

export function drawSparkleStar(g: Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  const arm = r;
  const waist = r * 0.26;
  g.circle(x, y, arm * 1.25).fill({ color, alpha: alpha * 0.22 });
  g.poly([
    x, y - arm,
    x + waist, y - waist,
    x + arm, y,
    x + waist, y + waist,
    x, y + arm,
    x - waist, y + waist,
    x - arm, y,
    x - waist, y - waist,
  ]).fill({ color, alpha });
  g.circle(x, y, Math.max(0.7, r * 0.28)).fill({ color: 0xffffff, alpha });
}

export function drawGrassBladeCluster(
  g: Graphics,
  x: number,
  y: number,
  scale: number,
  lean: number,
  bladeCount: number,
  baseCol: number,
  midCol: number,
  tipCol: number,
  alpha = 0.94,
) {
  for (let b = 0; b < bladeCount; b++) {
    const frac = bladeCount > 1 ? b / (bladeCount - 1) - 0.5 : 0;
    const bx = x + frac * 7.2 * scale;
    const h = (7.5 + ((b * 7) % 5) * 1.45 - Math.abs(frac) * 2.2) * scale;
    const bw = (1.35 + (b % 2) * 0.35) * scale;
    const curveLean = (lean * 6.5 + frac * 5.2) * scale;
    const col = b === 0 ? baseCol : b % 2 === 1 ? midCol : tipCol;
    g.moveTo(bx - bw, y + 1.2 * scale)
      .quadraticCurveTo(bx + curveLean * 0.45, y - h * 0.55, bx + curveLean, y - h)
      .quadraticCurveTo(bx + curveLean * 0.5 + bw * 0.65, y - h * 0.5, bx + bw, y + 1.2 * scale)
      .closePath()
      .fill({ color: col, alpha });
  }
}

export function drawFallingLeafShape(
  g: Graphics,
  shape: FallingLeafShape,
  x: number,
  y: number,
  size: number,
  rot: number,
  primary: number,
  secondary: number,
  alpha = 0.9,
) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pt = (lx: number, ly: number): [number, number] => [x + lx * c - ly * s, y + lx * s + ly * c];

  if (shape === "petal" || shape === "blossom") {
    const [cx1, cy1] = pt(-size * 0.25, -size * 0.12);
    const [cx2, cy2] = pt(size * 0.25, -size * 0.12);
    const [tx, ty] = pt(0, size * 0.55);
    const [nx, ny] = pt(0, -size * 0.45);
    g.poly([tx, ty, cx1, cy1, nx, ny, cx2, cy2]).fill({ color: primary, alpha });
    const [bx, by] = pt(0, size * 0.2);
    g.circle(bx, by, Math.max(0.55, size * 0.22)).fill({ color: secondary, alpha: alpha * 0.65 });
    return;
  }

  if (shape === "pine") {
    const [bx, by] = pt(0, size * 0.55);
    const [t1x, t1y] = pt(-size * 0.55, -size * 0.85);
    const [t2x, t2y] = pt(0, -size * 1.0);
    const [t3x, t3y] = pt(size * 0.52, -size * 0.82);
    g.moveTo(bx, by).lineTo(t1x, t1y)
      .moveTo(bx, by).lineTo(t2x, t2y)
      .moveTo(bx, by).lineTo(t3x, t3y)
      .stroke({ color: primary, width: Math.max(0.75, size * 0.24), cap: "round", alpha });
    return;
  }

  if (shape === "willow") {
    const L = size * 1.45;
    const W = size * 0.34;
    const [p0x, p0y] = pt(-L, 0);
    const [p1x, p1y] = pt(-L * 0.25, -W);
    const [p2x, p2y] = pt(L * 0.4, -W * 0.75);
    const [p3x, p3y] = pt(L, 0);
    const [p4x, p4y] = pt(L * 0.4, W * 0.75);
    const [p5x, p5y] = pt(-L * 0.25, W);
    g.poly([p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, p5x, p5y]).fill({ color: primary, alpha });
    g.moveTo(p0x, p0y).lineTo(p3x, p3y).stroke({ color: secondary, width: 0.55, alpha: alpha * 0.55 });
    return;
  }

  // Pointed orchard/oak leaf with subtle central vein
  const L = size * 1.08;
  const W = size * 0.58;
  const [p0x, p0y] = pt(-L, 0);
  const [p1x, p1y] = pt(-L * 0.35, -W * 0.9);
  const [p2x, p2y] = pt(L * 0.35, -W * 0.8);
  const [p3x, p3y] = pt(L, 0);
  const [p4x, p4y] = pt(L * 0.35, W * 0.8);
  const [p5x, p5y] = pt(-L * 0.35, W * 0.9);
  g.poly([p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, p5x, p5y]).fill({ color: primary, alpha });
  g.moveTo(p0x, p0y).lineTo(p3x, p3y).stroke({ color: secondary, width: 0.6, alpha: alpha * 0.48 });
}

export function drawFlower(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  rot: number,
  primary: number,
  secondary: number,
  center: number,
  alpha = 0.96,
) {
  g.circle(x, y, r * 1.05).fill({ color: primary, alpha: alpha * 0.14 });
  for (let k = 0; k < 5; k++) {
    const ang = rot + (k * Math.PI * 2) / 5;
    const px = x + Math.cos(ang) * r * 0.52;
    const py = y + Math.sin(ang) * r * 0.52;
    g.circle(px, py, Math.max(0.85, r * 0.42)).fill({ color: k % 2 === 0 ? primary : secondary, alpha });
  }
  g.circle(x, y, Math.max(0.7, r * 0.22)).fill({ color: center, alpha });
}

export function drawFruit(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  primary: number,
  secondary: number,
  center: number,
  alpha = 0.98,
) {
  g.moveTo(x, y - r * 0.85)
    .lineTo(x + 0.8, y - r * 1.45)
    .stroke({ color: 0x3b2a1e, width: Math.max(0.75, r * 0.24), cap: "round", alpha });
  g.ellipse(x + r * 0.48, y - r * 1.15, Math.max(1.1, r * 0.45), Math.max(0.65, r * 0.22)).fill({ color: 0x3b8c52, alpha });
  g.circle(x + r * 0.1, y + r * 0.1, r * 0.96).fill({ color: 0x1e293b, alpha: alpha * 0.18 });
  g.circle(x, y, r).fill({ color: primary, alpha });
  g.circle(x - r * 0.22, y - r * 0.18, r * 0.62).fill({ color: secondary, alpha: alpha * 0.50 });
  g.circle(x - r * 0.34, y - r * 0.34, Math.max(0.7, r * 0.22)).fill({ color: center, alpha: alpha * 0.92 });
}

/** A pine cone that hangs from (x, y). */
export function drawCone(g: Graphics, x: number, y: number, r: number, color: number, alpha = 1) {
  const wood = lerpColor(color, 0x9a6a3e, 0.72), gap = lerpColor(color, 0x3c2516, 0.78);
  g.ellipse(x, y + r * 1.15, r * 0.82, r * 1.4).fill({ color: gap, alpha });
  // Scales in rows, those of the next row between them.
  for (let row = 0; row < 5; row++) {
    const cy = y + r * (0.1 + row * 0.5), half = r * [0.42, 0.62, 0.64, 0.5, 0.26][row], count = row % 2 ? 3 : 2;
    for (let k = 0; k < count; k++) g.ellipse(x + half * ((k + 0.5) / count * 2 - 1), cy, half / count * 0.92, r * 0.26).fill({ color: lerpColor(wood, 0xd9a066, k === 0 ? 0.32 : 0.08), alpha });
  }
}

export function drawSeedVectorIcon(
  g: Graphics,
  choice: TreeSpecies | "auto",
  cx: number,
  cy: number,
  s = 1,
  alpha = 1,
  /** For a seed in the ground: what becomes of its colors. It is a plain seed there, because all colors of its species can come of it. */
  planted?: (color: number) => number,
) {
  const dye = planted ?? ((color: number) => color);
  if (choice === "auto") {
    g.circle(cx, cy, 8.5 * s).fill({ color: dye(0x8b5cf6), alpha: alpha * 0.22 });
    g.circle(cx, cy, 6.2 * s).fill({ color: dye(0xfde68a), alpha: alpha * 0.28 });
    g.ellipse(cx, cy + 0.5 * s, 4.4 * s, 5.6 * s)
      .fill({ color: dye(0x6d28d9), alpha })
      .stroke({ color: dye(0xfde68a), width: 1.1 * s, alpha });
    // Tiny 4-point star sparkle in center of mystery seed
    g.poly([
      cx, cy - 3.2 * s,
      cx + 1.0 * s, cy - 0.5 * s,
      cx + 3.2 * s, cy + 0.3 * s,
      cx + 1.0 * s, cy + 1.1 * s,
      cx, cy + 3.8 * s,
      cx - 1.0 * s, cy + 1.1 * s,
      cx - 3.2 * s, cy + 0.3 * s,
      cx - 1.0 * s, cy - 0.5 * s,
    ]).fill({ color: dye(0xfef3c7), alpha });
    return;
  }

  if (choice === "oak" && planted) {
    // An acorn that stands on its cap, because the shoot comes out of its tip
    g.moveTo(cx, cy - 5.4 * s)
      .bezierCurveTo(cx + 0.8 * s, cy - 4 * s, cx + 4.6 * s, cy - 4.2 * s, cx + 4.3 * s, cy + 1.4 * s)
      .bezierCurveTo(cx + 4 * s, cy + 4.6 * s, cx - 4 * s, cy + 4.6 * s, cx - 4.3 * s, cy + 1.4 * s)
      .bezierCurveTo(cx - 4.6 * s, cy - 4.2 * s, cx - 0.8 * s, cy - 4 * s, cx, cy - 5.4 * s)
      .closePath()
      .fill({ color: dye(0xc08a52), alpha });
    g.ellipse(cx - 1.6 * s, cy - 0.9 * s, 1.1 * s, 2.1 * s).fill({ color: dye(0xe8bd86), alpha: alpha * 0.75 });
    g.ellipse(cx, cy + 3 * s, 5.2 * s, 2.7 * s)
      .fill({ color: dye(0x5c4033), alpha })
      .stroke({ color: dye(0x3e2723), width: 0.7 * s, alpha: alpha * 0.65 });
    return;
  }

  if (choice === "oak") {
    // Stem + warm oak acorn + cross-textured cap
    g.moveTo(cx, cy - 4.5 * s)
      .lineTo(cx + 0.8 * s, cy - 7.4 * s)
      .stroke({ color: 0x5c4033, width: 1.4 * s, cap: "round", alpha });
    g.ellipse(cx, cy + 1.2 * s, 4.3 * s, 5.1 * s).fill({ color: 0xb47b48, alpha });
    g.ellipse(cx - 1.3 * s, cy + 0.4 * s, 1.3 * s, 2.2 * s).fill({ color: 0xdca56c, alpha: alpha * 0.7 });
    g.ellipse(cx, cy - 2.6 * s, 4.9 * s, 2.5 * s)
      .fill({ color: 0x5c4033, alpha })
      .stroke({ color: 0x3e2723, width: 0.7 * s, alpha: alpha * 0.65 });
    return;
  }

  if (choice === "blossom") {
    // Pale rose sakura pit, on a button with a tiny 5-petal bloom bud at top
    g.ellipse(cx, cy + 1.4 * s, 3.8 * s, 4.8 * s).fill({ color: dye(0xe69db0), alpha });
    g.ellipse(cx - 1.0 * s, cy + 0.8 * s, 1.1 * s, 2.3 * s).fill({ color: dye(0xfce7f3), alpha: alpha * 0.85 });
    if (planted) g.moveTo(cx + 0.9 * s, cy - 3 * s).quadraticCurveTo(cx + 2.7 * s, cy + 1.4 * s, cx + 0.9 * s, cy + 5.8 * s).stroke({ color: dye(0xb4607c), width: 0.8 * s, cap: "round", alpha: alpha * 0.7 });
    else drawFlower(g, cx + 2.2 * s, cy - 3.4 * s, 3.4 * s, 0.25, 0xf9a8d4, 0xfdf2f8, 0xfacc15, alpha);
    return;
  }

  if (choice === "fruit" && planted) {
    // A brown pip
    g.moveTo(cx, cy - 5.2 * s)
      .bezierCurveTo(cx + 1.8 * s, cy - 3 * s, cx + 4.4 * s, cy - 0.4 * s, cx + 3.8 * s, cy + 3 * s)
      .bezierCurveTo(cx + 3 * s, cy + 6.6 * s, cx - 3 * s, cy + 6.6 * s, cx - 3.8 * s, cy + 3 * s)
      .bezierCurveTo(cx - 4.4 * s, cy - 0.4 * s, cx - 1.8 * s, cy - 3 * s, cx, cy - 5.2 * s)
      .closePath()
      .fill({ color: dye(0xa3622f), alpha })
      .stroke({ color: dye(0x5f3517), width: 0.7 * s, alpha: alpha * 0.65 });
    g.ellipse(cx - 1.4 * s, cy + 0.7 * s, 0.9 * s, 2.3 * s).fill({ color: dye(0xe9b983), alpha: alpha * 0.8 });
    return;
  }

  if (choice === "fruit") {
    // Plump apple with bright green leaf
    g.moveTo(cx, cy - 3.6 * s)
      .lineTo(cx + 0.4 * s, cy - 6.8 * s)
      .stroke({ color: 0x5c4033, width: 1.3 * s, cap: "round", alpha });
    g.ellipse(cx + 3.0 * s, cy - 5.2 * s, 2.6 * s, 1.3 * s).fill({ color: 0x22c55e, alpha });
    g.circle(cx, cy + 1.4 * s, 4.9 * s).fill({ color: 0xe11d48, alpha });
    g.circle(cx - 1.5 * s, cy - 0.1 * s, 1.8 * s).fill({ color: 0xfda4af, alpha: alpha * 0.6 });
    return;
  }

  if (choice === "willow") {
    // Graceful sage teardrop catkin with twin wispy filaments
    g.moveTo(cx, cy - 5.4 * s)
      .quadraticCurveTo(cx + 4.4 * s, cy - 0.5 * s, cx, cy + 5.6 * s)
      .quadraticCurveTo(cx - 4.4 * s, cy - 0.5 * s, cx, cy - 5.4 * s)
      .closePath()
      .fill({ color: dye(0x3b8c66), alpha });
    g.moveTo(cx - 0.8 * s, cy - 2.6 * s)
      .quadraticCurveTo(cx - 1.8 * s, cy + 0.6 * s, cx - 0.4 * s, cy + 3.4 * s)
      .stroke({ color: dye(0xa7f3d0), width: 1.0 * s, cap: "round", alpha: alpha * 0.85 });
    if (!planted) g.moveTo(cx, cy + 5.2 * s)
      .quadraticCurveTo(cx + 2.4 * s, cy + 7.2 * s, cx + 1.2 * s, cy + 8.6 * s)
      .stroke({ color: dye(0x6ee7b7), width: 1.0 * s, cap: "round", alpha: alpha * 0.8 });
    return;
  }

  // Pine: an open cone, its scales in rows that get wider to the bottom
  g.moveTo(cx, cy - 7.4 * s).quadraticCurveTo(cx + 5.6 * s, cy - 1.6 * s, cx + 4.2 * s, cy + 4.2 * s)
    .quadraticCurveTo(cx, cy + 8 * s, cx - 4.2 * s, cy + 4.2 * s).quadraticCurveTo(cx - 5.6 * s, cy - 1.6 * s, cx, cy - 7.4 * s)
    .closePath().fill({ color: dye(0x4f2d1a), alpha });
  for (let row = 0; row < 5; row++) {
    const half = [1.5, 2.9, 4.1, 4.7, 4.1][row] * s, count = [1, 2, 3, 3, 3][row], y = cy + (-4.9 + row * 2.35) * s;
    for (let i = 0; i < count; i++) {
      const x = cx + ((i + 0.5) / count * 2 - 1) * half, r = half / count * 1.02;
      g.moveTo(x - r, y).quadraticCurveTo(x - r * 0.7, y + 2.5 * s, x, y + 2.7 * s).quadraticCurveTo(x + r * 0.7, y + 2.5 * s, x + r, y)
        .quadraticCurveTo(x, y - 0.9 * s, x - r, y).closePath().fill({ color: dye((i + row) % 2 ? 0xa86d42 : 0x8f5835), alpha });
    }
  }
}

export function drawMoonPhase(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  moon: MoonPhaseState,
  moonColor: number,
  moonHalo: number,
  bodyAlpha: number,
) {
  const glowScale = 0.28 + 0.72 * moon.illumination;
  const outerR = 40 * (0.76 + 0.24 * moon.illumination);
  for (let step = 0; step < 6; step++) {
    const tStep = step / 5;
    const rad = outerR - tStep * (outerR - r * 1.15);
    const col = step < 3 ? moonHalo : moonColor;
    g.circle(cx, cy, rad).fill({ color: col, alpha: (0.032 + tStep * 0.014) * glowScale * bodyAlpha });
  }

  g.circle(cx, cy, r)
    .fill({ color: moonColor, alpha: 0.08 * bodyAlpha })
    .circle(cx, cy, r)
    .stroke({ color: moonColor, width: 0.75, alpha: 0.18 * bodyAlpha });

  if (moon.illumination <= 0.015) return;

  const dir = moon.waxing ? 1 : -1;
  const kTerm = Math.cos(moon.phase * Math.PI * 2);
  const steps = 24;
  const pts: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const theta = -Math.PI * 0.5 + (i / steps) * Math.PI;
    pts.push(cx + dir * Math.cos(theta) * r, cy + Math.sin(theta) * r);
  }
  for (let i = steps; i >= 0; i--) {
    const theta = -Math.PI * 0.5 + (i / steps) * Math.PI;
    pts.push(cx + dir * Math.cos(theta) * r * kTerm, cy + Math.sin(theta) * r);
  }
  g.poly(pts).fill({ color: moonColor, alpha: 0.95 * bodyAlpha });

  if (moon.illumination >= 0.45) {
    g.circle(cx + dir * r * 0.34, cy - r * 0.22, r * 0.19)
      .fill({ color: 0x475569, alpha: 0.11 * bodyAlpha })
      .circle(cx + dir * r * 0.16, cy + r * 0.28, r * 0.14)
      .fill({ color: 0x475569, alpha: 0.09 * bodyAlpha })
      .circle(cx + dir * r * 0.46, cy + r * 0.10, r * 0.11)
      .fill({ color: 0x475569, alpha: 0.08 * bodyAlpha });
  }
}
