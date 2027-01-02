import { growForest, placeForest } from "./garden-forest";
import { drawGround } from "./garden-ground";
import { placeCamera } from "./garden-camera";
import { flagSpread, drawHills } from "./garden-hills";
import { landShape } from "./garden-place";
import {
  drawBreeze,
  drawParticlesStyle,
  drawRaritySparkles,
  drawWaterGlints,
  dropFromShake,
  lightTree,
  moveParticles,
  regrow,
  shedLeaves,
  swayForestAndGrass,
  swayTree,
} from "./garden-motion";
import { clamp } from "./garden-palette";
import { COLOR_SHOWS, computeCelestial, computeMoonPhase, generateMeadowLayout, generateProceduralTree, type CelestialState } from "./garden-pcg";
import {
  buildLayers,
  currentHour,
  H,
  startingValues,
  targetGhostAlpha,
  targetMaturity,
  W,
  type Garden,
  type GardenSceneCallbacks,
  type GardenState,
} from "./garden-scene";
import { moveVisitors, tapVisitor } from "./garden-visitors";
import { scare, type Plan } from "./visits";
import { drawReactionStyle, moveReactions, starFalls } from "./garden-reactions";
import { drawSky, moveSky } from "./garden-sky";
import { drawGhostPreview, drawHeroTree } from "./garden-tree";
import { moveShowers } from "./garden-showers";
import { drawFarAir, moveRunningWater, moveWeather } from "./garden-weather";
import { drawAnimatedWonders } from "./garden-wonders";
import { isWindy } from "./weather";

export type GardenController = {
  update: (next: GardenState) => void;
  rustle: (normX?: number, normY?: number, screenSpace?: boolean) => void;
  /** A session is done: the garden glows for a moment. */
  bloom: () => void;
  /** A star falls and plants the flag of the newest goal on its hill. */
  plantFlag: () => void;
  tap: (localX: number, localY: number) => boolean;
  /** For the dev panel: who is there leaves, and this visit comes next. */
  invite: (wish: Pick<Plan, "guest" | "story">) => void;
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
      // Another seed goes into the ground.
      if (!next.rooted && next.seed !== live.state.seed) live.seedBurst = 1;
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
    plantFlag() { live.star = 0; },
    tap: (localX, localY) => (garden ? tapVisitor(garden, localX, localY) : false),
    invite(wish) {
      live.wishedVisit = wish;
      if (garden?.visit) for (const bird of garden.visit.birds) scare(bird, Math.random);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      garden = null;
      cleanUp?.();
    },
  };

  async function init() {
    const { Application, Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Texture, TilingSprite, defaultFilterVert } = await import("pixi.js");
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    const { w, h, resolution } = sizeOf(host, callbacks.resolution);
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
      buildLayers({ Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Texture, TilingSprite, defaultFilterVert }, app.stage, live.state, resolution),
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
      document.removeEventListener("visibilitychange", onVisibility);
      app.ticker.remove(tick);
      for (const picture of mounted.forestPictures.values()) picture.destroy(true);
      if (mounted.veil.texture !== Texture.EMPTY) mounted.veil.texture.destroy(true);
      if (mounted.ghostSpecies) mounted.ghost.texture.destroy(true);
      mounted.still.destroy();
      mounted.art.destroy();
      mounted.stamps.destroy();
      mounted.backGrassField?.destroy();
      mounted.frontGrassField?.destroy();
      mounted.skyMesh?.destroy();
      mounted.treeLighting?.destroy();
      mounted.atlas?.destroy();
      mounted.rainTexture?.destroy(true);
      mounted.destroyShowers();
      app.destroy({ removeView: true }, { children: true });
    };

    callbacks.onReady?.(() => {
      app.ticker.stop();
      for (let i = 0; i < 24; i++) stepAnimation(mounted, 1 / 12);
      app.render();
      // Without waiting: the browser may clear the canvas after this task.
      return new Promise((done) => canvas.toBlob(done, "image/webp", 0.9));
    });
  }
}

/** One picture of a garden that nobody sees, `width` by `height` at two pixels each. */
export async function photographGarden(state: GardenState, width: number, height: number): Promise<Blob | null> {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;inset-block-start:0;inset-inline-start:-${width * 2}px;inline-size:${width}px;block-size:${height}px;overflow:hidden;pointer-events:none`;
  document.body.appendChild(host);
  let garden: GardenController | undefined;
  try {
    return await new Promise<Blob | null>((done, fail) => {
      garden = mountGardenScene(host, state, { resolution: 2, onUnavailable: () => fail(new Error("No garden")), onReady: (take) => take().then(done, fail) });
    });
  } finally {
    garden?.destroy();
    host.remove();
  }
}

function sizeOf(host: HTMLElement, resolution?: number) {
  // Not its box on the screen, which is smaller while a dialog opens and while a card leans.
  return {
    w: host.clientWidth || W,
    h: host.clientHeight || H,
    resolution: resolution ?? Math.min(Math.max(window.devicePixelRatio || 1, 1), 3),
  };
}

function fitScene(garden: Garden) {
  const { w, h, resolution } = sizeOf(garden.host, garden.callbacks.resolution);
  garden.viewW = w;
  garden.viewH = h;
  garden.app.renderer.resize(w, h, resolution);
  placeCamera(garden);
}

const treeKey = ({ state }: Garden) => `${state.seed}|${state.species}|${state.variantIndex ?? "auto"}`;

/** A new tree, meadow and clouds, but only when the seed or the species is another one. */
function ensurePCGForSeed(garden: Garden) {
  const { Container, Graphics, Sprite } = garden.pixi;
  const { knockedAdornments, cloudsLayer, atlas, grassLayer } = garden;

  const nextKey = treeKey(garden);
  if (garden.cachedTreeKey !== nextKey) {
    // Another tree shows its own age at once. It does not shrink out of the tree before it.
    if (garden.cachedTreeKey) { garden.visualM = garden.targetM; garden.growing = 0; garden.wilt = garden.state.wilt; garden.husk = garden.state.husk ?? 0; }
    garden.cachedTreeKey = nextKey;
    garden.cachedTree = generateProceduralTree(garden.state.seed, { species: garden.state.species, variantIndex: garden.state.variantIndex });
    garden.cachedMeadow = generateMeadowLayout(garden.state.seed);
    garden.shakeStress = 0;
    garden.dynamicFalls = [];
    knockedAdornments.clear();
    placeCamera(garden);

    for (const { view } of garden.clouds) view.destroy({ children: true });
    garden.clouds = !atlas ? [] : garden.cachedMeadow.clouds.map(({ kind, ...place }) => {
      const view = new Container(), { body, lit } = atlas.clouds[kind % atlas.clouds.length];
      const sprites = [new Sprite(body), new Sprite(lit)] as const;
      for (const sprite of sprites) { sprite.anchor.set(0.5, 0.6); sprite.scale.set(0.5); }
      view.addChild(...sprites);
      cloudsLayer.addChild(view);
      return { view, body: sprites[0], lit: sprites[1], shade: 0xffffff, light: 0xffffff, ...place };
    });

    for (const g of garden.grassGraphics) g.destroy();
    garden.grassGraphics = garden.cachedMeadow.grass.map(() => {
      const g = new Graphics();
      grassLayer.addChild(g);
      return g;
    });
  }
}

/** Keeps a picture of the place or the tree that is left, so that the next one appears softly. */
function leavePicture(garden: Garden) {
  const { veil, app, viewW, viewH, pixi: { Rectangle, Texture } } = garden, before = veil.texture;
  veil.alpha = 0;
  veil.texture = app.renderer.generateTexture({ target: garden.scene.parent!, frame: new Rectangle(0, 0, viewW, viewH), resolution: 1, antialias: false });
  if (before !== Texture.EMPTY) before.destroy(true);
  veil.alpha = 1;
}

function drawSkyAndBackdrop(garden: Garden, celestial: CelestialState) {
  const light = drawSky(garden, celestial);
  drawGround(garden, celestial, light, drawHills(garden, celestial, light));
}

/** Land and sky are drawn again in steps too small to see. The first and the last are the plain pictures. */
const wiltStep = (wilt: number) => (wilt <= 0 ? 0 : wilt >= 1 ? 32 : 1 + Math.floor(wilt * 30.99));

/** Draws the parts that stand still, and only when something about them has changed. */
function syncStaticAndState(garden: Garden) {
  const biome = garden.state.biome ?? "hills", land = garden.state.land ?? 0, placeKey = `${biome}|${land}`;
  const newPlace = garden.lastPlaceKey !== "" && garden.lastPlaceKey !== placeKey;
  // A seed that makes room for another seed needs no farewell.
  const newTree = garden.cachedTreeKey !== "" && garden.cachedTreeKey !== treeKey(garden) && Math.max(garden.visualM, garden.targetM) > 0.04;
  // Some weathers belong to the night. Whoever picks one by day sees the night come softly.
  const jump = Math.abs(garden.sampledHour - garden.lastHour), newHour = garden.lastHour >= 0 && Math.min(jump, 24 - jump) > 2;
  garden.lastHour = garden.sampledHour;
  if ((newPlace || newTree || newHour) && !garden.reducedMotion.matches) leavePicture(garden);
  ensurePCGForSeed(garden);
  const minuteBucket = Math.round(garden.sampledHour * 60);
  const moonBucket = Math.round(computeMoonPhase(new Date(), garden.state.moonPhaseOverride).phase * 100);
  if (garden.lastPlaceKey !== placeKey) {
    garden.lastPlaceKey = placeKey;
    garden.shape = landShape(land);
  }
  const stateKey = `${placeKey}|${minuteBucket}|${moonBucket}|${garden.state.seed}|${garden.state.species}|${Boolean(garden.state.rooted)}|${garden.state.variantIndex ?? "auto"}|${wiltStep(garden.wilt)}|${Math.round(garden.cover * 14)}|${garden.visualM >= COLOR_SHOWS}|${garden.state.running}|${garden.state.hasSession}|${Boolean(garden.state.zenMode)}|${garden.state.weather}|${garden.state.target}|${Boolean(garden.state.lush)}|${garden.state.milestones?.reached ?? 0}/${garden.state.milestones?.open ?? 0}|${flagSpread(garden)}|${starFalls(garden)}`;
  if (stateKey !== garden.lastDrawnStateKey || garden.state.forest !== garden.lastForest) {
    garden.lastForest = garden.state.forest;
    if (garden.lastWeather !== garden.state.weather) {
      const turnedOn = !isWindy(garden.lastWeather) && isWindy(garden.state.weather);
      garden.lastWeather = garden.state.weather;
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
    if (garden.state.card) {
      // The name of the card is at the top, so the sun and the moon stay under it.
      const { scene, skyLayer } = garden;
      celestial.y = Math.max(celestial.y, ((garden.viewH * 0.25 - scene.y) / scene.scale.y - skyLayer.y) / skyLayer.scale.y + skyLayer.pivot.y);
    }
    drawSkyAndBackdrop(garden, celestial);
    placeForest(garden, celestial);
    drawGhostPreview(garden);
    drawParticlesStyle(garden);
    drawReactionStyle(garden);
    garden.lastDrawnStateKey = stateKey;
    garden.lastDrawnM = -1;
  }
  const { wilt, fresh, husk } = garden;
  const wilts = Math.abs(wilt - garden.lastDrawnWilt) > 0.006 || wilt === garden.state.wilt && garden.lastDrawnWilt !== wilt
    || wilt > 0 && (Math.abs(fresh - garden.lastDrawnFresh) > 0.06 || fresh % 1 === 0 && garden.lastDrawnFresh !== fresh)
    || Math.abs(husk - garden.lastDrawnHusk) > 0.006 || husk === (garden.state.husk ?? 0) && garden.lastDrawnHusk !== husk
    || Math.abs(garden.cover - garden.lastDrawnCover) > 0.03;
  if (Math.abs(garden.visualM - garden.lastDrawnM) > 0.0012 || (garden.visualM === garden.targetM && garden.lastDrawnM !== garden.targetM) || garden.lastDrawnM < 0 || wilts) {
    drawHeroTree(garden, garden.visualM);
    const loopTime = typeof garden.state.loopTimeOverride === "number" && Number.isFinite(garden.state.loopTimeOverride)
      ? garden.state.loopTimeOverride
      : garden.loopElapsed;
    drawAnimatedWonders(garden, loopTime, garden.currentWindVal, garden.gust);
    garden.lastDrawnM = garden.visualM;
    garden.lastDrawnWilt = wilt;
    garden.lastDrawnFresh = fresh;
    garden.lastDrawnHusk = husk;
    garden.lastDrawnCover = garden.cover;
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
  if (garden.veil.alpha > 0) garden.veil.alpha = Math.max(0, garden.veil.alpha - dt);

  dropFromShake(garden);
  regrow(garden, loopDt);

  // The tree grows in one long breath: it never jumps, however many minutes a session has brought.
  const left = garden.targetM - garden.visualM;
  const pace = clamp(left * 1.6, -0.5, garden.reducedMotion.matches ? 1 : 0.14);
  garden.growing += (pace - garden.growing) * Math.min(1, dt * 3);
  if (Math.abs(left) < 0.0005 && Math.abs(garden.growing) < 0.002) { garden.visualM = garden.targetM; garden.growing = 0; }
  else garden.visualM = clamp(garden.visualM + garden.growing * dt, 0, 1);
  // It also withers and comes back in its own time: about eight seconds for all of it.
  const change = garden.state.wilt - garden.wilt, most = dt * (garden.reducedMotion.matches ? 1 : 0.13);
  garden.wilt = Math.abs(change) < 0.002 ? garden.state.wilt : garden.wilt + clamp(change * dt * 2.5, -most, most);
  // While all leaves are down nobody sees this change.
  if (change !== 0) garden.reviving = change < 0;
  garden.fresh = garden.wilt >= 1 ? Number(garden.reviving) : clamp(garden.fresh + (garden.reviving ? dt : -dt) / 1.5, 0, 1);
  // A dead tree dries up after that, in about nine seconds.
  const drier = (garden.state.husk ?? 0) - garden.husk, step = dt * (garden.reducedMotion.matches ? 1 : 0.13);
  if (drier < 0 || garden.wilt > 0.5) garden.husk = Math.abs(drier) < 0.002 ? garden.state.husk ?? 0 : garden.husk + clamp(drier * dt * 2, -step, step);
  shedLeaves(garden, dt);
  // The camera follows a little later.
  const behind = garden.visualM - garden.cameraM;
  if (behind !== 0) {
    garden.cameraM = Math.abs(behind) < 0.0005 ? garden.visualM : garden.cameraM + behind * Math.min(1, dt * 1.7);
    placeCamera(garden);
  }
  garden.ghost.alpha += (targetGhostAlpha(garden.state) - garden.ghost.alpha) * Math.min(1, dt * 2.2);
  syncStaticAndState(garden);
  growForest(garden, dt);

  moveWeather(garden, dt);
  moveShowers(garden, dt);
  moveSky(garden, dt);
  const breezeWave = swayTree(garden, dt, speedMul);
  lightTree(garden);
  swayForestAndGrass(garden, breezeWave);
  drawBreeze(garden);
  drawWaterGlints(garden);
  drawFarAir(garden);
  moveRunningWater(garden);
  moveParticles(garden, dt);
  drawRaritySparkles(garden, dt);
  moveReactions(garden, dt);
  moveVisitors(garden, dt);
}
