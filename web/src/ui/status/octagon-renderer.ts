import type { Application, Graphics } from "pixi.js";
import type { StatKey } from "../../core-engine";
import { MAX_STAT } from "../../core-engine";
import {
  getOctagonSkinInfo,
  OCTAGON_SKIN_EVENT,
  readSavedOctagonConfig,
  resolveValueHex,
  type OctagonConfig,
} from "../../config/octagon-skins";
import { RADAR_ORDER, RADAR_RING_MAX, RADAR_RINGS, radarRadius } from "./status-data";

export const OCTAGON_W = 380;
export const OCTAGON_H = 250;
export const OCTAGON_CX = 190;
export const OCTAGON_CY = 125;
export const OCTAGON_RING_R = 68;

export type OctagonAxisState = {
  key: StatKey;
  value: number;
  isLowest: boolean;
  isReady: boolean;
};

export type OctagonState = {
  axes: readonly OctagonAxisState[];
  selectedKey: StatKey | null;
  /** Only the shape: no rings and no spokes. */
  bare?: boolean;
};

export type OctagonController = {
  update: (next: OctagonState) => void;
  pulseAt: (key: StatKey) => void;
  destroy: () => void;
};

type ThemePalette = {
  dark: boolean;
  bgPaper: number;
  bgCard: number;
  borderHairline: number;
  inkMuted: number;
  inkPrimary: number;
  accentSage: number;
  accentIndigo: number;
  accentOchre: number;
  sageHex: string;
  indigoHex: string;
  ochreHex: string;
};

type Mote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: number;
  rot: number;
};

type Ripple = {
  axisIndex: number;
  age: number;
  life: number;
  color: number;
};

export function octagonPoint(index: number, radius: number): [number, number] {
  const angle = (index * Math.PI) / 4;
  return [OCTAGON_CX + Math.sin(angle) * radius, OCTAGON_CY - Math.cos(angle) * radius];
}

function parseCssColor(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return Number.isFinite(r + g + b) ? (r << 16) | (g << 8) | b : fallback;
    }
    if (hex.length >= 6) {
      const parsed = parseInt(hex.slice(0, 6), 16);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Number(rgbMatch[1]));
    const g = Math.min(255, Number(rgbMatch[2]));
    const b = Math.min(255, Number(rgbMatch[3]));
    return (r << 16) | (g << 8) | b;
  }
  return fallback;
}

function luminance(color: number): number {
  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function lerpColor(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function readThemePalette(): ThemePalette {
  const css = getComputedStyle(document.documentElement);
  const bgPaper = parseCssColor(css.getPropertyValue("--bg-paper"), 0xfaf8f4);
  const bgCard = parseCssColor(css.getPropertyValue("--bg-card"), 0xffffff);
  const sageHex = css.getPropertyValue("--accent-sage").trim() || "#2d6a4f";
  const indigoHex = css.getPropertyValue("--accent-indigo").trim() || "#3730a3";
  const ochreHex = css.getPropertyValue("--accent-ochre").trim() || "#b45309";
  return {
    dark: luminance(bgCard) < 0.35,
    bgPaper,
    bgCard,
    borderHairline: parseCssColor(css.getPropertyValue("--border-hairline"), 0xe5dfd3),
    inkMuted: parseCssColor(css.getPropertyValue("--ink-muted"), 0x8c857b),
    inkPrimary: parseCssColor(css.getPropertyValue("--ink-primary"), 0x1c1917),
    accentSage: parseCssColor(sageHex, 0x2d6a4f),
    accentIndigo: parseCssColor(indigoHex, 0x3730a3),
    accentOchre: parseCssColor(ochreHex, 0xb45309),
    sageHex,
    indigoHex,
    ochreHex,
  };
}

function samplePolygonAt(points: readonly [number, number][], u: number): [number, number] {
  const n = points.length;
  const wrapped = ((u % 1) + 1) % 1;
  const scaled = wrapped * n;
  const i = Math.floor(scaled) % n;
  const next = (i + 1) % n;
  const frac = scaled - Math.floor(scaled);
  return [
    points[i][0] + (points[next][0] - points[i][0]) * frac,
    points[i][1] + (points[next][1] - points[i][1]) * frac,
  ];
}

function sampleColorAlongAxes(axisColors: readonly number[], u: number): number {
  const n = axisColors.length;
  if (n === 0) return 0xffffff;
  const wrapped = ((u % 1) + 1) % 1;
  const scaled = wrapped * n;
  const i = Math.floor(scaled) % n;
  const next = (i + 1) % n;
  return lerpColor(axisColors[i], axisColors[next], scaled - Math.floor(scaled));
}

function strokeBlendedLoop(
  g: Graphics,
  loopPts: readonly [number, number][],
  axisColors: readonly number[],
  width: number,
  alpha: number,
) {
  const n = loopPts.length;
  if (n < 2) return;
  const subSteps = n === axisColors.length ? 8 : 1;
  for (let i = 0; i < n; i++) {
    const a = loopPts[i];
    const b = loopPts[(i + 1) % n];
    for (let s = 0; s < subSteps; s++) {
      const t0 = s / subSteps;
      const t1 = (s + 1) / subSteps;
      const midU = (i + (t0 + t1) * 0.5) / n;
      g.moveTo(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0);
      g.lineTo(a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1);
      g.stroke({ width, color: sampleColorAlongAxes(axisColors, midU), alpha, cap: "round" });
    }
  }
}

function sampleSmoothPolygon(points: readonly [number, number][], stepsPerEdge = 10): [number, number][] {
  const n = points.length;
  if (n < 3) return [...points];
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i + n - 1) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < stepsPerEdge; s++) {
      const t = s / stepsPerEdge;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        2 * p1[0]
        + (-p0[0] + p2[0]) * t
        + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        2 * p1[1]
        + (-p0[1] + p2[1]) * t
        + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      out.push([x, y]);
    }
  }
  return out;
}

function drawDashedCircle(g: Graphics, cx: number, cy: number, radius: number, segments = 16) {
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i++) {
    const a1 = i * step;
    const a2 = a1 + step * 0.52;
    g.moveTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius);
    g.arc(cx, cy, radius, a1, a2);
  }
}

function drawStar4(g: Graphics, cx: number, cy: number, outerR: number, innerR: number, angle = 0) {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = angle + (i * Math.PI) / 4;
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.poly(pts);
}

function drawDashedLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, dashLen: number, gapLen: number, phase = 0) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const total = Math.hypot(dx, dy);
  if (total <= 0.001) return;
  const ux = dx / total;
  const uy = dy / total;
  const step = dashLen + gapLen;
  let pos = -((phase % step) + step) % step;
  while (pos < total) {
    const start = Math.max(0, pos);
    const end = Math.min(total, pos + dashLen);
    if (end > start) {
      g.moveTo(x1 + ux * start, y1 + uy * start);
      g.lineTo(x1 + ux * end, y1 + uy * end);
    }
    pos += step;
  }
}

export function mountOctagonScene(
  host: HTMLElement,
  initial: OctagonState,
  onUnavailable?: () => void,
): OctagonController {
  let disposed = false;
  let state: OctagonState = { ...initial };
  let palette = readThemePalette();
  let config: OctagonConfig = readSavedOctagonConfig();
  let displayValues = initial.axes.map((a) => a.value);
  let elapsed = 0;
  let moteAccum = 0;
  let cleanupFn: (() => void) | undefined;
  let forceDraw: ((snap?: boolean) => void) | null = null;
  let enqueuePulse: ((key: StatKey) => void) | null = null;

  void init().catch(() => {
    if (!disposed) onUnavailable?.();
  });

  return {
    update(next) {
      state = { ...next };
      forceDraw?.(false);
    },
    pulseAt(key) {
      enqueuePulse?.(key);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cleanupFn?.();
    },
  };

  async function init() {
    const { Application, Container, Graphics } = await import("pixi.js");
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    const initW = Math.max(host.clientWidth || OCTAGON_W, 1);
    const initH = Math.max(host.clientHeight || OCTAGON_H, 1);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    await app.init({
      width: initW,
      height: initH,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 0,
      autoStart: !reducedMotion.matches,
      sharedTicker: false,
    });

    if (disposed) {
      app.destroy({ removeView: true }, { children: true });
      return;
    }

    const canvas = app.canvas;
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { display: "block", width: "100%", height: "100%" });
    host.appendChild(canvas);

    const scene = new Container();
    app.stage.addChild(scene);

    const gridG = new Graphics();
    const arcaneG = new Graphics();
    const polyG = new Graphics();
    const relationG = new Graphics();
    const breakoutG = new Graphics();
    const nodesG = new Graphics();
    scene.addChild(gridG, arcaneG, polyG, relationG, breakoutG, nodesG);

    const motes: Mote[] = [];
    const ripples: Ripple[] = [];

    function fitScene() {
      const w = Math.max(host.clientWidth || OCTAGON_W, 1);
      const h = Math.max(host.clientHeight || OCTAGON_H, 1);
      app.renderer.resize(w, h);
      const scale = Math.min(w / OCTAGON_W, h / OCTAGON_H);
      scene.scale.set(scale);
      scene.position.set((w - OCTAGON_W * scale) / 2, (h - OCTAGON_H * scale) / 2);
    }

    function spawnBurst(x: number, y: number, color: number, count: number, speedScale = 1) {
      if (reducedMotion.matches) return;
      for (let i = 0; i < count; i++) {
        if (motes.length >= 48) motes.shift();
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = (16 + Math.random() * 24) * speedScale;
        motes.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: 0.48 + Math.random() * 0.35,
          size: 1.8 + Math.random() * 1.6,
          color,
          rot: Math.random() * Math.PI,
        });
      }
    }

    function spawnAmbientMote(index: number, x: number, y: number, color: number) {
      if (motes.length >= 48) motes.shift();
      const outward = (index * Math.PI) / 4 - Math.PI / 2 + (Math.random() - 0.5) * 0.7;
      const speed = 7 + Math.random() * 12;
      motes.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(outward) * speed,
        vy: Math.sin(outward) * speed,
        age: 0,
        life: 0.75 + Math.random() * 0.55,
        size: 1.5 + Math.random() * 1.5,
        color,
        rot: Math.random() * Math.PI,
      });
    }

    function axisColor(index: number): number {
      const axis = state.axes[index];
      if (!axis) return palette.accentSage;
      const val = displayValues[index] ?? axis.value;
      const hex = resolveValueHex(val, config.skin, palette.dark, {
        isOvercap: val > RADAR_RING_MAX + 0.02,
        isReady: axis.isReady,
        isLowest: axis.isLowest,
        themeFallback: { sage: palette.sageHex, indigo: palette.indigoHex, ochre: palette.ochreHex },
      });
      return parseCssColor(hex, palette.accentSage);
    }

    enqueuePulse = (key) => {
      if (reducedMotion.matches) return;
      const idx = RADAR_ORDER.indexOf(key);
      if (idx < 0) return;
      const axis = state.axes[idx];
      const val = displayValues[idx] ?? axis?.value ?? 1;
      const [px, py] = octagonPoint(idx, radarRadius(val, OCTAGON_RING_R));
      const color = axisColor(idx);
      if (ripples.length >= 8) ripples.shift();
      ripples.push({ axisIndex: idx, age: 0, life: 0.65, color });
      spawnBurst(px, py, color, 8, 0.9);
    };

    function drawFrame() {
      const axes = state.axes;
      const skin = getOctagonSkinInfo(config.skin);
      const points = axes.map((_, i) => octagonPoint(i, radarRadius(displayValues[i] ?? 0, OCTAGON_RING_R)));
      const axisColors = axes.map((_, i) => axisColor(i));
      const overcapCount = axes.reduce((n, _, i) => n + ((displayValues[i] ?? 0) > RADAR_RING_MAX ? 1 : 0), 0);
      const anyOvercap = overcapCount > 0;
      const singlePrimary = skin.useThemeAccent
        ? palette.accentSage
        : parseCssColor(palette.dark ? skin.primaryDark : skin.primaryLight, palette.accentSage);
      const singleSecondary = skin.useThemeAccent
        ? palette.accentIndigo
        : parseCssColor(palette.dark ? skin.secondaryDark : skin.secondaryLight, palette.accentIndigo);
      const polygonColor = lerpColor(singlePrimary, singleSecondary, Math.min(1, overcapCount / 6) * (skin.byTier ? 0.55 : 0.45));
      const fillAlpha = palette.dark ? skin.fillAlphaDark : skin.fillAlphaLight;
      const outerFrameColor = anyOvercap ? lerpColor(palette.inkMuted, singleSecondary, 0.35) : palette.inkMuted;

      // 1. Grid Layer (4 Radar frame styles)
      gridG.visible = !state.bare;
      gridG.clear();
      const backdropColor = lerpColor(palette.bgCard, palette.bgPaper, 0.25);
      const backdropAlpha = palette.dark ? 0.45 : 0.65;
      if (config.radar === "circle" || config.radar === "arcane") {
        gridG.circle(OCTAGON_CX, OCTAGON_CY, OCTAGON_RING_R).fill({ color: backdropColor, alpha: backdropAlpha });
      } else {
        const outerPoly = axes.flatMap((_, i) => octagonPoint(i, OCTAGON_RING_R));
        gridG.poly(outerPoly).fill({ color: backdropColor, alpha: backdropAlpha });
      }

      if (config.radar === "circle") {
        for (const ring of RADAR_RINGS) {
          const r = radarRadius(ring, OCTAGON_RING_R);
          if (ring === 0) {
            drawDashedCircle(gridG, OCTAGON_CX, OCTAGON_CY, r, 14);
            gridG.stroke({ width: 1, color: palette.borderHairline, alpha: 0.78 });
          } else if (ring === RADAR_RING_MAX) {
            gridG.circle(OCTAGON_CX, OCTAGON_CY, r).stroke({
              width: anyOvercap ? 1.5 : 1.25,
              color: outerFrameColor,
              alpha: palette.dark ? 0.58 : 0.48,
            });
          } else {
            gridG.circle(OCTAGON_CX, OCTAGON_CY, r).stroke({
              width: 1,
              color: palette.borderHairline,
              alpha: palette.dark ? 0.5 : 0.85,
            });
          }
        }
        // 16 subtle compass ticks on outer circle
        for (let t = 0; t < 16; t++) {
          const a = (t * Math.PI) / 8;
          const inner = t % 2 === 0 ? OCTAGON_RING_R - 3 : OCTAGON_RING_R - 1.5;
          gridG.moveTo(OCTAGON_CX + Math.cos(a) * inner, OCTAGON_CY + Math.sin(a) * inner);
          gridG.lineTo(OCTAGON_CX + Math.cos(a) * OCTAGON_RING_R, OCTAGON_CY + Math.sin(a) * OCTAGON_RING_R);
        }
        gridG.stroke({ width: 1, color: palette.inkMuted, alpha: 0.35 });
      } else if (config.radar === "arcane") {
        for (const ring of RADAR_RINGS) {
          const r = radarRadius(ring, OCTAGON_RING_R);
          const ringPts = axes.map((_, i) => octagonPoint(i, r));
          if (ring === 0) {
            drawDashedCircle(gridG, OCTAGON_CX, OCTAGON_CY, r, 12);
            gridG.stroke({ width: 1, color: palette.borderHairline, alpha: 0.78 });
          } else if (ring === RADAR_RING_MAX) {
            gridG.circle(OCTAGON_CX, OCTAGON_CY, r).stroke({
              width: anyOvercap ? 1.5 : 1.25,
              color: outerFrameColor,
              alpha: palette.dark ? 0.6 : 0.5,
            });
            gridG.circle(OCTAGON_CX, OCTAGON_CY, r + 3.5).stroke({
              width: 0.9,
              color: outerFrameColor,
              alpha: palette.dark ? 0.38 : 0.3,
            });
          } else {
            gridG.poly(ringPts.flat()).stroke({
              width: 1,
              color: palette.borderHairline,
              alpha: palette.dark ? 0.45 : 0.78,
            });
          }
        }
        // Subtle rotated inner star watermark
        const r4 = radarRadius(4, OCTAGON_RING_R);
        const sq1 = [0, 2, 4, 6].flatMap((idx) => octagonPoint(idx, r4));
        const sq2 = [1, 3, 5, 7].flatMap((idx) => octagonPoint(idx, r4));
        gridG.poly(sq1).stroke({ width: 0.85, color: singleSecondary, alpha: palette.dark ? 0.16 : 0.11 });
        gridG.poly(sq2).stroke({ width: 0.85, color: singleSecondary, alpha: palette.dark ? 0.16 : 0.11 });
        for (let t = 0; t < 24; t++) {
          const a = (t * Math.PI) / 12;
          gridG.moveTo(OCTAGON_CX + Math.cos(a) * OCTAGON_RING_R, OCTAGON_CY + Math.sin(a) * OCTAGON_RING_R);
          gridG.lineTo(OCTAGON_CX + Math.cos(a) * (OCTAGON_RING_R + 3.5), OCTAGON_CY + Math.sin(a) * (OCTAGON_RING_R + 3.5));
        }
        gridG.stroke({ width: 0.8, color: outerFrameColor, alpha: 0.32 });
      } else if (config.radar === "minimal") {
        // Only dashed 0.0, outer 5.0 frame, and clean spoke hash ticks at 1..4
        const r0 = radarRadius(0, OCTAGON_RING_R);
        const zeroPts = axes.map((_, i) => octagonPoint(i, r0));
        for (let i = 0; i < zeroPts.length; i++) {
          const a = zeroPts[i];
          const b = zeroPts[(i + 1) % zeroPts.length];
          drawDashedLine(gridG, a[0], a[1], b[0], b[1], 2.2, 2.2);
        }
        gridG.stroke({ width: 1, color: palette.borderHairline, alpha: 0.7 });
        const outerPts = axes.flatMap((_, i) => octagonPoint(i, OCTAGON_RING_R));
        gridG.poly(outerPts).stroke({
          width: anyOvercap ? 1.5 : 1.25,
          color: outerFrameColor,
          alpha: palette.dark ? 0.55 : 0.45,
        });
        for (let i = 0; i < axes.length; i++) {
          const angle = (i * Math.PI) / 4;
          const nx = Math.cos(angle);
          const ny = Math.sin(angle);
          for (const tickRing of [1, 2, 3, 4]) {
            const [tx, ty] = octagonPoint(i, radarRadius(tickRing, OCTAGON_RING_R));
            gridG.moveTo(tx - nx * 2.2, ty - ny * 2.2).lineTo(tx + nx * 2.2, ty + ny * 2.2);
          }
        }
        gridG.stroke({ width: 1, color: palette.inkMuted, alpha: 0.38 });
      } else {
        // Default "octagon"
        for (const ring of RADAR_RINGS) {
          const r = radarRadius(ring, OCTAGON_RING_R);
          const ringPts = axes.map((_, i) => octagonPoint(i, r));
          if (ring === 0) {
            for (let i = 0; i < ringPts.length; i++) {
              const a = ringPts[i];
              const b = ringPts[(i + 1) % ringPts.length];
              drawDashedLine(gridG, a[0], a[1], b[0], b[1], 2.2, 2.2);
            }
            gridG.stroke({ width: 1, color: palette.borderHairline, alpha: 0.75 });
          } else if (ring === RADAR_RING_MAX) {
            gridG.poly(ringPts.flat()).stroke({
              width: anyOvercap ? 1.5 : 1.25,
              color: outerFrameColor,
              alpha: palette.dark ? 0.55 : 0.45,
            });
          } else {
            gridG.poly(ringPts.flat()).stroke({
              width: 1,
              color: palette.borderHairline,
              alpha: palette.dark ? 0.5 : 0.85,
            });
          }
        }
      }

      for (let i = 0; i < axes.length; i++) {
        const [ex, ey] = octagonPoint(i, OCTAGON_RING_R);
        gridG.moveTo(OCTAGON_CX, OCTAGON_CY).lineTo(ex, ey);
      }
      gridG.stroke({ width: 1, color: palette.borderHairline, alpha: palette.dark ? 0.45 : 0.75 });

      // 2. Subtle outer arcane ring when >= 3 axes break past 5.0
      arcaneG.clear();
      if (overcapCount >= 3) {
        const arcR = OCTAGON_RING_R + 6;
        const rot = elapsed * 0.25;
        const intensity = Math.min(1, (overcapCount - 2) / 6);
        for (let i = 0; i < 8; i++) {
          const start = rot + (i * Math.PI) / 4 + 0.09;
          const end = start + Math.PI / 4 - 0.18;
          arcaneG.arc(OCTAGON_CX, OCTAGON_CY, arcR, start, end);
          arcaneG.stroke({
            width: 1.1,
            color: skin.byTier ? axisColors[i] : singleSecondary,
            alpha: (palette.dark ? 0.36 : 0.24) * intensity,
          });
        }
      }

      // 3. Stat Polygon + Perimeter Energy Flow (4 Line styles, blended between node colors)
      const contourPts = config.line === "smooth" ? sampleSmoothPolygon(points, 10) : points;
      const flatContour = contourPts.flat();
      polyG.clear();
      polyG.poly(flatContour).fill({ color: polygonColor, alpha: fillAlpha });
      for (let i = 0; i < points.length; i++) {
        const [px, py] = points[i];
        polyG.moveTo(OCTAGON_CX, OCTAGON_CY).lineTo(px, py);
        polyG.stroke({ width: 0.9, color: axisColors[i], alpha: palette.dark ? 0.24 : 0.14 });
      }

      if (config.line === "glow") {
        strokeBlendedLoop(polyG, contourPts, axisColors, 11, palette.dark ? 0.22 : 0.12);
        strokeBlendedLoop(polyG, contourPts, axisColors, 6, palette.dark ? 0.34 : 0.2);
        strokeBlendedLoop(polyG, contourPts, axisColors, 2.3, 0.96);
        polyG.poly(flatContour).stroke({ width: 0.9, color: 0xffffff, alpha: palette.dark ? 0.65 : 0.48 });
      } else if (config.line === "double") {
        strokeBlendedLoop(polyG, contourPts, axisColors, anyOvercap ? 6.5 : 4.2, palette.dark ? (anyOvercap ? 0.22 : 0.14) : (anyOvercap ? 0.13 : 0.08));
        const innerEcho: [number, number][] = points.map(([px, py]) => [
          OCTAGON_CX + (px - OCTAGON_CX) * 0.91,
          OCTAGON_CY + (py - OCTAGON_CY) * 0.91,
        ]);
        strokeBlendedLoop(polyG, innerEcho, axisColors, 1, 0.48);
        strokeBlendedLoop(polyG, contourPts, axisColors, 1.9, 0.95);
      } else {
        strokeBlendedLoop(polyG, contourPts, axisColors, anyOvercap ? 7 : 4.5, palette.dark ? (anyOvercap ? 0.24 : 0.14) : (anyOvercap ? 0.14 : 0.08));
        strokeBlendedLoop(polyG, contourPts, axisColors, config.line === "smooth" ? 2.2 : 2.1, 0.95);
      }

      if (!reducedMotion.matches) {
        const beadCount = anyOvercap || config.line === "glow" ? 3 : 2;
        const speed = (anyOvercap ? 0.14 : 0.08) * (config.line === "glow" ? 1.35 : 1);
        for (let b = 0; b < beadCount; b++) {
          const headU = (elapsed * speed + b / beadCount) % 1;
          for (let t = 6; t >= 0; t--) {
            const u = headU - t * 0.008;
            const [bx, by] = samplePolygonAt(contourPts, u);
            const k = 1 - t / 7;
            polyG.circle(bx, by, 1.1 + k * 1.5).fill({
              color: t === 0 ? 0xffffff : sampleColorAlongAxes(axisColors, u),
              alpha: k * (palette.dark ? 0.85 : 0.72),
            });
          }
        }
      }

      // 4. Selected Axis Spoke Highlight
      relationG.clear();
      if (state.selectedKey) {
        const selIdx = RADAR_ORDER.indexOf(state.selectedKey);
        if (selIdx >= 0) {
          const [sx, sy] = points[selIdx];
          const selColor = axisColors[selIdx];
          relationG.moveTo(OCTAGON_CX, OCTAGON_CY).lineTo(sx, sy);
          relationG.stroke({ width: 5, color: selColor, alpha: palette.dark ? 0.3 : 0.2 });
          relationG.moveTo(OCTAGON_CX, OCTAGON_CY).lineTo(sx, sy);
          relationG.stroke({ width: 2, color: selColor, alpha: 0.92 });
        }
      }

      // 5. Breakout & Peak FX Layer
      breakoutG.clear();
      for (let i = 0; i < axes.length; i++) {
        const val = displayValues[i] ?? 0;
        if (val <= RADAR_RING_MAX + 0.02) continue;
        const [ptX, ptY] = points[i];
        const [edgeX, edgeY] = octagonPoint(i, OCTAGON_RING_R);
        const isPeak = val >= MAX_STAT - 0.05;
        const accent = axisColors[i];

        // Piercing lance from 5.0 wall to vertex
        breakoutG.moveTo(edgeX, edgeY).lineTo(ptX, ptY);
        breakoutG.stroke({ width: 5, color: accent, alpha: palette.dark ? 0.35 : 0.2 });
        breakoutG.moveTo(edgeX, edgeY).lineTo(ptX, ptY);
        breakoutG.stroke({ width: 2.2, color: accent, alpha: 0.95 });

        // Glint diamond right where the axis pierces the 5.0 ring
        drawStar4(breakoutG, edgeX, edgeY, 4.2, 1.6, Math.PI / 4);
        breakoutG.fill({ color: accent, alpha: 0.85 });

        // Pulsing halo around breakout vertex
        const pulsePhase = reducedMotion.matches ? 0 : Math.sin(elapsed * 2.8 + i * 0.75);
        const outerHaloR = 8.2 + pulsePhase * 2.2;
        breakoutG.circle(ptX, ptY, outerHaloR).fill({
          color: accent,
          alpha: palette.dark ? 0.22 - pulsePhase * 0.05 : 0.14 - pulsePhase * 0.04,
        });
        breakoutG.circle(ptX, ptY, outerHaloR).stroke({
          width: 1,
          color: accent,
          alpha: 0.45 - pulsePhase * 0.15,
        });
        breakoutG.circle(ptX, ptY, 5.8).stroke({ width: 1, color: accent, alpha: 0.68 });

        if (isPeak) {
          // Staggered shockwave ripple
          if (!reducedMotion.matches) {
            const wave = (elapsed * 0.55 + i * 0.21) % 1;
            const waveR = 5.5 + wave * 14;
            const waveAlpha = (1 - wave) * (1 - wave) * (palette.dark ? 0.65 : 0.45);
            breakoutG.circle(ptX, ptY, waveR).stroke({ width: 1.25, color: accent, alpha: waveAlpha });
          }

          // Refined 4-point tapered star flare
          const spin = reducedMotion.matches ? 0 : Math.sin(elapsed * 1.8 + i) * 0.16;
          drawStar4(breakoutG, ptX, ptY, 10.5, 2.2, spin);
          breakoutG.fill({ color: accent, alpha: palette.dark ? 0.34 : 0.22 });
          drawStar4(breakoutG, ptX, ptY, 8.2, 1.9, spin);
          breakoutG.stroke({ width: 1, color: accent, alpha: 0.9 });
        }
      }

      // 6. Nodes, Tap Ripples & Ambient Stardust Motes
      nodesG.clear();
      for (const m of motes) {
        const k = 1 - m.age / m.life;
        drawStar4(nodesG, m.x, m.y, m.size * (0.5 + 0.5 * k), m.size * 0.42, m.rot + m.age * 2);
        nodesG.fill({ color: m.color, alpha: k * 0.85 });
      }
      for (const rp of ripples) {
        const pt = points[rp.axisIndex];
        if (!pt) continue;
        const k = rp.age / rp.life;
        nodesG.circle(pt[0], pt[1], 4 + k * 18).stroke({
          width: 1.5 * (1 - k * 0.5),
          color: rp.color,
          alpha: (1 - k) * (1 - k) * 0.85,
        });
      }

      for (let i = 0; i < axes.length; i++) {
        const axis = axes[i];
        const [ptX, ptY] = points[i];
        const val = displayValues[i] ?? 0;
        const isOvercap = val > RADAR_RING_MAX + 0.02;
        const isSelected = state.selectedKey === axis.key;
        const fill = axisColors[i];

        if (isSelected) {
          nodesG.circle(ptX, ptY, 8.5).stroke({ width: 1.4, color: fill, alpha: 0.85 });
        }
        if (axis.isLowest && !isOvercap && !reducedMotion.matches) {
          const breathe = 6.2 + Math.sin(elapsed * 3) * 1.4;
          nodesG.circle(ptX, ptY, breathe).stroke({ width: 1, color: fill, alpha: 0.45 });
        }
        if (axis.isReady && !isOvercap && !reducedMotion.matches) {
          const orbAngle = elapsed * 2.6 + i;
          nodesG.circle(ptX + Math.cos(orbAngle) * 7.5, ptY + Math.sin(orbAngle) * 7.5, 1.4).fill({
            color: fill,
            alpha: 0.9,
          });
        }

        if (config.node === "diamond") {
          const r = isSelected ? 6.0 : 5.2;
          nodesG.poly([ptX, ptY - r, ptX + r, ptY, ptX, ptY + r, ptX - r, ptY]).fill({ color: fill, alpha: 1 });
          nodesG.poly([ptX, ptY - r, ptX + r, ptY, ptX, ptY + r, ptX - r, ptY]).stroke({ width: 1.4, color: palette.bgCard, alpha: 1 });
          if (isOvercap) {
            nodesG.circle(ptX, ptY, 1.4).fill({ color: 0xffffff, alpha: 0.85 });
          }
        } else if (config.node === "star") {
          const r = isSelected ? 6.8 : 6.0;
          drawStar4(nodesG, ptX, ptY, r, 2.4, Math.PI / 4);
          nodesG.fill({ color: fill, alpha: 1 });
          drawStar4(nodesG, ptX, ptY, r, 2.4, Math.PI / 4);
          nodesG.stroke({ width: 1.2, color: palette.bgCard, alpha: 1 });
          nodesG.circle(ptX, ptY, isOvercap ? 1.6 : 1.2).fill({ color: 0xffffff, alpha: 0.88 });
        } else if (config.node === "ring") {
          const r = isSelected ? 5.2 : 4.6;
          nodesG.circle(ptX, ptY, r).fill({ color: palette.bgCard, alpha: 1 });
          nodesG.circle(ptX, ptY, r).stroke({ width: 2.0, color: fill, alpha: 1 });
          nodesG.circle(ptX, ptY, 1.7).fill({ color: fill, alpha: 1 });
        } else {
          nodesG.circle(ptX, ptY, isSelected ? 4.8 : 4.2).fill({ color: fill, alpha: 1 });
          nodesG.circle(ptX, ptY, isSelected ? 4.8 : 4.2).stroke({ width: 1.5, color: palette.bgCard, alpha: 1 });
          if (isOvercap) {
            nodesG.circle(ptX - 1.1, ptY - 1.1, 1.3).fill({ color: 0xffffff, alpha: 0.82 });
          }
        }
      }
    }

    function stepAnimation(dt: number) {
      elapsed += dt;
      const lerpAlpha = 1 - Math.exp(-dt * 9);
      for (let i = 0; i < state.axes.length; i++) {
        const target = state.axes[i].value;
        const prev = displayValues[i] ?? target;
        const next = Math.abs(target - prev) < 0.002 ? target : prev + (target - prev) * lerpAlpha;
        if (prev <= RADAR_RING_MAX && next > RADAR_RING_MAX) {
          const [ex, ey] = octagonPoint(i, OCTAGON_RING_R);
          spawnBurst(ex, ey, axisColor(i), 10, 1.15);
        }
        displayValues[i] = next;
      }

      // Emit gentle ambient stardust motes from overcap vertices
      moteAccum += dt;
      if (moteAccum >= 0.14) {
        moteAccum = 0;
        for (let i = 0; i < state.axes.length; i++) {
          const val = displayValues[i] ?? 0;
          if (val > RADAR_RING_MAX + 0.02 && Math.random() < (val >= MAX_STAT - 0.05 ? 0.45 : 0.25)) {
            const [px, py] = octagonPoint(i, radarRadius(val, OCTAGON_RING_R));
            spawnAmbientMote(i, px, py, axisColor(i));
          }
        }
      }

      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.age += dt;
        if (m.age >= m.life) {
          motes.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vx *= 0.96;
        m.vy *= 0.96;
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age >= ripples[i].life) ripples.splice(i, 1);
      }

      drawFrame();
    }

    displayValues = state.axes.map((a) => a.value);
    fitScene();
    drawFrame();
    app.render();

    forceDraw = (snap = false) => {
      if (snap || reducedMotion.matches) {
        displayValues = state.axes.map((a) => a.value);
      }
      if (reducedMotion.matches) {
        drawFrame();
        app.render();
      }
    };

    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        fitScene();
        if (reducedMotion.matches) app.render();
      });
    });
    resizeObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      palette = readThemePalette();
      drawFrame();
      if (reducedMotion.matches) app.render();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onSkinChange = () => {
      config = readSavedOctagonConfig();
      drawFrame();
      if (reducedMotion.matches) app.render();
    };
    window.addEventListener(OCTAGON_SKIN_EVENT, onSkinChange);
    window.addEventListener("storage", onSkinChange);

    const onVisibility = () => {
      if (reducedMotion.matches) {
        drawFrame();
        app.render();
        return;
      }
      if (document.hidden) app.ticker.stop();
      else app.ticker.start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (ticker: { deltaMS: number }) => {
      stepAnimation(Math.min(ticker.deltaMS / 1000, 0.05));
    };
    if (!reducedMotion.matches) app.ticker.add(tick);

    cleanupFn = () => {
      forceDraw = null;
      enqueuePulse = null;
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener(OCTAGON_SKIN_EVENT, onSkinChange);
      window.removeEventListener("storage", onSkinChange);
      document.removeEventListener("visibilitychange", onVisibility);
      if (!reducedMotion.matches) app.ticker.remove(tick);
      app.destroy({ removeView: true }, { children: true });
    };
  }
}
