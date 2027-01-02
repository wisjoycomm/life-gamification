import { lerpColor, snowed, tintTreeColor } from "./garden-palette";
import { generateForestSlots, generateProceduralTree, MAX_FOREST_TREES, type CelestialState } from "./garden-pcg";
import { homeScene } from "./garden-place";
import { placeOf, type ForestTree, type Garden } from "./garden-scene";
import { DAYLIGHT, FRAME } from "./tree-still";

/** How many pixels the picture of a tree has for one unit of the grown tree. */
const SHARPNESS = { near: 2.4, far: 1.5 };

/** The grown trees behind the one of the session. */
export function placeForest(garden: Garden, celestial: CelestialState) {
  const { Sprite, Texture } = garden.pixi;
  const { forestPictures, still, palette: p, state: { forest } } = garden;
  for (const { sprite } of garden.companions) sprite.destroy();

  // Every tree keeps its place. When the meadow is full, a new one takes the place of the oldest.
  const standing: ForestTree[] = [];
  const first = Math.max(0, forest.length - MAX_FOREST_TREES);
  forest.slice(first).forEach((tree, i) => { standing[(first + i) % MAX_FOREST_TREES] = tree; });
  const { farY, midY } = garden.cachedMeadow;
  const slots = generateForestSlots(standing.length, standing.map(({ seed }) => seed), { farY, midY, biome: homeScene(placeOf(garden)), islets: garden.shape.islets, headlands: garden.shape.headlands });
  const night = lerpColor(0xffffff, 0x8f9bc0, 1 - celestial.daylight);

  garden.companions = standing.map(({ seed, species, variantIndex }, i) => {
    const { x, y, scale, tier, fog } = slots[i];
    // One tree after the other gets its snow, and the picture without it stays until the new one is there.
    const snow = garden.cover > 0.2 + ((i * 0.618) % 1) * 0.5 ? 1 : 0, keyOf = (white: number) => [i, seed, species, variantIndex, p.farHill, white].join(), key = keyOf(snow), before = keyOf(1 - snow);
    const sprite = new Sprite(forestPictures.get(key) ?? forestPictures.get(before) ?? Texture.EMPTY);
    sprite.anchor.set(-FRAME.x / FRAME.width, -FRAME.y / FRAME.height);
    sprite.position.set(x, y);
    sprite.scale.set(scale);
    sprite.tint = night;
    sprite.alpha = forestPictures.has(key) || forestPictures.has(before) ? 1 : 0;
    // Older trees stand in a light haze, so that the tree of this session stays the sharpest.
    const shade = (color: number) => tintTreeColor(color, 0, 0, Math.min(0.72, fog + 0.2), p.farHill);
    const lies = (color: number) => shade(snowed(color, snow));
    const draw = () => {
      still.paint(generateProceduralTree(seed, { species, variantIndex }), {
        m: 1, snow, light: DAYLIGHT.light, shade, shadow: p.meadowShadow,
        foot: { soil: lies(p.mound), soilLight: lies(p.moundHighlight), stone: lies(p.pebble), grass: [lies(p.meadowShadow), lies(p.blades[1][1]), lies(p.blades[1][2])] },
      });
      return garden.app.renderer.generateTexture({ target: still.root, frame: still.frame, resolution: SHARPNESS[tier], antialias: true });
    };
    return { sprite, key, before, draw, swayOffset: i * 1.4, swayAmp: tier === "near" ? 0.014 + (i % 2) * 0.006 : 0 };
  });
  // The lower one stands in front.
  for (const i of standing.map((_, index) => index).sort((a, b) => slots[a].y - slots[b].y)) {
    (slots[i].tier === "near" ? garden.companionsLayer : garden.farForestLayer).addChild(garden.companions[i].sprite);
  }

  const used = new Set(garden.companions.flatMap(({ key, before }) => forestPictures.has(key) ? [key] : [key, before]));
  for (const [key, picture] of forestPictures) if (!used.has(key)) { picture.destroy(true); forestPictures.delete(key); }
}

/** Makes one missing picture in a frame, so that a large forest does not stop the garden, and lets the new trees appear. */
export function growForest(garden: Garden, dt: number) {
  const { forestPictures, companions } = garden;
  const next = companions.find(({ key }) => !forestPictures.has(key));
  if (next) {
    const picture = next.draw();
    forestPictures.set(next.key, picture);
    next.sprite.texture = picture;
  }
  for (const { sprite, key } of companions) if (sprite.alpha < 1 && forestPictures.has(key)) sprite.alpha = Math.min(1, sprite.alpha + dt * 2.5);
}
