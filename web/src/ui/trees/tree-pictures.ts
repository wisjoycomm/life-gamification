import type { Graphics, Rectangle } from "pixi.js";
import { lerpColor } from "../focus/garden-palette";
import { generateProceduralTree, type TreeWonderKind } from "../focus/garden-pcg";
import { drawGrassBladeCluster } from "../focus/garden-shapes";
import { createLeafStamps } from "../focus/leaf-stamps";
import { clamp, treeScaleAt } from "../focus/tree-crown";
import { createTreeStill, DAYLIGHT, FRAME } from "../focus/tree-still";
import type { TreeSeed } from "./kinds";

/** What is on a picture: a tree at an age from 0 to 1, or one of its wonders from close up. */
export type Shot = TreeSeed & { progress?: number; withered?: boolean; closeUp?: TreeWonderKind };
export const shotKey = ({ seed, species, variantIndex, progress = 1, withered = false, closeUp }: Shot) => [seed, species, variantIndex, progress, withered, closeUp].join();

/** Pixels for one unit of the garden's grid. */
const SHARPNESS = 2;
const CLOSE = 2.6;
const MOST_KEPT = 400;

/** Fills the picture to its edges: what PixiJS hands out gets dark rims where it is half transparent. */
function drawSky(g: Graphics, { x, y, width, height }: Rectangle) {
  const steps = 32;
  g.clear();
  for (let i = 0; i < steps; i++) {
    g.rect(x - 1, y + (height * i) / steps - 1, width + 2, height / steps + 2).fill({ color: lerpColor(0xd3e4ea, 0xf7f0dc, Math.min(1, i / steps / 0.82)) });
  }
}

/** The top of a green hill. The tree stands on it. */
function drawHill(g: Graphics) {
  g.ellipse(0, 64, 250, 78).fill({ color: 0xc9d9a6 }).ellipse(0, 74, 250, 80).fill({ color: 0xb5cd90 }).ellipse(0, 86, 250, 84).fill({ color: 0xa3c080 });
  for (const [x, y, size, lean] of [[-104, 3, 0.62, -0.2], [-78, 9, 0.5, 0.3], [-52, 4, 0.55, 0.1], [61, 9, 0.55, -0.3], [82, 3, 0.66, 0.2], [108, 8, 0.52, -0.1]]) {
    drawGrassBladeCluster(g, x, y, size, lean, 4, 0x6f9a62, 0x7fab6c, 0x9cc283, 0.9);
  }
}

/** Draws trees where nobody sees it. All pictures come from this one renderer, because a browser allows only a few. */
async function openStudio() {
  const { autoDetectRenderer, Container, Graphics, Rectangle, Sprite, Texture } = await import("pixi.js");
  await import("pixi.js/unsafe-eval");
  const renderer = await autoDetectRenderer({ preference: "webgl", width: 16, height: 16, antialias: true, backgroundAlpha: 0 });
  const pixi = { Container, Graphics, Rectangle, Sprite, Texture };
  const stamps = createLeafStamps(pixi), still = createTreeStill(pixi, stamps), scene = new Container(), sky = new Graphics(), hill = new Graphics();
  drawHill(hill);
  scene.addChild(sky, hill, still.root);
  return {
    async take({ seed, species, variantIndex, progress = 1, withered, closeUp }: Shot) {
      const tree = generateProceduralTree(seed, { species, variantIndex });
      still.paint(tree, { m: progress, wilt: withered ? 1 : 0, husk: withered ? 1 : 0, ...DAYLIGHT });
      const wonder = tree.wonders.find(({ kind }) => kind === closeUp), scale = treeScaleAt(progress);
      const { minX, minY, maxX } = still.root.getLocalBounds();
      // A small tree fills the picture too, and so does a seed.
      const zoom = wonder ? CLOSE : clamp(Math.min(FRAME.width / 2 / (Math.max(-minX, maxX) + 5), -FRAME.y / (7 - minY)), 1, 4);
      const width = FRAME.width / zoom, height = FRAME.height / zoom, lowest = (FRAME.y + FRAME.height) / zoom - height;
      const frame = wonder ? new Rectangle(wonder.x * scale - width / 2, Math.min(wonder.y * scale - height / 2, lowest), width, height)
        : new Rectangle(-width / 2, lowest, width, height);
      drawSky(sky, frame);
      const canvas = renderer.extract.canvas({ target: scene, frame, resolution: SHARPNESS * zoom, antialias: true }) as HTMLCanvasElement;
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.92));
      if (!blob) throw new Error("No picture");
      return URL.createObjectURL(blob);
    },
    close() {
      still.destroy();
      scene.destroy({ children: true });
      stamps.destroy();
      renderer.destroy();
    },
  };
}

type Job = { shot: Shot; onReady: (url: string) => void };
const line: Job[] = [];
const taken = new Map<string, string>();
let studio: ReturnType<typeof openStudio> | undefined;
let closing: ReturnType<typeof setTimeout> | undefined;
let busy = false;

async function work() {
  if (busy) return;
  busy = true;
  clearTimeout(closing);
  try {
    const { take } = await (studio ??= openStudio());
    for (let job = line.shift(); job; job = line.shift()) {
      const key = shotKey(job.shot), url = taken.get(key) ?? await take(job.shot);
      taken.set(key, url);
      job.onReady(url);
      const [[oldest, old]] = taken;
      if (taken.size > MOST_KEPT) { taken.delete(oldest); URL.revokeObjectURL(old); }
      await new Promise(requestAnimationFrame); // The page stays quick while a long row of trees comes in.
    }
  } catch {
    line.length = 0; // Where PixiJS cannot start, the trees keep their sketch.
  }
  busy = false;
  closing = setTimeout(() => {
    void studio?.then(({ close }) => close(), () => {});
    studio = undefined;
  }, 5000);
}

export const pictureOf = (shot: Shot) => taken.get(shotKey(shot));

/** Takes a picture when its turn comes. The answer takes the shot out of the line again. */
export function takePicture(shot: Shot, onReady: Job["onReady"]) {
  const job = { shot, onReady };
  line.push(job);
  void work();
  return () => {
    const place = line.indexOf(job);
    if (place >= 0) line.splice(place, 1);
  };
}
