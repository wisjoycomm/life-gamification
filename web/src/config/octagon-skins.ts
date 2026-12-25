import type { LangText } from "../core-engine/text";

export const octagonSkins = [
  "tier-rpg",
  "paper-ink",
  "astral-gold",
  "cyber-neon",
  "sakura-bloom",
] as const;

export type OctagonSkin = (typeof octagonSkins)[number];
export const defaultOctagonSkin: OctagonSkin = "tier-rpg";
export const OCTAGON_SKIN_STORAGE_KEY = "lifeos:octagon-skin";
export const OCTAGON_CONFIG_STORAGE_KEY = "lifeos:octagon-config";
export const OCTAGON_SKIN_EVENT = "lifeos:octagon-skin-change";

export const radarStyles = ["octagon", "circle", "arcane", "minimal"] as const;
export type RadarStyle = (typeof radarStyles)[number];
export const radarStyleCatalog: readonly { id: RadarStyle; label: LangText }[] = [
  { id: "octagon", label: { en: "Octagon", vi: "Bát giác" } },
  { id: "circle", label: { en: "Circle", vi: "Tròn" } },
  { id: "arcane", label: { en: "Arcane", vi: "Huyền thuật" } },
  { id: "minimal", label: { en: "Minimal", vi: "Tối giản" } },
];

export const lineStyles = ["sharp", "smooth", "double", "glow"] as const;
export type LineStyle = (typeof lineStyles)[number];
export const lineStyleCatalog: readonly { id: LineStyle; label: LangText }[] = [
  { id: "sharp", label: { en: "Sharp", vi: "Sắc" } },
  { id: "smooth", label: { en: "Smooth", vi: "Mềm" } },
  { id: "double", label: { en: "Double", vi: "Đôi" } },
  { id: "glow", label: { en: "Glow", vi: "Phát sáng" } },
];

export const nodeStyles = ["orb", "diamond", "star", "ring"] as const;
export type NodeStyle = (typeof nodeStyles)[number];
export const nodeStyleCatalog: readonly { id: NodeStyle; label: LangText }[] = [
  { id: "orb", label: { en: "Orb", vi: "Cầu" } },
  { id: "diamond", label: { en: "Diamond", vi: "Thoi" } },
  { id: "star", label: { en: "Star", vi: "Sao" } },
  { id: "ring", label: { en: "Ring", vi: "Vòng" } },
];

export type OctagonConfig = {
  skin: OctagonSkin;
  radar: RadarStyle;
  line: LineStyle;
  node: NodeStyle;
};

export const defaultOctagonConfig: OctagonConfig = {
  skin: defaultOctagonSkin,
  radar: "octagon",
  line: "sharp",
  node: "orb",
};

export type ValueTier = {
  id: string;
  min: number;
  range: string;
  label: LangText;
  light: string;
  dark: string;
};

export const VALUE_TIERS: readonly ValueTier[] = [
  { id: "foundation", min: 0, range: "0.0 \u2013 1.9", label: { en: "Foundation", vi: "Nền tảng" }, light: "#78716c", dark: "#94a3b8" },
  { id: "active", min: 2, range: "2.0 \u2013 2.9", label: { en: "Active", vi: "Đang rèn" }, light: "#2d6a4f", dark: "#34d399" },
  { id: "skilled", min: 3, range: "3.0 \u2013 3.9", label: { en: "Skilled", vi: "Thành thạo" }, light: "#2563eb", dark: "#60a5fa" },
  { id: "master", min: 4, range: "4.0 \u2013 4.9", label: { en: "Master", vi: "Bậc thầy" }, light: "#7c3aed", dark: "#a78bfa" },
  { id: "breakout", min: 5, range: "5.0 \u2013 5.9", label: { en: "Breakout", vi: "Bứt phá" }, light: "#d97706", dark: "#fbbf24" },
  { id: "mythic", min: 6, range: "6.0 \u2726", label: { en: "Genius Peak", vi: "Đỉnh thiên tài" }, light: "#e11d48", dark: "#fb7185" },
];

export function getValueTier(value: number): ValueTier {
  const tenths = Math.round(value * 10);
  if (tenths >= 60) return VALUE_TIERS[5];
  if (tenths >= 50) return VALUE_TIERS[4];
  if (tenths >= 40) return VALUE_TIERS[3];
  if (tenths >= 30) return VALUE_TIERS[2];
  if (tenths >= 20) return VALUE_TIERS[1];
  return VALUE_TIERS[0];
}

export type OctagonSkinInfo = {
  id: OctagonSkin;
  name: LangText;
  subtitle: LangText;
  byTier: boolean;
  useThemeAccent?: boolean;
  radar: RadarStyle;
  line: LineStyle;
  node: NodeStyle;
  primaryLight: string;
  secondaryLight: string;
  primaryDark: string;
  secondaryDark: string;
  fillAlphaLight: number;
  fillAlphaDark: number;
  swatches: readonly [string, string, string, string];
};

export const octagonSkinCatalog: readonly OctagonSkinInfo[] = [
  {
    id: "tier-rpg",
    name: { en: "RPG Tiers", vi: "Bậc RPG" },
    subtitle: { en: "Color by stat points (0.0 \u2013 6.0)", vi: "Màu theo điểm chỉ số (0.0 \u2013 6.0)" },
    byTier: true,
    radar: "octagon",
    line: "sharp",
    node: "orb",
    primaryLight: "#2d6a4f",
    secondaryLight: "#d97706",
    primaryDark: "#34d399",
    secondaryDark: "#fbbf24",
    fillAlphaLight: 0.065,
    fillAlphaDark: 0.12,
    swatches: ["#2d6a4f", "#2563eb", "#7c3aed", "#d97706"],
  },
  {
    id: "paper-ink",
    name: { en: "Paper & Ink", vi: "Giấy & Mực" },
    subtitle: { en: "Follows active app theme accents", vi: "Theo màu của giao diện đang dùng" },
    byTier: false,
    useThemeAccent: true,
    radar: "minimal",
    line: "double",
    node: "ring",
    primaryLight: "#2d6a4f",
    secondaryLight: "#3730a3",
    primaryDark: "#6ee7b7",
    secondaryDark: "#a5b4fc",
    fillAlphaLight: 0.06,
    fillAlphaDark: 0.12,
    swatches: ["#2d6a4f", "#3730a3", "#b45309", "#faf8f4"],
  },
  {
    id: "astral-gold",
    name: { en: "Celestial Gold", vi: "Vàng thiên thể" },
    subtitle: { en: "Sunlit amber & warm radiant aura", vi: "Hổ phách rực nắng & hào quang ấm" },
    byTier: false,
    radar: "arcane",
    line: "smooth",
    node: "star",
    primaryLight: "#b45309",
    secondaryLight: "#d97706",
    primaryDark: "#fbbf24",
    secondaryDark: "#fde68a",
    fillAlphaLight: 0.075,
    fillAlphaDark: 0.13,
    swatches: ["#b45309", "#d97706", "#fbbf24", "#fef5e7"],
  },
  {
    id: "cyber-neon",
    name: { en: "Arcane Neon", vi: "Neon huyền thuật" },
    subtitle: { en: "Electric cyan & violet pulse", vi: "Xanh điện & nhịp tím" },
    byTier: false,
    radar: "circle",
    line: "glow",
    node: "diamond",
    primaryLight: "#0891b2",
    secondaryLight: "#7c3aed",
    primaryDark: "#22d3ee",
    secondaryDark: "#c084fc",
    fillAlphaLight: 0.07,
    fillAlphaDark: 0.14,
    swatches: ["#0891b2", "#22d3ee", "#7c3aed", "#0b101b"],
  },
  {
    id: "sakura-bloom",
    name: { en: "Sakura Watercolor", vi: "Anh đào màu nước" },
    subtitle: { en: "Soft blossom rose & plum ink", vi: "Hồng hoa nhạt & mực mận" },
    byTier: false,
    radar: "circle",
    line: "smooth",
    node: "orb",
    primaryLight: "#db2777",
    secondaryLight: "#9333ea",
    primaryDark: "#f472b6",
    secondaryDark: "#c084fc",
    fillAlphaLight: 0.065,
    fillAlphaDark: 0.12,
    swatches: ["#db2777", "#f472b6", "#9333ea", "#fdf7f5"],
  },
];

export function isOctagonSkin(value: unknown): value is OctagonSkin {
  return typeof value === "string" && octagonSkins.some((skin) => skin === value);
}

export function isRadarStyle(value: unknown): value is RadarStyle {
  return typeof value === "string" && radarStyles.some((style) => style === value);
}

export function isLineStyle(value: unknown): value is LineStyle {
  return typeof value === "string" && lineStyles.some((style) => style === value);
}

export function isNodeStyle(value: unknown): value is NodeStyle {
  return typeof value === "string" && nodeStyles.some((style) => style === value);
}

export function getOctagonSkinInfo(id: OctagonSkin): OctagonSkinInfo {
  return octagonSkinCatalog.find((item) => item.id === id) ?? octagonSkinCatalog[0];
}

export function readSavedOctagonSkin(): OctagonSkin {
  try {
    if (typeof localStorage === "undefined") return defaultOctagonSkin;
    const saved = localStorage.getItem(OCTAGON_SKIN_STORAGE_KEY);
    return isOctagonSkin(saved) ? saved : defaultOctagonSkin;
  } catch {
    return defaultOctagonSkin;
  }
}

let cachedConfig: { key: string; value: OctagonConfig } = {
  key: "",
  value: defaultOctagonConfig,
};

export function readSavedOctagonConfig(): OctagonConfig {
  try {
    if (typeof localStorage === "undefined") return defaultOctagonConfig;
    const raw = localStorage.getItem(OCTAGON_CONFIG_STORAGE_KEY);
    const legacy = localStorage.getItem(OCTAGON_SKIN_STORAGE_KEY);
    const cacheKey = `${raw ?? ""}|${legacy ?? ""}`;
    if (cachedConfig.key === cacheKey) return cachedConfig.value;

    let next: OctagonConfig = defaultOctagonConfig;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OctagonConfig> | null;
      if (parsed && typeof parsed === "object") {
        const skin = isOctagonSkin(parsed.skin) ? parsed.skin : defaultOctagonSkin;
        const preset = getOctagonSkinInfo(skin);
        next = {
          skin,
          radar: isRadarStyle(parsed.radar) ? parsed.radar : preset.radar,
          line: isLineStyle(parsed.line) ? parsed.line : preset.line,
          node: isNodeStyle(parsed.node) ? parsed.node : preset.node,
        };
      }
    } else if (isOctagonSkin(legacy)) {
      const preset = getOctagonSkinInfo(legacy);
      next = { skin: preset.id, radar: preset.radar, line: preset.line, node: preset.node };
    }

    cachedConfig = { key: cacheKey, value: next };
    return next;
  } catch {
    return defaultOctagonConfig;
  }
}

export function applyOctagonConfig(patch: Partial<OctagonConfig>): OctagonConfig {
  const current = readSavedOctagonConfig();
  const skin = patch.skin && isOctagonSkin(patch.skin) ? patch.skin : current.skin;
  const next: OctagonConfig = {
    skin,
    radar: patch.radar && isRadarStyle(patch.radar) ? patch.radar : current.radar,
    line: patch.line && isLineStyle(patch.line) ? patch.line : current.line,
    node: patch.node && isNodeStyle(patch.node) ? patch.node : current.node,
  };
  const serialized = JSON.stringify(next);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(OCTAGON_CONFIG_STORAGE_KEY, serialized);
      localStorage.setItem(OCTAGON_SKIN_STORAGE_KEY, next.skin);
    }
  } catch { /* Storage can be disabled. */ }
  cachedConfig = { key: `${serialized}|${next.skin}`, value: next };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OCTAGON_SKIN_EVENT));
  }
  return next;
}

export function applyOctagonSkin(skin: OctagonSkin): boolean {
  if (!isOctagonSkin(skin)) return false;
  const preset = getOctagonSkinInfo(skin);
  applyOctagonConfig({
    skin: preset.id,
    radar: preset.radar,
    line: preset.line,
    node: preset.node,
  });
  return true;
}

export function resolveValueHex(
  value: number,
  skinId: OctagonSkin,
  dark: boolean,
  options?: {
    isOvercap?: boolean;
    isReady?: boolean;
    isLowest?: boolean;
    themeFallback?: { sage: string; indigo: string; ochre: string };
  },
): string {
  const skin = getOctagonSkinInfo(skinId);
  if (skin.byTier) {
    const tier = getValueTier(value);
    return dark ? tier.dark : tier.light;
  }
  if (skin.useThemeAccent) {
    if (options?.isOvercap || options?.isReady) return options.themeFallback?.indigo || "#3730a3";
    if (options?.isLowest) return options.themeFallback?.ochre || "#b45309";
    return options?.themeFallback?.sage || "#2d6a4f";
  }
  if (options?.isOvercap || options?.isReady) return dark ? skin.secondaryDark : skin.secondaryLight;
  if (options?.isLowest) return options.themeFallback?.ochre || (dark ? "#fbbf24" : "#b45309");
  return dark ? skin.primaryDark : skin.primaryLight;
}
