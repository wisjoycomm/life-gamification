export type FxOrigin = { x: number; y: number }; // Viewport CSS pixels.

export type GameEvents = {
  questCompleted: [event?: { origin?: FxOrigin }];
  xpGained: [event: { xp: number; origin?: FxOrigin }];
  levelUp: [event: { level: number; origin?: FxOrigin }];
};

const target = new EventTarget();
export const gameEvents = {
  emit<K extends keyof GameEvents>(name: K, ...args: GameEvents[K]) {
    target.dispatchEvent(new CustomEvent(name, { detail: args }));
  },
  on<K extends keyof GameEvents>(name: K, listener: (...args: GameEvents[K]) => void) {
    const receive = (event: Event) => listener(...(event as CustomEvent<GameEvents[K]>).detail);
    target.addEventListener(name, receive);
    return () => target.removeEventListener(name, receive);
  },
};
