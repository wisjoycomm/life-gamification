/** An owl that visits now and then: often in the night, rarely by day. A tap sends it away. */
import { lerpColor } from "./garden-palette";
import { HERO_X, HERO_Y, type Garden } from "./garden-scene";
import { wonderWorldPoint } from "./garden-wonder-shapes";

/** Seconds that the owl takes to fly off. */
const FLIGHT = 1.4;

/** The visit that is going on after `elapsed` seconds in the garden, if the owl is there. */
export function owlVisit(elapsed: number, night: boolean) {
  const [first, period, stay] = night ? [5, 48, 24] : [30, 140, 16];
  const t = elapsed - first;
  if (t < 0 || t % period >= stay) return null;
  return { cycle: Math.floor(t / period), since: t % period, stay };
}

/** Where it sits, seen from the foot of the tree: low in the crown, or on a post beside a young tree. */
function perch(garden: Garden): { x: number; y: number; post: boolean } {
  const { clumps } = garden.art;
  if (garden.visualM < 0.45 || clumps.length === 0) return { x: 58, y: -6, post: true };
  const clump = clumps.reduce((best, next) => (next.x + next.y * 0.6 > best.x + best.y * 0.6 ? next : best));
  const [x, y] = wonderWorldPoint(clump.x + clump.r * 0.45, clump.y + clump.r * 0.35, garden.treeBody.rotation);
  return { x, y, post: false };
}

/** Draws the owl with its feet at 0, 0. */
function drawOwl(garden: Garden, blink: boolean, flap: number) {
  const g = garden.owlG;
  const shade = (color: number) => lerpColor(color, 0x1c2538, (1 - garden.currentCelestial.daylight) * 0.3);
  const body = shade(0x7a5638), dark = shade(0x54391f), belly = shade(0xe2cda6);
  g.clear();
  if (flap !== 0) {
    g.moveTo(-3, -8).quadraticCurveTo(-15, -12 - flap * 7, -17, -6 - flap * 9).quadraticCurveTo(-10, -5, -3, -4).fill(dark)
      .moveTo(3, -8).quadraticCurveTo(15, -12 - flap * 7, 17, -6 - flap * 9).quadraticCurveTo(10, -5, 3, -4).fill(dark);
  }
  // A pale edge sets it off against a brown crown.
  const edge = { color: belly, width: 0.6, alpha: 0.7 };
  g.ellipse(0, -6.5, 5.6, 7).fill(body).stroke(edge)
    .ellipse(0, -5, 3.6, 4.8).fill(belly)
    .poly([-5.4, -11, -4.6, -17, -1.5, -13.5]).fill(dark)
    .poly([5.4, -11, 4.6, -17, 1.5, -13.5]).fill(dark)
    .ellipse(0, -11.5, 5.6, 4.6).fill(body).stroke(edge);
  for (const side of [-1, 1]) {
    g.circle(side * 2.3, -11.6, 2.3).fill(belly);
    if (blink) g.moveTo(side * 2.3 - 1.4, -11.6).lineTo(side * 2.3 + 1.4, -11.6).stroke({ color: dark, width: 0.8, cap: "round" });
    else g.circle(side * 2.3, -11.6, 1.45).fill(0xf2b134).circle(side * 2.3, -11.6, 0.8).fill(0x2a1c10);
  }
  g.poly([-0.9, -10, 0.9, -10, 0, -8]).fill(0xd98a2b);
  for (const fx of [-2.2, 2.2]) g.moveTo(fx, 0.2).lineTo(fx, 1.6).stroke({ color: 0xd98a2b, width: 1, cap: "round" });
}

export function moveOwl(garden: Garden) {
  const { owlG, owlPostG, elapsed } = garden;
  const night = garden.currentCelestial.daylight < 0.35;
  const visit = garden.wilt >= 1 ? null : owlVisit(elapsed, night);
  const gone = garden.owlGoneAt !== null ? elapsed - garden.owlGoneAt : null;
  if (!visit || (gone !== null && visit.cycle !== garden.owlGoneCycle)) garden.owlGoneAt = null;
  const flying = garden.owlGoneAt !== null && gone !== null ? gone / FLIGHT : null;
  owlG.visible = Boolean(visit) && (flying === null || flying < 1);
  owlPostG.visible = false;
  if (!visit || !owlG.visible) return;

  const spot = perch(garden);
  const fade = Math.min(1, visit.since * 1.2, (visit.stay - visit.since) * 1.2) * (1 - garden.wilt);
  const move = garden.reducedMotion.matches || flying === null ? 0 : flying;
  drawOwl(garden, visit.since % 4.3 < 0.16, move ? Math.sin(elapsed * 22) : 0);
  owlG.position.set(spot.x + move * 70, spot.y - move * move * 90);
  owlG.rotation = flying === null && Math.sin(visit.since * 0.8) > 0.82 ? 0.16 : 0;
  owlG.alpha = flying === null ? fade : 1 - flying;
  if (spot.post) {
    owlPostG.visible = true;
    owlPostG.alpha = fade;
    owlPostG.clear().roundRect(spot.x - 2.4, spot.y + 1.2, 4.8, -spot.y + 8, 1.5).fill(garden.palette.mound)
      .roundRect(spot.x - 5, spot.y + 0.6, 10, 2.4, 1).fill(garden.palette.moundHighlight);
  }
}

/** A tap on the owl sends it away. Takes a point of the picture on the page. */
export function tapOwl(garden: Garden, localX: number, localY: number): boolean {
  const { owlG, scene } = garden;
  if (!owlG.visible || garden.owlGoneAt !== null) return false;
  const x = (localX - scene.position.x) / scene.scale.x - HERO_X;
  const y = (localY - scene.position.y) / scene.scale.y - HERO_Y;
  if (Math.hypot(x - owlG.position.x, y - (owlG.position.y - 8)) > 15) return false;
  garden.owlGoneAt = garden.elapsed;
  garden.owlGoneCycle = owlVisit(garden.elapsed, garden.currentCelestial.daylight < 0.35)?.cycle ?? 0;
  return true;
}
