/** How the birds of the garden look: painted in soft layers of feathers, like the tree, without outlines. Their plans are in visits.ts. */
import type { Graphics } from "pixi.js";
import { clamp, lerpColor } from "./garden-palette";
import { isOwl, type Act, type Guest } from "./visits";

type Songbird = Exclude<Guest, "owl" | "barnOwl">;
type Plumage = {
  back: number; /** The long feathers of the wing and the tail. */ quill: number; /** The short ones that cover them. */ cover: number; belly: number; breast: number; head: number; beak: number; leg: number;
  /** A light patch on the wing. */ patch?: number; tail: number; tailTip?: number; /** From shoulder to tip. */ span: number; bill: number; size: number; bars?: number;
};
const BIRDS: Record<Guest, Plumage> = {
  sparrow: { back: 0x9c7350, quill: 0x5d4432, cover: 0x8d5f3e, belly: 0xe4dac7, breast: 0xd9ccb4, head: 0x8a5233, beak: 0x3a312b, leg: 0xb58a6c, patch: 0xe9dcc2, tail: 5.4, span: 10.5, bill: 1.5, size: 0.84 },
  bulbul: { back: 0x7c6552, quill: 0x544337, cover: 0x6d5747, belly: 0xefe7da, breast: 0xf4eee4, head: 0x2c2725, beak: 0x2a2523, leg: 0x4a403a, tail: 7.6, tailTip: 0xf1e9dc, span: 11.5, bill: 1.9, size: 0.92 },
  magpie: { back: 0x2b3038, quill: 0x24506f, cover: 0x2f6c8c, belly: 0xf1eee6, breast: 0x2a2f37, head: 0x262a32, beak: 0x24272d, leg: 0x30333a, patch: 0xf1eee6, tail: 11, span: 13, bill: 2.3, size: 0.98 },
  kingfisher: { back: 0x2c9cc4, quill: 0x1d5f88, cover: 0x2783ab, belly: 0xd98345, breast: 0xe0935a, head: 0x2a7ea6, beak: 0x35302f, leg: 0xc8603c, patch: 0x9fdcea, tail: 3.4, span: 10, bill: 5, size: 0.88 },
  robin: { back: 0x8b7c62, quill: 0x62543f, cover: 0x7b6c53, belly: 0xefe8da, breast: 0xd9763c, head: 0x85765c, beak: 0x4a3c30, leg: 0x94705a, tail: 5, span: 10, bill: 1.5, size: 0.82 },
  owl: { back: 0x86684a, quill: 0x6b5038, cover: 0x94754f, belly: 0xd9c6a3, breast: 0xc9b088, head: 0x86684a, beak: 0xb9a06a, leg: 0xc9b088, patch: 0xe3d3b0, tail: 4.6, span: 15, bill: 1, size: 1, bars: 0x473422 },
  barnOwl: { back: 0xc8a063, quill: 0xd2b27a, cover: 0xbd945a, belly: 0xf6efe0, breast: 0xf3e6cc, head: 0xc8a063, beak: 0xe3d2b4, leg: 0xe6d8bd, tail: 4.4, span: 16, bill: 1, size: 1, bars: 0x94724a },
};
export const birdSize = (guest: Guest) => BIRDS[guest].size;

export type BirdPose = {
  /** Where the beat of its wings is, in turns of a circle. Null while it stands. */
  beat: number | null;
  /** 0 beats, 1 holds its wings out and glides. */
  glide?: number;
  /** 0 to 1: brakes with its tail open and its legs to the ground. */
  brake?: number;
  /** In the air: 1 holds its wings up, as it does when it touches the ground. */
  raised?: number;
  /** In the air: how far its body is turned, and the nose up when it is below 0. */
  pitch?: number;
  /** On its feet: 1 to 0 after it landed and 0 to 1 before it leaves, its wings open. */
  unfold?: number;
  /** 0 to 1: how far it has sunk into its feathers to rest. */
  settled?: number;
  act: Act | null; t: number; twig?: boolean; berry?: boolean; seed: number;
  /** 0 to 1: how far it opens its beak without a song. */
  gape?: number; chick?: boolean;
};
type Shade = (color: number) => number;

/**
 * Turns and moves what is drawn until the next restore(). In Pixi translateTransform() and its like work on the picture as it is so
 * far and not on what comes, the other way round than on a canvas: with them a bird that looks back also flies to the other side.
 */
const at = (g: Graphics, x: number, y: number, turn = 0, wide = 1, high = 1) =>
  g.save().transform(Math.cos(turn) * wide, Math.sin(turn) * wide, -Math.sin(turn) * high, Math.cos(turn) * high, x, y);
/** The middle of its body: a bird that raises itself turns around it. */
const MIDDLE = -6.3;
type Ink = (color: number, alpha?: number) => { color: number; alpha: number };

const DARK = 0x17141a, LIGHT = 0xfff6e2;
/** Pixi makes shapes smaller but leaves their lines as thick as they were, so a small bird asks for thin ones. */
let pen = 1;

/** A chick is pale and has hardly any tail. */
function lookOf(guest: Guest, { chick }: BirdPose): Plumage {
  const look = BIRDS[guest], down = (color: number) => lerpColor(color, 0xd8c3a0, 0.42);
  return chick ? { ...look, back: down(look.back), cover: down(look.cover), head: down(look.head), breast: down(look.breast), beak: 0xd9a04a, tail: 2.2, span: look.span * 0.74 } : look;
}

/** One feather from its root to its tip. */
function feather(g: Graphics, x: number, y: number, tx: number, ty: number, w: number, paint: { color: number; alpha: number }) {
  const len = Math.hypot(tx - x, ty - y) || 1, nx = -(ty - y) / len * w, ny = (tx - x) / len * w, mx = x + (tx - x) * 0.72, my = y + (ty - y) * 0.72;
  g.moveTo(x + nx * 0.5, y + ny * 0.5).quadraticCurveTo(mx + nx * 1.1, my + ny * 1.1, tx + nx * 0.25, ty + ny * 0.25)
    .quadraticCurveTo(tx + (tx - x) / len * w * 0.35, ty + (ty - y) / len * w * 0.35, tx - nx * 0.25, ty - ny * 0.25)
    .quadraticCurveTo(mx - nx * 1.1, my - ny * 1.1, x - nx * 0.5, y - ny * 0.5).fill(paint);
}

type Vec = [x: number, up: number, out: number];
const ARM = 6, HAND = 8;

/**
 * A wing in the air: an arm, a hand that follows it late, and the long feathers that fan out from both. It is worked out in
 * space and then put on the picture, so that it gets short when it points at the player. `side` 1 is the near one.
 */
function drawWing(g: Graphics, guest: Guest, look: Plumage, side: 1 | -1, arm: number, hand: number, spread: number, ink: Ink, x0: number, y0: number) {
  const far = side < 0, paint = (color: number, alpha = 1) => ink(far ? lerpColor(color, 0x1b2230, 0.3) : color, alpha), span = look.span * (0.72 + 0.28 * spread), owl = look.bars !== undefined;
  const view = ([x, up, out]: Vec): [number, number] => [x0 + x - out * 0.3 * side, y0 - up + out * 0.36 * side];
  const armTo: Vec = [0.1 + 0.16 * spread, Math.sin(arm), Math.cos(arm)], handTo: Vec = [-0.62 + 0.42 * spread, Math.sin(hand), Math.cos(hand)];
  const add = (a: Vec, b: Vec, k: number): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const wrist = add([0, 0, 0], armTo, span * 0.4), wide = owl ? 1.25 : 1;
  const quills = Array.from({ length: ARM + HAND }, (_, i) => {
    const onHand = i >= ARM, k = onHand ? (i - ARM) / (HAND - 1) : i / ARM;
    const root = onHand ? add(wrist, handTo, span * 0.24 * k) : add([0, 0, 0], armTo, span * 0.4 * k), fan = onHand ? (0.16 + 0.84 * k) ** 1.15 : 0.08 * k;
    const way: Vec = [-(1 - fan) + handTo[0] * fan, -0.1 * (1 - fan) + handTo[1] * fan, 0.06 + handTo[2] * fan], len = Math.hypot(...way) || 1;
    const long = (onHand ? span * (0.44 + 0.16 * Math.sin(k * 2.4)) : span * (0.33 + 0.06 * k)) * wide * (owl && onHand ? 0.86 : 1);
    return { root, at: (part: number) => view(add(root, way, long * part / len)), long };
  });
  const width = look.span * (owl ? 0.095 : 0.078);
  // From the tip of the wing to the body, so that each feather lies on the one further out.
  for (let i = quills.length - 1; i >= 0; i--) {
    const { root, at } = quills[i], [rx, ry] = view(root), [tx, ty] = at(1), tone = lerpColor(look.quill, i % 2 ? DARK : look.cover, i % 2 ? 0.1 : 0.16);
    feather(g, rx, ry, tx, ty, width, paint(lerpColor(tone, DARK, (i / quills.length) ** 2 * (owl ? 0.1 : 0.3))));
    const [hx, hy] = at(0.45), [ex, ey] = at(0.94);
    g.moveTo(hx, hy).lineTo(ex, ey).stroke({ ...paint(lerpColor(look.quill, LIGHT, 0.42), 0.34), width: pen * 0.22, cap: "round" });
  }
  if (look.bars !== undefined) for (const part of [0.56, 0.76, 0.93]) {
    quills.forEach(({ at }, i) => { const [x, y] = at(part); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke({ ...paint(look.bars, 0.34), width: pen * 0.62, cap: "round", join: "round" });
  }
  // The short feathers in two rows, and the front edge that catches the light.
  for (const [part, color] of [[0.56, lerpColor(look.cover, look.quill, 0.35)], [0.33, look.cover]] as const) {
    const [sx, sy] = view([0.8, 0, 0]);
    g.moveTo(sx, sy).lineTo(...view(wrist)).lineTo(...view(quills[quills.length - 1].root));
    for (let i = quills.length - 1; i >= 0; i--) {
      const [x, y] = quills[i].at(part), [nx, ny] = quills[Math.max(0, i - 1)].at(part * 0.9);
      g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    g.closePath().fill(paint(color));
  }
  if (look.patch !== undefined) {
    // Light tips on the short feathers: a line of small strokes, a broad one for a magpie.
    const broad = guest === "magpie";
    for (let i = 1; i < ARM + 2; i++) { const [x, y] = quills[i].at(0.5), [ex, ey] = quills[i].at(broad ? 0.66 : 0.55); g.moveTo(x, y).lineTo(ex, ey).stroke({ ...paint(look.patch, broad ? 0.85 : owl ? 0.26 : 0.5), width: pen * width * 1.3, cap: "round" }); }
  }
  g.moveTo(...view([0.8, 0, 0])).quadraticCurveTo(...view(wrist), ...view(quills[quills.length - 1].root)).stroke({ ...paint(lerpColor(look.cover, LIGHT, 0.5), 0.6), width: pen * 0.42, cap: "round" });
}

/** Feathers of the tail from `x`, `y` to the back. `open` spreads them like a fan. */
function drawTail(g: Graphics, look: Plumage, x: number, y: number, angle: number, open: number, ink: Ink) {
  for (let i = 0; i < 5; i++) {
    const k = [0, 4, 1, 3, 2][i] - 2, turn = angle + k * (0.045 + open * 0.2), long = look.tail * (1 - Math.abs(k) * (look.tail > 9 ? 0.15 : 0.03)) * (1 - open * 0.08);
    const tx = x - Math.cos(turn) * long, ty = y + Math.sin(turn) * long, w = 0.62 + look.tail * 0.03;
    feather(g, x, y, tx, ty, w, ink(lerpColor(look.quill, i % 2 ? DARK : look.back, 0.2)));
    if (look.tailTip !== undefined) g.circle(tx, ty, w * 0.42).fill(ink(look.tailTip, 0.9));
    if (look.bars !== undefined) for (const part of [0.5, 0.78]) g.circle(x + (tx - x) * part, y + (ty - y) * part, 0.42).fill(ink(look.bars, 0.5));
  }
}

/** The head of a song bird in profile. `r` is its size. */
function drawHead(g: Graphics, guest: Songbird, x: number, y: number, r: number, pose: BirdPose, ink: Ink) {
  const look = lookOf(guest, pose), { act, t, seed } = pose, singing = act === "sing", open = singing ? Math.max(0, Math.sin(t * 9)) : pose.gape ?? 0;
  const p = (dx: number, dy: number): [number, number] => [x + dx * r, y + dy * r], b = look.bill;
  if (guest === "bulbul") g.moveTo(...p(-0.86, -0.3)).quadraticCurveTo(...p(-0.95, -1.5), ...p(-0.5, singing ? -2.3 : -2)).quadraticCurveTo(...p(0.1, -1.35), ...p(0.72, -0.62)).fill(ink(look.head));
  // The beak lies under the feathers of the face.
  g.moveTo(...p(0.72, -0.2)).quadraticCurveTo(x + r * 0.95 + b * 0.5, y - r * 0.16 - open * 0.5, x + r * 0.9 + b, y + r * 0.16 - open * 0.75).lineTo(...p(0.7, 0.24)).fill(ink(lerpColor(look.beak, LIGHT, 0.14)));
  g.moveTo(...p(0.7, 0.14)).lineTo(x + r * 0.86 + b * 0.9, y + r * 0.2 + open * 0.85).quadraticCurveTo(x + r * 0.9 + b * 0.3, y + r * 0.46 + open * 0.7, ...p(0.62, 0.46)).fill(ink(look.beak));
  g.ellipse(x, y, r * 1.04, r * 0.97).fill(ink(look.head));
  if (guest === "sparrow") {
    g.moveTo(...p(0.96, 0.1)).bezierCurveTo(...p(0.7, 1), ...p(-0.5, 1.15), ...p(-0.98, 0.3)).bezierCurveTo(...p(-0.5, 0.02), ...p(0.3, -0.06), ...p(0.96, 0.1)).fill(ink(0xefe8da));
    g.ellipse(...p(-0.16, 0.46), r * 0.26, r * 0.22).fill(ink(0x3a2e29, 0.85));
    g.moveTo(...p(0.98, 0.12)).quadraticCurveTo(...p(0.96, 0.9), ...p(0.34, 1.06)).quadraticCurveTo(...p(0.44, 0.5), ...p(0.6, 0.14)).fill(ink(0x332a27));
    g.moveTo(...p(0.9, 0)).quadraticCurveTo(...p(0.5, -0.14), ...p(-0.1, 0.06)).stroke({ ...ink(0x332a27, 0.75), width: pen * r * 0.14, cap: "round" });
  } else if (guest === "bulbul") {
    g.moveTo(...p(0.5, 0.96)).bezierCurveTo(...p(0.66, 0.5), ...p(0.3, 0.3), ...p(-0.2, 0.3)).bezierCurveTo(...p(-0.66, 0.34), ...p(-0.7, 0.9), ...p(-0.3, 1)).quadraticCurveTo(...p(0.1, 1.1), ...p(0.5, 0.96)).fill(ink(0xf4eee4));
    g.ellipse(...p(-0.3, 0.24), r * 0.26, r * 0.17).fill(ink(0xc8473a));
  } else if (guest === "magpie") {
    g.moveTo(...p(-0.7, -0.5)).quadraticCurveTo(...p(0, -1.06), ...p(0.66, -0.5)).stroke({ ...ink(0x6f8fb0, 0.5), width: pen * r * 0.16, cap: "round" });
  } else if (guest === "kingfisher") {
    g.moveTo(...p(0.96, 0.02)).quadraticCurveTo(...p(0.2, -0.06), ...p(-0.66, 0.16)).quadraticCurveTo(...p(-0.4, 0.66), ...p(0.2, 0.6)).quadraticCurveTo(...p(0.7, 0.5), ...p(0.96, 0.02)).fill(ink(0xd98345));
    g.ellipse(...p(-0.8, 0.34), r * 0.24, r * 0.36).fill(ink(0xf4efe2));
    g.moveTo(...p(0.84, 0.44)).quadraticCurveTo(...p(0.66, 1), ...p(0, 1.02)).quadraticCurveTo(...p(0.06, 0.66), ...p(0.84, 0.44)).fill(ink(0xf4efe2));
    g.moveTo(...p(-0.6, 0.5)).quadraticCurveTo(...p(-0.1, 0.84), ...p(0.7, 0.52)).stroke({ ...ink(0x2a7ea6), width: pen * r * 0.18, cap: "round" });
    for (const [dx, dy] of [[-0.6, -0.36], [-0.3, -0.62], [0.06, -0.44], [0.3, -0.7], [-0.72, -0.06], [-0.24, -0.26]]) g.circle(...p(dx, dy), r * 0.09).fill(ink(0x9fdcea, 0.75));
  } else {
    g.moveTo(...p(0.98, -0.34)).bezierCurveTo(...p(0.3, -0.78), ...p(-0.3, -0.2), ...p(-0.32, 0.5)).quadraticCurveTo(...p(-0.3, 0.9), ...p(0, 1)).bezierCurveTo(...p(0.6, 1), ...p(1.1, 0.6), ...p(0.98, -0.34)).fill(ink(look.breast));
    g.moveTo(...p(-0.34, 0.6)).quadraticCurveTo(...p(-0.36, -0.3), ...p(0.4, -0.62)).stroke({ ...ink(0xa9a79c, 0.55), width: pen * r * 0.2, cap: "round" });
  }
  g.moveTo(...p(-0.76, -0.46)).quadraticCurveTo(...p(-0.1, -1.02), ...p(0.64, -0.6)).stroke({ ...ink(LIGHT, 0.2), width: pen * r * 0.16, cap: "round" });
  const [ex, ey] = p(0.34, -0.14);
  if (act === "rest" || (t + seed) % 3.7 < 0.13) g.moveTo(ex - r * 0.2, ey).quadraticCurveTo(ex, ey + r * 0.16, ex + r * 0.22, ey - r * 0.02).stroke({ ...ink(DARK, 0.9), width: pen * r * 0.12, cap: "round" });
  else g.circle(ex, ey, r * 0.24).fill(ink(lerpColor(look.head, LIGHT, 0.35), 0.5)).circle(ex, ey, r * 0.19).fill(ink(0x15110f)).circle(ex + r * 0.06, ey - r * 0.07, r * 0.055).fill(ink(0xffffff, 0.9));
  if (pose.twig) {
    const [bx, by] = [x + r * 0.9 + b * 0.7, y + r * 0.25];
    g.moveTo(bx - 2.4, by + 1.1).quadraticCurveTo(bx + 0.4, by + 0.2, bx + 3.4, by - 0.9).moveTo(bx + 1.2, by).lineTo(bx + 2.5, by + 1.1).stroke({ ...ink(0x7a5836), width: pen * 0.5, cap: "round" });
  }
  if (pose.berry) g.circle(x + r * 0.9 + b, y + r * 0.3, 0.7).fill(ink(0xb8433a)).circle(x + r * 0.85 + b, y + r * 0.2, 0.2).fill(ink(LIGHT, 0.7));
}

/** The round face of an owl. `turn` -1 to 1 looks to a side. */
function drawFace(g: Graphics, guest: Guest, x: number, y: number, r: number, turn: number, pose: BirdPose, ink: Ink) {
  const look = BIRDS[guest], barn = guest === "barnOwl", { act, t, seed } = pose, cx = x + turn * r * 0.34;
  const disc = barn ? 0xfbf6ea : 0xd6c19a, rim = barn ? 0xa87f4c : 0x54402c;
  // A heart for a barn owl, two rounds that touch for the other.
  for (const s of [-1, 1]) {
    const w = r * 0.56 * clamp(1 - Math.max(0, s * turn) * 0.34, 0.5, 1), dx = s * r * 0.36;
    g.ellipse(cx + dx, y + r * 0.04, w * 1.13, r * 0.74).fill(ink(rim, 0.55));
  }
  for (const s of [-1, 1]) {
    const w = r * 0.56 * clamp(1 - Math.max(0, s * turn) * 0.34, 0.5, 1), dx = s * r * 0.36;
    g.ellipse(cx + dx, y + r * 0.04, w, r * 0.66).fill(ink(disc)).ellipse(cx + dx * 0.9, y, w * 0.62, r * 0.4).fill(ink(barn ? 0xe9d7b8 : 0xa88b62, 0.45));
  }
  if (!barn) for (const s of [-1, 1]) g.moveTo(cx + s * r * 0.06, y + r * 0.06).quadraticCurveTo(cx + s * r * 0.2, y - r * 0.5, cx + s * r * 0.74, y - r * 0.62).stroke({ ...ink(0xf0e4c8, 0.85), width: pen * r * 0.13, cap: "round" });
  const shut = act === "sing" || act === "rest" || (t + seed) % 4.3 < 0.17, eye = r * (barn ? 0.17 : 0.235);
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.37 + turn * r * 0.08, ey = y - r * 0.02, narrow = clamp(1 - Math.max(0, s * turn) * 0.3, 0.6, 1);
    if (shut) { g.moveTo(ex - eye * narrow, ey).quadraticCurveTo(ex, ey + eye * 0.8, ex + eye * narrow, ey).stroke({ ...ink(0x3b2c20, 0.9), width: pen * r * 0.08, cap: "round" }); continue; }
    g.ellipse(ex, ey, eye * 1.22 * narrow, eye * 1.22).fill(ink(0x2b1f17, 0.8));
    if (!barn) g.ellipse(ex, ey, eye * narrow, eye).fill(ink(0xd59a35)).ellipse(ex, ey - eye * 0.3, eye * 0.9 * narrow, eye * 0.55).fill(ink(0x8a5a1c, 0.4));
    g.circle(ex + turn * r * 0.03, ey, eye * (barn ? 0.9 : 0.6)).fill(ink(0x14100d)).circle(ex + eye * 0.28, ey - eye * 0.32, eye * 0.2).fill(ink(0xffffff, 0.9));
  }
  const bx = cx + turn * r * 0.1;
  g.moveTo(bx - r * 0.1, y + r * 0.1).quadraticCurveTo(bx + r * 0.02, y + r * 0.02, bx + r * 0.1, y + r * 0.1).quadraticCurveTo(bx + r * 0.1, y + r * 0.34, bx, y + r * 0.48).quadraticCurveTo(bx - r * 0.1, y + r * 0.34, bx - r * 0.1, y + r * 0.1).fill(ink(look.beak));
}

/** Three small waves that leave the beak. */
function drawSong(g: Graphics, x: number, y: number, t: number, ink: Ink) {
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.9 + i / 3) % 1;
    g.moveTo(x + Math.cos(-0.75) * (2.5 + p * 8), y + Math.sin(-0.75) * (2.5 + p * 8)).arc(x, y, 2.5 + p * 8, -0.75, 0.35).stroke({ ...ink(0xfff8de, (1 - p) * Math.min(1, p * 5) * 0.5), width: pen * 0.5, cap: "round" });
  }
}

const STAND = { up: 1.5, armDown: -0.5, lean: -0.5 };

/** In the air, to the right. Its body is where its feet would stand. */
function drawFlight(g: Graphics, guest: Guest, pose: BirdPose, ink: Ink) {
  const look = lookOf(guest, pose), owl = isOwl(guest), { glide = 0, brake = 0, raised = 0, pitch = 0, t } = pose, beat = (pose.beat ?? 0) * Math.PI * 2, held = 1 - glide;
  // Down fast and wide, up with the wing half closed. The hand comes after the arm.
  const still = (moving: number, up: number) => moving + (up - moving) * raised;
  const arm = still(glide * 0.62 + held * (0.22 + Math.sin(beat) * 0.92), STAND.up + STAND.armDown), hand = still(glide * 0.5 + held * (0.06 + Math.sin(beat - 0.85) * 1.18), STAND.up + 0.1), rises = Math.max(0, Math.cos(beat)) * held, spread = still(1 - rises * 0.62, 0.8);
  const bob = -Math.cos(beat) * held * (owl ? 0.5 : 0.35) * (1 - raised);
  at(g, Math.sin(pitch) * MIDDLE, MIDDLE - Math.cos(pitch) * MIDDLE, pitch);
  const y = (dy: number) => dy + bob;
  drawWing(g, guest, look, -1, arm, hand, spread, ink, owl ? 2.4 : 2.8, y(-7.7));
  drawTail(g, look, -4, y(-6.1), 0.02 - brake * 0.34, 0.12 + glide * 0.22 + brake * 0.9, ink);
  // Its legs hang straight down, however far the body leans, and end where it will stand.
  if (brake > 0.05) for (const dx of [-0.9, 0.9]) {
    const down = (x: number, yy: number): [number, number] => [x * Math.cos(pitch) + yy * Math.sin(pitch), yy * Math.cos(pitch) - x * Math.sin(pitch)];
    const [fx, fy] = down(dx + 0.45, -MIDDLE - 0.1), x = -3.6 + dx + (fx + 3.6 - dx) * brake, fy2 = 2.2 + (fy - 2.2) * brake, [tx, ty] = down(1.25, 0.2);
    g.moveTo(-1.6 + dx, y(MIDDLE + 2.6)).lineTo(x, y(MIDDLE + fy2)).lineTo(x + tx, y(MIDDLE + fy2 + ty)).stroke({ ...ink(look.leg, Math.min(1, brake * 2)), width: pen * (owl ? 0.8 : 0.42), cap: "round", join: "round" });
  }
  const k = owl ? 1.18 : 1, by = (dy: number) => y(-6.3 + (dy + 6.3) * k);
  g.moveTo(-5.4, by(-6.5)).bezierCurveTo(-2.8, by(-8.4), 1.4, by(-9.2), 4.6, by(-9)).bezierCurveTo(6.6, by(-8.6), 6.6, by(-5.8), 5, by(-5)).bezierCurveTo(2.6, by(-3.2), -2.2, by(-3.9), -5.4, by(-5.7)).fill(ink(look.back));
  g.moveTo(6, by(-7.2)).bezierCurveTo(4.2, by(-6.9), 0.6, by(-6.2), -5.2, by(-6)).bezierCurveTo(-2.2, by(-3.9), 2.6, by(-3.2), 5, by(-5)).bezierCurveTo(5.9, by(-5.5), 6.3, by(-6.4), 6, by(-7.2)).fill(ink(look.belly));
  if (look.breast !== look.belly) g.moveTo(6, by(-7.4)).bezierCurveTo(4, by(-7.4), 2, by(-6.6), 1.6, by(-4.1)).bezierCurveTo(3.2, by(-3.7), 4.4, by(-4.4), 5, by(-5)).bezierCurveTo(5.9, by(-5.5), 6.3, by(-6.4), 6, by(-7.4)).fill(ink(look.breast));
  g.moveTo(5, by(-5)).bezierCurveTo(2.6, by(-3.2), -2.2, by(-3.9), -5.2, by(-5.9)).bezierCurveTo(-1.8, by(-4.8), 2.4, by(-4.3), 5, by(-5)).fill(ink(DARK, 0.2));
  if (owl) {
    for (let i = 0; i < 7; i++) g.moveTo(3.4 - i * 1.05, y(-5.4 + (i % 2) * 0.7)).lineTo(2.9 - i * 1.05, y(-4.8 + (i % 2) * 0.7)).stroke({ ...ink(look.bars ?? DARK, guest === "owl" ? 0.5 : 0.28), width: pen * 0.4, cap: "round" });
    g.circle(5.2, y(-8), 3.5).fill(ink(look.head));
    if (guest === "owl") for (const s of [0, 1]) g.moveTo(3 + s * 2.6, y(-10.4)).quadraticCurveTo(2.5 + s * 2.4, y(-12), 2 + s * 2.6, y(-12.6)).quadraticCurveTo(4 + s * 2.6, y(-12.1), 5 + s * 2.2, y(-11)).fill(ink(0x5f4730));
    g.moveTo(2.6, y(-9.8)).quadraticCurveTo(5, y(-12), 7.6, y(-10.2)).stroke({ ...ink(LIGHT, 0.2), width: pen * 0.6, cap: "round" });
    drawFace(g, guest, 5.7, y(-7.8), 3, 0.5, pose, ink);
  } else drawHead(g, guest as Songbird, 5.5, y(-7.9), 2.45, pose, ink);
  g.moveTo(-4.4, by(-7)).bezierCurveTo(-2, by(-8.3), 0.6, by(-8.9), 3, by(-9)).stroke({ ...ink(LIGHT, 0.24), width: pen * 0.5, cap: "round" });
  drawWing(g, guest, look, 1, arm, hand, spread, ink, owl ? 1.6 : 2, y(-7.3));
  if (pose.act === "sing") drawSong(g, 9, y(-8), t, ink);
  g.restore();
}

/** On its feet at 0, 0 and turned to the right. */
function drawStanding(g: Graphics, guest: Songbird, pose: BirdPose, ink: Ink) {
  const look = lookOf(guest, pose), { act, t, seed, unfold = 0 } = pose, asleep = act === "rest", singing = act === "sing", calm = pose.settled ?? (asleep ? 1 : 0);
  const open: Ink = (color, alpha = 1) => ink(color, alpha * clamp(unfold * 3, 0, 1)), closed: Ink = (color, alpha = 1) => ink(color, alpha * clamp(1.6 - unfold * 2.4, 0, 1));
  /** An open wing leans back from its shoulder, as it did in the air. */
  const wing = (side: 1 | -1, x: number, y: number) => {
    at(g, x, y, STAND.lean * unfold);
    drawWing(g, guest, look, side, STAND.up * unfold + STAND.armDown, STAND.up * unfold + 0.1, unfold * 0.8, open, 0, 0);
    g.restore();
  };
  const flick = asleep ? 0 : Math.max(0, Math.sin(t * 2.3 + seed)) ** 14, nod = act === "look" && Math.sin(t * 3.1 + seed) > 0.72 ? 1 : 0;
  const breath = Math.sin(t * 2.4 + seed) * 0.12, hx = 3.3 - nod * 0.3 - calm * 1.1, hy = -10.9 + nod * 0.35 + calm * 1.6 - (singing ? 0.6 : 0);
  if (unfold > 0.02) wing(-1, 2, -8.6);
  drawTail(g, look, -3.9, -4.7, 0.2 - flick * 0.34, 0.05 + unfold * 0.9, ink);
  if (!asleep) for (const dx of [-0.9, 0.9]) g.moveTo(dx, -2.3).lineTo(dx + 0.45, -0.1).moveTo(dx - 0.5, 0.15).lineTo(dx + 0.45, -0.1).lineTo(dx + 1.7, 0.1).stroke({ ...ink(look.leg), width: pen * 0.42, cap: "round", join: "round" });
  const body = () => g.moveTo(hx - 1.6, hy - 0.9).bezierCurveTo(-1.5, -10.3, -4.4, -7.4, -5.1, -4.6).bezierCurveTo(-4.4, -3, -2.6, -1.9, -0.5, -1.7).bezierCurveTo(3, -1.5, 5.5 + breath, -4.6, 5.3 + breath, -7.6).bezierCurveTo(5.3, -9.2, 5.1, -9.8, hx + 2, hy + 0.8);
  body().fill(ink(look.back));
  g.moveTo(hx + 1.9, hy + 1).bezierCurveTo(1.8, -8.6, 1, -5.4, -3.4, -2.9).bezierCurveTo(-2.4, -2, -1.4, -1.8, -0.5, -1.7).bezierCurveTo(3, -1.5, 5.5 + breath, -4.6, 5.3 + breath, -7.6).bezierCurveTo(5.3, -9.2, 5.1, -9.6, hx + 1.9, hy + 1).fill(ink(look.belly));
  if (look.breast !== look.belly) g.moveTo(hx + 2, hy + 0.8).bezierCurveTo(2, -9, 1.2, -7, 1.3, -5.3).bezierCurveTo(2.6, -4.2, 4.2, -4.6, 5, -6).bezierCurveTo(5.6, -8.4, 5.2, -9.6, hx + 2, hy + 0.8).fill(ink(look.breast));
  // Round: a light breast, a dark belly, some loose down.
  g.ellipse(3.6, -7.2, 1.3, 1.9).fill(ink(LIGHT, 0.14));
  g.moveTo(5, -5.6).bezierCurveTo(4, -2.8, 1.8, -1.5, -0.5, -1.7).bezierCurveTo(-2.4, -1.8, -3.4, -2.6, -4, -3.4).bezierCurveTo(-1, -2.5, 2.8, -2.8, 5, -5.6).fill(ink(DARK, 0.2));
  for (let i = 0; i < 6; i++) { const x = 3.9 - (i % 3) * 0.9 - i * 0.2, y = -7.3 + i * 0.75; g.moveTo(x, y).quadraticCurveTo(x - 0.1, y + 0.5, x - 0.5, y + 0.8).stroke({ ...ink(lerpColor(look.belly, look.back, 0.5), 0.32), width: pen * 0.26, cap: "round" }); }
  drawHead(g, guest, hx, hy, 2.62, pose, ink);
  // The folded wing: long feathers over the tail, and the short ones on top of them.
  if (unfold < 0.66) {
    for (let i = 0; i < 6; i++) feather(g, 0.9 - i * 0.16, -6.3 - i * 0.34, -6.3 + i * 0.95, -3.5 - i * 0.42 - flick * 0.4, 0.86, closed(lerpColor(look.quill, i % 2 ? look.cover : DARK, i % 2 ? 0.25 : 0.14)));
    for (let i = 1; i < 6; i++) g.moveTo(-1.4 - i * 0.1, -5.3 - i * 0.3).lineTo(-5.4 + i * 0.95, -3.7 - i * 0.42).stroke({ ...closed(lerpColor(look.quill, LIGHT, 0.5), 0.45), width: pen * 0.2, cap: "round" });
    g.moveTo(2.3, -8.7).bezierCurveTo(2.9, -6.6, 1.2, -4.9, -1.2, -5).bezierCurveTo(-2.6, -5.3, -2.9, -6.6, -2.2, -7.5).bezierCurveTo(-1.2, -8.7, 1, -9.3, 2.3, -8.7).fill(closed(look.cover));
    for (let i = 0; i < 7; i++) { const x = 1.3 - (i % 4) * 1, y = -7.6 + Math.floor(i / 4) * 1.15 + (i % 2) * 0.2; g.moveTo(x + 0.45, y).quadraticCurveTo(x, y + 0.7, x - 0.5, y + 0.1).stroke({ ...closed(lerpColor(look.cover, LIGHT, 0.45), 0.5), width: pen * 0.2, cap: "round" }); }
    if (look.patch !== undefined) g.moveTo(1.6, -5.9).quadraticCurveTo(0, -4.9, -2, -5.4).stroke({ ...closed(look.patch, 0.85), width: pen * (guest === "magpie" ? 1.1 : 0.5), cap: "round" });
  }
  g.moveTo(-3.9, -6.7).bezierCurveTo(-2.6, -8.7, -0.6, -9.9, 1, -10.5).stroke({ ...ink(LIGHT, 0.2), width: pen * 0.45, cap: "round" });
  if (unfold > 0.02) wing(1, 1, -8.4);
  if (singing) drawSong(g, hx + 4.4, hy, t, ink);
}

/** An owl looks at the player. Its head goes over into its body without a neck. */
function drawOwlStanding(g: Graphics, guest: Guest, pose: BirdPose, ink: Ink) {
  const look = BIRDS[guest], { act, t, seed, unfold = 0 } = pose, barn = guest === "barnOwl", puff = act === "sing" ? Math.max(0, Math.sin(t * 4)) * 0.5 : Math.sin(t * 1.6 + seed) * 0.12;
  // It turns its head slowly, waits, and turns it back.
  const turn = act === "look" ? clamp(Math.sin(t * 0.75 + seed) * 2.4, -1, 1) : 0, hy = -11.4 - puff * 0.3, w = 4.9 + puff;
  if (unfold > 0.02) for (const s of [-1, 1]) {
    at(g, 0, 0, 0, s);
    drawWing(g, guest, { ...look, span: look.span * 0.9 }, 1, 1.2 * unfold - 0.3, 1.3 * unfold - 0.1, unfold * 0.5, ink, -2.6, -8.6);
    g.restore();
  }
  for (const dx of [-0.8, 0, 0.8]) feather(g, dx, -3.4, dx * 1.4, 0.7, 0.8, ink(lerpColor(look.quill, DARK, 0.2)));
  g.moveTo(-3.4, -12).bezierCurveTo(-w - 0.8, -9.4, -w - 0.5, -3.4, -2.3, -0.7).quadraticCurveTo(0, 0.1, 2.3, -0.7).bezierCurveTo(w + 0.5, -3.4, w + 0.8, -9.4, 3.4, -12).fill(ink(look.back));
  g.moveTo(-2.7, -9.6).bezierCurveTo(-3.7, -6.4, -3.1, -2.4, -1.5, -0.8).quadraticCurveTo(0, -0.3, 1.5, -0.8).bezierCurveTo(3.1, -2.4, 3.7, -6.4, 2.7, -9.6).fill(ink(look.belly));
  g.moveTo(-2.9, -3.8).bezierCurveTo(-2.5, -2, -1.9, -1, -1.5, -0.8).quadraticCurveTo(0, -0.3, 1.5, -0.8).bezierCurveTo(1.9, -1, 2.5, -2, 2.9, -3.8).quadraticCurveTo(0, -1.4, -2.9, -3.8).fill(ink(DARK, 0.16));
  // Streaks on its breast, in rows that get narrow to the bottom.
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - (row % 2); i++) {
    const x = (i - (3 - (row % 2)) / 2) * (1.5 - row * 0.16), y = -7.6 + row * 1.6;
    if (barn) g.circle(x, y, 0.2).fill(ink(0x8a6a44, 0.55));
    else g.moveTo(x, y - 0.5).quadraticCurveTo(x + 0.34, y + 0.1, x, y + 0.75).quadraticCurveTo(x - 0.34, y + 0.1, x, y - 0.5).fill(ink(0x5a4330, 0.75));
  }
  for (const s of [-1, 1]) {
    // A folded wing on each side, its feathers laid over each other.
    g.moveTo(s * 3, -9.6).bezierCurveTo(s * (w + 1), -8.4, s * (w + 0.5), -3.6, s * 2.5, 0.1).bezierCurveTo(s * 2.5, -3, s * 3.6, -5.8, s * 3, -9.6).fill(ink(lerpColor(look.cover, DARK, 0.1)));
    for (let i = 0; i < 4; i++) feather(g, s * (w - 0.6 - i * 0.1), -5.8 + i * 0.5, s * (3.5 - i * 0.34), -1.6 + i * 0.6, 0.55, ink(lerpColor(look.quill, i % 2 ? LIGHT : DARK, 0.12)));
    for (let i = 0; i < 4; i++) g.ellipse(s * (w - 0.9 - (i % 2) * 0.7), -8.2 + i * 1, 0.36, 0.24).fill(ink(look.patch ?? LIGHT, 0.6));
    if (act !== "rest") for (const dx of [-0.6, 0.1, 0.8]) g.moveTo(s * 1.5, -0.7).lineTo(s * 1.5 + dx, 0.5).stroke({ ...ink(look.leg), width: pen * 0.62, cap: "round" });
  }
  const tilt = turn * 0.5;
  if (!barn) for (const s of [-1, 1]) g.moveTo(s * 1.4 + tilt, hy - 2.7).quadraticCurveTo(s * 2.5 + tilt, hy - 4, s * 3.5 + tilt, hy - 4.9).quadraticCurveTo(s * 4.1 + tilt, hy - 2.6, s * 3.7 + tilt, hy - 0.8).fill(ink(0x6a5038));
  g.ellipse(tilt * 0.6, hy, 4.35, 3.75).fill(ink(look.head));
  g.moveTo(-3 + tilt, hy - 2.1).quadraticCurveTo(tilt, hy - 4.4, 3 + tilt, hy - 2.1).stroke({ ...ink(LIGHT, 0.18), width: pen * 0.7, cap: "round" });
  for (let i = 0; i < 5; i++) g.circle(tilt + (i - 2) * 1, hy - 2.9 + Math.abs(i - 2) * 0.26, 0.22).fill(ink(barn ? 0x8a6a44 : 0x4d3a28, 0.5));
  drawFace(g, guest, tilt * 0.8, hy + 0.2, 3.5, turn, pose, ink);
  if (act === "sing") drawSong(g, 5.4, hy + 1, t * 0.6, ink);
}

/** Paints one bird with its feet at 0, 0. It looks to the right, or out of the picture when it is an owl that stands. */
export function drawBird(g: Graphics, guest: Guest, pose: BirdPose, shade: Shade = (color) => color, fade = 1) {
  const ink: Ink = (color, alpha = 1) => ({ color: shade(color), alpha: alpha * fade });
  if (pose.beat !== null) drawFlight(g, guest, pose, ink);
  else if (isOwl(guest)) drawOwlStanding(g, guest, pose, ink);
  else drawStanding(g, guest as Songbird, pose, ink);
}

/** A bird of another picture, such as the one on a nest: as large as `scale` says, at `x`, `y`. */
export function drawBirdAt(g: Graphics, guest: Guest, pose: BirdPose, { x, y, scale, width = 1, turn = 0, alpha = 1, shade }: { x: number; y: number; scale: number; /** 1 looks to the right, -1 to the left, and less than that turns round. */ width?: number; turn?: number; alpha?: number; shade?: Shade }) {
  pen = scale;
  at(g, x, y, turn, scale * width, scale);
  drawBird(g, guest, pose, shade, alpha);
  g.restore();
  pen = 1;
}

/** The head and the shoulders of an owl in a hole that is `rx` by `ry` around `x`, `y`. */
export function drawOwlInHole(g: Graphics, x: number, y: number, rx: number, ry: number, pose: BirdPose, turn: number, shade: Shade) {
  const ink: Ink = (color, alpha = 1) => ({ color: shade(color), alpha }), look = BIRDS.owl, r = rx * 0.74, hy = y - ry * 0.12, hx = x + turn * rx * 0.1;
  pen = rx / 5;
  // Its breast fills the lower half of the hole.
  const arc = (from: number) => { for (let i = 0; i <= 12; i++) { const a = from + (Math.PI - 2 * from) * (i / 12); if (i) g.lineTo(x + Math.cos(a) * rx * 0.94, y + Math.sin(a) * ry * 0.94); else g.moveTo(x + Math.cos(a) * rx * 0.94, y + Math.sin(a) * ry * 0.94); } return g.closePath(); };
  arc(0.12).fill(ink(look.back));
  arc(0.5).fill(ink(lerpColor(look.belly, look.back, 0.35)));
  for (let i = 0; i < 5; i++) { const sx = x + (i - 2) * rx * 0.24, sy = y + ry * (i % 2 ? 0.74 : 0.62); g.moveTo(sx, sy).lineTo(sx, sy + ry * 0.07).stroke({ ...ink(0x5a4330, 0.55), width: pen * 0.26, cap: "round" }); }
  for (const s of [-1, 1]) g.moveTo(hx + s * r * 0.3, hy - r * 0.66).quadraticCurveTo(hx + s * r * 0.66, hy - r * 0.95, hx + s * r * 0.84, hy - r * 1.14).quadraticCurveTo(hx + s * r * 1, hy - r * 0.6, hx + s * r * 0.9, hy - r * 0.2).fill(ink(0x6a5038));
  g.ellipse(hx, hy, r, r * 0.87).fill(ink(look.head));
  g.moveTo(hx - r * 0.66, hy - r * 0.5).quadraticCurveTo(hx, hy - r * 1.04, hx + r * 0.66, hy - r * 0.5).stroke({ ...ink(LIGHT, 0.18), width: pen * 0.7, cap: "round" });
  drawFace(g, "owl", hx, hy + r * 0.05, r * 0.82, turn, pose, ink);
  // The shadow of the hole falls on its head.
  g.ellipse(x, y - ry * 0.8, rx * 0.72, ry * 0.3).fill({ color: shade(0x17100b), alpha: 0.35 });
  pen = 1;
}
