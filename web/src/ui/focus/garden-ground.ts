import { drawSand, stoneColors } from "./garden-biomes";
import { drawDesertFloor, PLAIN } from "./garden-desert";
import { drawRedEarth } from "./garden-views-canyon";
import { boulder } from "./garden-land";
import { clamp, lerpColor, WITHERED_COLORS } from "./garden-palette";
import type { Graphics } from "pixi.js";
import { inRootClearing, meadowCarpet, type Flower } from "./garden-flora";
import type { CelestialState } from "./garden-pcg";
import { choicesOf, homeScene, viewOf } from "./garden-place";
import { HERO_X, HERO_Y, placeOf, W, type Garden } from "./garden-scene";
import { drawGrassBladeCluster } from "./garden-shapes";
import type { SkyLight } from "./garden-sky";
import type { GrassClusterSpec } from "./grass-shader";

/** A daisy, a buttercup, a poppy or a stalk of lavender. */
function drawWildflower(g: Graphics, { x, y, r, kind }: Flower, color: number, heart: number, green: number) {
  const lean = Math.sin(x * 3.1) * 1.6, tall = 5 + r * 3.2 + (kind === 3 ? 3 : 0), hx = x + lean, hy = y - tall;
  const pale = lerpColor(color, 0xffffff, 0.35), deep = lerpColor(color, 0x5a2a3a, 0.22);
  g.moveTo(x, y).quadraticCurveTo(x, y - tall * 0.55, hx, hy).stroke({ color: green, width: 0.55 + r * 0.16, alpha: 0.95, cap: "round" })
    .ellipse(x + r * 0.8, y - tall * 0.34, r * 0.95, r * 0.3).fill({ color: green, alpha: 0.9 });
  if (kind === 3) {
    for (let i = 0; i < 7; i++) {
      const up = i / 6, side = i % 2 ? 1 : -1;
      g.ellipse(hx + side * r * 0.42 * (1 - up * 0.7) - lean * 0.12 * (1 - up), hy + r * 3.6 * (1 - up), r * 0.5 * (1 - up * 0.45), r * 0.44).fill(i % 3 ? color : pale);
    }
    return;
  }
  if (kind === 2) {
    g.ellipse(hx, hy + r * 0.1, r * 1.25, r * 0.95).fill(deep).ellipse(hx - r * 0.42, hy - r * 0.08, r * 0.82, r * 0.86).ellipse(hx + r * 0.45, hy - r * 0.05, r * 0.8, r * 0.84).fill(color)
      .ellipse(hx - r * 0.45, hy - r * 0.42, r * 0.42, r * 0.28).fill({ color: pale, alpha: 0.8 }).circle(hx, hy + r * 0.05, r * 0.24).fill(deep);
    return;
  }
  const count = kind === 0 ? 9 : 5, wide = kind === 0 ? 0.3 : 0.6;
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count + x, px = Math.cos(a), py = Math.sin(a) * 0.72;
    g.poly([hx, hy, hx + (px * 0.8 - py * wide) * r, hy + (py * 0.8 + px * wide) * r, hx + px * r * 1.3, hy + py * r * 1.3, hx + (px * 0.8 + py * wide) * r, hy + (py * 0.8 - px * wide) * r]).fill(i % 2 ? color : lerpColor(color, deep, 0.14));
  }
  g.ellipse(hx, hy, r * 0.42, r * 0.34).fill(kind === 1 ? deep : heart).ellipse(hx - r * 0.1, hy - r * 0.1, r * 0.18, r * 0.12).fill({ color: 0xfff4c0, alpha: 0.7 });
}

/** Stones in the meadow, as [x, y, size], in small groups at the sides. The cliff has more of them, and larger ones. */
const STONES = [[-48, 236, 13], [-30, 239, 6], [396, 252, 14], [377, 255, 6], [38, 262, 8], [49, 264, 4.4], [322, 318, 12], [340, 321, 6]] as const;
const CRAGS = [...STONES, [12, 224, 12], [27, 227, 6], [336, 226, 13], [318, 229, 7], [60, 330, 17], [84, 334, 8], [288, 288, 7]] as const;

/** The four kinds of flowers in the colors of a land. The first land has the usual ones. */
const FLOWERS: readonly (readonly number[])[] = [[], [0xf6e08a, 0xf2a25c, 0xe9785a, 0xf7f0d8], [0xdfe9ff, 0x9fb9f0, 0xb79cf0, 0x8aa6e8], [0xffd9e6, 0xf59ab8, 0xe06a92, 0xf4c2f0]];

/** Every land has its own groups of stones. They leave the tree and its flowers free. */
function stonesOf({ shape: { land } }: Garden, plain: readonly (readonly [number, number, number])[]) {
  if (!land) return plain;
  const { at, often } = choicesOf(land, 0x2b3e6c1f);
  return Array.from({ length: Math.ceil(plain.length / 2) }, (_, i) => {
    const y = at(0, 212, 336), r = at(0, 4, 8) * (0.6 + (y - 180) / 110), away = at(0, 66, 190), x = HERO_X + (i % 2 ? away : -away);
    return often(0.6, false) ? [[x, y, r], [x + r * 1.5, y + r * 0.25, r * 0.5]] as const : [[x, y, r]] as const;
  }).flat();
}

/** The meadow around the tree: soil, stones, flowers and grass. */
export function drawGround(garden: Garden, celestial: CelestialState, light: SkyLight, bottomFillColor: number) {
  const { meadowG, backGrassField, backGrassG, foregroundGrassG, frontGrassField, horizonMistG } = garden;
  const p = garden.palette, { shape } = garden;
  const { wilt } = garden;
  const fy = garden.cachedMeadow.farY;
  const place = placeOf(garden), biome = homeScene(place);
  const { tint, mistCol } = light;

  const desert = biome === "desert", sandy = biome === "beach" || desert;
  const groundShade = desert ? lerpColor(bottomFillColor, tint(0x94512f, 0.9), 0.3) : biome === "beach" ? lerpColor(bottomFillColor, 0x9c8253, 0.22) : lerpColor(tint(p.meadowShadow, 0.85), tint(0x6f5f3c, 0.9), wilt);

  meadowG.rect(-140, 240, W + 280, 440).fill(bottomFillColor);

  // The ground grows darker toward the front, in soft washes without hard stripes.
  const depthAlpha = sandy ? 0.04 : 0.11;
  /** The color of the bare ground there. Grass grows out of it without an edge. */
  const groundAt = (y: number) => lerpColor(bottomFillColor, groundShade, 1 - (1 - depthAlpha) ** clamp((y - 192) / 9, 0, 8));
  const edge = (i: number) => (i < 8 ? 196 + i * 9 : 680), sag = (i: number) => (i >= 8 ? 0 : i % 2 ? -8 : 8);
  for (let i = 0; i < 8; i++) {
    const top = edge(i), low = edge(i + 1), bow = sag(i), under = sag(i + 1);
    meadowG
      .moveTo(-140, top)
      .quadraticCurveTo(W * 0.3, top + bow, W * 0.5, top)
      .quadraticCurveTo(W * 0.75, top - bow, W + 140, top + 3)
      .lineTo(W + 140, low + 4)
      .quadraticCurveTo(W * 0.75, low - under + 1, W * 0.5, low + 1)
      .quadraticCurveTo(W * 0.3, low + under + 1, -140, low + 1)
      .closePath()
      .fill(groundAt(top + 9));
  }
  if (desert) {
    if (viewOf(place).id !== "stones") drawSand(garden, light, celestial, true);
    drawDesertFloor(garden, light, celestial, bottomFillColor);
  } else if (biome === "beach") drawSand(garden, light, celestial);
  else {
    // A sunlit clearing under the tree. It has no edge.
    for (let i = 0; wilt < 1 && i < 8; i++) {
      const part = 1 - i / 8;
      meadowG.ellipse(HERO_X, HERO_Y + 7, 104 * part, 18 * part).fill({ color: tint(p.sunlit[1], 0.9), alpha: (0.02 + celestial.daylight * 0.035) * (1 - wilt) * (1 - garden.cover) });
    }
  }

  if (place.biome === "canyon") drawRedEarth(garden, light);

  // Flowers grow in drifts of one color.
  const accentFlower = garden.state.target === "PROF" ? p.blossomProf : p.blossomInt;
  const petals = shape.flowers ? FLOWERS[shape.flowers] : [p.flower, accentFlower, p.sakuraMid, 0xc9b6ee];
  const carpet = meadowCarpet(shape.land || garden.state.seed, place.biome === "canyon" ? "canyon" : biome, garden.state.lush);

  // What grows in the desert is half dry.
  const dry = (color: number, dead: number) => lerpColor(tint(desert ? lerpColor(color, 0xb9a35e, 0.5) : color, 0.85), dead, wilt);
  const toneColors = p.blades.map(([base, mid, top]) => [dry(base, WITHERED_COLORS.leafDark), dry(mid, WITHERED_COLORS.leaf), dry(top, WITHERED_COLORS.leaf)] as const);
  garden.currentGrass = toneColors[1];
  const backClusters: GrassClusterSpec[] = [];
  const frontClusters: GrassClusterSpec[] = [];

  // The seed's own few tufts keep swaying even where there is no grass shader.
  garden.grassGraphics.forEach((g, idx) => {
    const tuft = garden.cachedMeadow.grass[idx];
    g.clear();
    if (!tuft || inRootClearing(tuft.x, tuft.y) || backGrassField || sandy || biome === "zen") return;
    drawGrassBladeCluster(g, 0, 0, tuft.s * 0.92, tuft.lean, 3, ...toneColors[1], 0.9);
    g.position.set(tuft.x, tuft.y);
  });

  backGrassG.clear();
  foregroundGrassG.clear();
  carpet.tufts.forEach(({ x, y, scale, lean, blades, tone }, i) => {
    const behind = y < HERO_Y + 3;
    const field = behind ? backGrassField : frontGrassField;
    const [baseColor, midColor, tipColor] = toneColors[tone];
    if (field) {
      (behind ? backClusters : frontClusters).push({ x, y, scale, lean, bladeCount: blades, baseColor, midColor, tipColor, rootShadowColor: groundAt(y), alpha: 0.96 });
    } else if (i % 3 === 0) {
      // Without the shader every clump is drawn by hand, so there are fewer of them.
      drawGrassBladeCluster(behind ? backGrassG : foregroundGrassG, x, y, scale, lean, 3, baseColor, midColor, tipColor, 0.92);
    }
  });

  // Stones lie on the grass that they press down, and some blades stand in front of them.
  if (!sandy) {
    const sun = celestial.x < HERO_X ? -1 : 1, stones = stoneColors(garden, light);
    for (const [x, y, r] of stonesOf(garden, biome === "cliff" ? CRAGS : STONES)) {
      boulder(foregroundGrassG, x, y, r, stones, sun);
      for (let i = 0; i < 7; i++) drawGrassBladeCluster(foregroundGrassG, x + (i / 6 - 0.5) * r * 2.3, y + r * (0.12 + (i % 3) * 0.09), 0.34 + r * 0.028, Math.sin(i * 2.4 + x) * 0.3, 3, ...toneColors[i % 2], 0.95);
    }
  }

  if (wilt < 1) {
    for (const [i, flower] of carpet.flowers.entries()) {
      // One flower after the other closes, and comes out again.
      const from = ((i * 7) % 11) * 0.05, open = (1 - clamp((wilt - from) / 0.45, 0, 1)) * (1 - clamp((garden.cover - from) / 0.45, 0, 1));
      if (open > 0.05) drawWildflower(flower.y < HERO_Y + 3 ? backGrassG : foregroundGrassG, { ...flower, r: flower.r * open }, tint(petals[flower.kind], 0.55), tint(0xf2b134, 0.4), toneColors[1][1]);
    }
  }

  backGrassField?.rebuild(backClusters);
  frontGrassField?.rebuild(frontClusters);

  // Soft feathered aerial-perspective valley mist between distant ridge and midground hills (no straight rect seams)
  const valleyMistCol = lerpColor(garden.currentHorizonColor, mistCol, 0.35);
  if (desert) {
    // Over the dunes the edge of a cloud of mist would show, so here it is dust that gets thicker toward the ground.
    for (let i = 0; i < 9; i++) horizonMistG.rect(-250, PLAIN - 4 - i * 3, W + 500, 12 + i * 3).fill({ color: valleyMistCol, alpha: 0.032 });
    return;
  }
  horizonMistG
    .ellipse(W * 0.14, fy + 10, 145, 19)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 })
    .ellipse(W * 0.52, fy + 13, 185, 22)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.14 : 0.18 })
    .ellipse(W * 0.88, fy + 10, 145, 18)
    .fill({ color: valleyMistCol, alpha: p.night ? 0.12 : 0.16 });
}
