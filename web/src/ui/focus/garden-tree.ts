import { clamp, lerpColor, snowed, tintTreeColor } from "./garden-palette";
import { computeCelestial, generateProceduralTree } from "./garden-pcg";
import { homeScene } from "./garden-place";
import { HERO_X, placeOf, type Garden } from "./garden-scene";
import { DAYLIGHT, drawFoot, drawShadow, FRAME } from "./tree-still";

/** A seed that gives every kind of tree its plain form. */
const PLAIN_SEED = 1;

/** The pale picture of a grown tree over a seed that waits. It shows the kind, and gives away no color and no rare form. */
export function drawGhostPreview(garden: Garden) {
  const { ghost, still, pixi: { Texture }, cachedTree: { species } } = garden;
  if (garden.ghostSpecies === species) return;
  const last = ghost.texture;
  if (garden.ghostSpecies) { ghost.texture = Texture.EMPTY; last.destroy(true); }
  garden.ghostSpecies = species;
  const tree = generateProceduralTree(PLAIN_SEED, { species, variantIndex: 0 });
  still.paint({ ...tree, adornments: [], wonders: [] }, { m: 1, light: DAYLIGHT.light, shade: () => tree.colors.foliage[1] });
  ghost.texture = garden.app.renderer.generateTexture({ target: still.root, frame: still.frame, resolution: 2, antialias: true });
  ghost.position.set(FRAME.x, FRAME.y);
}

/** The tree of this session at growth `m` (0 to 1). Drawn again only when it has grown. */
export function drawHeroTree(garden: Garden, m: number) {
  const { art, heroShadow, soilG, rootForegroundG, sparklesG, palette: p, cachedTree: tree, wilt, fresh, husk, cover } = garden;
  const celestial = computeCelestial(garden.sampledHour);
  const nightShade = (1 - celestial.daylight) * 0.95;
  const mistShift = p.night ? celestial.daylight * 0.08 : 0;
  const shade = (color: number) => tintTreeColor(color, nightShade, mistShift);
  const lies = (color: number) => shade(snowed(color, cover));
  const aside = clamp((celestial.x - HERO_X) / 145, -0.8, 0.8);

  art.paint(tree, { m, wilt, fresh, husk, snow: cover, light: { x: aside, y: -0.8 }, shade });
  heroShadow.clear();
  drawShadow(heroShadow, art.reach, lerpColor(homeScene(placeOf(garden)) === "beach" ? 0x6b5233 : garden.state.biome === "desert" ? 0x6e4326 : p.meadowShadow, 0x141c38, 1 - celestial.daylight), -aside * 20);
  soilG.clear();
  rootForegroundG.clear();
  sparklesG.clear();
  drawFoot(soilG, rootForegroundG, tree, m, {
    soil: lies(p.mound), soilLight: lies(p.moundHighlight), stone: lies(p.pebble),
    grass: garden.currentGrass, // The same as the meadow, or it shines at night.
  }, wilt);

  garden.currentBarkShadow = shade(tree.colors.bark[1]);
  garden.currentBarkHi = shade(tree.colors.bark[2]);
  garden.currentNightFactor = 1 - celestial.daylight;
  garden.currentNightShade = nightShade;
  garden.currentMistShift = mistShift;
  garden.refreshAdornments = true;
}
