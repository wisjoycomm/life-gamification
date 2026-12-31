import type { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import type { StatKey } from "../../core-engine";
import type { Lang } from "../../core-engine/text";
import { clamp, PALETTE } from "./garden-palette";
import { computeCelestial, generateMeadowLayout, generateProceduralTree, TREE_SPECIES, type GardenBiome, type TreeSpecies } from "./garden-pcg";
import { landShape } from "./garden-place";
import { createAtmosphericSkyMesh, createTreeLightingFilter, type AtmosphericSkyHandle, type TreeLightingHandle } from "./garden-shaders";
import { createGardenTextureAtlas, type GardenTextureAtlas } from "./garden-textures";
import { createGrassFieldMesh, type GrassFieldMeshHandle } from "./grass-shader";
import { createLeafStamps } from "./leaf-stamps";
import { createTreeArt } from "./tree-art";
import { createTreeStill } from "./tree-still";
import type { Cloud } from "./garden-sky";
import { buildRainTexture, type Bolt } from "./garden-weather";
import { airOf, type Weather } from "./weather";
import type { FallingBody } from "./wonder-loops";

/** A grown tree in the forest behind the one of the session. */
export type ForestTree = { seed: number; species: TreeSpecies; variantIndex?: number };

export type GardenState = {
  lang: Lang;
  progress: number;
  /** The grown trees, the oldest first. */
  forest: readonly ForestTree[];
  seed: number;
  species: TreeSpecies;
  preferredSpecies?: TreeSpecies | "auto";
  /** The tree already lives from sessions of its own, so another seed is for the tree after it. */
  rooted?: boolean;
  variantIndex?: number;
  biome: GardenBiome;
  /** Which land of this kind, see garden-place.ts. Without a number it is the plain one. */
  land?: number;
  withered: boolean;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  /** Something else is on the garden, so its own buttons are away. */
  covered?: boolean;
  /** The garden is the whole screen, with its buttons on it and room below for the controls. */
  fill?: boolean;
  /** Shows the tree as large as it fits, as in the collection. Only in Zen mode. */
  closeUp?: boolean;
  weather?: Weather;
  /** See GardenMood. */
  /** The goals of SOUL, far away on the mountains. */
  milestones?: { reached: number; open: number };
  lanterns?: boolean;
  lush?: boolean;
  fog?: boolean;
  target: StatKey;
  hourOverride?: number | null;
  moonPhaseOverride?: number | null;
  loopSpeed?: number;
  loopTimeOverride?: number | null;
};

export type GardenSceneCallbacks = {
  onUnavailable?: () => void;
  onSelectSpecies?: (choice: TreeSpecies | "auto") => void;
  /** The button with the picture of the landscape. */
  onOpenPlaces?: () => void;
  onPopupChange?: (open: boolean) => void;
  /** `far` from 0, right here, to 1, behind the hills. The thunder follows. */
  onLightning?: (far: number) => void;
};

/** The scene is drawn on this grid and then scaled; the tree of the session stands at HERO. */
export const W = 350;
export const H = 236;
export const HERO_X = 175;
export const HERO_Y = 183;

/** A tree of the forest. Its picture is made once, by `draw`, and then kept under `key`. */
type Companion = { sprite: Sprite; key: string; draw: () => Texture; swayOffset: number; swayAmp: number };

type Mote = { g: Graphics; x: number; y: number; vy: number; phase: number; amp: number; scale: number };

/** So many leaves drift by themselves. The others come off when a dry tree is shaken. */
export const LOOSE_LEAVES = 8;
type LeafParticle = { g: Graphics; x: number; y: number; vx: number; vy: number; spin: number; active: boolean; life: number };

type Bird = { g: Graphics; x: number; y: number; speed: number; phase: number; scale: number };

export type HitRect = { x: number; y: number; w: number; h: number };

type Pixi = Pick<
  typeof import("pixi.js"),
  "Container" | "Filter" | "Geometry" | "Graphics" | "Mesh" | "Rectangle" | "Shader" | "Sprite" | "Text" | "Texture" | "TilingSprite" | "defaultFilterVert"
>;

export function currentHour(state: GardenState): number {
  if (typeof state.hourOverride === "number" && Number.isFinite(state.hourOverride)) {
    return state.hourOverride;
  }
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

export function targetMaturity(state: GardenState): number {
  // A seed whose first session was given up shows the shoot that died.
  return clamp(state.progress, state.withered ? 0.06 : 0, 1);
}

export function targetGhostAlpha(state: GardenState): number {
  return !state.hasSession && !state.withered && state.progress < 0.04 ? 0.11 : 0;
}

/** What changes while the garden runs. It exists before PixiJS is loaded, so an early update or tap is not lost. */
export function startingValues(state: GardenState) {
  const visualM = targetMaturity(state), sampledHour = currentHour(state);
  return {
    state,
    palette: PALETTE,
    cachedTreeKey: "",
    cachedTree: generateProceduralTree(state.seed, { species: state.species, variantIndex: state.variantIndex }),
    cachedMeadow: generateMeadowLayout(state.seed),
    shape: landShape(state.land ?? 0),

    // Growth, 0 to 1: `visualM` moves to `targetM`.
    visualM,
    targetM: visualM,
    /** How fast it moves now, in growth for each second. */
    growing: 0,
    /** The growth for which the camera stands where it is. */
    cameraM: visualM,
    lastDrawnM: -1,
    lastDrawnStateKey: "",
    lastPlaceKey: "",
    lastForest: null as readonly ForestTree[] | null,
    lastHasSession: state.hasSession,
    lastZenMode: Boolean(state.zenMode),
    lastWeather: state.weather,

    // Time and wind.
    elapsed: 0,
    loopElapsed: 0,
    clockCheckAccum: 0,
    sampledHour,
    gust: 0.35,
    seedBurst: 0,
    /** The glow after a session, from 1 down to 0. */
    bloom: 0,
    shakeStress: 0,
    owlGoneAt: null as number | null,
    owlGoneCycle: 0,
    pendingRustle: null as { normX: number; normY: number; screenSpace: boolean } | null,

    // Weather. `air` moves to what the weather brings.
    air: airOf(state.weather),
    rainLean: 0.07,
    /** How bright the sky is lit up now, 0 to 1. */
    flash: 0,
    /** Seconds until the next lightning. */
    nextBolt: 3,
    bolt: null as Bolt | null,
    /** The way of the brook, from its spring at 0 to the front at 1, where the hills have one. */
    brook: null as ((t: number) => { x: number; y: number; wide: number }) | null,
    waterfalls: [] as { x: number; y: number }[],

    // The last drawing of the sky and the tree, for what moves on top of them.
    currentCelestial: computeCelestial(sampledHour),
    currentHaloColor: 0xf6deab,
    currentHaloStrength: 0.36,
    currentHorizonColor: 0xe4d6bc,
    currentHorizonStrength: 0.16,
    currentCirrusColor: 0xffffff,
    currentCirrus: 0.4,
    currentSkyStops: [0x0f172a, 0x1e293b, 0x334155, 0x475569] as readonly [number, number, number, number],
    currentBarkShadow: 0x452b20,
    currentBarkHi: 0x7c533e,
    currentNightFactor: 0,
    currentNightShade: 0,
    currentMistShift: 0,
    currentWindVal: 0,

    clouds: [] as Cloud[],
    grassGraphics: [] as Graphics[],
    companions: [] as Companion[],
    forestPictures: new Map<string, Texture>(),
    ghostSpecies: null as TreeSpecies | null,
    dynamicFalls: [] as FallingBody[],
    /** Fruit and flowers that were shaken off: index and seconds until they are back. */
    knockedAdornments: new Map<number, number>(),
    /** Whether the flowers and fruit must be drawn again. On a grown tree they are in every frame. */
    refreshAdornments: false,

    // The size on the page, and the buttons and the popup on it.
    viewW: W,
    viewH: H,
    activePopup: "none" as "none" | "seed",
    hoveredTarget: null as TreeSpecies | "auto" | "trigger-seed" | "trigger-biome" | "close" | null,
    triggerSeedRect: null as HitRect | null,
    triggerBiomeRect: null as HitRect | null,
    popupRect: null as HitRect | null,
    closeRect: null as HitRect | null,
    slotRects: [] as ({ id: TreeSpecies | "auto" } & HitRect)[],
  };
}

/** Every layer of the picture, in the order in which they lie on each other. The names that end in G are drawings. */
export function buildLayers(
  { Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Text, Texture, TilingSprite, defaultFilterVert }: Pixi,
  stage: Container,
  state: GardenState,
  resolution: number,
) {
  const scene = new Container();
  stage.addChild(scene);

  const atlas: GardenTextureAtlas | null = createGardenTextureAtlas({ Texture });
  const skyMesh: AtmosphericSkyHandle | null = createAtmosphericSkyMesh({ Geometry, Mesh, Shader });
  const treeLighting: TreeLightingHandle | null = createTreeLightingFilter({ Filter, defaultFilterVert }, resolution);

  // The words in the picture use the same letters as the buttons around it.
  const fontFamily = typeof document === "undefined" ? "sans-serif" : getComputedStyle(document.body).fontFamily;

  const skyLayer = new Container();
  const skyBg = new Graphics();
  const moonG = new Graphics();
  const meteorG = new Graphics();
  const starsG = new Graphics();
  const cloudsLayer = new Container();
  const birdsLayer = new Container();
  const boltG = new Graphics();
  skyBg.visible = !skyMesh;
  if (skyMesh) skyLayer.addChild(skyMesh.mesh);
  skyLayer.addChild(skyBg, starsG, meteorG, moonG, cloudsLayer, boltG, birdsLayer);

  // Rays of the sun: some behind the tree and one in front of it.
  const beams = Array.from({ length: atlas ? 5 : 0 }, () => {
    const beam = new Sprite(atlas!.beam);
    beam.anchor.set(0.5, 0.02);
    beam.blendMode = "add";
    return beam;
  });
  const beamsLayer = new Container(), nearBeamsLayer = new Container();
  beams.forEach((beam, i) => (i === 2 ? nearBeamsLayer : beamsLayer).addChild(beam));
  const cloudShadows = Array.from({ length: atlas ? 3 : 0 }, (_, i) => {
    const shadow = new Sprite(atlas!.glow);
    shadow.anchor.set(0.5);
    shadow.width = 330 + i * 60;
    shadow.height = 46 + i * 34;
    shadow.tint = 0x14351f;
    return shadow;
  });
  const cloudShadowsLayer = new Container();
  if (cloudShadows.length > 0) cloudShadowsLayer.addChild(...cloudShadows);

  const hillsLayer = new Container();
  const farHillsG = new Graphics();
  const fallsG = new Graphics();
  const horizonMistG = new Graphics();
  const farForestLayer = new Container();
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
    hillsLayer.addChild(farHillsG, fallsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grainSprite, grassLayer);
  } else {
    hillsLayer.addChild(farHillsG, fallsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grassLayer);
  }

  const heroTree = new Container();
  heroTree.position.set(HERO_X, HERO_Y);
  const stamps = createLeafStamps({ Texture });
  const art = createTreeArt({ Container, Graphics, Sprite }, stamps);
  // Stands outside the scene. The forest takes its pictures of it.
  const still = createTreeStill({ Container, Graphics, Rectangle, Sprite }, stamps);
  const ghost = new Sprite();
  ghost.alpha = targetGhostAlpha(state);
  const heroShadow = new Graphics();
  const soilG = new Graphics();

  const treeBody = new Container();
  const wondersGroundG = new Graphics();
  const wondersTrunkG = new Graphics();
  const blossomsG = new Graphics();
  const wondersCrownG = new Graphics();
  const rootForegroundG = new Graphics();
  const sparklesG = new Graphics();
  const wonderActorsG = new Graphics();
  const bloomG = new Graphics();
  const owlPostG = new Graphics();
  const owlG = new Graphics();
  owlG.visible = false;

  treeBody.addChild(art.back, art.wood, wondersGroundG, wondersTrunkG, art.sprouts, art.crown, blossomsG, wondersCrownG);
  if (treeLighting) treeBody.filters = [treeLighting.filter];
  heroTree.addChild(heroShadow, ghost, soilG, treeBody, rootForegroundG, sparklesG, wonderActorsG, owlPostG, owlG, bloomG);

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
  const fogG = new Graphics();
  fogG.alpha = state.fog ? 1 : 0;
  const hazeSprites = Array.from({ length: atlas ? 8 : 0 }, (_, i) => {
    const bank = new Sprite(atlas!.glow);
    bank.anchor.set(0.5);
    bank.width = 520 + (i % 3) * 90;
    bank.height = 62 + i * 11;
    return bank;
  });
  const hazeLayer = new Container();
  if (hazeSprites.length > 0) hazeLayer.addChild(...hazeSprites);
  const splashG = new Graphics();
  const lanternLayer = new Container();
  lanternLayer.alpha = state.lanterns ? 1 : 0;
  const lanterns = Array.from({ length: 7 }, () => new Graphics());
  lanternLayer.addChild(...lanterns);
  particlesLayer.addChild(lanternLayer);

  scene.addChild(skyLayer, hillsLayer, beamsLayer, heroTree, foregroundGrassLayer, cloudShadowsLayer, nearBeamsLayer, hazeLayer, fogG, splashG, particlesLayer);

  // The gray of the clouds, the rain and the light of a flash lie over the whole view, however near the camera is.
  const weatherLayer = new Container(), gloomSprite = new Sprite(Texture.WHITE), flashSprite = new Sprite(Texture.WHITE);
  gloomSprite.blendMode = "multiply";
  flashSprite.blendMode = "add";
  flashSprite.tint = 0xcfd8ff;
  const rainTexture = buildRainTexture(Texture);
  const rainSheets = Array.from({ length: rainTexture ? 3 : 0 }, (_, i) => {
    const sheet = new TilingSprite({ texture: rainTexture!, width: 1, height: 1 });
    sheet.anchor.set(0.5);
    sheet.tileScale.set(0.42 + i * 0.2);
    sheet.tilePosition.set(i * 131, i * 57);
    return sheet;
  });
  weatherLayer.addChild(gloomSprite, ...rainSheets, flashSprite);
  stage.addChild(weatherLayer);

  // The picture of the place before, which fades out over the new one.
  const veil = new Sprite(Texture.EMPTY);
  veil.alpha = 0;
  stage.addChild(veil);

  const seedTrayLayer = new Container();
  const trayBgG = new Graphics();
  const popupHeaderText = new Text({
    style: {
      fontFamily,
      fontSize: 12,
      fontWeight: "700",
      fill: 0x1c1917,
    },
  });
  const closeText = new Text({
    text: "\u00d7",
    style: {
      fontFamily,
      fontSize: 14,
      fontWeight: "700",
      fill: 0x57534e,
    },
  });
  const seedNoteText = new Text({
    style: {
      fontFamily,
      fontSize: 10,
      lineHeight: 13,
      fill: 0x57534e,
      align: "center",
      wordWrap: true,
    },
  });
  const seedSlotTexts = ["auto", ...TREE_SPECIES].map(() => ({
    title: new Text({
      style: {
        fontFamily,
        fontSize: 10.5,
        fontWeight: "700",
        fill: 0x1c1917,
      },
    }),
    sub: new Text({
      style: {
        fontFamily,
        fontSize: 8.5,
        fontWeight: "600",
        fill: 0x57534e,
      },
    }),
  }));
  seedTrayLayer.addChild(trayBgG, popupHeaderText, closeText, seedNoteText);
  for (const st of seedSlotTexts) seedTrayLayer.addChild(st.title, st.sub);
  stage.addChild(seedTrayLayer);

  const birds: Bird[] = [
    { g: new Graphics(), x: 64, y: 54, speed: 12, phase: 0.4, scale: 0.85 },
    { g: new Graphics(), x: 245, y: 74, speed: 9.5, phase: 2.1, scale: 0.68 },
    { g: new Graphics(), x: 232, y: 81, speed: 9.5, phase: 2.6, scale: 0.56 },
    { g: new Graphics(), x: 226, y: 69, speed: 9.5, phase: 3.3, scale: 0.6 },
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

  const leaves: LeafParticle[] = Array.from({ length: LOOSE_LEAVES + 6 }, (_, i) => {
    const g = new Graphics();
    particlesLayer.addChild(g);
    return {
      g,
      x: 40 + i * 32,
      y: 50 + (i % 4) * 22,
      vx: 11 + (i % 3) * 5,
      vy: 12 + (i % 4) * 3.5,
      spin: i * 0.7,
      active: false,
      life: 0,
    };
  });

  return {
    pixi: { Container, Graphics, Rectangle, Sprite, Texture },
    scene, veil, stamps, art, still, atlas, skyMesh, treeLighting, skyLayer, skyBg, moonG, meteorG, starsG, beams, cloudShadows, cloudsLayer, birdsLayer, hillsLayer,
    farHillsG, horizonMistG, farForestLayer, midHillsG, waterFxG, companionsLayer, meadowG, grainSprite, grassLayer,
    backGrassG, heroTree, ghost, heroShadow, soilG, treeBody, wondersGroundG, wondersTrunkG, blossomsG, wondersCrownG,
    rootForegroundG, sparklesG, wonderActorsG, bloomG, owlPostG, owlG, fogG, lanternLayer, lanterns,
    foregroundGrassLayer, foregroundGrassG, backGrassField, frontGrassField, particlesLayer, windRibbonsG, butterflyG,
    boltG, fallsG, hazeSprites, splashG, gloomSprite, flashSprite, rainTexture, rainSheets,
    seedTrayLayer, trayBgG, popupHeaderText, closeText, seedNoteText, seedSlotTexts, birds, motes, leaves,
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
