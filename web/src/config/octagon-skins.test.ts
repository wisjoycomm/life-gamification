import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  applyOctagonConfig,
  applyOctagonSkin,
  defaultOctagonConfig,
  defaultOctagonSkin,
  getOctagonSkinInfo,
  getValueTier,
  isOctagonSkin,
  lineStyles,
  nodeStyles,
  octagonSkinCatalog,
  octagonSkins,
  radarStyles,
  readSavedOctagonConfig,
  resolveValueHex,
  VALUE_TIERS,
} from "./octagon-skins";

function mockStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  });
}

beforeEach(() => {
  mockStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("defines all 5 octagon skins, 4 radar/line/node styles, and 6 point tiers from 0.0 to 6.0", () => {
  expect(octagonSkinCatalog.map((s) => s.id)).toEqual([...octagonSkins]);
  expect(defaultOctagonSkin).toBe("tier-rpg");
  expect(radarStyles).toEqual(["octagon", "circle", "arcane", "minimal"]);
  expect(lineStyles).toEqual(["sharp", "smooth", "double", "glow"]);
  expect(nodeStyles).toEqual(["orb", "diamond", "star", "ring"]);
  expect(VALUE_TIERS).toHaveLength(6);
  for (const tier of VALUE_TIERS) {
    expect(tier.light).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tier.dark).toMatch(/^#[0-9a-f]{6}$/i);
  }
  expect(getValueTier(0.5).id).toBe("foundation");
  expect(getValueTier(2.4).id).toBe("active");
  expect(getValueTier(3.2).id).toBe("skilled");
  expect(getValueTier(4.8).id).toBe("master");
  expect(getValueTier(5.5).id).toBe("breakout");
  expect(getValueTier(6.0).id).toBe("mythic");
});

it("validates skin IDs and resolves point-tier vs themed colors", () => {
  expect(isOctagonSkin("tier-rpg")).toBe(true);
  expect(isOctagonSkin("cyber-neon")).toBe(true);
  expect(isOctagonSkin("prism-8")).toBe(false);
  expect(isOctagonSkin("unknown-skin")).toBe(false);

  expect(resolveValueHex(2.4, "tier-rpg", false)).toBe(VALUE_TIERS[1].light);
  expect(resolveValueHex(5.5, "tier-rpg", true)).toBe(VALUE_TIERS[4].dark);
  expect(resolveValueHex(6.0, "tier-rpg", false)).toBe(VALUE_TIERS[5].light);

  const gold = getOctagonSkinInfo("astral-gold");
  expect(resolveValueHex(2.5, "astral-gold", false)).toBe(gold.primaryLight);
  expect(resolveValueHex(5.5, "astral-gold", false, { isOvercap: true })).toBe(gold.secondaryLight);

  expect(
    resolveValueHex(2.5, "paper-ink", false, {
      themeFallback: { sage: "#111111", indigo: "#222222", ochre: "#333333" },
    }),
  ).toBe("#111111");
});

it("applies curated skin presets and supports independent radar/line/node customization with stable cache references", () => {
  expect(readSavedOctagonConfig()).toEqual(defaultOctagonConfig);
  expect(readSavedOctagonConfig()).toBe(readSavedOctagonConfig());

  applyOctagonSkin("cyber-neon");
  expect(readSavedOctagonConfig()).toEqual({
    skin: "cyber-neon",
    radar: "circle",
    line: "glow",
    node: "diamond",
  });

  applyOctagonConfig({ radar: "arcane", node: "star" });
  expect(readSavedOctagonConfig()).toEqual({
    skin: "cyber-neon",
    radar: "arcane",
    line: "glow",
    node: "star",
  });
  expect(readSavedOctagonConfig()).toBe(readSavedOctagonConfig());
});
