import { cheats } from "../../config/cheats";
import type { Plan } from "../focus/visits";

let hourOverride: number | null = null;
let moonPhaseOverride: number | null = null;
let loopSpeed = 1;
let loopTimeOverride: number | null = null;

export function getDevHourOverride(): number | null {
  return cheats ? hourOverride : null;
}

export function setDevHourOverride(hour: number | null): void {
  if (!cheats) return;
  hourOverride = hour === null ? null : Math.max(0, Math.min(23.75, hour));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevMoonPhaseOverride(): number | null {
  return cheats ? moonPhaseOverride : null;
}

export function setDevMoonPhaseOverride(phase: number | null): void {
  if (!cheats) return;
  moonPhaseOverride = phase === null ? null : Math.max(0, Math.min(0.99, phase));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevLoopSpeed(): number {
  return cheats ? loopSpeed : 1;
}

export function setDevLoopSpeed(speed: number): void {
  if (!cheats) return;
  loopSpeed = Math.max(0.25, Math.min(30, speed));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevLoopTimeOverride(): number | null {
  return cheats ? loopTimeOverride : null;
}

export function setDevLoopTimeOverride(seconds: number | null): void {
  if (!cheats) return;
  loopTimeOverride = seconds === null ? null : Math.max(0, Math.min(120, seconds));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function subscribeDevHour(callback: () => void): () => void {
  window.addEventListener("lifeos:dev-clock", callback);
  return () => window.removeEventListener("lifeos:dev-clock", callback);
}

export const subscribeDevMoon = subscribeDevHour;
export const subscribeDevLoop = subscribeDevHour;

export function triggerDevShake(): void {
  window.dispatchEvent(new Event("lifeos:dev-shake"));
}

export function subscribeDevShake(callback: () => void): () => void {
  window.addEventListener("lifeos:dev-shake", callback);
  return () => window.removeEventListener("lifeos:dev-shake", callback);
}

/** Asks for a certain visit of a bird, see visits.ts. */
export function inviteDevGuest(wish: Pick<Plan, "guest" | "story">): void {
  window.dispatchEvent(new CustomEvent("lifeos:dev-guest", { detail: wish }));
}

export function subscribeDevGuest(callback: (wish: Pick<Plan, "guest" | "story">) => void): () => void {
  const listen = (event: Event) => callback((event as CustomEvent<Pick<Plan, "guest" | "story">>).detail);
  window.addEventListener("lifeos:dev-guest", listen);
  return () => window.removeEventListener("lifeos:dev-guest", listen);
}
