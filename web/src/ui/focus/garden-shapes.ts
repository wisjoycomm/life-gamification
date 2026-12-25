import type { Graphics, Matrix, Texture } from "pixi.js";
import type { BranchSegment, MoonPhaseState, TreeSpecies } from "./garden-pcg";
import type { FallingLeafShape } from "./wonder-loops";

function perp(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

type BranchRibbonSample = {
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  r: number;
};

function sampleBranchRibbon(
  seg: BranchSegment,
  t: number,
  posScale: number,
  girthScale: number,
): BranchRibbonSample[] {
  const sx0 = seg.x0 * posScale;
  const sy0 = seg.y0 * posScale;
  const scx = seg.cx * posScale;
  const scy = seg.cy * posScale;
  const sx1 = seg.x1 * posScale;
  const sy1 = seg.y1 * posScale;

  const steps = 8;
  const tipTaper = t < 1 ? 0.42 + 0.58 * t : 1;
  const rStart = seg.w0 * 0.5 * girthScale;
  const rEnd = (seg.w0 + (seg.w1 - seg.w0) * t) * 0.5 * girthScale * tipTaper;

  const samples: BranchRibbonSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const tt = t * u;
    const om = 1 - tt;
    const cx = om * om * sx0 + 2 * om * tt * scx + tt * tt * sx1;
    const cy = om * om * sy0 + 2 * om * tt * scy + tt * tt * sy1;

    const tx = 2 * om * (scx - sx0) + 2 * tt * (sx1 - scx) || (sx1 - sx0) || 0;
    const ty = 2 * om * (scy - sy0) + 2 * tt * (sy1 - scy) || (sy1 - sy0) || -1;
    const [nx, ny] = perp(tx, ty);

    // Smooth flared base collar where child limbs meet parent bark (eliminates pinched step seams)
    const collarBoost = seg.depth >= 1 && u < 0.28 ? 1 + 0.16 * Math.pow(1 - u / 0.28, 2) : 1;
    const r = (rStart + (rEnd - rStart) * u) * collarBoost;
    samples.push({ cx, cy, nx, ny, r });
  }
  return samples;
}

export function drawBranchBasePass(
  g: Graphics,
  seg: BranchSegment,
  t: number,
  fillStyle: { texture: Texture; color: number; textureSpace: "global"; matrix: Matrix } | number,
  posScale = 1,
  girthScale = 1,
) {
  if (t <= 0.02) return;
  const samples = sampleBranchRibbon(seg, t, posScale, girthScale);
  const polyPts: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    polyPts.push(s.cx - s.nx * s.r, s.cy - s.ny * s.r);
  }
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    polyPts.push(s.cx + s.nx * s.r, s.cy + s.ny * s.r);
  }
  g.poly(polyPts).fill(fillStyle);
  const first = samples[0];
  const last = samples[samples.length - 1];
  g.circle(first.cx, first.cy, first.r * 0.96).fill(fillStyle);
  g.circle(last.cx, last.cy, Math.max(0.6, last.r)).fill(fillStyle);
}

export function drawBranchDetailPass(
  g: Graphics,
  seg: BranchSegment,
  t: number,
  shadowCol: number,
  hiCol: number,
  highlight: boolean,
  posScale = 1,
  girthScale = 1,
) {
  if (t <= 0.06) return;
  const samples = sampleBranchRibbon(seg, t, posScale, girthScale);
  // Keep shading & crevices strictly inside branch interior (avoiding u = 0 & u = 1 fork seams)
  const startIdx = seg.depth >= 1 ? 1 : 0;
  const endIdx = samples.length - 1;
  if (endIdx <= startIdx) return;

  // Cylindrical shaded ridge on right edge
  if (seg.depth <= 2) {
    const s0 = samples[startIdx];
    g.moveTo(s0.cx + s0.nx * s0.r * 0.68, s0.cy + s0.ny * s0.r * 0.68);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const s = samples[i];
      g.lineTo(s.cx + s.nx * s.r * 0.68, s.cy + s.ny * s.r * 0.68);
    }
    const midR = samples[Math.floor((startIdx + endIdx) * 0.5)].r;
    g.stroke({ color: shadowCol, width: Math.max(0.85, midR * 0.42), cap: "round", alpha: 0.36 });
  }

  // Sunlit/moonlit warm rim ridge on left edge
  if (highlight && seg.depth <= 2) {
    const s0 = samples[startIdx];
    g.moveTo(s0.cx - s0.nx * s0.r * 0.66, s0.cy - s0.ny * s0.r * 0.66);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const s = samples[i];
      g.lineTo(s.cx - s.nx * s.r * 0.66, s.cy - s.ny * s.r * 0.66);
    }
    const midR = samples[Math.floor((startIdx + endIdx) * 0.5)].r;
    g.stroke({ color: hiCol, width: Math.max(0.75, midR * 0.28), cap: "round", alpha: 0.46 });
  }

  // Curving organic interior wood-grain strands on trunks & primary boughs
  if (seg.depth <= 1 && samples.length >= 6) {
    const offsets = seg.depth === 0 ? [-0.32, 0.22] : [0.0];
    for (const off of offsets) {
      const gStart = Math.max(startIdx, 1);
      const gEnd = Math.min(endIdx, samples.length - 2);
      if (gEnd <= gStart) continue;
      const pStart = samples[gStart];
      g.moveTo(pStart.cx + pStart.nx * pStart.r * off, pStart.cy + pStart.ny * pStart.r * off);
      for (let i = gStart + 1; i <= gEnd; i++) {
        const s = samples[i];
        const grainShift = off + Math.sin(i * 1.15 + seg.x1 * 0.1) * 0.08;
        g.lineTo(s.cx + s.nx * s.r * grainShift, s.cy + s.ny * s.r * grainShift);
      }
      g.stroke({
        color: off < 0 ? shadowCol : hiCol,
        width: Math.max(0.7, 0.9 * girthScale),
        cap: "round",
        alpha: 0.26,
      });
    }
  }
}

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

export function drawRotatedDab(g: Graphics, x: number, y: number, rx: number, ry: number, rot: number, color: number, alpha = 1) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    pts.push(x + lx * c - ly * s, y + lx * s + ly * c);
  }
  g.poly(pts).fill({ color, alpha });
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

export function drawSeedVectorIcon(
  g: Graphics,
  choice: TreeSpecies | "auto",
  cx: number,
  cy: number,
  s = 1,
  alpha = 1,
) {
  if (choice === "auto") {
    g.circle(cx, cy, 8.5 * s).fill({ color: 0x8b5cf6, alpha: alpha * 0.22 });
    g.circle(cx, cy, 6.2 * s).fill({ color: 0xfde68a, alpha: alpha * 0.28 });
    g.ellipse(cx, cy + 0.5 * s, 4.4 * s, 5.6 * s)
      .fill({ color: 0x6d28d9, alpha })
      .stroke({ color: 0xfde68a, width: 1.1 * s, alpha });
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
    ]).fill({ color: 0xfef3c7, alpha });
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
    // Pale rose sakura pit with a tiny 5-petal bloom bud at top
    g.ellipse(cx, cy + 1.4 * s, 3.8 * s, 4.8 * s).fill({ color: 0xe69db0, alpha });
    g.ellipse(cx - 1.0 * s, cy + 0.8 * s, 1.1 * s, 2.3 * s).fill({ color: 0xfce7f3, alpha: alpha * 0.85 });
    drawFlower(g, cx + 2.2 * s, cy - 3.4 * s, 3.4 * s, 0.25, 0xf9a8d4, 0xfdf2f8, 0xfacc15, alpha);
    return;
  }

  if (choice === "fruit") {
    // Plump orchard pip with bright green sprout leaf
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
      .fill({ color: 0x3b8c66, alpha });
    g.moveTo(cx - 0.8 * s, cy - 2.6 * s)
      .quadraticCurveTo(cx - 1.8 * s, cy + 0.6 * s, cx - 0.4 * s, cy + 3.4 * s)
      .stroke({ color: 0xa7f3d0, width: 1.0 * s, cap: "round", alpha: alpha * 0.85 });
    g.moveTo(cx, cy + 5.2 * s)
      .quadraticCurveTo(cx + 2.4 * s, cy + 7.2 * s, cx + 1.2 * s, cy + 8.6 * s)
      .stroke({ color: 0x6ee7b7, width: 1.0 * s, cap: "round", alpha: alpha * 0.8 });
    return;
  }

  // Pine: tiered conifer cone with emerald needles
  g.moveTo(cx - 3.6 * s, cy - 3.6 * s)
    .lineTo(cx, cy - 7.4 * s)
    .lineTo(cx + 3.6 * s, cy - 3.6 * s)
    .stroke({ color: 0x15803d, width: 1.4 * s, cap: "round", alpha });
  for (let row = 0; row < 3; row++) {
    const ry = cy - 2.2 * s + row * 2.9 * s;
    const rw = (4.6 - row * 0.7) * s;
    g.ellipse(cx, ry, rw, 2.2 * s)
      .fill({ color: row % 2 === 0 ? 0x7c4a2d : 0x5c341e, alpha })
      .stroke({ color: 0xa1623b, width: 0.6 * s, alpha: alpha * 0.6 });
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
