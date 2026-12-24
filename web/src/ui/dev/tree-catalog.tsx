"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { focusRemaining, useFocusStore } from "../../store/focus";
import {
  findSeedForMutation,
  generateProceduralTree,
  getSpeciesVariants,
  TREE_MUTATIONS,
  TREE_SPECIES,
  type BranchSegment,
  type TreeMutation,
  type TreeSpecies,
} from "../focus/garden-pcg";
import "./tree-catalog.css";

const PREVIEW_W = 190;
const PREVIEW_H = 160;
const BASE_X = PREVIEW_W / 2;
const BASE_Y = PREVIEW_H - 22;

function hexCss(col: number, alpha = 1): string {
  const r = (col >> 16) & 0xff;
  const g = (col >> 8) & 0xff;
  const b = col & 0xff;
  return alpha >= 1 ? `rgb(${r} ${g} ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function perp(dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

function drawOval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  color: number,
  alpha = 1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = hexCss(color, alpha);
  ctx.fill();
  ctx.restore();
}

function draw2DBranch(
  ctx: CanvasRenderingContext2D,
  seg: BranchSegment,
  t: number,
  fillCol: number,
  hiCol: number,
  posScale: number,
  girthScale: number,
) {
  if (t <= 0.02) return;
  const sx0 = BASE_X + seg.x0 * posScale;
  const sy0 = BASE_Y + seg.y0 * posScale;
  const scx = BASE_X + seg.cx * posScale;
  const scy = BASE_Y + seg.cy * posScale;
  const sx1 = BASE_X + seg.x1 * posScale;
  const sy1 = BASE_Y + seg.y1 * posScale;

  const qx0 = sx0 + (scx - sx0) * t;
  const qy0 = sy0 + (scy - sy0) * t;
  const qx1 = scx + (sx1 - scx) * t;
  const qy1 = scy + (sy1 - scy) * t;
  const bx = qx0 + (qx1 - qx0) * t;
  const by = qy0 + (qy1 - qy0) * t;

  const tipTaper = t < 1 ? 0.42 + 0.58 * t : 1;
  const r0 = seg.w0 * 0.5 * girthScale;
  const r1 = (seg.w0 + (seg.w1 - seg.w0) * t) * 0.5 * girthScale * tipTaper;
  const rMid = (r0 + r1) * 0.5;

  const [nx0, ny0] = perp(qx0 - sx0 || bx - sx0, qy0 - sy0 || by - sy0);
  const [nxM, nyM] = perp(bx - sx0, by - sy0);
  const [nx1, ny1] = perp(bx - qx0 || bx - sx0, by - qy0 || by - sy0);

  ctx.beginPath();
  ctx.moveTo(sx0 - nx0 * r0, sy0 - ny0 * r0);
  ctx.quadraticCurveTo(qx0 - nxM * rMid, qy0 - nyM * rMid, bx - nx1 * r1, by - ny1 * r1);
  ctx.lineTo(bx + nx1 * r1, by + ny1 * r1);
  ctx.quadraticCurveTo(qx0 + nxM * rMid, qy0 + nyM * rMid, sx0 + nx0 * r0, sy0 + ny0 * r0);
  ctx.closePath();
  ctx.fillStyle = hexCss(fillCol);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(bx, by, Math.max(0.4, r1), 0, Math.PI * 2);
  ctx.fill();

  if (seg.depth <= 1) {
    ctx.beginPath();
    ctx.moveTo(sx0 - nx0 * r0 * 0.78, sy0 - ny0 * r0 * 0.78);
    ctx.quadraticCurveTo(qx0 - nxM * rMid * 0.78, qy0 - nyM * rMid * 0.78, bx - nx1 * r1 * 0.78, by - ny1 * r1 * 0.78);
    ctx.strokeStyle = hexCss(hiCol, 0.55);
    ctx.lineWidth = Math.max(0.8, r1 * 0.35);
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

function draw2DFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  primary: number,
  secondary: number,
  center: number,
) {
  for (let k = 0; k < 5; k++) {
    const ang = rot + (k * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * r * 0.52, y + Math.sin(ang) * r * 0.52, Math.max(0.8, r * 0.42), 0, Math.PI * 2);
    ctx.fillStyle = hexCss(k % 2 === 0 ? primary : secondary, 0.96);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.7, r * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = hexCss(center);
  ctx.fill();
}

function draw2DFruit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  primary: number,
  secondary: number,
  center: number,
) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.85);
  ctx.lineTo(x + 0.7, y - r * 1.45);
  ctx.strokeStyle = "#3b2a1e";
  ctx.lineWidth = Math.max(0.75, r * 0.24);
  ctx.lineCap = "round";
  ctx.stroke();

  drawOval(ctx, x + r * 0.48, y - r * 1.15, Math.max(1.1, r * 0.45), Math.max(0.65, r * 0.22), 0, 0x3b8c52);

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = hexCss(primary, 0.98);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.22, y - r * 0.18, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = hexCss(secondary, 0.50);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.34, y - r * 0.34, Math.max(0.7, r * 0.22), 0, Math.PI * 2);
  ctx.fillStyle = hexCss(center, 0.92);
  ctx.fill();
}

function TreePreviewCanvas({
  seed,
  species,
  variantIndex,
  mutation,
  maturity,
  night,
  label,
}: {
  seed: number;
  species: TreeSpecies;
  variantIndex: number;
  mutation?: TreeMutation;
  maturity: number;
  night: boolean;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tree = useMemo(
    () => generateProceduralTree(seed, { species, variantIndex, mutation }),
    [seed, species, variantIndex, mutation],
  );

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(PREVIEW_W * dpr);
    canvas.height = Math.round(PREVIEW_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, PREVIEW_H);
    if (night) {
      skyGrad.addColorStop(0, "#171d36");
      skyGrad.addColorStop(0.7, "#2a2d4c");
      skyGrad.addColorStop(1, "#223438");
    } else {
      skyGrad.addColorStop(0, "#f7f1e3");
      skyGrad.addColorStop(0.7, "#ebe2ce");
      skyGrad.addColorStop(1, "#c8d5b3");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);

    // Horizon & soil mound
    ctx.fillStyle = night ? "#1f322f" : "#b8c7a0";
    ctx.beginPath();
    ctx.ellipse(BASE_X, BASE_Y + 26, 120, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = night ? "#3a2f2a" : "#7c644d";
    ctx.beginPath();
    ctx.ellipse(BASE_X, BASE_Y + 2, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const m = clamp(maturity, 0, 1);
    const fit = 0.88;
    const treeScale = (0.34 + Math.pow(clamp((m - 0.04) / 0.96, 0, 1), 0.72) * 0.68) * fit;
    const girthScale = (0.08 + Math.pow(m, 1.95) * 0.92) * fit;

    // Seed / tiny sprout at low m
    if (m < 0.24) {
      const sproutGrow = clamp((m - 0.02) / 0.12, 0, 1);
      const h = sproutGrow * 13;
      if (h > 1) {
        ctx.beginPath();
        ctx.moveTo(BASE_X, BASE_Y);
        ctx.quadraticCurveTo(BASE_X - 1.2 * sproutGrow, BASE_Y - h * 0.55, BASE_X, BASE_Y - h);
        ctx.strokeStyle = hexCss(tree.colors.foliage[2]);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = hexCss(tree.colors.bark[2]);
        ctx.beginPath();
        ctx.ellipse(BASE_X, BASE_Y, 4, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Back foliage (shade 0 & 1) behind branches
    for (const leaf of tree.leaves) {
      if (m < leaf.appearM || leaf.blossom || leaf.shade > 1) continue;
      const pop = clamp((m - leaf.appearM) / 0.16, 0.25, 1);
      drawOval(
        ctx,
        BASE_X + leaf.x * treeScale,
        BASE_Y + leaf.y * treeScale,
        leaf.rx * treeScale * pop,
        leaf.ry * treeScale * pop,
        leaf.rot,
        tree.colors.foliage[leaf.shade],
        0.96,
      );
    }

    // Root buttress flare
    const rootScale = clamp((m - 0.26) / 0.40, 0, 1);
    if (rootScale > 0.02) {
      const trunkCount = tree.branches.filter((seg) => seg.depth === 0).length;
      const rootSpan = trunkCount >= 2 ? 1.28 : 1;
      const rootW = (tree.branches[0]?.w0 ?? 12) * 0.5 * girthScale * rootScale * rootSpan;
      const rootH = 12 * treeScale * rootScale;
      ctx.beginPath();
      ctx.moveTo(BASE_X - rootW * tree.rootLeft, BASE_Y + 2);
      ctx.quadraticCurveTo(BASE_X - rootW * 0.85, BASE_Y - rootH * 0.35, BASE_X - rootW * 0.72, BASE_Y - rootH);
      ctx.lineTo(BASE_X + rootW * 0.72, BASE_Y - rootH);
      ctx.quadraticCurveTo(BASE_X + rootW * 0.85, BASE_Y - rootH * 0.35, BASE_X + rootW * tree.rootRight, BASE_Y + 2);
      ctx.closePath();
      ctx.fillStyle = hexCss(tree.colors.bark[0]);
      ctx.fill();
    }

    // Trunk & branches
    for (const seg of tree.branches) {
      if (m <= seg.startM) continue;
      const t = clamp((m - seg.startM) / (seg.endM - seg.startM), 0, 1);
      draw2DBranch(ctx, seg, t, tree.colors.bark[0], tree.colors.bark[2], treeScale, girthScale);
      if (seg.depth === 0 && m > 0.25 && t > 0.4) {
        if (tree.barkStyle === "lenticel") {
          for (let bIdx = 1; bIdx <= 4; bIdx++) {
            const frac = bIdx / 5;
            const bx = BASE_X + ((1 - frac) * seg.x0 + frac * (seg.cx * 0.6 + seg.x1 * 0.4)) * treeScale;
            const by = BASE_Y + ((1 - frac) * seg.y0 + frac * seg.y1) * treeScale * t;
            const barW = (3.0 - frac * 0.8) * girthScale;
            ctx.beginPath();
            ctx.moveTo(bx - barW, by);
            ctx.lineTo(bx + barW, by - 0.5);
            ctx.strokeStyle = hexCss(tree.colors.bark[2], 0.58);
            ctx.lineWidth = Math.max(0.9, 1.0 * girthScale);
            ctx.stroke();
          }
        } else if (tree.barkStyle === "scaly") {
          for (let bIdx = 1; bIdx <= 4; bIdx++) {
            const by = BASE_Y - 5 - bIdx * 5.2 * treeScale;
            const bw = 2.5 * girthScale;
            ctx.beginPath();
            ctx.moveTo(BASE_X - bw, by);
            ctx.quadraticCurveTo(BASE_X, by + 1.8, BASE_X + bw, by);
            ctx.strokeStyle = hexCss(tree.colors.bark[1], 0.48);
            ctx.lineWidth = Math.max(0.9, 1.0 * girthScale);
            ctx.stroke();
          }
        }
      }
    }

    if (m > 0.62 && tree.aerialRoots.length > 0) {
      const rootDropScale = clamp((m - 0.62) / 0.30, 0, 1);
      for (const root of tree.aerialRoots) {
        const rx = BASE_X + root.x * treeScale;
        const ry = BASE_Y + root.y * treeScale;
        const rLen = root.len * treeScale * rootDropScale;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + 1.5, ry + rLen * 0.55, rx, ry + rLen);
        ctx.strokeStyle = hexCss(tree.colors.bark[1], 0.72);
        ctx.lineWidth = Math.max(1.0, 1.4 * girthScale);
        ctx.stroke();
      }
    }

    // Stage-2 sapling shoots
    if (m > 0.14 && m < 0.46) {
      const budAlpha = clamp((m - 0.14) / 0.08, 0, 1) * (1 - clamp((m - 0.36) / 0.10, 0, 1));
      for (const seg of tree.branches) {
        if (seg.depth > 1 || m <= seg.startM) continue;
        const t = clamp((m - seg.startM) / (seg.endM - seg.startM), 0, 1);
        const qx0 = seg.x0 + (seg.cx - seg.x0) * t;
        const qy0 = seg.y0 + (seg.cy - seg.y0) * t;
        const qx1 = seg.cx + (seg.x1 - seg.cx) * t;
        const qy1 = seg.cy + (seg.y1 - seg.cy) * t;
        const bx = BASE_X + (qx0 + (qx1 - qx0) * t) * treeScale;
        const by = BASE_Y + (qy0 + (qy1 - qy0) * t) * treeScale;
        drawOval(ctx, bx - 3, by - 1, 3.4, 1.7, -0.5, tree.colors.foliage[3], budAlpha);
        drawOval(ctx, bx + 3, by - 1, 3.4, 1.7, 0.5, tree.colors.foliage[2], budAlpha);
      }
    }

    // Willow / trailing tendrils
    if (tree.tendrils.length > 0) {
      for (const vine of tree.tendrils) {
        if (m < vine.appearM) continue;
        const vt = clamp((m - vine.appearM) / 0.22, 0, 1);
        const vx = BASE_X + vine.x * treeScale;
        const vy = BASE_Y + vine.y * treeScale;
        const len = vine.length * treeScale * vt;
        const swayX = Math.sin(vine.phase) * 2.8;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + swayX, vy + len * 0.55, vx + swayX * 0.7, vy + len);
        ctx.strokeStyle = hexCss(tree.colors.foliage[1], 0.88);
        ctx.lineWidth = 1.3;
        ctx.stroke();
        for (let step = 0.3; step <= 0.96; step += 0.26) {
          drawOval(ctx, vx + swayX * step, vy + len * step, 2.0, 3.2, 0, tree.colors.foliage[2], 0.9);
        }
      }
    }

    // Front foliage (shade 2 & 3 + blossoms)
    for (const leaf of tree.leaves) {
      if (m < leaf.appearM) continue;
      if (!leaf.blossom && leaf.shade <= 1) continue;
      const pop = clamp((m - leaf.appearM) / 0.16, 0.25, 1);
      const col = leaf.blossom ? tree.colors.adornmentPrimary : tree.colors.foliage[leaf.shade];
      drawOval(
        ctx,
        BASE_X + leaf.x * treeScale,
        BASE_Y + leaf.y * treeScale,
        leaf.rx * treeScale * pop,
        leaf.ry * treeScale * pop,
        leaf.rot,
        col,
        leaf.blossom ? 0.86 : 0.94,
      );
    }

    // Flowers & Fruits
    for (const ad of tree.adornments) {
      if (m < ad.appearM) continue;
      const pop = clamp((m - ad.appearM) / 0.16, 0.25, 1);
      const ax = BASE_X + ad.x * treeScale;
      const ay = BASE_Y + ad.y * treeScale;
      const ar = ad.r * treeScale * pop;
      if (ad.kind === "flower") {
        draw2DFlower(ctx, ax, ay, ar, ad.rot, ad.color, ad.secondary, ad.center);
      } else {
        draw2DFruit(ctx, ax, ay, ar, ad.color, ad.secondary, ad.center);
      }
    }

    // Hanging lanterns & floating spirit orbs (mutations)
    for (const orb of tree.glowOrbs) {
      if (m < orb.appearM) continue;
      const pop = clamp((m - orb.appearM) / 0.16, 0.25, 1);
      const ox = BASE_X + orb.x * treeScale;
      const oy = BASE_Y + orb.y * treeScale;
      const r = orb.r * treeScale * pop;
      if (orb.stemLen && orb.stemLen > 0) {
        ctx.beginPath();
        ctx.moveTo(ox, oy - orb.stemLen * treeScale * pop);
        ctx.lineTo(ox, oy);
        ctx.strokeStyle = hexCss(tree.colors.bark[2], 0.68);
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(ox, oy, r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = hexCss(orb.color, 0.22);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ox, oy, r * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = hexCss(orb.color, 0.48);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1.0, r * 0.72), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 251, 235, 0.96)";
      ctx.fill();
    }
  }, [tree, maturity, night]);

  return <canvas ref={ref} className="cat-canvas" aria-label={label} />;
}

export function TreeCatalog() {
  if (process.env.NODE_ENV !== "development") return null;

  const { session, duration, selectVariant, setActiveTreeMinutes } = useFocusStore();
  const [filter, setFilter] = useState<TreeSpecies | "all" | "mutations">("all");
  const [mutationSpecies, setMutationSpecies] = useState<TreeSpecies>("blossom");
  const [pct, setPct] = useState(100);
  const [night, setNight] = useState(false);
  const [cardSeeds, setCardSeeds] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    TREE_SPECIES.forEach((sp, si) => {
      getSpeciesVariants(sp.id).forEach((_, vi) => {
        init[`${sp.id}:${vi}`] = 1000 + si * 137 + vi * 53;
      });
    });
    return init;
  });
  const [mutationSeeds, setMutationSeeds] = useState<Record<Exclude<TreeMutation, "none">, number>>(() => {
    const init = {} as Record<Exclude<TreeMutation, "none">, number>;
    TREE_MUTATIONS.forEach((mut, idx) => {
      init[mut.id] = findSeedForMutation(mut.id, 200 + idx * 17);
    });
    return init;
  });

  const totalVariants = useMemo(
    () => TREE_SPECIES.reduce((acc, s) => acc + getSpeciesVariants(s.id).length, 0),
    [],
  );

  function rerollAll() {
    const next: Record<string, number> = {};
    TREE_SPECIES.forEach((sp) => {
      getSpeciesVariants(sp.id).forEach((_, vi) => {
        next[`${sp.id}:${vi}`] = Math.floor(Math.random() * 0x7fffffff) + 1;
      });
    });
    setCardSeeds(next);
    const nextMut = {} as Record<Exclude<TreeMutation, "none">, number>;
    TREE_MUTATIONS.forEach((mut) => {
      const start = Math.floor(Math.random() * 0x7fffffff) + 1;
      nextMut[mut.id] = findSeedForMutation(mut.id, start);
    });
    setMutationSeeds(nextMut);
  }

  function rerollCard(key: string) {
    setCardSeeds((prev) => ({
      ...prev,
      [key]: Math.floor(Math.random() * 0x7fffffff) + 1,
    }));
  }

  function rerollMutation(mutId: Exclude<TreeMutation, "none">) {
    setMutationSeeds((prev) => ({
      ...prev,
      [mutId]: findSeedForMutation(mutId, (prev[mutId] ?? 1) + 1),
    }));
  }

  function loadIntoGarden(species: TreeSpecies, variantIndex: number, seed: number) {
    if (session) return;
    const item = TREE_SPECIES.find((s) => s.id === species);
    const targetMins = item?.growthMinutes ?? 300;
    selectVariant(species, variantIndex, seed);
    setActiveTreeMinutes(Math.round((targetMins * pct) / 100));
    window.location.hash = "focus";
  }

  const visibleSpecies = filter === "all"
    ? TREE_SPECIES
    : filter === "mutations"
      ? []
      : TREE_SPECIES.filter((s) => s.id === filter);

  return (
    <div className="tree-catalog">
      <header className="cat-header">
        <div>
          <a className="cat-back" href="#focus">&larr; Focus Garden</a>
          <h1>DEV Tree Catalog</h1>
          <p className="cat-sub">{TREE_SPECIES.length} Species &middot; {totalVariants} Variants &middot; {TREE_MUTATIONS.length} Rare Mutations</p>
        </div>
        <button type="button" className="cat-btn" onClick={rerollAll}>&#8635; Reroll All</button>
      </header>

      <section className="cat-controls" aria-label="Catalog controls">
        <div className="cat-filters" role="group" aria-label="Filter by species">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All ({totalVariants})
          </button>
          <button type="button" aria-pressed={filter === "mutations"} onClick={() => setFilter("mutations")}>
            &#10022; Mutations ({TREE_MUTATIONS.length})
          </button>
          {TREE_SPECIES.map((sp) => (
            <button key={sp.id} type="button" aria-pressed={filter === sp.id} onClick={() => setFilter(sp.id)}>
              {sp.short.en} ({getSpeciesVariants(sp.id).length})
            </button>
          ))}
        </div>

        <div className="cat-bar">
          <label className="cat-slider">
            <span>Stage: {pct}%</span>
            <input type="range" min={0} max={100} step={1} value={pct} onChange={(e) => setPct(e.target.valueAsNumber)} />
          </label>
          <div className="cat-stage-btns">
            <button type="button" aria-pressed={pct === 20} onClick={() => setPct(20)}>20%</button>
            <button type="button" aria-pressed={pct === 50} onClick={() => setPct(50)}>50%</button>
            <button type="button" aria-pressed={pct === 100} onClick={() => setPct(100)}>100%</button>
            <button type="button" aria-pressed={night} onClick={() => setNight((n) => !n)}>
              {night ? "Night" : "Day"}
            </button>
          </div>
        </div>
        {session && (
          <p className="cat-warn">
            Focus session active ({Math.ceil(focusRemaining({ duration, session }, Date.now()) / 60_000)}m left) — finish or pause in Focus Garden before loading a variant.
          </p>
        )}
      </section>

      {(filter === "all" || filter === "mutations") && (
        <section className="cat-section" aria-label="Rare Mutations Showcase">
          <div className="cat-sec-head">
            <div>
              <h2>&#10022; Rare Mutations &middot; ~18% roll</h2>
              <p>Special botanical forms preserving each species&apos; bark, leaf shape &amp; palette</p>
            </div>
            <span>{TREE_MUTATIONS.length} forms</span>
          </div>

          <div className="cat-mut-species" role="group" aria-label="Mutation base species">
            {TREE_SPECIES.map((sp) => (
              <button key={sp.id} type="button" aria-pressed={mutationSpecies === sp.id} onClick={() => setMutationSpecies(sp.id)}>
                {sp.short.en}
              </button>
            ))}
          </div>

          <div className="cat-grid">
            {TREE_MUTATIONS.map((mut, idx) => {
              const mutSeed = mutationSeeds[mut.id] ?? 200;
              const variantCount = getSpeciesVariants(mutationSpecies).length;
              const vi = idx % variantCount;
              const tree = generateProceduralTree(mutSeed, {
                species: mutationSpecies,
                variantIndex: vi,
                mutation: mut.id,
              });
              const adornLabel = tree.colors.adornmentKind === "flower" ? "hoa" : "quả";
              return (
                <article key={mut.id} className="cat-card">
                  <TreePreviewCanvas
                    seed={mutSeed}
                    species={mutationSpecies}
                    variantIndex={vi}
                    mutation={mut.id}
                    maturity={pct / 100}
                    night={night}
                    label={`${mut.label.en} (${mutationSpecies})`}
                  />
                  <div className="cat-card-body">
                    <span className="cat-mutation-pill" data-rarity={mut.rarity}>
                      &#10022; {mut.rarity}
                    </span>
                    <h3>{mut.label.vi} &middot; {mut.label.en}</h3>
                    <p className="cat-stats">
                      {tree.branches.length} nhánh &middot; {tree.leaves.length} lá &middot; {tree.adornments.length} {adornLabel}
                    </p>
                    <p className="cat-mut-desc">{mut.summary}</p>
                    <div className="cat-actions">
                      <button type="button" onClick={() => rerollMutation(mut.id)} title="Find next mutated seed">&#8635; Seed</button>
                      <button
                        type="button"
                        className="cat-use"
                        disabled={Boolean(session)}
                        onClick={() => loadIntoGarden(mutationSpecies, vi, mutSeed)}
                      >
                        Load in Garden
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {visibleSpecies.map((sp) => {
        const variants = getSpeciesVariants(sp.id);
        return (
          <section key={sp.id} className="cat-section" aria-label={sp.label.en}>
            <div className="cat-sec-head">
              <div>
                <h2>{sp.label.en} &middot; {sp.growthMinutes}m</h2>
                <p>{sp.shapeSummary}</p>
              </div>
              <span>{variants.length} variants</span>
            </div>

            <div className="cat-grid">
              {variants.map((variant, vi) => {
                const key = `${sp.id}:${vi}`;
                const cardSeed = cardSeeds[key] ?? 42;
                const tree = generateProceduralTree(cardSeed, { species: sp.id, variantIndex: vi });
                const adornLabel = variant.adornmentKind === "flower" ? "hoa" : "quả";
                return (
                  <article key={key} className="cat-card">
                    <TreePreviewCanvas
                      seed={cardSeed}
                      species={sp.id}
                      variantIndex={vi}
                      maturity={pct / 100}
                      night={night}
                      label={`${variant.name.en} preview`}
                    />
                    <div className="cat-card-body">
                      {tree.mutation !== "none" && (
                        <span className="cat-mutation-pill" data-rarity={tree.mutationRarity ?? undefined}>
                          &#10022; {tree.mutationRarity} &middot; {tree.mutationLabel?.vi} &middot; {tree.mutationLabel?.en}
                        </span>
                      )}
                      <h3>{variant.name.en}</h3>
                      <p className="cat-stats">
                        {tree.branches.length} nhánh &middot; {tree.leaves.length} lá &middot; {tree.adornments.length} {adornLabel}
                      </p>
                      <div className="cat-swatches" aria-label="Color palette">
                        {[
                          variant.bark[0],
                          variant.foliage[0],
                          variant.foliage[2],
                          variant.foliage[3],
                          variant.adornmentPrimary,
                          variant.adornmentSecondary,
                        ].map((col, idx) => (
                          <span key={idx} style={{ background: hexCss(col) }} />
                        ))}
                      </div>
                      <div className="cat-actions">
                        <button type="button" onClick={() => rerollCard(key)} title="New shape seed">&#8635; Seed</button>
                        <button
                          type="button"
                          className="cat-use"
                          disabled={Boolean(session)}
                          onClick={() => loadIntoGarden(sp.id, vi, cardSeed)}
                        >
                          Load in Garden
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
