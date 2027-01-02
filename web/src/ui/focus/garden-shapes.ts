import type { Graphics } from "pixi.js";
import type { MoonPhaseState, TreeSpecies } from "./garden-pcg";
import type { FallingLeafShape } from "./wonder-loops";

/** Light that gets weaker to its edge, which cannot be seen. */
export function softGlow(g: Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  for (let i = 0; i < 10; i++) g.circle(x, y, r * (1 - i / 10.5)).fill({ color, alpha: alpha * (0.014 + i * i * 0.0034) });
}

/** A glint: four thin rays in a soft light. */
export function drawSparkleStar(g: Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  const waist = r * 0.12, side = r * 0.72;
  softGlow(g, x, y, r * 1.5, color, alpha * 0.62);
  g.moveTo(x, y - r).quadraticCurveTo(x + waist, y - waist, x + side, y).quadraticCurveTo(x + waist, y + waist, x, y + r)
    .quadraticCurveTo(x - waist, y + waist, x - side, y).quadraticCurveTo(x - waist, y - waist, x, y - r).fill({ color: 0xfffdf4, alpha: alpha * 0.9 });
}

/** A paper lantern, lit from inside, `r` wide to each side. */
export function drawPaperLantern(g: Graphics, x: number, y: number, r: number, color: number, alpha = 1) {
  const h = r * 1.15, wood = 0x5a3d26;
  const paper = (w: number) => g.moveTo(x - r * 0.5 * w, y - h).bezierCurveTo(x - r * 1.25 * w, y - h * 0.7, x - r * 1.25 * w, y + h * 0.7, x - r * 0.5 * w, y + h).lineTo(x + r * 0.5 * w, y + h).bezierCurveTo(x + r * 1.25 * w, y + h * 0.7, x + r * 1.25 * w, y - h * 0.7, x + r * 0.5 * w, y - h).closePath();
  paper(1).fill({ color, alpha });
  // The flame stands a little under the middle.
  for (let i = 1; i < 6; i++) g.ellipse(x, y + h * 0.16, r * (0.84 - i * 0.13), h * (0.86 - i * 0.13)).fill({ color: 0xfff2c8, alpha: alpha * 0.2 });
  for (const k of [-0.5, 0, 0.5]) g.moveTo(x - r * (0.98 - Math.abs(k) * 0.24), y + k * h).quadraticCurveTo(x, y + k * h + r * 0.16, x + r * (0.98 - Math.abs(k) * 0.24), y + k * h).stroke({ color: wood, width: r * 0.08, alpha: alpha * 0.3 });
  g.roundRect(x - r * 0.56, y - h - r * 0.16, r * 1.12, r * 0.28, r * 0.1).roundRect(x - r * 0.5, y + h - r * 0.12, r, r * 0.24, r * 0.1).fill({ color: wood, alpha });
  g.moveTo(x, y + h).lineTo(x, y + h + r * 0.7).stroke({ color: wood, width: r * 0.12, cap: "round", alpha: alpha * 0.8 });
}

/** Seen from above with its wings open. Whoever moves it makes it narrow to close them. */
export function drawButterfly(g: Graphics, color: number) {
  for (const s of [-1, 1]) {
    g.moveTo(s * 0.2, 0.2).bezierCurveTo(s * 1.4, 0.2, s * 3.4, 1, s * 2.9, 2.6).bezierCurveTo(s * 2.4, 3.9, s * 0.9, 2.8, s * 0.2, 0.8).fill({ color: 0xc98a35, alpha: 0.95 });
    g.moveTo(s * 0.2, 0.4).bezierCurveTo(s * 0.8, -1.4, s * 2.6, -3.9, s * 4.3, -3.5).bezierCurveTo(s * 5, -2.6, s * 3.8, 0.5, s * 2, 0.9).quadraticCurveTo(s * 0.9, 1, s * 0.2, 0.4).fill({ color: 0x5b3a1e, alpha: 0.95 });
    g.moveTo(s * 0.35, 0.3).bezierCurveTo(s * 0.9, -1.1, s * 2.4, -3, s * 3.6, -2.9).bezierCurveTo(s * 4, -2.1, s * 3.2, 0.2, s * 1.9, 0.55).quadraticCurveTo(s * 1, 0.7, s * 0.35, 0.3).fill({ color, alpha: 0.95 });
    for (const [x, y] of [[3.1, -2.2], [2.2, -1.5], [2.7, -0.7]]) g.moveTo(s * 0.5, 0.1).lineTo(s * x, y).stroke({ color: 0x5b3a1e, width: 0.16, alpha: 0.55 });
    g.circle(s * 2.1, 2.4, 0.34).fill({ color: 0x5b3a1e, alpha: 0.6 });
    g.moveTo(0, -1.4).quadraticCurveTo(s * 0.5, -2.6, s * 1.1, -2.9).stroke({ color: 0x3a2818, width: 0.18, cap: "round" });
  }
  g.ellipse(0, 0.3, 0.38, 1.8).fill(0x3a2818);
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
  /** Below 1 the blades are thin. */
  wide = 1,
) {
  for (let b = 0; b < bladeCount; b++) {
    const frac = bladeCount > 1 ? b / (bladeCount - 1) - 0.5 : 0;
    const bx = x + frac * 7.2 * scale;
    const h = (7.5 + ((b * 7) % 5) * 1.45 - Math.abs(frac) * 2.2) * scale;
    const bw = (1.35 + (b % 2) * 0.35) * scale * wide;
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

  if (shape === "willow" || shape === "palm" || shape === "coconut" || shape === "olive") {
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

export function drawPlantedSeed(
  g: Graphics,
  choice: TreeSpecies,
  cx: number,
  cy: number,
  s: number,
  alpha: number,
  /** What becomes of its colors. It is a plain seed, because all colors of its species can come of it. */
  dye: (color: number) => number,
) {
  if (choice === "oak") {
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

  if (choice === "blossom") {
    // Pale rose sakura pit
    g.ellipse(cx, cy + 1.4 * s, 3.8 * s, 4.8 * s).fill({ color: dye(0xe69db0), alpha });
    g.ellipse(cx - 1.0 * s, cy + 0.8 * s, 1.1 * s, 2.3 * s).fill({ color: dye(0xfce7f3), alpha: alpha * 0.85 });
    g.moveTo(cx + 0.9 * s, cy - 3 * s).quadraticCurveTo(cx + 2.7 * s, cy + 1.4 * s, cx + 0.9 * s, cy + 5.8 * s).stroke({ color: dye(0xb4607c), width: 0.8 * s, cap: "round", alpha: alpha * 0.7 });
    return;
  }

  if (choice === "fruit") {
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
    return;
  }

  if (choice === "coconut") {
    // A round nut in its husk, with the three eyes
    g.circle(cx, cy + 0.4 * s, 5.3 * s).fill({ color: dye(0x7a5233), alpha }).ellipse(cx - 1.7 * s, cy - 1.3 * s, 1.7 * s, 2.3 * s).fill({ color: dye(0xb98a5c), alpha: alpha * 0.7 });
    for (const [x, y] of [[0.6, 0.2], [2.5, 0.7], [1.3, 2.2]] as const) g.circle(cx + x * s, cy + y * s, 0.7 * s).fill({ color: dye(0x3b2416), alpha });
    for (const x of [-3.6, -1.2, 3.4]) g.moveTo(cx + x * 0.5 * s, cy - 4.4 * s).quadraticCurveTo(cx + x * 1.3 * s, cy + 0.4 * s, cx + x * 0.5 * s, cy + 5 * s).stroke({ color: dye(0x573822), width: 0.5 * s, alpha: alpha * 0.55 });
    return;
  }

  if (choice === "acacia") {
    // A hard brown seed with the pale horseshoe that every acacia has
    g.ellipse(cx, cy + 0.4 * s, 4 * s, 5.4 * s).fill({ color: dye(0x6b4527), alpha }).ellipse(cx, cy + 0.6 * s, 2.3 * s, 3.5 * s).stroke({ color: dye(0xcf9f62), width: 0.8 * s, alpha: alpha * 0.9 }).ellipse(cx - 1.6 * s, cy - 2.2 * s, 0.8 * s, 1.3 * s).fill({ color: dye(0xe9c795), alpha: alpha * 0.7 });
    return;
  }

  if (choice === "olive") {
    g.ellipse(cx, cy + 0.5 * s, 4 * s, 5.4 * s).fill({ color: dye(0x6f7f2e), alpha }).ellipse(cx - 1.2 * s, cy - 0.7 * s, 1.7 * s, 2.9 * s).fill({ color: dye(0xb9c667), alpha: alpha * 0.75 }).ellipse(cx - 1.6 * s, cy - 2.2 * s, 0.6 * s, 0.9 * s).fill({ color: dye(0xfaffd8), alpha: alpha * 0.9 }).circle(cx, cy - 4.7 * s, 0.7 * s).fill({ color: dye(0x4b3a20), alpha });
    return;
  }

  if (choice === "maple") {
    // The two-winged key that turns in the wind
    for (const side of [-1, 1]) g.moveTo(cx + side * 0.6 * s, cy - 3.4 * s).bezierCurveTo(cx + side * 5 * s, cy - 4.6 * s, cx + side * 8 * s, cy + 0.6 * s, cx + side * 6.4 * s, cy + 5 * s).bezierCurveTo(cx + side * 4.6 * s, cy + 3.4 * s, cx + side * 2.8 * s, cy + 0.4 * s, cx + side * 0.6 * s, cy - 0.6 * s).closePath().fill({ color: dye(side < 0 ? 0xd98a4a : 0xc26a35), alpha })
      .moveTo(cx + side * 1.4 * s, cy - 2.2 * s).quadraticCurveTo(cx + side * 4.8 * s, cy - 1 * s, cx + side * 5.8 * s, cy + 3.4 * s).stroke({ color: dye(0xf3c58a), width: 0.6 * s, alpha: alpha * 0.8 });
    for (const side of [-1, 1]) g.ellipse(cx + side * 1.5 * s, cy - 1.8 * s, 1.9 * s, 1.6 * s).fill({ color: dye(0x7a3d22), alpha });
    return;
  }

  if (choice === "juniper") {
    g.circle(cx, cy + 0.6 * s, 4.9 * s).fill({ color: dye(0x4b5c96), alpha }).circle(cx - 1 * s, cy - 0.6 * s, 3.1 * s).fill({ color: dye(0x9fb0dc), alpha: alpha * 0.6 }).circle(cx - 1.9 * s, cy - 1.9 * s, 0.9 * s).fill({ color: dye(0xf1f5ff), alpha: alpha * 0.9 });
    for (const turn of [-2.4, -1.57, -0.74]) g.moveTo(cx, cy - 3.6 * s).lineTo(cx + Math.cos(turn) * 1.6 * s, cy - 3.6 * s + Math.sin(turn) * 1.6 * s).stroke({ color: dye(0x2f3c66), width: 0.7 * s, cap: "round", alpha });
    return;
  }

  if (choice === "banyan") {
    // A small ripe fig
    g.moveTo(cx, cy - 5.4 * s).bezierCurveTo(cx + 2 * s, cy - 3 * s, cx + 5 * s, cy - 1.4 * s, cx + 4.4 * s, cy + 2 * s).bezierCurveTo(cx + 3.6 * s, cy + 6 * s, cx - 3.6 * s, cy + 6 * s, cx - 4.4 * s, cy + 2 * s).bezierCurveTo(cx - 5 * s, cy - 1.4 * s, cx - 2 * s, cy - 3 * s, cx, cy - 5.4 * s).closePath().fill({ color: dye(0xbf4c36), alpha })
      .ellipse(cx - 1.7 * s, cy + 0.6 * s, 1.1 * s, 2.1 * s).fill({ color: dye(0xf0a070), alpha: alpha * 0.8 }).circle(cx, cy + 4.3 * s, 0.9 * s).fill({ color: dye(0x6a2620), alpha });
    return;
  }

  if (choice === "palm") {
    // The stone of a date: long, with a deep line down its middle
    g.moveTo(cx, cy - 5.8 * s).bezierCurveTo(cx + 3.3 * s, cy - 4 * s, cx + 3.5 * s, cy + 4 * s, cx, cy + 6 * s).bezierCurveTo(cx - 3.5 * s, cy + 4 * s, cx - 3.3 * s, cy - 4 * s, cx, cy - 5.8 * s).closePath().fill({ color: dye(0xa9774a), alpha })
      .ellipse(cx - 1.3 * s, cy - 0.4 * s, 0.8 * s, 3.2 * s).fill({ color: dye(0xdcae78), alpha: alpha * 0.8 });
    g.moveTo(cx + 0.5 * s, cy - 4.4 * s).quadraticCurveTo(cx + 0.9 * s, cy, cx + 0.5 * s, cy + 4.6 * s).stroke({ color: dye(0x5d3a20), width: 0.9 * s, cap: "round", alpha: alpha * 0.85 });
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
