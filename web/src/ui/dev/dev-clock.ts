let hourOverride: number | null = null;
let moonPhaseOverride: number | null = null;
let loopSpeed = 1;
let loopTimeOverride: number | null = null;

export function getDevHourOverride(): number | null {
  return process.env.NODE_ENV === "development" ? hourOverride : null;
}

export function setDevHourOverride(hour: number | null): void {
  if (process.env.NODE_ENV !== "development") return;
  hourOverride = hour === null ? null : Math.max(0, Math.min(23.75, hour));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevMoonPhaseOverride(): number | null {
  return process.env.NODE_ENV === "development" ? moonPhaseOverride : null;
}

export function setDevMoonPhaseOverride(phase: number | null): void {
  if (process.env.NODE_ENV !== "development") return;
  moonPhaseOverride = phase === null ? null : Math.max(0, Math.min(0.99, phase));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevLoopSpeed(): number {
  return process.env.NODE_ENV === "development" ? loopSpeed : 1;
}

export function setDevLoopSpeed(speed: number): void {
  if (process.env.NODE_ENV !== "development") return;
  loopSpeed = Math.max(0.25, Math.min(30, speed));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("lifeos:dev-clock"));
  }
}

export function getDevLoopTimeOverride(): number | null {
  return process.env.NODE_ENV === "development" ? loopTimeOverride : null;
}

export function setDevLoopTimeOverride(seconds: number | null): void {
  if (process.env.NODE_ENV !== "development") return;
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
