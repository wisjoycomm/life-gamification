import type { Application, Container, Text, Ticker } from "pixi.js";
import { gameEvents, type FxOrigin } from "../game-events";

type Kind = "confetti" | "spark" | "xp" | "seal";
type Particle = {
  kind: Kind;
  view: Container;
  tinted: Container;
  label?: Text;
  age: number;
  vx: number;
  vy: number;
};

// ponytail: Drop overflow instead of growing beyond these caps; tune after profiling.
const caps = { confetti: 40, spark: 24, xp: 8, seal: 4 };
const lifetime = { confetti: 650, spark: 300, xp: 800, seal: 900 };

/** Mount once in AppShell from a client effect. The return value disposes the overlay. */
export function mountPaperFxOverlay(host: HTMLElement): () => void {
  let disposed = false;
  let cleanup: (() => void) | undefined;
  void init().catch(dispose); // Decorative FX must not break the UI if WebGL is unavailable.
  return dispose;

  function dispose() {
    if (disposed) return;
    disposed = true;
    cleanup?.();
  }

  async function init() {
    const { Application, Container, Graphics, Text, UPDATE_PRIORITY } = await import("pixi.js");
    // The app's CSP disallows unsafe-eval.
    await import("pixi.js/unsafe-eval");
    if (disposed) return;

    const app = new Application();
    await app.init({
      autoStart: false,
      sharedTicker: false,
      gcActive: false,
      width: 1,
      height: 1,
      resolution: Math.min(window.devicePixelRatio, 2),
      backgroundAlpha: 0,
      antialias: true,
    });
    cleanup = () => destroy(app);
    if (disposed) return cleanup();

    // Pixi's input and scheduler otherwise keep the global ticker running even with app.ticker stopped.
    app.renderer.events.setTargetElement(null!); // Pixi documents null as the detach value.
    app.renderer.scheduler.destroy();
    const canvas = app.canvas;
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed", inset: "0", width: "100%", height: "100%",
      pointerEvents: "none", zIndex: "1000",
    });
    host.append(canvas);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const active: Particle[] = [];
    const pools: Record<Kind, Particle[]> = { confetti: [], spark: [], xp: [], seal: [] };
    const allocated = { confetti: 0, spark: 0, xp: 0, seal: 0 };
    const root = document.documentElement;
    let theme: string | undefined;
    let colors = readColors();

    function readColors() {
      theme = root.dataset.theme;
      const css = getComputedStyle(root);
      const sage = css.getPropertyValue("--accent-sage").trim() || "#2d6a4f";
      const ochre = css.getPropertyValue("--accent-ochre").trim() || "#b45309";
      const ink = css.getPropertyValue("--ink-primary").trim() || "#1c1917";
      return { confetti: sage, spark: ink, xp: ink, seal: ochre };
    }

    function spawn(kind: Kind, count: number, origin?: FxOrigin, value = "") {
      if (motion.matches) return;
      if (!active.length) {
        resize();
        colors = readColors();
      }
      for (let i = 0; i < count; i++) {
        let particle = pools[kind].pop();
        if (!particle) {
          if (allocated[kind] >= caps[kind]) break;
          allocated[kind]++;
          const label = kind === "xp" || kind === "seal" ? new Text({
            style: { fontFamily: "Georgia, serif", fontWeight: "bold", fontSize: kind === "xp" ? 24 : 18 },
          }) : undefined;
          label?.anchor.set(0.5);
          const tinted = kind === "xp" ? label! : new Graphics();
          let view: Container = tinted;
          if (tinted instanceof Graphics) {
            if (kind === "confetti") tinted.rect(-4, -2, 8, 4).fill(0xffffff);
            if (kind === "spark") tinted.poly([0, -5, 2, 0, 0, 5, -2, 0]).fill(0xffffff);
            if (kind === "seal") {
              tinted.circle(0, 0, 29).fill(0xffffff);
              view = new Container();
              view.addChild(tinted, new Graphics().circle(0, 0, 24).stroke({ color: 0xffffff, width: 2 }), label!);
            }
          }
          particle = { kind, view, tinted, label, age: 0, vx: 0, vy: 0 };
          app.stage.addChild(view);
        }
        if (particle.label) particle.label.text = value;
        const { view } = particle;
        view.visible = true;
        view.alpha = 1;
        view.rotation = 0;
        view.scale.set(kind === "seal" ? 1.25 : 1);
        particle.tinted.tint = colors[kind];
        view.position.set(
          origin && Number.isFinite(origin.x) ? origin.x : window.innerWidth / 2,
          origin && Number.isFinite(origin.y) ? origin.y : window.innerHeight / 2,
        );
        particle.age = 0;
        particle.vx = count > 1 ? (i % 2 ? -1 : 1) * (70 + Math.random() * 120) : 0;
        particle.vy = count > 1 ? -65 - Math.random() * 190 : -35;
        active.push(particle);
      }
      if (active.length && !app.ticker.started) app.ticker.start();
    }

    function recycle(index: number) {
      const particle = active[index];
      particle.view.visible = false;
      pools[particle.kind].push(particle);
      active.splice(index, 1);
    }

    function update(ticker: Ticker) {
      const themeChanged = theme !== root.dataset.theme;
      if (themeChanged) colors = readColors();
      const seconds = ticker.elapsedMS / 1000;
      for (let i = active.length - 1; i >= 0; i--) {
        const p = active[i];
        p.age += ticker.elapsedMS;
        const progress = p.age / lifetime[p.kind];
        if (progress >= 1) {
          recycle(i);
          continue;
        }
        p.view.x += p.vx * seconds;
        p.view.y += p.vy * seconds;
        if (p.kind === "confetti") {
          p.vy += 420 * seconds;
          p.view.rotation += p.vx * seconds / 30;
        }
        if (p.kind === "seal") p.view.scale.set(Math.max(1, 1.25 - progress * 2));
        p.view.alpha = Math.min(1, (1 - progress) * 3);
        if (themeChanged) p.tinted.tint = colors[p.kind];
      }
      if (!active.length) app.ticker.stop(); // Pixi still renders this final, empty frame.
    }

    function resize() {
      app.renderer.resize(window.innerWidth, window.innerHeight);
    }
    function onResize() {
      if (app.ticker.started) resize();
    }
    function onMotionChange() {
      if (!motion.matches || !active.length) return;
      while (active.length) recycle(active.length - 1);
      app.ticker.stop();
      app.render();
    }
    const offQuest = gameEvents.on("questCompleted", (event) => {
      spawn("confetti", 14, event?.origin);
      spawn("spark", 8, event?.origin);
    });
    const offXp = gameEvents.on("xpGained", (event) => {
      if (Number.isFinite(event.xp) && event.xp > 0) spawn("xp", 1, event.origin, `+${event.xp} XP`);
    });
    const offLevel = gameEvents.on("levelUp", (event) => {
      if (!Number.isSafeInteger(event.level) || event.level < 1) return;
      spawn("seal", 1, event.origin, `LV ${event.level}`);
      spawn("confetti", 20, event.origin);
    });
    cleanup = () => {
      offQuest();
      offXp();
      offLevel();
      motion.removeEventListener("change", onMotionChange);
      window.removeEventListener("resize", onResize);
      destroy(app);
    };
    app.ticker.add(update, undefined, UPDATE_PRIORITY.HIGH);
    motion.addEventListener("change", onMotionChange);
    window.addEventListener("resize", onResize);
  }
}

function destroy(app: Application) {
  app.destroy({ removeView: true }, { children: true });
}
