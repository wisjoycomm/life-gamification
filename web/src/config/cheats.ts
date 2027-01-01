/**
 * The DEV button with its tools for testing. On in `npm run dev`, and in a build that asks for it with
 * NEXT_PUBLIC_LIFEOS_CHEATS=1, such as the Android test app. Never on by itself in a build for players.
 */
export const cheats = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_LIFEOS_CHEATS === "1";

const SWITCH = "lifeos:dev-cheat", FREE = "lifeos:dev-free";

export function isCheatEnabled(): boolean {
  if (!cheats) return false;
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(SWITCH) !== "0";
  } catch {
    return true;
  }
}

function save(key: string, on: boolean) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, on ? "1" : "0");
  } catch { /* Storage can be disabled. */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("lifeos:cheat-change"));
}
export const setCheatEnabled = (enabled: boolean) => save(SWITCH, enabled);

/** The DEV tools show Premium without an account, or Free when asked to. Null: they are off, and the account decides. */
export function devEdition(): boolean | null {
  if (!isCheatEnabled()) return null;
  try {
    return localStorage.getItem(FREE) !== "1";
  } catch {
    return true;
  }
}
export const setDevFree = (free: boolean) => save(FREE, free);

export function subscribeCheat(callback: () => void) {
  window.addEventListener("lifeos:cheat-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("lifeos:cheat-change", callback);
    window.removeEventListener("storage", callback);
  };
}
