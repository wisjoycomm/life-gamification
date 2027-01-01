/** What moves in the garden in answer to the character: lantern fireflies, fog, and the glow after a session. */
import { W, type Garden } from "./garden-scene";
import { drawSparkleStar } from "./garden-shapes";

/** Seconds that the glow after a session lasts. */
const BLOOM_SECONDS = 3.5;
/** A star falls for so long until it plants the flag of a goal, and then it glows out. */
const STAR_FALLS = 1.5, STAR_GLOWS = 3;
export const starFalls = ({ star }: Pick<Garden, "star">) => star !== null && star < STAR_FALLS;

// Banks of fog as x, y, half width and half height. They reach past the picture, which Zen mode shows.
const FOG_BANKS = [
  [-60, 200, 110, 16], [40, 176, 120, 14], [190, 164, 150, 16], [320, 188, 120, 13],
  [110, 214, 160, 18], [280, 232, 170, 20], [420, 204, 110, 16],
] as const;

export function drawReactionStyle(garden: Garden) {
  const night = garden.palette.night;
  garden.fogG.clear();
  for (const [x, y, rx, ry] of FOG_BANKS) {
    // Rings on top of each other give a soft edge.
    for (const size of [1, 0.8, 0.6, 0.4]) {
      garden.fogG.ellipse(x, y, rx * size, ry * size).fill({ color: night ? 0x9aa6bd : 0xf4f2ec, alpha: night ? 0.075 : 0.13 });
    }
  }
  for (const g of garden.lanterns) {
    g.clear()
      .circle(0, 0, 9).fill({ color: 0xfbbf24, alpha: night ? 0.14 : 0.1 })
      .circle(0, 0, 5).fill({ color: 0xfcd34d, alpha: night ? 0.3 : 0.22 })
      .roundRect(-2.2, -2.8, 4.4, 5.6, 2).fill(0xffd97a)
      .rect(-1.4, -3.8, 2.8, 1.1).rect(-1.1, 2.7, 2.2, 1).fill(0x8a5a1f);
  }
}

/** From high on the other side of the picture down to the hill, faster and faster, with a tail. Then rings and sparks. */
function moveStar(garden: Garden, dt: number) {
  const { starG, farHillsG } = garden;
  starG.clear();
  if (garden.star === null) return;
  // The hills stand further back than the star, see garden-camera.ts.
  const flag = garden.flag && { x: farHillsG.x + (garden.flag.x - farHillsG.pivot.x) * farHillsG.scale.x, y: farHillsG.y + (garden.flag.y - farHillsG.pivot.y) * farHillsG.scale.y };
  if (!flag) return; // The goal is still on its way from the vault.
  garden.star += dt;
  const at = garden.star;
  if (at > STAR_FALLS + STAR_GLOWS) { garden.star = null; return; }
  const way = (t: number) => { const p = Math.max(0, t) ** 2.4; return { x: flag.x + 150 * (1 - p), y: flag.y - 190 * (1 - p) ** 1.25 }; };
  if (at < STAR_FALLS) {
    const t = at / STAR_FALLS, head = way(t);
    for (let i = 18; i > 0; i--) {
      const { x, y } = way(t - i * 0.009);
      starG.circle(x, y, 2.6 * (1 - i / 19)).fill({ color: 0xffe9a8, alpha: 0.34 * (1 - i / 19) * Math.min(1, t * 5) });
    }
    drawSparkleStar(starG, head.x, head.y, 3 + t * 3.5, 0xfffbeb, Math.min(1, t * 5));
    return;
  }
  const t = (at - STAR_FALLS) / STAR_GLOWS, out = 1 - (1 - t) ** 3, fade = (1 - t) ** 1.4;
  starG.circle(flag.x, flag.y, 7 + out * 16).fill({ color: 0xfde68a, alpha: 0.3 * fade }).circle(flag.x, flag.y, 4 + out * 6).fill({ color: 0xfff3c4, alpha: 0.5 * fade });
  starG.circle(flag.x, flag.y, out * 34).stroke({ color: 0xfff3c4, width: 1.4, alpha: 0.7 * fade });
  for (let i = 0; i < 12; i++) {
    const turn = i * 2.4, reach = (14 + ((i * 7) % 20)) * out;
    drawSparkleStar(starG, flag.x + Math.cos(turn) * reach, flag.y + Math.sin(turn) * reach * 0.8 + 10 * t * t, 1.1 + (i % 3) * 0.6, i % 2 ? 0xfef08a : 0xfffbeb, fade);
  }
}

export function moveReactions(garden: Garden, dt: number) {
  moveStar(garden, dt);
  const { fogG, lanternLayer, lanterns, bloomG, elapsed } = garden;
  const motion = garden.reducedMotion.matches ? 0 : 1;
  // Both come and go slowly, so that the fog lifts in front of the player.
  const ease = Math.min(1, dt * 0.9);
  fogG.alpha += ((garden.state.fog ? 1 : 0) - fogG.alpha) * ease;
  fogG.x = Math.sin(elapsed * 0.12) * 18 * motion;
  lanternLayer.alpha += ((garden.state.lanterns ? 1 - garden.wilt : 0) - lanternLayer.alpha) * ease;
  lanterns.forEach((g, i) => {
    const phase = i * 1.9;
    g.position.set(
      36 + ((i * 47) % (W - 72)) + Math.sin(elapsed * 0.21 + phase) * 24 * motion,
      92 + ((i * 37) % 112) + Math.cos(elapsed * 0.33 + phase * 1.7) * 11 * motion,
    );
    g.alpha = 0.72 + 0.28 * Math.sin(elapsed * 1.3 + phase);
  });

  bloomG.clear();
  if (garden.bloom <= 0) return;
  garden.bloom = Math.max(0, garden.bloom - dt / BLOOM_SECONDS);
  const age = 1 - garden.bloom, fade = Math.min(1, age * 6, garden.bloom * 2);
  const reach = Math.max(34, garden.art.reach);
  if (motion) {
    for (const delay of [0, 0.18]) {
      const t = age - delay;
      if (t > 0) bloomG.ellipse(0, 0, 10 + t * 90, (10 + t * 90) * 0.28).stroke({ color: garden.palette.foliageLight, width: 1.6, alpha: garden.bloom * 0.8 });
    }
  }
  for (let i = 0; i < 18; i++) {
    const side = Math.sin(i * 2.4), rise = motion * age * (26 + (i % 5) * 9);
    drawSparkleStar(bloomG, side * reach, -8 - ((i * 29) % 70) - rise, 2 + (i % 3) * 0.8, i % 2 ? 0xfef08a : 0xfffbeb, fade * 0.95);
  }
}
