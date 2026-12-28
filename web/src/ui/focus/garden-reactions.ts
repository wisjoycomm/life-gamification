/** What moves in the garden in answer to the character: lantern fireflies, fog, and the glow after a session. */
import { W, type Garden } from "./garden-scene";
import { drawSparkleStar } from "./garden-shapes";

/** Seconds that the glow after a session lasts. */
const BLOOM_SECONDS = 3.5;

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

export function moveReactions(garden: Garden, dt: number) {
  const { fogG, lanternLayer, lanterns, bloomG, elapsed } = garden;
  const motion = garden.reducedMotion.matches ? 0 : 1;
  // Both come and go slowly, so that the fog lifts in front of the player.
  const ease = Math.min(1, dt * 0.9);
  fogG.alpha += ((garden.state.fog ? 1 : 0) - fogG.alpha) * ease;
  fogG.x = Math.sin(elapsed * 0.12) * 18 * motion;
  lanternLayer.alpha += ((garden.state.lanterns && !garden.state.withered ? 1 : 0) - lanternLayer.alpha) * ease;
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
