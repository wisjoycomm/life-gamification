import type { Sprite } from "pixi.js";
import { growForest, placeForest } from "./garden-forest";
import { drawGround } from "./garden-ground";
import { drawHills } from "./garden-hills";
import {
  drawBreeze,
  drawParticlesStyle,
  drawRaritySparkles,
  drawWaterGlints,
  dropFromShake,
  lightTree,
  moveParticles,
  moveSky,
  regrow,
  swayForestAndGrass,
  swayTree,
} from "./garden-motion";
import { clamp, PALETTES, readThemePalette } from "./garden-palette";
import { COLOR_SHOWS, computeCelestial, computeMoonPhase, generateMeadowLayout, generateProceduralTree, type CelestialState } from "./garden-pcg";
import {
  buildLayers,
  currentHour,
  H,
  HERO_X,
  HERO_Y,
  startingValues,
  targetGhostAlpha,
  targetMaturity,
  W,
  type Garden,
  type GardenSceneCallbacks,
  type GardenState,
} from "./garden-scene";
import { drawReactionStyle, moveReactions } from "./garden-reactions";
import { drawSky } from "./garden-sky";
import { closeTray, drawSeedTray, hoverTray, tapTray } from "./garden-tray";
import { drawGhostPreview, drawHeroTree } from "./garden-tree";
import { drawAnimatedWonders } from "./garden-wonders";
import { crownSize } from "./tree-crown";

export type GardenController = {
  update: (next: GardenState) => void;
  rustle: (normX?: number, normY?: number, screenSpace?: boolean) => void;
  /** A session is done: the garden glows for a moment. */
  bloom: () => void;
  tap: (localX: number, localY: number) => boolean;
  hover: (localX: number, localY: number) => boolean;
  closePopup: () => boolean;
  destroy: () => void;
};

export function mountGardenScene(host: HTMLElement, initial: GardenState, callbacks: GardenSceneCallbacks = {}): GardenController {
  const live = startingValues({ ...initial });
  let garden: Garden | null = null;
  let cleanUp: (() => void) | undefined;
  let disposed = false;

  void init().catch(() => {
    if (!disposed) callbacks.onUnavailable?.();
  });

  return {
    update(next) {
      live.state = { ...next };
      live.targetM = targetMaturity(live.state);
      live.sampledHour = currentHour(live.state);
      live.clockCheckAccum = 0;
      garden?.redraw();
    },
    rustle(normX = 0.5, normY = 0.42, screenSpace = true) {
      live.gust = Math.min(1.35, live.gust + 0.85);
      live.pendingRustle = { normX, normY, screenSpace };
      garden?.redraw();
    },
    bloom() {
      live.bloom = 1;
      live.gust = Math.min(1.35, live.gust + 0.85);
    },
    tap: (localX, localY) => (garden ? tapTray(garden, localX, localY) : false),
    hover: (localX, localY) => (garden ? hoverTray(garden, localX, localY) : false),
    closePopup: () => (garden ? closeTray(garden) : false),
    destroy() {
      if (disposed) return;
      disposed = true;
      garden = null;
      cleanUp?.();
    },
  };

  async function init() {
    const { Application, Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Text, Texture, defaultFilterVert } = await import("pixi.js");
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    const { w, h, resolution } = sizeOf(host);
    await app.init({
      width: w,
      height: h,
      resolution,
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 1,
      backgroundColor: live.palette.sky[0],
      autoStart: true,
      sharedTicker: false,
    });

    if (disposed) {
      app.destroy({ removeView: true }, { children: true });
      return;
    }

    const canvas = app.canvas;
    canvas.setAttribute("aria-hidden", "true");
    // PixiJS sets touchAction to "none", and then a finger on the picture could not scroll the page.
    Object.assign(canvas.style, { display: "block", width: "100%", height: "100%", touchAction: "manipulation" });
    host.appendChild(canvas);

    // The same object as `live`, now with the layers.
    const mounted: Garden = Object.assign(
      live,
      buildLayers({ Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Text, Texture, defaultFilterVert }, app.stage, live.state, resolution),
      {
        app,
        host,
        callbacks,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
        redraw() {
          syncStaticAndState(mounted);
          if (document.hidden) app.render();
        },
      },
    );
    fitScene(mounted);
    syncStaticAndState(mounted);
    app.render();
    garden = mounted;

    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        fitScene(mounted);
        if (document.hidden) app.render();
      });
    });
    resizeObserver.observe(host);

    const themeObserver = new MutationObserver(() => {
      mounted.lastDrawnStateKey = "";
      mounted.redraw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onVisibility = () => {
      if (!document.hidden) mounted.sampledHour = currentHour(mounted.state);
      if (document.hidden) app.ticker.stop();
      else app.ticker.start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (ticker: { deltaMS: number }) => {
      stepAnimation(mounted, Math.min(ticker.deltaMS / 1000, 0.05));
    };
    app.ticker.add(tick);
    if (!document.hidden && !app.ticker.started) app.ticker.start();

    cleanUp = () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      app.ticker.remove(tick);
      for (const picture of mounted.forestPictures.values()) picture.destroy(true);
      if (mounted.ghostSpecies) mounted.ghost.texture.destroy(true);
      mounted.still.destroy();
      mounted.art.destroy();
      mounted.stamps.destroy();
      mounted.backGrassField?.destroy();
      mounted.frontGrassField?.destroy();
      mounted.skyMesh?.destroy();
      mounted.treeLighting?.destroy();
      mounted.atlas?.destroy();
      app.destroy({ removeView: true }, { children: true });
    };
  }
}

function sizeOf(host: HTMLElement) {
  const rect = host.getBoundingClientRect();
  return {
    w: Math.max(Math.round(rect.width) || host.clientWidth || W, 1),
    h: Math.max(Math.round(rect.height) || host.clientHeight || H, 1),
    resolution: Math.min(Math.max(window.devicePixelRatio || 1, 1), 3),
  };
}

function fitScene(garden: Garden) {
  const { app, scene } = garden;
  const { w, h, resolution } = sizeOf(garden.host);
  garden.viewW = w;
  garden.viewH = h;
  app.renderer.resize(w, h, resolution);
  if (garden.state.zenMode && garden.state.closeUp) {
    const { reach, top } = crownSize(garden.cachedTree);
    const scale = Math.max(w / 490, Math.min((h * 0.78) / top, (w * 0.46) / reach));
    scene.scale.set(scale);
    scene.position.set(w / 2 - HERO_X * scale, h * 0.86 - HERO_Y * scale);
  } else if (garden.state.zenMode) {
    const minWidthCover = w / 420;
    const scale = Math.max(minWidthCover, w < h ? (w / W) * 1.12 : Math.min((h * 0.72) / H, w / W));
    scene.scale.set(scale);
    const heroAnchorY = h * (w < h ? 0.60 : 0.68);
    scene.position.set((w - W * scale) / 2, heroAnchorY - HERO_Y * scale);
  } else {
    const scale = Math.max(w / W, h / H);
    scene.scale.set(scale);
    scene.position.set((w - W * scale) / 2, (h - H * scale) / 2);
  }
  drawSeedTray(garden);
}

/** A new tree, meadow and clouds, but only when the seed or the species is another one. */
function ensurePCGForSeed(garden: Garden) {
  const { Graphics, Sprite } = garden.pixi;
  const { knockedAdornments, cloudsLayer, atlas, grassLayer } = garden;

  const nextKey = `${garden.state.seed}|${garden.state.species}|${garden.state.variantIndex ?? "auto"}`;
  if (garden.cachedTreeKey !== nextKey) {
    garden.cachedTreeKey = nextKey;
    garden.cachedTree = generateProceduralTree(garden.state.seed, { species: garden.state.species, variantIndex: garden.state.variantIndex });
    garden.cachedMeadow = generateMeadowLayout(garden.state.seed);
    garden.shakeStress = 0;
    garden.dynamicFalls = [];
    knockedAdornments.clear();
    if (garden.state.closeUp) fitScene(garden);

    for (const c of garden.clouds) {
      c.g.destroy();
      c.sprite?.destroy();
    }
    cloudsLayer.removeChildren();
    garden.clouds = garden.cachedMeadow.clouds.map((cl, idx) => {
      const g = new Graphics();
      let sprite: Sprite | null = null;
      if (atlas) {
        sprite = new Sprite(atlas.clouds[idx % atlas.clouds.length]);
        sprite.anchor.set(0.5, 0.5);
        cloudsLayer.addChild(sprite);
      } else {
        cloudsLayer.addChild(g);
      }
      return { g, sprite, ...cl, idx };
    });

    for (const g of garden.grassGraphics) g.destroy();
    garden.grassGraphics = garden.cachedMeadow.grass.map(() => {
      const g = new Graphics();
      grassLayer.addChild(g);
      return g;
    });
  }
}

function drawSkyAndBackdrop(garden: Garden, celestial: CelestialState) {
  const light = drawSky(garden, celestial);
  drawGround(garden, celestial, light, drawHills(garden, celestial, light));
}

/** Draws the parts that stand still, and only when something about them has changed. */
function syncStaticAndState(garden: Garden) {
  ensurePCGForSeed(garden);
  const nextPalette = readThemePalette();
  const themeTag = nextPalette === PALETTES.warm ? "w" : nextPalette === PALETTES.minimal ? "m" : nextPalette === PALETTES.sakura ? "k" : nextPalette === PALETTES.forest ? "f" : nextPalette === PALETTES.tarot ? "t" : "s";
  const minuteBucket = Math.round(garden.sampledHour * 60);
  const moonBucket = Math.round(computeMoonPhase(new Date(), garden.state.moonPhaseOverride).phase * 100);
  const biome = garden.state.biome ?? "hills";
  const stateKey = `${garden.state.lang}|${themeTag}|${biome}|${minuteBucket}|${moonBucket}|${garden.state.seed}|${garden.state.species}|${garden.state.preferredSpecies ?? "auto"}|${Boolean(garden.state.rooted)}|${garden.state.variantIndex ?? "auto"}|${garden.state.withered}|${garden.visualM >= COLOR_SHOWS}|${garden.state.running}|${garden.state.hasSession}|${Boolean(garden.state.zenMode)}|${Boolean(garden.state.windActive)}|${garden.state.target}|${Boolean(garden.state.lush)}`;
  if (stateKey !== garden.lastDrawnStateKey || garden.state.forest !== garden.lastForest) {
    garden.lastForest = garden.state.forest;
    garden.palette = nextPalette;
    if (garden.lastWindActive !== Boolean(garden.state.windActive)) {
      const turnedOn = !garden.lastWindActive && Boolean(garden.state.windActive);
      garden.lastWindActive = Boolean(garden.state.windActive);
      if (turnedOn) garden.gust = Math.max(garden.gust, 0.85);
    }
    if (garden.lastHasSession !== garden.state.hasSession || garden.lastZenMode !== Boolean(garden.state.zenMode)) {
      const enteredZen = !garden.lastZenMode && Boolean(garden.state.zenMode);
      garden.lastHasSession = garden.state.hasSession;
      garden.lastZenMode = Boolean(garden.state.zenMode);
      if (enteredZen) garden.gust = Math.max(garden.gust, 0.75);
      fitScene(garden);
    }
    const celestial = computeCelestial(garden.sampledHour);
    drawSkyAndBackdrop(garden, celestial);
    placeForest(garden, celestial);
    drawGhostPreview(garden);
    drawParticlesStyle(garden);
    drawReactionStyle(garden);
    drawSeedTray(garden);
    garden.lastDrawnStateKey = stateKey;
    garden.lastDrawnM = -1;
  }
  if (Math.abs(garden.visualM - garden.lastDrawnM) > 0.004 || garden.lastDrawnM < 0) {
    drawHeroTree(garden, garden.visualM);
    const loopTime = typeof garden.state.loopTimeOverride === "number" && Number.isFinite(garden.state.loopTimeOverride)
      ? garden.state.loopTimeOverride
      : garden.loopElapsed;
    drawAnimatedWonders(garden, loopTime, garden.currentWindVal, garden.gust);
    garden.lastDrawnM = garden.visualM;
  }
}

function stepAnimation(garden: Garden, dt: number) {
  garden.elapsed += dt;
  const speedMul = clamp(garden.state.loopSpeed ?? 1, 0.25, 30);
  const loopDt = dt * speedMul;
  garden.loopElapsed += loopDt;
  garden.shakeStress = Math.max(0, garden.shakeStress - dt * 0.42);
  garden.clockCheckAccum += dt;
  if (garden.clockCheckAccum >= 15) {
    garden.clockCheckAccum = 0;
    garden.sampledHour = currentHour(garden.state);
  }
  garden.gust = Math.max(0, garden.gust - dt * 1.25);

  dropFromShake(garden);
  regrow(garden, loopDt);

  const left = garden.targetM - garden.visualM;
  garden.visualM = Math.abs(left) > 0.002 ? garden.visualM + left * Math.min(1, dt * 2.6) : garden.targetM;
  garden.ghost.alpha += (targetGhostAlpha(garden.state) - garden.ghost.alpha) * Math.min(1, dt * 2.2);
  syncStaticAndState(garden);
  growForest(garden, dt);

  moveSky(garden, dt);
  const breezeWave = swayTree(garden, dt, speedMul);
  lightTree(garden);
  swayForestAndGrass(garden, breezeWave);
  drawBreeze(garden);
  drawWaterGlints(garden);
  moveParticles(garden, dt);
  drawRaritySparkles(garden, dt);
  moveReactions(garden, dt);
}
