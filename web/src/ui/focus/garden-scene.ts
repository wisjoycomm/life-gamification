import type { Application, Container, Graphics, Sprite } from "pixi.js";
import type { Lang } from "../../core-engine/text";
import { clamp, readThemePalette } from "./garden-palette";
import { computeCelestial, GARDEN_BIOMES, generateMeadowLayout, generateProceduralTree, TREE_SPECIES, type GardenBiome, type TreeSpecies } from "./garden-pcg";
import { createAtmosphericSkyMesh, createTreeLightingFilter, type AtmosphericSkyHandle, type TreeLightingHandle } from "./garden-shaders";
import { createGardenTextureAtlas, type GardenTextureAtlas } from "./garden-textures";
import { createGrassFieldMesh, type GrassFieldMeshHandle } from "./grass-shader";
import type { FallingBody } from "./wonder-loops";

export type GardenState = {
  lang: Lang;
  progress: number;
  grown: number;
  grownSeeds: readonly number[];
  grownSpecies?: readonly TreeSpecies[];
  seed: number;
  species: TreeSpecies | "auto";
  preferredSpecies?: TreeSpecies | "auto";
  variantIndex?: number;
  biome: GardenBiome;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  windActive?: boolean;
  target: "INT" | "PROF";
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
  loopSpeed?: number;
  loopTimeOverride?: number | null;
};

export type GardenSceneCallbacks = {
  onUnavailable?: () => void;
  onSelectSpecies?: (choice: TreeSpecies | "auto") => void;
  onRollSeed?: () => void;
  onSelectBiome?: (biome: GardenBiome) => void;
  onPopupChange?: (open: boolean) => void;
};

/** The scene is drawn on this grid and then scaled; the tree of the session stands at HERO. */
export const W = 350;
export const H = 236;
export const HERO_X = 175;
export const HERO_Y = 183;

type CloudState = { g: Graphics; sprite: Sprite | null; x: number; y: number; speed: number; scale: number; lobes: number; idx: number };

type CanopySpriteEntry = {
  sprite: Sprite;
  baseColor: number;
  baseAlpha: number;
  baseScaleX: number;
  baseScaleY: number;
  baseX: number;
  baseY: number;
  baseRot: number;
  appearM: number;
  isBlossom: boolean;
  shedRecovery: number;
  regrowDelay: number;
};

type Companion = { root: Container; swayOffset: number; swayAmp: number };

type Mote = { g: Graphics; x: number; y: number; vy: number; phase: number; amp: number; scale: number };

type LeafParticle = { g: Graphics; x: number; y: number; vx: number; vy: number; spin: number; active: boolean; life: number };

type Bird = { g: Graphics; x: number; y: number; speed: number; phase: number; scale: number };

export type HitRect = { x: number; y: number; w: number; h: number };

type Pixi = Pick<
  typeof import("pixi.js"),
  "Container" | "Filter" | "Geometry" | "Graphics" | "Matrix" | "Mesh" | "Shader" | "Sprite" | "Text" | "Texture" | "defaultFilterVert"
>;

export function currentHour(state: GardenState): number {
  if (typeof state.hourOverride === "number" && Number.isFinite(state.hourOverride)) {
    return state.hourOverride;
  }
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

export function targetMaturity(state: GardenState): number {
  if (state.withered) return 0.55;
  return clamp(state.progress, 0, 1);
}

export function targetGhostAlpha(state: GardenState): number {
  return !state.hasSession && !state.withered && state.progress < 0.04 ? 0.18 : 0;
}

/** What changes while the garden runs. It exists before PixiJS is loaded, so an early update or tap is not lost. */
export function startingValues(state: GardenState) {
  const visualM = targetMaturity(state), sampledHour = currentHour(state);
  return {
    state,
    palette: readThemePalette(),
    cachedTreeKey: "",
    cachedTree: generateProceduralTree(state.seed, { species: state.species === "auto" ? undefined : state.species, variantIndex: state.variantIndex }),
    cachedMeadow: generateMeadowLayout(state.seed),

    // Growth, 0 to 1: `visualM` moves to `targetM`.
    visualM,
    targetM: visualM,
    lastDrawnM: -1,
    lastDrawnStateKey: "",
    lastHasSession: state.hasSession,
    lastZenMode: Boolean(state.zenMode),
    lastWindActive: Boolean(state.windActive),

    // Time and wind.
    elapsed: 0,
    loopElapsed: 0,
    clockCheckAccum: 0,
    sampledHour,
    gust: 0.35,
    seedBurst: 0,
    shakeStress: 0,
    pendingRustle: null as { normX: number; normY: number; screenSpace: boolean } | null,

    // The last drawing of the sky and the tree, for what moves on top of them.
    currentCelestial: computeCelestial(sampledHour),
    currentHaloColor: 0xf6deab,
    currentHaloStrength: 0.36,
    currentHorizonColor: 0xe4d6bc,
    currentHorizonStrength: 0.16,
    currentSkyStops: [0x0f172a, 0x1e293b, 0x334155, 0x475569] as readonly [number, number, number, number],
    currentCrownPivotX: 0,
    currentCrownPivotY: -12,
    currentBarkShadow: 0x452b20,
    currentBarkHi: 0x7c533e,
    currentTreeScale: 1,
    currentNightFactor: 0,
    currentNightShade: 0,
    currentMistShift: 0,
    currentWindVal: 0,

    clouds: [] as CloudState[],
    canopyLeafSprites: [] as CanopySpriteEntry[],
    grassGraphics: [] as Graphics[],
    companions: [] as Companion[],
    dynamicFalls: [] as FallingBody[],
    /** Fruit and flowers that were shaken off: index and seconds until they are back. */
    knockedAdornments: new Map<number, number>(),
    refreshPreMatureAdornments: false,

    // The size on the page, and the buttons and the popup on it.
    viewW: W,
    viewH: H,
    activePopup: "none" as "none" | "seed" | "biome",
    hoveredTarget: null as TreeSpecies | "auto" | GardenBiome | "trigger-seed" | "trigger-biome" | "reroll" | "close" | null,
    triggerSeedRect: null as HitRect | null,
    triggerBiomeRect: null as HitRect | null,
    popupRect: null as HitRect | null,
    closeRect: null as HitRect | null,
    rerollRect: null as HitRect | null,
    slotRects: [] as ({ id: TreeSpecies | "auto" } & HitRect)[],
    biomeRects: [] as ({ id: GardenBiome } & HitRect)[],
  };
}

/** Every layer of the picture, in the order in which they lie on each other. The names that end in G are drawings. */
export function buildLayers(
  { Container, Filter, Geometry, Graphics, Matrix, Mesh, Shader, Sprite, Text, Texture, defaultFilterVert }: Pixi,
  stage: Container,
  state: GardenState,
  resolution: number,
) {
  const scene = new Container();
  stage.addChild(scene);

  const atlas: GardenTextureAtlas | null = createGardenTextureAtlas({ Texture });
  const skyMesh: AtmosphericSkyHandle | null = createAtmosphericSkyMesh({ Geometry, Mesh, Shader });
  const treeLighting: TreeLightingHandle | null = createTreeLightingFilter({ Filter, defaultFilterVert }, resolution);

  const skyLayer = new Container();
  const skyBg = new Graphics();
  const sunHaloG = new Graphics();
  const sunBeams = new Graphics();
  const starsG = new Graphics();
  const cloudsLayer = new Container();
  const birdsLayer = new Container();
  if (skyMesh) {
    skyBg.visible = false;
    skyLayer.addChild(skyMesh.mesh, skyBg, starsG, sunBeams, sunHaloG, cloudsLayer, birdsLayer);
  } else {
    skyLayer.addChild(skyBg, starsG, sunBeams, sunHaloG, cloudsLayer, birdsLayer);
  }

  const hillsLayer = new Container();
  const farHillsG = new Graphics();
  const horizonMistG = new Graphics();
  const farForestLayer = new Container();
  const farForestG = new Graphics();
  farForestLayer.addChild(farForestG);
  const midHillsG = new Graphics();
  const waterFxG = new Graphics();
  const companionsLayer = new Container();
  const meadowG = new Graphics();
  const grainSprite = atlas ? new Sprite(atlas.grain) : null;
  if (grainSprite) {
    grainSprite.position.set(-140, 168);
    grainSprite.width = W + 280;
    grainSprite.height = 510;
    grainSprite.alpha = 0.11;
  }
  const grassLayer = new Container();
  const backGrassG = new Graphics();
  grassLayer.addChild(backGrassG);
  if (grainSprite) {
    hillsLayer.addChild(farHillsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grainSprite, grassLayer);
  } else {
    hillsLayer.addChild(farHillsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grassLayer);
  }

  const heroTree = new Container();
  heroTree.position.set(HERO_X, HERO_Y);
  const ghostLayer = new Container();
  const ghostG = new Graphics();
  ghostLayer.addChild(ghostG);
  ghostLayer.alpha = targetGhostAlpha(state);
  const heroShadow = new Graphics();

  const treeBody = new Container();
  const trunkBaseG = new Graphics();
  const wondersGroundG = new Graphics();
  const wondersTrunkG = new Graphics();
  const crownRig = new Container();
  const canopyBack = new Container();
  const canopyBackG = new Graphics();
  canopyBack.addChild(canopyBackG);
  const canopyMid = new Container();
  const canopyMidG = new Graphics();
  canopyMid.addChild(canopyMidG);
  const boughsG = new Graphics();
  const twigsLayer = new Container();
  const twigsG = new Graphics();
  const tendrilsLayer = new Container();
  const tendrilsG = new Graphics();
  tendrilsLayer.addChild(tendrilsG);
  twigsLayer.addChild(twigsG);
  const canopyFront = new Container();
  const canopyFrontG = new Graphics();
  canopyFront.addChild(canopyFrontG);
  const canopySun = new Container();
  const canopySunG = new Graphics();
  canopySun.addChild(canopySunG);
  const blossoms = new Container();
  const blossomsG = new Graphics();
  blossoms.addChild(blossomsG);
  const wondersCrownG = new Graphics();
  const rootForegroundG = new Graphics();
  const sparklesG = new Graphics();
  const wonderActorsG = new Graphics();

  crownRig.addChild(canopyMid, tendrilsLayer, canopyFront, canopySun, blossoms, wondersCrownG);
  treeBody.addChild(canopyBack, trunkBaseG, boughsG, twigsLayer, wondersGroundG, wondersTrunkG, crownRig);
  if (treeLighting) treeBody.filters = [treeLighting.filter];
  heroTree.addChild(heroShadow, ghostLayer, treeBody, rootForegroundG, sparklesG, wonderActorsG);

  const foregroundGrassLayer = new Container();
  const foregroundGrassG = new Graphics();

  const backGrassField: GrassFieldMeshHandle | null = createGrassFieldMesh({ Geometry, Mesh, Shader });
  const frontGrassField: GrassFieldMeshHandle | null = createGrassFieldMesh({ Geometry, Mesh, Shader });
  if (backGrassField) grassLayer.addChild(backGrassField.mesh);
  if (frontGrassField) foregroundGrassLayer.addChild(frontGrassField.mesh);
  foregroundGrassLayer.addChild(foregroundGrassG);

  const particlesLayer = new Container();
  const windRibbonsG = new Graphics();
  const butterflyG = new Graphics();
  particlesLayer.addChild(windRibbonsG, butterflyG);

  scene.addChild(skyLayer, hillsLayer, heroTree, foregroundGrassLayer, particlesLayer);

  const seedTrayLayer = new Container();
  const trayBgG = new Graphics();
  const popupHeaderText = new Text({
    style: {
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: 12,
      fontWeight: "700",
      fill: 0x1c1917,
    },
  });
  const closeText = new Text({
    text: "\u00d7",
    style: {
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: 14,
      fontWeight: "700",
      fill: 0x57534e,
    },
  });
  const rerollText = new Text({
    style: {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 10,
      fontWeight: "700",
      fill: 0x1c1917,
    },
  });
  const seedSlotTexts = ["auto", ...TREE_SPECIES].map(() => ({
    title: new Text({
      style: {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: 10.5,
        fontWeight: "700",
        fill: 0x1c1917,
      },
    }),
    sub: new Text({
      style: {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 8.5,
        fontWeight: "600",
        fill: 0x57534e,
      },
    }),
  }));
  const biomeSlotTexts = GARDEN_BIOMES.map(() => new Text({
    style: {
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: 10.5,
      fontWeight: "700",
      fill: 0x1c1917,
    },
  }));
  seedTrayLayer.addChild(trayBgG, popupHeaderText, closeText, rerollText);
  for (const st of seedSlotTexts) seedTrayLayer.addChild(st.title, st.sub);
  for (const bt of biomeSlotTexts) seedTrayLayer.addChild(bt);
  stage.addChild(seedTrayLayer);

  const birds: Bird[] = [
    { g: new Graphics(), x: 64, y: 54, speed: 12, phase: 0.4, scale: 0.85 },
    { g: new Graphics(), x: 245, y: 74, speed: 9.5, phase: 2.1, scale: 0.68 },
  ];
  for (const b of birds) birdsLayer.addChild(b.g);

  const motes: Mote[] = Array.from({ length: 12 }, (_, i) => {
    const g = new Graphics();
    particlesLayer.addChild(g);
    return {
      g,
      x: 28 + ((i * 29) % 296),
      y: 35 + ((i * 41) % 145),
      vy: 5.5 + (i % 4) * 1.8,
      phase: i * 0.9,
      amp: 4 + (i % 3) * 2.5,
      scale: 0.75 + (i % 3) * 0.25,
    };
  });

  const leaves: LeafParticle[] = Array.from({ length: 14 }, (_, i) => {
    const g = new Graphics();
    particlesLayer.addChild(g);
    const ambient = i < 8;
    return {
      g,
      x: 40 + i * 32,
      y: 50 + (i % 4) * 22,
      vx: 11 + (i % 3) * 5,
      vy: 12 + (i % 4) * 3.5,
      spin: i * 0.7,
      active: ambient,
      life: ambient ? 1 : 0,
    };
  });

  return {
    pixi: { Container, Graphics, Matrix, Sprite },
    scene, atlas, skyMesh, treeLighting, skyLayer, skyBg, sunHaloG, sunBeams, starsG, cloudsLayer, birdsLayer, hillsLayer,
    farHillsG, horizonMistG, farForestLayer, farForestG, midHillsG, waterFxG, companionsLayer, meadowG, grainSprite, grassLayer,
    backGrassG, heroTree, ghostLayer, ghostG, heroShadow, treeBody, trunkBaseG, wondersGroundG, wondersTrunkG, crownRig,
    canopyBack, canopyBackG, canopyMid, canopyMidG, boughsG, twigsLayer, twigsG, tendrilsLayer, tendrilsG, canopyFront,
    canopyFrontG, canopySun, canopySunG, blossoms, blossomsG, wondersCrownG, rootForegroundG, sparklesG, wonderActorsG,
    foregroundGrassLayer, foregroundGrassG, backGrassField, frontGrassField, particlesLayer, windRibbonsG, butterflyG,
    seedTrayLayer, trayBgG, popupHeaderText, closeText, rerollText, seedSlotTexts, biomeSlotTexts, birds, motes, leaves,
  };
}

/** All that the drawing functions share. */
export type Garden = ReturnType<typeof startingValues> & ReturnType<typeof buildLayers> & {
  app: Application;
  host: HTMLElement;
  callbacks: GardenSceneCallbacks;
  reducedMotion: MediaQueryList;
  /** Draws what has changed, now and not with the next frame. */
  redraw: () => void;
};
