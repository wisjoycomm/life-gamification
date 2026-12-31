import type { Graphics } from "pixi.js";
import { drawAnimatedTreeWonder } from "./garden-wonder-shapes";
import { lerpColor } from "./garden-palette";
import type { ProceduralTree, TreeWonder } from "./garden-pcg";
import { drawFallingLeafShape, drawGrassBladeCluster } from "./garden-shapes";
import { leafShapeOf, type LeafStampBook } from "./leaf-stamps";
import { drawBears } from "./tree-bears";
import { createTreeArt, trunkRadius, type TreeArt, type TreeLook } from "./tree-art";
import { ease, mix } from "./tree-crown";

/** The colors of the ground at the foot of a tree. */
export type FootColors = { soil: number; soilLight: number; stone: number; grass: readonly [base: number, middle: number, tip: number] };
/** A tree in full daylight on a warm meadow. */
export const DAYLIGHT = { light: { x: -0.55, y: -0.83 }, shadow: 0x55684a, foot: { soil: 0x7c644d, soilLight: 0x967b60, stone: 0xb2a594, grass: [0x476f35, 0x648f40, 0x9dba58] } } as const;

/** What a picture of a tree shows on the grid of the garden. The foot of the trunk is at (0, 0). */
export const FRAME = { x: -124, y: -164, width: 248, height: 176 } as const;

/** The moment at which each wonder looks best, in seconds of its loop: chicks in the nest, the fairy at the door. */
const POSE: Record<TreeWonder["kind"], number> = { bird_nest: 29.7, fairy_house: 24, owl_hollow: 12.2, glow_mushrooms: 10, fairy_lanterns: 2, wind_chime: 3 };
const DRY_GRASS = [0x6b5638, 0x8a7048, 0xa88d5e] as const;
const DRY_LEAVES = [0x735130, 0x937150, 0x6a5238, 0xa88a62] as const;

/** The petals of a tree in bloom fall, or the leaves of its kind. */
export const fallingShapeOf = (tree: ProceduralTree) => leafShapeOf(tree.species, tree.colors) === "blossom" ? "petal" : tree.species;

/** Fresh earth around a seed. Later grass grows between the roots, and under a tree that withers its leaves gather. */
export function drawFoot(back: Graphics, front: Graphics, tree: ProceduralTree, m: number, colors: FootColors, wilt = 0) {
  const bare = 1 - ease(0.2, 0.55, m), green = ease(0.14, 0.5, m);
  if (bare > 0) {
    back.ellipse(0, 2.4, 19, 5.4).fill({ color: colors.soil, alpha: 0.55 * bare })
      .ellipse(-0.5, 1.6, 14.5, 4).fill({ color: colors.soil, alpha: 0.9 * bare })
      .ellipse(-2.5, 0.4, 9.5, 2).fill({ color: colors.soilLight, alpha: 0.7 * bare });
    front.ellipse(0, 3.7, 11, 3).fill({ color: colors.soil, alpha: 0.97 * bare })
      .ellipse(-2, 2.7, 6.4, 1.2).fill({ color: colors.soilLight, alpha: 0.6 * bare })
      .circle(8.4, 1.9, 1).fill({ color: colors.soilLight, alpha: 0.8 * bare })
      .circle(-10.6, 3.1, 1.2).fill({ color: colors.soil, alpha: 0.9 * bare })
      .ellipse(12.4, 4.6, 1.9, 1.1).fill({ color: colors.stone, alpha: 0.85 * bare });
  }
  const r = trunkRadius(tree, m), grass = colors.grass.map((color, i) => lerpColor(color, DRY_GRASS[i], wilt)) as [number, number, number];
  const left = r * tree.rootLeft * 1.35, right = r * tree.rootRight * 1.3;
  if (green > 0) {
    [-1.16, -0.86, -0.52, -0.2, 0.16, 0.5, 0.84, 1.14].forEach((place, i) => {
      const x = place * (place < 0 ? left : right), y = 6.4 - Math.abs(place) * 3 + (i % 2) * 0.8;
      drawGrassBladeCluster(front, x, y, mix(0.3, 0.66 - (i % 3) * 0.1, green), place * 0.2, 3 + (i % 3), ...grass, 0.95 * green);
    });
  }
  if (wilt > 0 && m > 0.1) {
    const half = Math.max(12, right * 1.8);
    for (let i = 0; i < 15 * ease(0.1, 0.5, m) + 3; i++) {
      // Each one lies there once its time has come.
      const down = ease(0.35 + (i % 9) * 0.06, 0.5 + (i % 9) * 0.06, wilt);
      if (down <= 0) continue;
      const x = Math.sin(i * 2.4 + tree.seed) * half, y = 3.4 + ((i * 7) % 5) * 1.1;
      drawFallingLeafShape(front, fallingShapeOf(tree), x, y, 2.4, i * 1.9, DRY_LEAVES[i % 4], DRY_LEAVES[(i + 1) % 4], 0.92 * down);
    }
  }
}

/** The flowers, fruit, cones and lights that hang in a tree. */
export function drawDecor(g: Graphics, art: TreeArt, tree: ProceduralTree, m: number, string: number, shade = (color: number) => color) {
  for (const item of tree.adornments) {
    const open = ease(item.appearM, item.appearM + 0.07, m);
    if (open <= 0) continue;
    const { x, y } = art.placeOf(tree, item);
    drawAdornment(g, tree, x, y, item.r * art.scale * open, item.rot, [item.color, item.secondary, item.center].map(shade) as [number, number, number], 1, shade);
  }
  drawOrbs(g, tree, m, art.scale, string, shade);
}

/** The shadow of the crown on the ground. `aside` is how far the light pushes it. */
export function drawShadow(g: Graphics, reach: number, color: number, aside = 0) {
  // Many thin layers, so that the shadow has a dark heart and no edge.
  for (let i = 0; i < 24; i++) {
    const part = 1.12 - i * 0.042;
    g.ellipse(aside * part, 2.8 - i * 0.045, reach * part, (3 + reach * 0.08) * part).fill({ color, alpha: 0.03 });
  }
}

export function drawAdornment(
  g: Graphics, tree: ProceduralTree, x: number, y: number, r: number, rot: number, colors: readonly [number, number, number], alpha: number,
  shade: (color: number) => number,
) {
  drawBears(g, tree.colors.bears, x, y, r, rot, colors, alpha, shade(tree.colors.foliage[2]), shade(tree.colors.bark[1]), shade);
}

/** Lanterns on a string, and lights that float. They shine more at `night`, 0 to 1. */
export function drawOrbs(g: Graphics, tree: ProceduralTree, m: number, scale: number, string: number, shade = (color: number) => color, night = 0, alive = 1) {
  const shine = 1 + night;
  for (const orb of tree.glowOrbs) {
    const open = ease(orb.appearM - 0.01, orb.appearM + 0.1, m) * alive;
    if (open <= 0) continue;
    const x = orb.x * scale, y = orb.y * scale, r = orb.r * scale * open, color = shade(orb.color);
    if (!orb.stemLen) {
      g.circle(x, y, r * 2.4).fill({ color, alpha: 0.2 * shine }).circle(x, y, r * 1.45).fill({ color, alpha: 0.45 }).circle(x, y, Math.max(1.1, r * 0.72)).fill({ color: 0xfffbeb, alpha: 0.95 });
      continue;
    }
    const hangs = orb.stemLen * scale * open, w = r * 1.25, top = y - r * 1.15;
    g.moveTo(x, y - hangs).lineTo(x, top).stroke({ color: string, width: 0.7, cap: "round", alpha: 0.8 })
      .circle(x, y, r * 3).fill({ color, alpha: 0.16 * shine })
      .roundRect(x - w, top, w * 2, r * 2.5, r * 0.95).fill({ color })
      .roundRect(x - w * 0.52, top + r * 0.35, w * 1.04, r * 1.8, r * 0.5).fill({ color: 0xfffbeb, alpha: 0.72 })
      .rect(x - w * 0.62, top - r * 0.2, w * 1.24, r * 0.38).fill({ color: string })
      .rect(x - w * 0.62, top + r * 2.3, w * 1.24, r * 0.38).fill({ color: string });
  }
}

type Pixi = Parameters<typeof createTreeArt>[0] & Pick<typeof import("pixi.js"), "Rectangle">;

/** A tree that stands still, with all that belongs to it. The forest and the collection take their pictures of it. */
export function createTreeStill(pixi: Pixi, stamps: LeafStampBook) {
  const art = createTreeArt(pixi, stamps), root = new pixi.Container();
  const [soil, ground, trunk, decor, crown, foot, actors] = Array.from({ length: 7 }, () => new pixi.Graphics());
  root.addChild(soil, art.back, art.wood, ground, trunk, art.sprouts, art.crown, decor, crown, foot, actors);
  return {
    root,
    frame: new pixi.Rectangle(FRAME.x, FRAME.y, FRAME.width, FRAME.height),
    paint(tree: ProceduralTree, look: TreeLook & { foot?: FootColors; shadow?: number }) {
      const { m, wilt = 0, shade = (color: number) => color } = look;
      art.paint(tree, look);
      for (const g of [soil, ground, trunk, decor, crown, foot, actors]) g.clear();
      if (look.foot) drawFoot(soil, foot, tree, m, look.foot, wilt);
      if (look.shadow !== undefined) drawShadow(soil, art.reach, look.shadow);
      if (wilt) return;
      const [, barkDark, barkLight] = tree.colors.bark.map(shade);
      drawDecor(decor, art, tree, m, barkDark, shade);
      for (const wonder of tree.wonders) {
        const open = ease(wonder.appearM - 0.01, wonder.appearM + 0.12, m);
        if (open <= 0) continue;
        const spot = { ...wonder, x: wonder.x * art.scale, y: wonder.y * art.scale, scale: wonder.scale * art.scale };
        drawAnimatedTreeWonder({ ground, trunk, crown }[wonder.attach], actors, spot, open, 0, barkDark, barkLight, POSE[wonder.kind], 0, 0, 0, 0);
      }
    },
    destroy() {
      art.destroy();
      root.destroy({ children: true });
    },
  };
}
