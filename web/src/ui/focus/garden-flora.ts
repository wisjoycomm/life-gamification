/** Where the grass and the flowers of the meadow grow. Pure: the same seed always gives the same meadow. */
import { mulberry32, sampleMeadowY, type GardenBiome } from "./garden-pcg";
import { HERO_X, HERO_Y, W } from "./garden-scene";

/** One clump of grass. `tone`: 0 in shade, 1 plain, 2 in the sun. */
export type Tuft = { x: number; y: number; scale: number; lean: number; blades: number; tone: 0 | 1 | 2 };
export type Flower = { x: number; y: number; r: number; kind: 0 | 1 | 2 | 3 };

/** Nothing grows over the roots of the tree. */
export const inRootClearing = (x: number, y: number) => ((x - HERO_X) / 36) ** 2 + ((y - (HERO_Y + 4)) / 15.5) ** 2 < 1;

/** Smooth noise from 0 to 1, so that grass of one height and color lies in patches. */
function noise(x: number, y: number, seed: number) {
  const hash = (ix: number, iy: number) => mulberry32((Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ seed) >>> 0 || 1)();
  const ix = Math.floor(x), iy = Math.floor(y);
  const sx = (x - ix) ** 2 * (3 - 2 * (x - ix)), sy = (y - iy) ** 2 * (3 - 2 * (y - iy));
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * sx;
  const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

/** Sand and raked gravel keep only a few clumps at the sides; on the cliff the grass stays on the green top. */
const bare = (biome: GardenBiome, x: number) => (biome === "beach" || biome === "zen") && Math.abs(x - HERO_X) < 118;
const lowest = (biome: GardenBiome) => (biome === "cliff" ? 188 : 404);
const highest = (biome: GardenBiome, x: number) =>
  biome === "hills" ? sampleMeadowY(Math.max(0, Math.min(W, x))) + 3 : biome === "cliff" ? 174 : 181;

function tuftAt(x: number, y: number, seed: number, rng: () => number): Tuft {
  const depth = Math.max(0, Math.min(1, (y - 180) / 220));
  const n = noise(x / 46, y / 17, seed);
  // Short, sunlit grass around the tree lets it stand out. Tall, dark grass at the sides frames the picture.
  const near = Math.hypot((x - HERO_X) / 92, (y - HERO_Y - 6) / 24);
  const open = near < 1 ? 0.56 + 0.44 * near : 1;
  const frame = Math.abs(x - HERO_X) > 128 && y > 192 ? 1.34 : 1;
  let tone = n < 0.4 ? 0 : n < 0.62 ? 1 : 2;
  if (near < 0.9) tone = Math.max(tone, 1);
  if (y > 250 || frame > 1) tone = Math.max(0, tone - 1);
  return {
    x, y,
    scale: (0.6 + depth) * (0.62 + n * 0.72) * open * frame,
    lean: 0.06 + (noise(x / 70, y / 30, seed ^ 0x5bd1) - 0.5) * 0.5 + (rng() - 0.5) * 0.14,
    blades: n > 0.6 ? 5 : n > 0.42 ? 4 : 3,
    tone: tone as Tuft["tone"],
  };
}

/**
 * The grass in rows from the back to the front, and the flowers in drifts. A lush meadow keeps every
 * clump of the plain one, and has more clumps and flowers after them.
 */
export function meadowCarpet(seed: number, biome: GardenBiome, lush = false): { tufts: Tuft[]; flowers: Flower[] } {
  const tufts: Tuft[] = [];
  const flowers: Flower[] = [];
  const sparse = biome === "beach" || biome === "zen";

  function rows(rng: () => number, from: number, to: number, tight: number, add: (tuft: Tuft) => void) {
    for (let y = from; y < to;) {
      const size = 0.6 + Math.max(0, y - 180) / 220;
      const stepX = (y < 244 ? 8.4 : 15) * size * tight;
      for (let x = -95 + rng() * stepX; x < W + 95; x += stepX * (0.65 + rng() * 0.7)) {
        const px = x + (rng() - 0.5) * 3, py = y + (rng() - 0.5) * (y < 244 ? 5 : 12) * size;
        if (py < highest(biome, px) || py > lowest(biome) || inRootClearing(px, py)) continue;
        if (bare(biome, px) || (sparse && rng() < 0.45)) continue;
        add(tuftAt(px, py, seed, rng));
      }
      y += (y < 244 ? 7 : 13) * size * tight;
    }
  }

  function drifts(rng: () => number, count: number) {
    if (sparse) return;
    for (let d = 0; d < count; d++) {
      const cx = -30 + rng() * (W + 60), cy = biome === "cliff" ? 178 + rng() * 6 : 190 + rng() ** 1.6 * 62;
      const kind = Math.floor(rng() * 4) as Flower["kind"];
      const size = 0.75 + Math.max(0, cy - 184) / 120;
      for (let i = 4 + Math.floor(rng() * 7); i > 0; i--) {
        const x = cx + (rng() - rng()) * 24 * size, y = cy + (rng() - rng()) * 7 * size;
        if (y < highest(biome, x) || y > lowest(biome) || inRootClearing(x, y + 3)) continue;
        flowers.push({ x, y, r: (0.85 + rng() * 0.75) * size, kind });
      }
    }
  }

  const rng = mulberry32((seed ^ 0x6c078965) >>> 0 || 1);
  rows(rng, 172, 404, 1, (tuft) => tufts.push(tuft));
  drifts(rng, biome === "cliff" ? 5 : 10);
  if (lush) {
    const more = mulberry32((seed ^ 0x2545f491) >>> 0 || 1);
    rows(more, 176, 262, 1.25, (tuft) => tufts.push({ ...tuft, scale: tuft.scale * 1.18, blades: 5, tone: 2 }));
    drifts(more, 9);
  }
  return { tufts, flowers };
}
