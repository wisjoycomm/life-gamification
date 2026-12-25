import type { Graphics } from "pixi.js";
import { GARDEN_BIOMES, getSpeciesGrowthMinutes, RARITY_LABELS, TREE_SPECIES, type GardenBiome, type TreeSpecies } from "./garden-pcg";
import type { Garden, HitRect } from "./garden-scene";
import { drawSeedVectorIcon, drawSparkleStar } from "./garden-shapes";

const trayText = {
  en: { seed: "Choose Seed", biome: "Garden Biome", reroll: "Reroll Seed", mystery: "Mystery", random: "Random", minutes: (count: number) => `${count}m` },
  vi: { seed: "Chọn hạt giống", biome: "Cảnh vườn", reroll: "Đổi hạt giống", mystery: "Bí ẩn", random: "Ngẫu nhiên", minutes: (count: number) => `${count} phút` },
};

function drawBiomeVectorIcon(
  g: Graphics,
  biome: GardenBiome,
  cx: number,
  cy: number,
  s = 1,
  alpha = 1,
) {
  if (biome === "hills") {
    g.circle(cx + 4.4 * s, cy - 4.4 * s, 2.3 * s).fill({ color: 0xf59e0b, alpha });
    g.moveTo(cx - 7.5 * s, cy + 5.2 * s)
      .quadraticCurveTo(cx - 2.2 * s, cy - 3.2 * s, cx + 2.8 * s, cy + 5.2 * s)
      .closePath()
      .fill({ color: 0x52796f, alpha });
    g.moveTo(cx - 1.5 * s, cy + 5.2 * s)
      .quadraticCurveTo(cx + 3.5 * s, cy - 1.6 * s, cx + 7.5 * s, cy + 5.2 * s)
      .closePath()
      .fill({ color: 0x84a98c, alpha });
    return;
  }

  if (biome === "lake") {
    g.poly([cx - 7 * s, cy + 0.5 * s, cx - 2 * s, cy - 6.2 * s, cx + 2.5 * s, cy + 0.5 * s])
      .fill({ color: 0x64748b, alpha });
    g.poly([cx - 1 * s, cy + 0.5 * s, cx + 3.5 * s, cy - 4.8 * s, cx + 7.2 * s, cy + 0.5 * s])
      .fill({ color: 0x475569, alpha });
    g.roundRect(cx - 7.4 * s, cy + 0.6 * s, 14.8 * s, 5.2 * s, 2 * s).fill({ color: 0x38bdf8, alpha: alpha * 0.85 });
    g.moveTo(cx - 4.5 * s, cy + 3.2 * s)
      .lineTo(cx + 4.5 * s, cy + 3.2 * s)
      .stroke({ color: 0xe0f2fe, width: 1.0 * s, cap: "round", alpha });
    return;
  }

  if (biome === "zen") {
    // Crimson/sage Torii gate + raked sand lines
    g.rect(cx - 4.2 * s, cy - 3.6 * s, 1.5 * s, 7.6 * s).fill({ color: 0xdc2626, alpha });
    g.rect(cx + 2.7 * s, cy - 3.6 * s, 1.5 * s, 7.6 * s).fill({ color: 0xdc2626, alpha });
    g.roundRect(cx - 6.8 * s, cy - 5.2 * s, 13.6 * s, 1.8 * s, 0.8 * s).fill({ color: 0xb91c1c, alpha });
    g.rect(cx - 5.2 * s, cy - 2.0 * s, 10.4 * s, 1.2 * s).fill({ color: 0xdc2626, alpha });
    g.moveTo(cx - 6.5 * s, cy + 5.4 * s)
      .lineTo(cx + 6.5 * s, cy + 5.4 * s)
      .stroke({ color: 0xb5a68a, width: 1.2 * s, cap: "round", alpha });
    return;
  }

  if (biome === "cliff") {
    g.poly([cx - 7.2 * s, cy + 5.2 * s, cx - 2.0 * s, cy - 6.2 * s, cx + 3.2 * s, cy - 2.0 * s, cx + 6.8 * s, cy + 5.2 * s])
      .fill({ color: 0x57534e, alpha });
    g.poly([cx - 2.0 * s, cy - 6.2 * s, cx + 0.5 * s, cy - 1.2 * s, cx - 3.8 * s, cy + 1.2 * s])
      .fill({ color: 0x84a98c, alpha: alpha * 0.9 });
    g.ellipse(cx + 2.2 * s, cy + 2.8 * s, 5.2 * s, 2.0 * s).fill({ color: 0xe2e8f0, alpha: alpha * 0.9 });
    return;
  }

  // Beach: sunny coast + sea wave + golden sand
  g.circle(cx + 4.2 * s, cy - 4.2 * s, 2.5 * s).fill({ color: 0xfacc15, alpha });
  g.moveTo(cx - 7.2 * s, cy + 1.8 * s)
    .quadraticCurveTo(cx - 1.5 * s, cy - 2.5 * s, cx + 7.2 * s, cy + 1.2 * s)
    .lineTo(cx + 7.2 * s, cy + 4.0 * s)
    .lineTo(cx - 7.2 * s, cy + 4.0 * s)
    .closePath()
    .fill({ color: 0x0ea5e9, alpha: alpha * 0.85 });
  g.moveTo(cx - 7.4 * s, cy + 3.4 * s)
    .quadraticCurveTo(cx, cy + 1.6 * s, cx + 7.4 * s, cy + 3.8 * s)
    .lineTo(cx + 7.4 * s, cy + 5.8 * s)
    .lineTo(cx - 7.4 * s, cy + 5.8 * s)
    .closePath()
    .fill({ color: 0xeab308, alpha });
}

function setPopup(garden: Garden, next: Garden["activePopup"]) {
  const { callbacks } = garden;
  if (garden.activePopup === next) return;
  garden.activePopup = next;
  callbacks.onPopupChange?.(garden.activePopup !== "none");
}

function pointInRect(x: number, y: number, rect: HitRect | null): boolean {
  return Boolean(rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h);
}

/** The two buttons on the garden and the popup that one of them opens. */
export function drawSeedTray(garden: Garden) {
  const { seedTrayLayer, trayBgG, popupHeaderText, closeText, rerollText, seedSlotTexts, biomeSlotTexts } = garden;
  if (garden.state.zenMode) setPopup(garden, "none");
  if (garden.state.hasSession && garden.activePopup === "seed") setPopup(garden, "none");
  seedTrayLayer.visible = !garden.state.zenMode;
  if (garden.state.zenMode) {
    garden.triggerSeedRect = null;
    garden.triggerBiomeRect = null;
    garden.popupRect = null;
    garden.closeRect = null;
    garden.rerollRect = null;
    garden.slotRects = [];
    garden.biomeRects = [];
    return;
  }

  const activeChoice: TreeSpecies | "auto" = garden.state.preferredSpecies ?? "auto";
  const activeBiome: GardenBiome = garden.state.biome ?? "hills";
  const dark = garden.palette.night;
  const isRare = garden.cachedTree.rarity !== null;
  const t = trayText[garden.state.lang];
  trayBgG.clear();

  if (garden.activePopup === "none") {
    popupHeaderText.visible = false;
    closeText.visible = false;
    rerollText.visible = false;
    for (const st of seedSlotTexts) {
      st.title.visible = false;
      st.sub.visible = false;
    }
    for (const bt of biomeSlotTexts) bt.visible = false;
    garden.popupRect = null;
    garden.closeRect = null;
    garden.rerollRect = null;
    garden.slotRects = [];
    garden.biomeRects = [];

    const btnSize = 38;
    const bx = garden.viewW - 11 - btnSize;
    const bgCol = dark ? 0x0f172a : 0xfbf8f1;

    if (!garden.state.hasSession) {
      const sy = 40;
      garden.triggerSeedRect = { x: bx, y: sy, w: btnSize, h: btnSize };
      const seedHover = garden.hoveredTarget === "trigger-seed";
      const seedBorder = isRare ? 0xf59e0b : seedHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2);
      trayBgG
        .roundRect(bx, sy, btnSize, btnSize, 12)
        .fill({ color: bgCol, alpha: seedHover ? 0.96 : 0.88 })
        .stroke({ color: seedBorder, width: isRare || seedHover ? 1.5 : 1.1, alpha: 0.95 });
      drawSeedVectorIcon(trayBgG, activeChoice, bx + btnSize * 0.5, sy + btnSize * 0.5, 1.08, 1);
      if (isRare) {
        drawSparkleStar(trayBgG, bx + btnSize - 7, sy + 7, 3.1, 0xf59e0b, 0.96);
      }
    } else {
      garden.triggerSeedRect = null;
    }

    const by = garden.state.hasSession ? 40 : 84;
    garden.triggerBiomeRect = { x: bx, y: by, w: btnSize, h: btnSize };
    const biomeHover = garden.hoveredTarget === "trigger-biome";
    const biomeBorder = biomeHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2);
    trayBgG
      .roundRect(bx, by, btnSize, btnSize, 12)
      .fill({ color: bgCol, alpha: biomeHover ? 0.96 : 0.88 })
      .stroke({ color: biomeBorder, width: biomeHover ? 1.5 : 1.1, alpha: 0.95 });
    drawBiomeVectorIcon(trayBgG, activeBiome, bx + btnSize * 0.5, by + btnSize * 0.5, 1.05, 1);
    return;
  }

  garden.triggerSeedRect = null;
  garden.triggerBiomeRect = null;
  popupHeaderText.visible = true;
  closeText.visible = true;

  // Dim scrim
  trayBgG.rect(0, 0, garden.viewW, garden.viewH).fill({ color: 0x0f172a, alpha: dark ? 0.52 : 0.36 });

  if (garden.activePopup === "biome") {
    rerollText.visible = false;
    garden.rerollRect = null;
    garden.slotRects = [];
    for (const st of seedSlotTexts) {
      st.title.visible = false;
      st.sub.visible = false;
    }
    for (const bt of biomeSlotTexts) bt.visible = true;

    const popW = Math.min(Math.max(garden.viewW - 24, 240), 340);
    const popH = Math.min(Math.max(garden.viewH - 20, 186), 196);
    const popX = (garden.viewW - popW) * 0.5;
    const popY = (garden.viewH - popH) * 0.5;
    garden.popupRect = { x: popX, y: popY, w: popW, h: popH };

    trayBgG
      .roundRect(popX, popY, popW, popH, 16)
      .fill({ color: dark ? 0x0f172a : 0xfbf8f1, alpha: 0.98 })
      .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1.4, alpha: 0.95 });

    const activeLabel = (GARDEN_BIOMES.find((item) => item.id === activeBiome) ?? GARDEN_BIOMES[0]).label[garden.state.lang];
    popupHeaderText.text = `${t.biome} \u00b7 ${activeLabel}`;
    popupHeaderText.style.fill = dark ? 0xf1f5f9 : 0x1c1917;
    popupHeaderText.position.set(popX + 14, popY + 12);

    const closeSize = 24;
    const cx = popX + popW - closeSize - 10;
    const cy = popY + 9;
    garden.closeRect = { x: cx, y: cy, w: closeSize, h: closeSize };
    const closeHover = garden.hoveredTarget === "close";
    trayBgG
      .circle(cx + closeSize * 0.5, cy + closeSize * 0.5, closeSize * 0.5)
      .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: closeHover ? 1 : 0.85 })
      .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1, alpha: 0.9 });
    closeText.style.fill = dark ? 0xe2e8f0 : 0x44403c;
    closeText.position.set(cx + (closeSize - closeText.width) * 0.5, cy + (closeSize - closeText.height) * 0.5 - 0.5);

    const padX = 12;
    const gridX = popX + padX;
    const gridY = popY + 42;
    const gridW = popW - padX * 2;
    const gridH = popH - 56;
    const gap = 8;
    const tileW = (gridW - gap * 2) / 3;
    const tileH = (gridH - gap) / 2;
    const nextBiomeRects: ({ id: GardenBiome } & HitRect)[] = [];

    GARDEN_BIOMES.forEach((item, i) => {
      const row = i < 3 ? 0 : 1;
      const col = i < 3 ? i : i - 3;
      const rowStartX = row === 0 ? gridX : popX + (popW - (tileW * 2 + gap)) * 0.5;
      const bx = rowStartX + col * (tileW + gap);
      const by = gridY + row * (tileH + gap);
      nextBiomeRects.push({ id: item.id, x: bx, y: by, w: tileW, h: tileH });

      const selected = activeBiome === item.id;
      const hovered = garden.hoveredTarget === item.id;
      const bgCol = selected
        ? (dark ? 0x1e293b : 0xffffff)
        : hovered
          ? (dark ? 0x1e293b : 0xf3eee3)
          : (dark ? 0x172033 : 0xf4efe4);
      const borderCol = selected
        ? 0x2d6a4f
        : hovered
          ? (dark ? 0x64748b : 0xa8a29e)
          : (dark ? 0x334155 : 0xe2dbce);

      trayBgG
        .roundRect(bx, by, tileW, tileH, 12)
        .fill({ color: bgCol, alpha: selected ? 1 : hovered ? 0.95 : 0.84 })
        .stroke({ color: borderCol, width: selected ? 1.6 : 1, alpha: 0.95 });

      drawBiomeVectorIcon(trayBgG, item.id, bx + tileW * 0.5, by + tileH * 0.36, 1.15, selected || hovered ? 1 : 0.86);

      const bt = biomeSlotTexts[i];
      bt.text = item.label[garden.state.lang];
      bt.style.fill = selected
        ? (dark ? 0xa7f3d0 : 0x14532d)
        : (dark ? 0xe2e8f0 : 0x292524);
      bt.position.set(bx + (tileW - bt.width) * 0.5, by + tileH * 0.65);
    });
    garden.biomeRects = nextBiomeRects;
    return;
  }

  garden.biomeRects = [];
  for (const bt of biomeSlotTexts) bt.visible = false;
  rerollText.visible = true;
  for (const st of seedSlotTexts) {
    st.title.visible = true;
    st.sub.visible = true;
  }

  const popW = Math.min(Math.max(garden.viewW - 28, 260), 360);
  const popH = Math.min(Math.max(garden.viewH - 20, 206), 224);
  const popX = (garden.viewW - popW) * 0.5;
  const popY = (garden.viewH - popH) * 0.5;
  garden.popupRect = { x: popX, y: popY, w: popW, h: popH };

  trayBgG
    .roundRect(popX, popY, popW, popH, 16)
    .fill({ color: dark ? 0x0f172a : 0xfbf8f1, alpha: 0.98 })
    .stroke({ color: isRare ? 0xf59e0b : (dark ? 0x475569 : 0xd6cfc2), width: 1.4, alpha: 0.95 });

  // Header title & close button
  const mins = t.minutes(getSpeciesGrowthMinutes(garden.cachedTree.species));
  popupHeaderText.text = garden.cachedTree.rarity
    ? `\u2726 ${RARITY_LABELS[garden.cachedTree.rarity][garden.state.lang]} \u00b7 ${garden.cachedTree.label[garden.state.lang]} (${mins})`
    : `${t.seed} \u00b7 ${garden.cachedTree.label[garden.state.lang]} (${mins})`;
  popupHeaderText.style.fill = isRare
    ? (dark ? 0xfde68a : 0x92400e)
    : (dark ? 0xf1f5f9 : 0x1c1917);
  popupHeaderText.position.set(popX + 14, popY + 12);

  const closeSize = 24;
  const cx = popX + popW - closeSize - 10;
  const cy = popY + 9;
  garden.closeRect = { x: cx, y: cy, w: closeSize, h: closeSize };
  const closeHover = garden.hoveredTarget === "close";
  trayBgG
    .circle(cx + closeSize * 0.5, cy + closeSize * 0.5, closeSize * 0.5)
    .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: closeHover ? 1 : 0.85 })
    .stroke({ color: dark ? 0x475569 : 0xd6cfc2, width: 1, alpha: 0.9 });
  closeText.style.fill = dark ? 0xe2e8f0 : 0x44403c;
  closeText.position.set(cx + (closeSize - closeText.width) * 0.5, cy + (closeSize - closeText.height) * 0.5 - 0.5);

  // 3x2 grid of seed tiles
  const seedSlots: readonly { id: TreeSpecies | "auto"; name: string; sub: string }[] = [
    { id: "auto", name: t.mystery, sub: t.random },
    ...TREE_SPECIES.map((sp) => ({ id: sp.id, name: sp.short[garden.state.lang], sub: t.minutes(sp.growthMinutes) })),
  ];
  const padX = 12;
  const gridX = popX + padX;
  const gridY = popY + 38;
  const gridW = popW - padX * 2;
  const gridH = popH - 80;
  const gap = 7;
  const tileW = (gridW - gap * 2) / 3;
  const tileH = (gridH - gap) / 2;
  const nextRects: ({ id: TreeSpecies | "auto" } & HitRect)[] = [];

  for (let i = 0; i < seedSlots.length; i++) {
    const meta = seedSlots[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    const sx = gridX + col * (tileW + gap);
    const sy = gridY + row * (tileH + gap);
    nextRects.push({ id: meta.id, x: sx, y: sy, w: tileW, h: tileH });

    const selected = activeChoice === meta.id;
    const hovered = garden.hoveredTarget === meta.id;
    const accent = isRare && selected ? 0xd97706 : 0x2d6a4f;
    const bgCol = selected
      ? (dark ? 0x1e293b : 0xffffff)
      : hovered
        ? (dark ? 0x1e293b : 0xf3eee3)
        : (dark ? 0x172033 : 0xf4efe4);
    const borderCol = selected
      ? accent
      : hovered
        ? (dark ? 0x64748b : 0xa8a29e)
        : (dark ? 0x334155 : 0xe2dbce);

    trayBgG
      .roundRect(sx, sy, tileW, tileH, 11)
      .fill({ color: bgCol, alpha: selected ? 1 : hovered ? 0.95 : 0.84 })
      .stroke({ color: borderCol, width: selected ? 1.6 : 1, alpha: 0.95 });

    if (selected && isRare) {
      drawSparkleStar(trayBgG, sx + tileW - 8, sy + 8, 3.2, 0xf59e0b, 0.96);
    }

    drawSeedVectorIcon(trayBgG, meta.id, sx + tileW * 0.5, sy + tileH * 0.34, 1.0, selected || hovered ? 1 : 0.86);

    const texts = seedSlotTexts[i];
    texts.title.text = meta.name;
    texts.sub.text = meta.sub;
    texts.title.style.fill = selected
      ? (dark ? 0xfef3c7 : 0x14532d)
      : (dark ? 0xe2e8f0 : 0x292524);
    texts.sub.style.fill = selected
      ? (dark ? 0xfbbf24 : 0x15803d)
      : (dark ? 0x94a3b8 : 0x78716c);
    texts.title.position.set(sx + (tileW - texts.title.width) * 0.5, sy + tileH * 0.56);
    texts.sub.position.set(sx + (tileW - texts.sub.width) * 0.5, sy + tileH * 0.76);
  }
  garden.slotRects = nextRects;

  // Footer reroll button
  const rw = 136;
  const rh = 26;
  const rx = popX + (popW - rw) * 0.5;
  const ry = popY + popH - rh - 9;
  garden.rerollRect = { x: rx, y: ry, w: rw, h: rh };
  const rerollHover = garden.hoveredTarget === "reroll";
  trayBgG
    .roundRect(rx, ry, rw, rh, 13)
    .fill({ color: dark ? 0x1e293b : 0xf3eee3, alpha: rerollHover ? 1 : 0.9 })
    .stroke({ color: rerollHover ? 0x2d6a4f : (dark ? 0x475569 : 0xd6cfc2), width: 1.1, alpha: 0.95 });
  rerollText.text = `\u21bb ${t.reroll}`;
  rerollText.style.fill = dark ? 0xf1f5f9 : 0x1c1917;
  rerollText.position.set(rx + (rw - rerollText.width) * 0.5, ry + (rh - rerollText.height) * 0.5);
}

function hitTargetAt(garden: Garden, localX: number, localY: number): Garden["hoveredTarget"] {
  if (garden.state.zenMode) return null;
  if (garden.activePopup === "none") {
    if (!garden.state.hasSession && pointInRect(localX, localY, garden.triggerSeedRect)) return "trigger-seed";
    if (pointInRect(localX, localY, garden.triggerBiomeRect)) return "trigger-biome";
    return null;
  }
  if (pointInRect(localX, localY, garden.closeRect)) return "close";
  if (garden.activePopup === "biome") {
    for (const rect of garden.biomeRects) {
      if (pointInRect(localX, localY, rect)) return rect.id;
    }
    return null;
  }
  if (pointInRect(localX, localY, garden.rerollRect)) return "reroll";
  for (const rect of garden.slotRects) {
    if (pointInRect(localX, localY, rect)) return rect.id;
  }
  return null;
}

/** Whether the tap was meant for a button or a popup. */
export function tapTray(garden: Garden, localX: number, localY: number): boolean {
  const { reducedMotion, app, callbacks } = garden;
  if (garden.state.zenMode) return false;
  if (garden.activePopup === "none") {
    if (!garden.state.hasSession && pointInRect(localX, localY, garden.triggerSeedRect)) {
      setPopup(garden, "seed");
      drawSeedTray(garden);
      if (reducedMotion.matches) app.render();
      return true;
    }
    if (pointInRect(localX, localY, garden.triggerBiomeRect)) {
      setPopup(garden, "biome");
      drawSeedTray(garden);
      if (reducedMotion.matches) app.render();
      return true;
    }
    return false;
  }

  if (pointInRect(localX, localY, garden.closeRect) || !pointInRect(localX, localY, garden.popupRect)) {
    setPopup(garden, "none");
    drawSeedTray(garden);
    if (reducedMotion.matches) app.render();
    return true;
  }

  if (garden.activePopup === "biome") {
    const hitBiome = garden.biomeRects.find((rect) => pointInRect(localX, localY, rect));
    if (hitBiome) {
      callbacks.onSelectBiome?.(hitBiome.id);
      setPopup(garden, "none");
      drawSeedTray(garden);
      garden.redraw();
      return true;
    }
    return true;
  }

  if (pointInRect(localX, localY, garden.rerollRect)) {
    garden.seedBurst = 1;
    callbacks.onRollSeed?.();
    garden.redraw();
    return true;
  }

  const hit = garden.slotRects.find((rect) => pointInRect(localX, localY, rect));
  if (hit) {
    garden.seedBurst = 1;
    const currentChoice = garden.state.preferredSpecies ?? "auto";
    if (hit.id === currentChoice) {
      callbacks.onRollSeed?.();
    } else {
      callbacks.onSelectSpecies?.(hit.id);
    }
    setPopup(garden, "none");
    drawSeedTray(garden);
    garden.redraw();
    return true;
  }

  return true;
}

export function hoverTray(garden: Garden, localX: number, localY: number): boolean {
  const { reducedMotion, app } = garden;
  const nextHover = hitTargetAt(garden, localX, localY);
  if (nextHover !== garden.hoveredTarget) {
    garden.hoveredTarget = nextHover;
    drawSeedTray(garden);
    if (reducedMotion.matches) app.render();
  }
  return Boolean(nextHover);
}

export function closeTray(garden: Garden): boolean {
  const { reducedMotion, app } = garden;
  if (garden.activePopup === "none") return false;
  setPopup(garden, "none");
  drawSeedTray(garden);
  if (reducedMotion.matches) app.render();
  return true;
}
