let hourOverride: number | null = null;
let moonPhaseOverride: number | null = null;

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

export function subscribeDevHour(callback: () => void): () => void {
  window.addEventListener("lifeos:dev-clock", callback);
  return () => window.removeEventListener("lifeos:dev-clock", callback);
}

export const subscribeDevMoon = subscribeDevHour;
