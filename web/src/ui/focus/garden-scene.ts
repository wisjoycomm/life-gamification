import type { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import type { StatKey } from "../../core-engine";
import { clamp, PALETTE } from "./garden-palette";
import type { Flyer, Guest, Plan } from "./visits";
import { computeCelestial, generateMeadowLayout, generateProceduralTree, type GardenBiome, type TreeSpecies } from "./garden-pcg";
import { landShape, type Place } from "./garden-place";
import { createAtmosphericSkyMesh, createTreeLightingFilter, type AtmosphericSkyHandle, type TreeLightingHandle } from "./garden-shaders";
import { createGardenTextureAtlas, type GardenTextureAtlas } from "./garden-textures";
import { createGrassFieldMesh, type GrassFieldMeshHandle } from "./grass-shader";
import { createLeafStamps } from "./leaf-stamps";
import { createTreeArt } from "./tree-art";
import { createTreeStill } from "./tree-still";
import type { Cloud } from "./garden-sky";
import { buildRainTexture, type Bolt } from "./garden-weather";
import { buildShowers } from "./garden-showers";
import { airOf, coverOf, type Weather } from "./weather";
import type { FallingBody } from "./wonder-loops";

/** A grown tree in the forest behind the one of the session. */
export type ForestTree = { seed: number; species: TreeSpecies; variantIndex?: number };

export type GardenState = {
  progress: number;
  /** The grown trees, the oldest first. */
  forest: readonly ForestTree[];
  seed: number;
  species: TreeSpecies;
  /** The tree already lives from sessions of its own, so another seed is for the tree after it. */
  rooted?: boolean;
  variantIndex?: number;
  biome: GardenBiome;
  /** Which land of this kind, see garden-place.ts. Without a number it is the plain one. */
  land?: number;
  /** How withered the tree and its meadow are, from 0 to 1. The picture gets there slowly, see `Garden.wilt`. */
  wilt: number;
  /** How far a tree that dies has dried up, 0 to 1, see TreeLook. */
  husk?: number;
  running: boolean;
  hasSession: boolean;
  zenMode?: boolean;
  /** The film of the first day runs: no bird comes into the picture. */
  film?: boolean;
  /** The garden is the whole screen, with room below for the controls. */
  fill?: boolean;
  /** Shows the tree as large as it fits, as in the collection. Only in Zen mode. */
  closeUp?: boolean;
  /** Stands still for the picture on a card. */
  card?: boolean;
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
  /** `far` from 0, right here, to 1, behind the hills. The thunder follows. */
  onLightning?: (far: number) => void;
  /** The garden is there. `take` lets some seconds pass at once and hands out the picture. */
  onReady?: (take: () => Promise<Blob | null>) => void;
  /** Pixels for one pixel of the page, where the screen shall not decide. */
  resolution?: number;
};

/** The scene is drawn on this grid and then scaled; the tree of the session stands at HERO. */
export const W = 350;
export const H = 236;
export const HERO_X = 175;
export const HERO_Y = 183;

/** A tree of the forest. Its picture is made once, by `draw`, and then kept under `key`. */
type Companion = { sprite: Sprite; key: string; /** The same tree with or without snow. */ before: string; draw: () => Texture; swayOffset: number; swayAmp: number };

type Mote = { g: Graphics; x: number; y: number; vy: number; phase: number; amp: number; scale: number };

/** So many leaves drift by themselves. The others come off when a dry tree is shaken. */
export const LOOSE_LEAVES = 8;
type LeafParticle = { g: Graphics; x: number; y: number; vx: number; vy: number; spin: number; active: boolean; life: number };

type Bird = { g: Graphics; x: number; y: number; speed: number; phase: number; scale: number };


type Pixi = Pick<
  typeof import("pixi.js"),
  "Container" | "Filter" | "Geometry" | "Graphics" | "Mesh" | "Rectangle" | "Shader" | "Sprite" | "Texture" | "TilingSprite" | "defaultFilterVert"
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
  return clamp(state.progress, 0.06 * state.wilt, 1);
}

export function targetGhostAlpha(state: GardenState): number {
  return !state.hasSession && state.wilt === 0 && state.progress < 0.04 ? 0.11 : 0;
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
    /** How withered the picture is now. It moves to `state.wilt`, so nothing dies or comes back in one moment. */
    wilt: state.wilt,
    lastDrawnWilt: -1,
    husk: state.husk ?? 0,
    lastDrawnHusk: -1,
    /** See TreeLook. A tree on the way to dead has 0, one that a session brings back 1. */
    fresh: Number(state.running),
    /** A session brings it back. In a pause and after it is given up it withers. */
    reviving: state.running,
    lastDrawnFresh: -1,
    lastDrawnStateKey: "",
    lastPlaceKey: "",
    /** The hour of the last drawing. */
    lastHour: -1,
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
    /** Seconds since a star began to fall for a new goal of SOUL. */
    star: null as number | null,
    /** The top of the flag of the newest goal. */
    flag: null as { x: number; y: number } | null,
    shakeStress: 0,
    // The birds, see garden-visitors.ts.
    visit: null as { plan: Plan; birds: Flyer[]; gone: boolean[]; seed: number } | null,
    lastVisit: null as Pick<Plan, "guest" | "story"> | null,
    nextVisitAt: 4,
    /** The dev panel wants to see this one. */
    wishedVisit: null as Pick<Plan, "guest" | "story"> | null,
    visitedTree: "",
    /** The clumps of leaves that a bird can sit on. */
    nest: null as { guest: Guest; side: -1 | 1; seed: number; built: number; goal: number; falling: boolean; /** When its bird was last there. */ left: number } | null,
    pendingRustle: null as { normX: number; normY: number; screenSpace: boolean } | null,

    // Weather. `air` moves to what the weather brings.
    air: airOf(state.weather),
    rainLean: 0.07,
    /** How white the land is, 0 to 1. */
    cover: coverOf(state.weather),
    lastDrawnCover: -1,
    /** How hard the wind drives the snow. */
    snowDrive: Number(state.weather === "blizzard"),
    /** Every visit has other showers. */
    shower: Math.random() * 6.3,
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
    /** The blades around the tree, from the root to the tip. */
    currentGrass: [0x3b6639, 0x56823f, 0x88aa4c] as readonly [number, number, number],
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
    /** Leaves that a withering tree still has to drop. */
    toShed: 0,
    /** Fruit and flowers that were shaken off: index and seconds until they are back. */
    knockedAdornments: new Map<number, number>(),
    /** Whether the flowers and fruit must be drawn again. On a grown tree they are in every frame. */
    refreshAdornments: false,

    // The size on the page.
    viewW: W,
    viewH: H,
  };
}

/** Every layer of the picture, in the order in which they lie on each other. The names that end in G are drawings. */
export function buildLayers(
  { Container, Filter, Geometry, Graphics, Mesh, Rectangle, Shader, Sprite, Texture, TilingSprite, defaultFilterVert }: Pixi,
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

  const skyLayer = new Container();
  const skyBg = new Graphics();
  const moonG = new Graphics();
  const meteorG = new Graphics();
  const starsG = new Graphics();
  const cloudsLayer = new Container();
  const birdsLayer = new Container();
  const boltG = new Graphics();
  const showers = buildShowers({ Container, Graphics, Sprite, Texture, TilingSprite });
  skyBg.visible = !skyMesh;
  if (skyMesh) skyLayer.addChild(skyMesh.mesh);
  skyLayer.addChild(skyBg, starsG, showers.auroraLayer, meteorG, moonG, showers.bowG, cloudsLayer, boltG, birdsLayer);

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
  const nestBackG = new Graphics();
  const nestG = new Graphics();
  const guestGs = [new Graphics(), new Graphics()];

  treeBody.addChild(art.back, art.wood, wondersGroundG, wondersTrunkG, art.sprouts, art.crown, blossomsG, wondersCrownG);
  if (treeLighting) treeBody.filters = [treeLighting.filter];
  heroTree.addChild(heroShadow, ghost, soilG, treeBody, rootForegroundG, sparklesG, wonderActorsG, bloomG);
  // Birds and their nest are small, so they stand in front of the grass.
  const guestLayer = new Container();
  guestLayer.position.copyFrom(heroTree.position);
  const guestGroundG = new Graphics(), guestGrassG = new Graphics();
  guestLayer.addChild(guestGroundG, nestBackG, ...guestGs, nestG, guestGrassG);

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
  const starG = new Graphics();
  particlesLayer.addChild(windRibbonsG, butterflyG, showers.petalsG, starG);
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

  scene.addChild(skyLayer, hillsLayer, beamsLayer, heroTree, foregroundGrassLayer, guestLayer, cloudShadowsLayer, nearBeamsLayer, hazeLayer, fogG, splashG, particlesLayer);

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
  weatherLayer.addChild(gloomSprite, ...rainSheets, ...showers.hailSheets, ...showers.snowSheets, flashSprite);
  stage.addChild(weatherLayer);

  // The picture of the place before, which fades out over the new one.
  const veil = new Sprite(Texture.EMPTY);
  veil.alpha = 0;
  stage.addChild(veil);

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
    rootForegroundG, sparklesG, wonderActorsG, bloomG, nestBackG, nestG, guestGs, guestGroundG, guestGrassG, fogG, lanternLayer, lanterns,
    foregroundGrassLayer, foregroundGrassG, backGrassField, frontGrassField, particlesLayer, windRibbonsG, butterflyG, starG,
    boltG, fallsG, hazeSprites, splashG, gloomSprite, flashSprite, rainTexture, rainSheets,
    birds, motes, leaves,
    ...showers,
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

/** The land that is in the picture. */
export const placeOf = (garden: Garden): Place => ({ biome: garden.state.biome ?? "hills", land: garden.shape.land });
