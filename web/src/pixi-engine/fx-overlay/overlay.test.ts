import { Graphics } from "pixi.js";
import { afterEach, expect, test, vi } from "vitest";
import { gameEvents, mountPaperFxOverlay } from "../index";

const mock = vi.hoisted(() => ({
  detachInput: vi.fn(),
  detachScheduler: vi.fn(),
}));

vi.mock("pixi.js", async (importOriginal) => {
  const pixi = await importOriginal<typeof import("pixi.js")>();
  return {
    ...pixi,
    Application: class {
      ticker = new pixi.Ticker();
      stage = new pixi.Container();
      canvas = { setAttribute: vi.fn(), style: {} };
      renderer = {
        events: { setTargetElement: mock.detachInput },
        scheduler: { destroy: mock.detachScheduler },
        resize: vi.fn(),
      };
      async init() {}
      render = vi.fn();
      destroy() {
        this.ticker.destroy();
        this.stage.destroy({ children: true });
      }
    },
  };
});
vi.mock("pixi.js/unsafe-eval", () => ({}));

afterEach(() => vi.unstubAllGlobals());

test("paper effects wake on demand, sleep after the last particle, and reuse the pool", async () => {
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  const motion = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    matchMedia: () => motion, devicePixelRatio: 1, innerWidth: 400, innerHeight: 700,
  }));
  vi.stubGlobal("document", { documentElement: { dataset: {} } });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  const host = { append: vi.fn() };
  const draw = vi.spyOn(Graphics.prototype, "rect");
  const dispose = mountPaperFxOverlay(host as unknown as HTMLElement);
  function nextFrame(after: number) {
    const [id, callback] = frames.entries().next().value!;
    frames.delete(id);
    callback(performance.now() + after);
  }

  try {
    await vi.waitFor(() => expect(host.append).toHaveBeenCalledOnce());
    expect(mock.detachInput).toHaveBeenCalledWith(null);
    expect(mock.detachScheduler).toHaveBeenCalledOnce();
    expect(frames.size).toBe(0);
    gameEvents.emit("questCompleted");
    expect(frames.size).toBe(1);
    expect(draw).toHaveBeenCalledTimes(14);
    nextFrame(350);
    expect(frames.size).toBe(1);
    nextFrame(750);
    expect(frames.size).toBe(0);

    gameEvents.emit("questCompleted", { origin: { x: 12, y: 34 } });
    expect(draw).toHaveBeenCalledTimes(14);
    expect(frames.size).toBe(1);
    motion.matches = true;
    motion.dispatchEvent(new Event("change"));
    expect(frames.size).toBe(0);
    gameEvents.emit("questCompleted");
    expect(frames.size).toBe(0);
  } finally {
    dispose();
    draw.mockRestore();
  }
  motion.matches = false;
  gameEvents.emit("questCompleted");
  expect(frames.size).toBe(0);
});
