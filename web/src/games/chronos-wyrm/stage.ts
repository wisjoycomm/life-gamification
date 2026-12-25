import { Application, Container, Graphics, GraphicsContext, Text } from "pixi.js";
import "pixi.js/unsafe-eval";
import type { Exchange, RaidFight, Stance } from "../../store/raid";

const WIDTH = 640, HEIGHT = 340;
const CLOCK = { x: 398, y: 158, r: 118 };
const HERO = { x: 92, y: 292 };
const GROUND = 300;
const NIGHT = 0x1d2023, INK = 0x2f343a, PAPER = 0xf1ebdf, GOLD = 0xbba584, EMBER = 0xf59e0b, BLOOD = 0xe11d48, SAGE = 0x85ba9f, INDIGO = 0xa5b4fc;
const FRIENDS = [INDIGO, 0xf0abfc, EMBER, 0x7dd3fc, 0xfda4af, 0xbef264, 0xfcd34d];

type Point = { x: number; y: number };

/** Where the body runs, from the neck around the clock to the tail. */
const COIL: Point[] = [
  { x: 300, y: 262 }, { x: 392, y: 286 }, { x: 492, y: 262 }, { x: 548, y: 188 }, { x: 532, y: 100 }, { x: 466, y: 48 }, { x: 382, y: 36 }, { x: 306, y: 66 }, { x: 290, y: 118 },
];
const RAISED = [{ x: 212, y: 112 }, { x: 236, y: 152 }, { x: 250, y: 206 }, ...COIL];
const LYING = [{ x: 178, y: 284 }, { x: 214, y: 286 }, { x: 256, y: 280 }, ...COIL];

/** A smooth line through all points, in steps of about one pixel. */
function curve(points: readonly Point[]): Point[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  const line: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.ceil(Math.hypot(c.x - b.x, c.y - b.y));
    for (let n = 0; n < steps; n++) {
      const t = n / steps;
      const mix = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3);
      line.push({ x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) });
    }
  }
  return line;
}

interface Segment { shape: Graphics; raised: Place; lying: Place; far: number; size: number }
type Place = Point & { angle: number };

/** Paper disks along the spine. Each keeps its shape, so a frame only moves them. */
function buildBody(back: Container, front: Container): Segment[] {
  const disk = new GraphicsContext()
    .poly([-9, -17, 1, -34, 10, -17]).fill(INK).stroke({ color: PAPER, width: 1.6, alpha: 0.85 })
    .circle(0, 0, 20).fill(INK).stroke({ color: PAPER, width: 1.8, alpha: 0.85 })
    .ellipse(0, 11, 11, 7).fill({ color: GOLD, alpha: 0.5 })
    .moveTo(-13, -9).quadraticCurveTo(0, -20, 13, -9).stroke({ color: PAPER, width: 1.2, alpha: 0.35 });
  const line = curve(RAISED), fallen = curve(LYING), length = line.length;
  const place = (of: Point[], far: number): Place => {
    const i = Math.round(far * (of.length - 1));
    const next = of[Math.min(of.length - 1, i + 2)], before = of[Math.max(0, i - 2)];
    return { ...of[i], angle: Math.atan2(before.y - next.y, before.x - next.x) };
  };
  const segments: Segment[] = [];
  for (let i = 0; i < length - 2;) {
    const far = i / length;
    const size = far < 0.18 ? 0.6 + far * 2.6 : far < 0.45 ? 1.07 : 1.07 - ((far - 0.45) / 0.55) * 0.92;
    segments.push({ shape: new Graphics(disk), raised: place(line, far), lying: place(fallen, far), far, size });
    i += Math.max(3, Math.round(size * 12));
  }
  for (const segment of segments.toReversed()) (segment.far > 0.56 ? back : front).addChild(segment.shape);
  return segments;
}

function buildHead() {
  const head = new Container();
  const jaw = new Graphics()
    .poly([6, 6, -24, 9, -50, 9, -57, 13, -34, 21, -6, 21, 12, 14]).fill(INK).stroke({ color: PAPER, width: 1.8, join: "round" });
  for (const x of [-48, -39, -30]) jaw.poly([x - 3, 9, x, 2, x + 3, 9]).fill(PAPER);
  jaw.position.set(-2, 0);
  const horns = new Graphics();
  for (const [dx, dy, fill] of [[10, -2, 0x24282c], [0, 0, INK]] as const) {
    horns.moveTo(-2 + dx, -18 + dy).quadraticCurveTo(22 + dx, -46 + dy, 58 + dx, -44 + dy).quadraticCurveTo(30 + dx, -34 + dy, 16 + dx, -8 + dy)
      .closePath().fill(fill).stroke({ color: PAPER, width: 1.8, join: "round" });
  }
  const mane = new Graphics();
  for (const [x, y, angle] of [[14, -8, -0.5], [20, 2, 0], [16, 12, 0.5]] as const) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    mane.poly([x - 8, y - 6, x + 26 * c, y + 26 * s, x - 6, y + 7]);
  }
  mane.fill(BLOOD).stroke({ color: PAPER, width: 1.2, alpha: 0.7, join: "round" });
  const skull = new Graphics()
    .poly([16, -12, 2, -21, -14, -20, -26, -13, -48, -9, -60, -3, -61, 3, -52, 7, -28, 8, -4, 10, 14, 8]).fill(INK).stroke({ color: PAPER, width: 1.8, join: "round" });
  for (const x of [-54, -44, -34]) skull.poly([x - 3, 6, x, 14, x + 3, 6]).fill(PAPER);
  skull.circle(-54, -2, 1.6).fill(PAPER).moveTo(-26, -13).quadraticCurveTo(-16, -9, -6, -12).stroke({ color: PAPER, width: 1.4, alpha: 0.6 });
  const eye = new Graphics().ellipse(-18, -6, 6, 4).fill(EMBER).ellipse(-18, -6, 1.4, 3.6).fill(NIGHT);
  const whiskers = [-1, 1].map((side) => {
    const whisker = new Graphics().moveTo(0, 0).quadraticCurveTo(-20, 14 * side + 6, -14, 40).stroke({ color: PAPER, width: 1.4, alpha: 0.7, cap: "round" });
    whisker.position.set(-56, 3);
    return whisker;
  });
  head.addChild(horns, mane, jaw, skull, eye, ...whiskers);
  return { head, jaw, eye, whiskers };
}

function buildArm() {
  const arm = new Container();
  const claw = new Graphics().poly([-9, 0, -6, -52, 6, -52, 10, 0]).fill(INK).stroke({ color: PAPER, width: 1.8, join: "round" });
  for (const [x, lean] of [[-7, -12], [0, -2], [7, 9]] as const) {
    claw.moveTo(x - 4, -50).quadraticCurveTo(x + lean - 4, -66, x + lean * 1.6, -78).quadraticCurveTo(x + lean + 6, -64, x + 4, -50).closePath().fill(PAPER);
  }
  claw.circle(0, -50, 11).fill(INK).stroke({ color: PAPER, width: 1.8 });
  arm.addChild(claw);
  arm.position.set(238, 232);
  return arm;
}

function drawBackdrop(stage: Container) {
  const paint = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(NIGHT);
  for (let r = 250; r > 40; r -= 30) paint.circle(CLOCK.x, CLOCK.y, r).fill({ color: 0x4a4f56, alpha: 0.055 });
  // Far mountains and the ground, as brush strokes on dark paper.
  paint.poly([0, GROUND, 0, 236, 60, 206, 118, 246, 176, 214, 250, 262, 330, GROUND]).fill({ color: 0x2b2f34, alpha: 0.75 });
  paint.poly([380, GROUND, 470, 252, 540, 280, 600, 222, 640, 244, 640, GROUND]).fill({ color: 0x2b2f34, alpha: 0.75 });
  paint.rect(0, GROUND, WIDTH, HEIGHT - GROUND).fill(0x26292d);
  for (let i = 0; i < 26; i++) {
    const x = (i * 97) % WIDTH, y = GROUND + 4 + ((i * 53) % 34);
    paint.moveTo(x, y).lineTo(x + 18 + ((i * 31) % 44), y).stroke({ color: PAPER, width: 1, alpha: 0.05 + (i % 4) * 0.02 });
  }
  for (let i = 0; i < 46; i++) paint.circle((i * 139) % WIDTH, (i * 83) % 220, 0.6 + (i % 3) * 0.35).fill({ color: PAPER, alpha: 0.1 + (i % 5) * 0.05 });
  stage.addChild(paint);
}

function buildClock() {
  const { x, y, r } = CLOCK;
  const face = new Graphics().circle(x, y, r).fill({ color: 0x15171a, alpha: 0.72 }).stroke({ color: GOLD, width: 2.5 })
    .circle(x, y, r - 22).stroke({ color: GOLD, width: 1, alpha: 0.45 });
  for (let i = 0; i < 28; i++) { // A quarter of a day each. The week begins at the top.
    const angle = (i / 28) * Math.PI * 2 - Math.PI / 2, day = i % 4 === 0;
    const from = r - (day ? 42 : 30);
    face.moveTo(x + Math.cos(angle) * from, y + Math.sin(angle) * from).lineTo(x + Math.cos(angle) * (r - 24), y + Math.sin(angle) * (r - 24))
      .stroke({ color: GOLD, width: day ? 3 : 1, alpha: day ? 0.9 : 0.4, cap: "round" });
  }
  const hand = new Graphics().poly([-4, 14, 0, -(r - 46), 4, 14]).fill(GOLD).circle(0, 0, 7).fill(GOLD).circle(0, 0, 3).fill(NIGHT);
  hand.position.set(x, y);
  return { face, hand, health: new Graphics() };
}

function drawHealth(paint: Graphics, share: number) {
  const { x, y, r } = CLOCK, top = -Math.PI / 2;
  paint.clear().circle(x, y, r - 11).stroke({ color: 0x3b4046, width: 12 });
  if (share > 0) paint.beginPath().arc(x, y, r - 11, top, top + Math.PI * 2 * Math.min(share, 0.9999)).stroke({ color: BLOOD, width: 12 });
}

/** A small figure in a cloak. The player stands in front, friends who fought this week behind. */
function buildFighter(color: number, size: number) {
  const figure = new Graphics()
    .moveTo(10, -30).lineTo(34, -62).stroke({ color: PAPER, width: 3, cap: "round" }).moveTo(8, -36).lineTo(19, -28).stroke({ color: GOLD, width: 3, cap: "round" })
    .poly([-14, 0, -8, -34, 0, -40, 8, -34, 15, 0]).fill(color).stroke({ color: PAPER, width: 1.6, join: "round" })
    .circle(0, -46, 8).fill(PAPER).poly([-10, -44, -2, -60, 10, -46, 6, -52, -4, -50]).fill(color).stroke({ color: PAPER, width: 1, join: "round" });
  figure.scale.set(size);
  return figure;
}

export interface Scene {
  health: number; // 0 to 1
  week: number;   // how much of it is over, 0 to 1
  stance?: Stance;
  result?: RaidFight["result"];
  friends: number;
}
export interface WyrmStage {
  show(scene: Scene): void;
  /** Plays what happened in a round: the player's move and the wyrm's answer. The new pose of show() waits for its end. */
  play(last: Exchange, words: { dodged: string; critical: string }): void;
  friendHits(name: string, damage: number): void;
  destroy(): void;
}

/** Resolves once the picture stands. Rejects where the browser has no WebGL. `calm`: only what happens shows, and nothing moves by itself. */
export async function mountWyrm(host: HTMLElement, calm: boolean): Promise<WyrmStage> {
  const app = new Application();
  await app.init({
    width: WIDTH, height: HEIGHT, background: NIGHT, antialias: true, autoStart: false,
    resolution: Math.min(Math.max((host.clientWidth / WIDTH) * (window.devicePixelRatio || 1), 1), 3),
  });
  const textScale = host.clientWidth < 480 ? 1.4 : 1; // A phone shows the picture at half its size.
  const world = app.stage.addChild(new Container());
  drawBackdrop(world);
  const back = new Container(), front = new Container(), effects = new Container(), numbers = new Container();
  const clock = buildClock();
  const team = new Container();
  const hero = buildFighter(SAGE, 1.05);
  hero.position.set(HERO.x, HERO.y);
  const segments = buildBody(back, front);
  const { head, jaw, eye, whiskers } = buildHead();
  const arm = buildArm();
  const ward = new Graphics(), heart = new Graphics();
  for (let i = 0; i < 3; i++) ward.regularPoly(0, 0, 58, 3, (i * Math.PI) / 9);
  ward.stroke({ color: INDIGO, width: 1.4, alpha: 0.8 }).circle(0, 0, 58).stroke({ color: INDIGO, width: 2 }).circle(0, 0, 70).stroke({ color: INDIGO, width: 1, alpha: 0.6 });
  ward.position.set(238, 176);
  for (let r = 26; r > 4; r -= 7) heart.circle(0, 0, r).fill({ color: EMBER, alpha: 0.22 });
  heart.poly([-6, -9, 6, -9, 0, 0, 6, 9, -6, 9, 0, 0]).fill(PAPER);
  heart.position.set(249, 200);
  back.tint = 0xc9c5bd;
  world.addChild(back, clock.face, clock.health, clock.hand, front, heart, arm, head, ward, team, hero, effects, numbers);
  host.appendChild(app.canvas);

  let scene: Scene = { health: 1, week: 0, friends: 0 };
  let posed: Pick<Scene, "stance" | "result"> = {}; // Behind `scene` while a round plays.
  let time = 0, playsUntil = 0, shownHealth = -1, shake = 0, flash = 0, hop = 0, swing = 0, fallen = 0, down = 0;
  // What still has to happen or to fade, each with its own clock in seconds.
  type Effect = { wait: number; age: number; life: number; begin?: () => void; step: (part: number) => void; end?: () => void };
  let running: Effect[] = [];
  const add = (wait: number, life: number, step: Effect["step"], begin?: () => void, end?: () => void) => { running.push({ wait, age: 0, life, step, begin, end }); };

  function pose() {
    const { stance } = posed;
    const life = 1 - fallen, breath = calm ? 0 : Math.sin(time * 1.7) * life;
    for (const { shape, raised, lying, far, size } of segments) {
      const wave = calm ? 0 : Math.sin(time * 1.5 - far * 13) * 5 * Math.min(1, far * 5) * life;
      const angle = raised.angle + (lying.angle - raised.angle) * fallen;
      shape.position.set(raised.x + (lying.x - raised.x) * fallen - Math.sin(angle) * wave, raised.y + (lying.y - raised.y) * fallen + Math.cos(angle) * wave);
      shape.rotation = angle;
      shape.scale.set(size * (stance === "scales" ? 1.12 : 1) * (1 + breath * 0.012));
    }
    front.tint = flash > 0 ? 0xff7b7b : fallen ? 0x8f8c87 : stance === "scales" ? 0xffd58a : 0xffffff;
    head.tint = arm.tint = front.tint;
    head.position.set(206 - 40 * fallen + breath * 2, (stance === "open" ? 94 : 104) + 172 * fallen + breath * 3);
    head.scale.set(1.18);
    head.rotation = fallen ? -0.04 : stance === "open" ? 0.42 : stance === "breath" ? 0.08 : -0.04 + breath * 0.03;
    jaw.rotation = stance === "breath" ? -0.42 + breath * 0.05 : stance === "claw" ? -0.16 : -0.03;
    eye.scale.y = fallen ? 0.15 : 1;
    eye.y = fallen ? -5 : 0;
    whiskers.forEach((whisker, i) => { whisker.rotation = (i ? 0.25 : -0.1) + (calm ? 0 : Math.sin(time * 2.1 + i) * 0.16 * life); });
    arm.rotation = stance === "claw" ? -0.98 + breath * 0.07 - swing * 0.9 : -1.9;
    arm.scale.set(stance === "claw" ? 1.2 : 1);
    arm.visible = fallen < 0.5;
    ward.visible = stance === "ward";
    ward.rotation = calm ? 0 : time * 0.5;
    heart.visible = stance === "open";
    heart.scale.set(1 + breath * 0.1);
    hero.rotation = down * 1.35;
    hero.position.set(HERO.x - hop * 26, HERO.y - hop * 18);
    clock.hand.rotation = scene.week * Math.PI * 2;
    world.position.set(shake ? (Math.random() - 0.5) * shake : 0, shake ? (Math.random() - 0.5) * shake : 0);
  }

  function frame(seconds: number) {
    time += seconds;
    shake = Math.max(0, shake - seconds * 26);
    flash = Math.max(0, flash - seconds);
    if (time >= playsUntil) posed = scene;
    fallen = posed.result !== "won" ? 0 : calm ? 1 : Math.min(1, fallen + seconds * 1.4);
    down = posed.result !== "fell" ? 0 : calm ? 1 : Math.min(1, down + seconds * 3);
    const healthLeft = scene.health - shownHealth;
    if (healthLeft) {
      shownHealth = calm || shownHealth < 0 || Math.abs(healthLeft) < 0.002 ? scene.health : shownHealth + healthLeft * Math.min(1, seconds * 6);
      drawHealth(clock.health, shownHealth);
    }
    for (const effect of running) {
      if (effect.wait > 0 && (effect.wait -= seconds) > 0) continue;
      if (effect.begin) { effect.begin(); effect.begin = undefined; }
      effect.age += seconds;
      effect.step(Math.min(1, effect.age / effect.life));
    }
    const over = running.filter(({ age, life }) => age >= life);
    running = running.filter(({ age, life }) => age < life);
    for (const { end } of over) end?.();
    if (!calm && posed.stance === "breath" && Math.random() < seconds * 22) spark(head.x - 62, head.y + 12, EMBER, -30 - Math.random() * 40, 10 + Math.random() * 20);
    pose();
  }

  function spark(x: number, y: number, color: number, vx: number, vy: number, wait = 0, life = 0.7) {
    const dot = new Graphics().circle(0, 0, 1.5 + Math.random() * 2.4).fill(color);
    dot.visible = false;
    effects.addChild(dot);
    add(wait, life, (part) => {
      dot.position.set(x + vx * part * life, y + vy * part * life + 30 * part * part);
      dot.alpha = 1 - part;
    }, () => { dot.visible = true; }, () => dot.destroy());
  }
  const burst = (x: number, y: number, color: number, count: number, speed: number, wait: number) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, fast = speed * (0.4 + Math.random() * 0.6);
      spark(x, y, color, Math.cos(angle) * fast, Math.sin(angle) * fast, wait, 0.5 + Math.random() * 0.4);
    }
  };

  /** A word or number that rises and fades. */
  function say(words: string, x: number, y: number, color: number, size: number, wait: number) {
    const label = new Text({ text: words, anchor: 0.5, style: { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: size * textScale, fontWeight: "700", fill: color, stroke: { color: NIGHT, width: 5, join: "round" } } });
    label.visible = false;
    numbers.addChild(label);
    label.position.set(x, y);
    add(wait, 1.5, (part) => {
      if (!calm) label.y = y - 34 * (1 - (1 - part) ** 3);
      label.alpha = part < 0.65 ? 1 : (1 - part) / 0.35;
    }, () => { label.visible = true; }, () => label.destroy({ style: true }));
  }

  /** A brush stroke that is drawn quickly and then fades. */
  function slash(from: Point, to: Point, color: number, width: number, wait: number, bow = 26) {
    const stroke = new Graphics();
    effects.addChild(stroke);
    const middle = { x: (from.x + to.x) / 2 + bow, y: (from.y + to.y) / 2 - bow };
    stroke.moveTo(from.x, from.y).quadraticCurveTo(middle.x - width, middle.y - width, to.x, to.y).quadraticCurveTo(middle.x + width, middle.y + width, from.x, from.y).fill(color);
    stroke.visible = false;
    add(wait, 0.45, (part) => { stroke.alpha = 1 - part * part; }, () => { stroke.visible = true; }, () => stroke.destroy());
  }

  const run = () => { if (document.hidden) app.ticker.stop(); else app.ticker.start(); };
  app.ticker.maxFPS = calm ? 20 : 45;
  app.ticker.add(({ deltaMS }) => {
    frame(Math.min(deltaMS / 1000, 0.05));
    if (!calm || running.length) return;
    app.render();
    app.ticker.stop(); // Until something happens.
  });
  document.addEventListener("visibilitychange", run);

  return {
    show(next) {
      if (next.friends !== scene.friends || !team.children.length) {
        for (const old of team.removeChildren()) old.destroy();
        for (let i = Math.min(next.friends, FRIENDS.length) - 1; i >= 0; i--) {
          const friend = team.addChild(buildFighter(FRIENDS[i], 0.72));
          friend.position.set(HERO.x - 52 + ((i * 37) % 118), HERO.y - 6 + (i % 2) * 6 - (i > 2 ? 10 : 0));
        }
      }
      scene = next;
      run();
    },
    play(last, words) {
      run();
      const target = { x: 250, y: 190 };
      if (last.move === "strike") slash({ x: 196, y: 236 }, { x: 322, y: 118 }, EMBER, 9, 0);
      if (last.move === "ultimate") {
        for (const [i, color] of [PAPER, EMBER, PAPER].entries()) slash({ x: 170 + i * 26, y: 262 - i * 34 }, { x: 420 + i * 20, y: 60 + i * 44 }, color, 13, i * 0.09, 34);
        burst(target.x + 40, target.y, EMBER, calm ? 0 : 34, 240, 0.12);
      }
      if (last.move === "spell") {
        const orb = new Graphics().circle(0, 0, 13).fill({ color: INDIGO, alpha: 0.35 }).circle(0, 0, 8).fill(INDIGO).circle(0, 0, 4).fill(PAPER);
        effects.addChild(orb);
        add(0, 0.34, (part) => { orb.position.set(HERO.x + 38 + (target.x - HERO.x - 38) * part, HERO.y - 66 + (target.y - HERO.y + 66) * part - Math.sin(part * Math.PI) * 26); }, undefined, () => orb.destroy());
        burst(target.x, target.y, INDIGO, calm ? 0 : 20, 170, 0.34);
      }
      if (last.move === "guard" || last.move === "ultimate") {
        const shield = new Graphics().arc(0, 0, 50, -1.5, 0.55).stroke({ color: last.move === "guard" ? SAGE : EMBER, width: 5, cap: "round" });
        shield.position.set(HERO.x - 4, HERO.y - 26);
        effects.addChild(shield);
        add(0, 1.1, (part) => { shield.alpha = 1 - part ** 3; }, undefined, () => shield.destroy());
      }
      if (last.damage > 0) {
        const wait = last.move === "spell" ? 0.34 : 0.06;
        add(wait, 0.02, () => {}, () => { flash = 0.16; shake = calm ? 0 : last.critical || last.move === "ultimate" ? 13 : 6; });
        say(`${last.critical ? `${words.critical} ` : ""}\u2212${last.damage}`, target.x + 34, target.y - 22, last.critical ? EMBER : PAPER, last.critical || last.move === "ultimate" ? 34 : 26, wait);
      }
      const attacks = scene.result !== "won" && (last.stance === "claw" || last.stance === "breath"), answer = 0.75;
      playsUntil = calm ? 0 : time + (attacks ? 1.4 : 0.5);
      if (!attacks) return;
      if (last.stance === "claw" && !calm) add(answer - 0.15, 0.45, (part) => { swing = Math.sin(part * Math.PI); }, undefined, () => { swing = 0; });
      if (last.stance === "claw") for (let i = 0; i < 3; i++) slash({ x: HERO.x + 44 + i * 13, y: HERO.y - 84 + i * 5 }, { x: HERO.x - 34 + i * 13, y: HERO.y - 8 }, PAPER, 5, answer + i * 0.05, -10);
      else if (!calm) for (let i = 0; i < 44; i++) spark(150, 122, i % 3 ? EMBER : BLOOD, (HERO.x - 150) * 1.7 + (Math.random() - 0.5) * 70, (HERO.y - 160) * 1.7 + (Math.random() - 0.5) * 60, answer - 0.2 + i * 0.01, 0.5);
      if (last.dodged) add(answer, 0.5, (part) => { hop = calm ? 0 : Math.sin(part * Math.PI); }, undefined, () => { hop = 0; });
      say(last.dodged ? words.dodged : `\u2212${last.taken}`, HERO.x + 6, HERO.y - 84, last.dodged ? SAGE : 0xfb7185, last.dodged ? 20 : 26, answer + 0.08);
    },
    friendHits(name, damage) {
      run();
      const y = 70 + Math.random() * 120;
      slash({ x: 470, y: y + 50 }, { x: 560, y: y - 30 }, INDIGO, 6, 0);
      say(`${name} \u2212${damage}`, 500, y, INDIGO, 20, 0.05);
    },
    destroy() {
      document.removeEventListener("visibilitychange", run);
      app.destroy({ removeView: true }, { children: true });
    },
  };
}
