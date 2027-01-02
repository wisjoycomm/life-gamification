/**
 * The shape of one piece of land. Every place of a player has its own number, and the same number always gives the
 * same mountains, shores and landmarks. Land 0 is the plain form that every scene is built around. Pure.
 */
import type { LangText } from "../../core-engine/text";
import { BEACH_HEADLANDS, CLIFF_ISLETS, mulberry32, sampleFarHillY, sampleMeadowY, sampleMidHillY, type GardenBiome } from "./garden-pcg";
import { HERO_X, W } from "./garden-scene";

export type Line = (x: number) => number;
export type Place = { biome: GardenBiome; land: number };

/** Choices of one land. Land 0 always takes the plain one. */
export type Choices = {
  /** A number from `from` to `to`, or `plain`. */
  at: (plain: number, from: number, to: number) => number;
  often: (chance: number, plain: boolean) => boolean;
  /** 0 up to `count` - 1, and 0 in the plain form. */
  pick: (count: number) => number;
};

export function choicesOf(land: number, salt: number): Choices {
  const rng = mulberry32((Math.imul(land, 0x9e3779b1) ^ salt) >>> 0 || 1);
  return {
    at: (plain, from, to) => (land ? from + rng() * (to - from) : plain),
    often: (chance, plain) => (land ? rng() < chance : plain),
    pick: (count) => (land ? Math.floor(rng() * count) : 0),
  };
}

const step = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const inside = (x: number) => Math.max(0, Math.min(W, x));

export function landShape(land: number) {
  const { at, often, pick } = choicesOf(land, 0x1f83d9ab);
  /** Landmarks change sides. */
  const side = often(0.5, false) ? -1 : 1, mirror: Line = (x) => (side < 0 ? 2 * HERO_X - x : x);
  /** A slow wave of the ground, small enough that every tree still stands on it. */
  const wave = (high: number): Line => {
    const a = at(0, -high, high), b = at(0, -high * 0.6, high * 0.6), p = at(0, 0, 6), q = at(0, 0, 6);
    return (x) => a * Math.sin(x * 0.017 + p) + b * Math.sin(x * 0.041 + q);
  };
  const far = wave(1.8), mid = wave(2.4), meadow = wave(1.4);

  // The mountains: how high, how wide and how sharp.
  const high = at(1, 0.6, 1.3), wide = at(1, 0.72, 1.4), sharp = at(1, 0.4, 1.8);
  const [p1, p2, p3, p4, p5, p6] = [0.6, 1.2, 2.4, 0.4, 0.7, 2.1].map((plain) => at(plain, 0, 6.28));
  const ranges: readonly [Line, Line, Line] = [
    (x) => -50 - high * 13 * Math.sin(x * 0.017 * wide + p1) - sharp * 8 * Math.abs(Math.sin(x * 0.036 * wide + p2)) - 2 * Math.sin(x * 0.13 + p2),
    (x) => -36 - high * 12 * Math.sin(x * 0.022 * wide + p3) - sharp * 7 * Math.abs(Math.sin(x * 0.046 * wide + p4)) - 2.4 * Math.sin(x * 0.15 + p3) - 0.9 * Math.sin(x * 0.37),
    (x) => -17 - Math.min(1.2, high) * 9 * Math.sin(x * 0.031 * wide + p5) - 5 * Math.sin(x * 0.083 + p6) - 1.5 * Math.sin(x * 0.21) - 0.6 * Math.sin(x * 0.47),
  ];

  // The bay of the lake gets narrower or moves aside, but it never reaches the grown trees at its banks.
  const bay = at(38, 26, 38), aside = at(0, bay - 38, 38 - bay), b1 = at(0, 0, 6), b2 = at(0, 0, 6);
  const bank: Line = (x) => 178 - 21 * step((Math.abs(x - HERO_X - aside) - bay) / 34) + Math.sin(x * 0.09 + b1) * 0.9 + Math.sin(x * 0.23 + b2) * 0.5;
  const t1 = at(2.2, 0, 6), t2 = at(0, 0, 6), swing = at(3, 1.5, 4);
  /** Where the last wave stops on the beach. */
  const tide: Line = (x) => 172 + swing * Math.sin(x * 0.018 + t1) + 1.1 * Math.sin(x * 0.071 + t2) + 0.5 * Math.sin(x * 0.19);

  const flip = <T extends { xMin: number; xMax: number }>(part: T): T => (side < 0 ? { ...part, xMin: mirror(part.xMax), xMax: mirror(part.xMin) } : part);
  const islets = CLIFF_ISLETS.map((islet) => {
    const move = at(0, -12, 12), grow = at(0, -13, 11);
    return flip({ xMin: islet.xMin + move - grow, xMax: islet.xMax + move + grow, topOffset: islet.topOffset + at(0, -8, 6) });
  });
  const capeLeft = { ...BEACH_HEADLANDS.left, xMax: BEACH_HEADLANDS.left.xMax + at(0, -34, 22) };
  const capeRight = { ...BEACH_HEADLANDS.right, xMin: BEACH_HEADLANDS.right.xMin + at(0, -14, 40) };

  return {
    land, side, mirror, ranges, bank, tide, islets,
    headlands: side < 0 ? { left: flip(capeRight), right: flip(capeLeft) } : { left: capeLeft, right: capeRight },
    snow: often(0.38, false),
    farHill: ((x, y) => sampleFarHillY(inside(x), y) + far(x)) as (x: number, farY: number) => number,
    midHill: ((x, y) => sampleMidHillY(inside(x), y) + mid(x)) as (x: number, midY: number) => number,
    meadow: ((x) => sampleMeadowY(inside(x)) + meadow(x)) as Line,
    /** Which trees grow in the woods around, and which flowers in the grass. */
    woods: pick(4),
    flowers: pick(4),
    lanternX: mirror(at(216, 210, 232)),
  };
}
export type LandShape = ReturnType<typeof landShape>;

/** What stands on the hills of a land. The other choices of the hills come after these, from the same row. */
export function hillPlan(land: number) {
  const choices = choicesOf(land, 0x45d9f3b);
  return { home: choices.at(52, 88, 128), house: choices.pick(3), brook: choices.often(0.45, false), choices };
}

/** One place that a region is seen from. */
export type View = {
  id: string; name: LangText;
  /** How clearly the mountains stand behind it, 1 where nothing is said, and whether snow lies on them. */
  mountains?: number; snow?: true;
  /** The open water of a view that has a scene of its own: where its far shore is, and how far it reaches to the front. */
  water?: readonly [top: number, deep: number];
  /** What one hears there. The first views have their sounds in weather.ts. */
  sounds?: { stream?: number; waves?: number; falls?: number };
};
const view = (id: string, en: string, vi: string, more: Omit<View, "id" | "name"> = {}): View => ({ id, name: { en, vi }, ...more });

/** Every region is one real place, seen from four sides. The first view is the one that the region is built around. */
export const VIEWS: Record<GardenBiome, readonly View[]> = {
  hills: [view("hills", "Hills", "Đồi cỏ"), view("alpine", "Alpine Lake", "Hồ chân núi", { water: [149, 24], sounds: { waves: 0.3 } }), view("autumn", "Autumn Wood", "Rừng thu", { mountains: 0.5 }), view("town", "Old Town", "Làng cổ")],
  lake: [view("lake", "Lake", "Hồ nước"), view("islands", "Pine Islands", "Đảo thông", { mountains: 0.35, water: [141, 32], sounds: { waves: 0.4 } }), view("fell", "Bare Hill", "Đồi trọc", { mountains: 0.6 }), view("cabin", "Log Cabin", "Nhà gỗ", { mountains: 0.35 })],
  zen: [view("zen", "Zen", "Vườn Zen"), view("bamboo", "Bamboo Grove", "Rừng tre", { mountains: 0.4 }), view("bridge", "Red Bridge", "Cầu đỏ", { mountains: 0.7, water: [152, 22], sounds: { stream: 0.4 } }), view("cherries", "Cherry Hill", "Đồi anh đào", { mountains: 0.6 })],
  cliff: [view("cliff", "Cliff", "Vách đá"), view("foot", "Cliff Foot", "Chân vách", { mountains: 0, water: [146, 28], sounds: { waves: 1 } }), view("karren", "Stone Field", "Đồng đá vôi", { mountains: 0.25 }), view("tower", "Watchtower", "Tháp canh", { mountains: 0, water: [144, 30], sounds: { waves: 0.6 } })],
  beach: [view("beach", "Beach", "Bãi biển"), view("heights", "Son Tra Heights", "Đỉnh Sơn Trà", { mountains: 0.55, water: [136, 36], sounds: { waves: 0.3 } }), view("pass", "Hai Van Pass", "Đèo Hải Vân", { mountains: 0.25, water: [143, 30], sounds: { waves: 0.5 } }), view("river", "Han River", "Sông Hàn", { mountains: 0.5, water: [150, 24], sounds: { waves: 0.3 } })],
  terraces: [view("terraces", "Terraces", "Ruộng bậc thang"), view("mound", "Round Hills", "Đồi mâm xôi", { mountains: 0.8, sounds: { stream: 0.3 } }), view("hamlet", "Cloud Hamlet", "Bản trong mây"), view("mill", "Water Wheel", "Suối cọn nước", { sounds: { stream: 0.9 } })],
  bay: [view("bay", "Karst Bay", "Vịnh đá"), view("peak", "Island Peak", "Đỉnh đảo", { mountains: 0, water: [122, 48], sounds: { waves: 0.2 } }), view("floating", "Floating Village", "Làng chài", { mountains: 0.2, water: [144, 32], sounds: { waves: 0.4 } }), view("cave", "Cave Mouth", "Cửa hang", { mountains: 0.2, water: [144, 30], sounds: { waves: 0.5 } })],
  desert: [view("dunes", "Dunes", "Cồn cát", { mountains: 0.16 }), view("oasis", "Oasis", "Ốc đảo", { mountains: 0.45, sounds: { stream: 0.3 } }), view("village", "Village", "Làng đất", { snow: true }), view("stones", "Stone Desert", "Đồng đá", { mountains: 0.3 })],
  maples: [view("redhills", "Red Hills", "Đồi lá đỏ", { mountains: 0.3 }), view("mirror", "Mirror Lake", "Hồ gương", { mountains: 0.25, water: [146, 28], sounds: { waves: 0.15 } }), view("sugarhouse", "Sugar Cabin", "Nhà nấu đường phong", { mountains: 0.3 }), view("greatriver", "Great River", "Sông lớn", { mountains: 0.4, water: [145, 29], sounds: { waves: 0.3 } })],
  island: [view("grove", "Olive Grove", "Vườn ô liu", { mountains: 0, water: [136, 11], sounds: { waves: 0.2 } }), view("gorge", "Gorge", "Hẻm đá", { mountains: 0, sounds: { stream: 0.3 } }), view("cove", "Turquoise Cove", "Vịnh ngọc", { mountains: 0, water: [140, 34], sounds: { waves: 0.6 } }), view("whitetown", "White Village", "Làng trắng", { mountains: 0, water: [138, 18], sounds: { waves: 0.3 } })],
  savanna: [view("plain", "Snow Peak Plain", "Đồng cỏ đỉnh tuyết", { mountains: 0 }), view("waterhole", "Waterhole", "Vũng nước voi", { mountains: 0.2, water: [157, 15], sounds: { stream: 0.1 } }), view("kopje", "Rock Island", "Gò đá", { mountains: 0.2 }), view("flamingos", "Flamingo Lake", "Hồ hồng hạc", { mountains: 0, water: [144, 30], sounds: { waves: 0.2 } })],
  canyon: [view("rim", "Canyon Rim", "Mép hẻm núi", { mountains: 0 }), view("slot", "Slot Canyon", "Khe đá", { mountains: 0 }), view("towers", "Stone Towers", "Trụ đá", { mountains: 0.25 }), view("bend", "River Bend", "Khúc sông móng ngựa", { mountains: 0, sounds: { stream: 0.3 } })],
};

/**
 * Lands from this number on are seen from any of the four places. The older ones were drawn when a region had only
 * its first view, and they keep it: a garden and a card never change their picture. The regions that came later always had all four.
 */
export const WIDE_LAND = 0x80000000;
export const OLD: readonly GardenBiome[] = ["hills", "lake", "zen", "cliff", "beach", "terraces", "bay"];
export const viewOf = ({ biome, land }: Place): View => VIEWS[biome][!OLD.includes(biome) || land >= WIDE_LAND ? choicesOf(land, 0x3c6ef372).pick(4) : 0];
/** The region whose own ground, water and light are in the picture. Null where the view has a scene of its own, on plain grass. */
export const homeScene = (place: Place): GardenBiome | null => (place.biome === "desert" || OLD.includes(place.biome) && viewOf(place) === VIEWS[place.biome][0] ? place.biome : null);

const NAMES: readonly LangText[] = [
  { en: "Misty", vi: "Sương Sớm" }, { en: "Quiet", vi: "Tĩnh Lặng" }, { en: "Golden", vi: "Nắng Vàng" }, { en: "Silver", vi: "Ánh Bạc" },
  { en: "Windy", vi: "Lộng Gió" }, { en: "Hidden", vi: "Ẩn Mình" }, { en: "Morning", vi: "Ban Mai" }, { en: "Evening", vi: "Hoàng Hôn" },
  { en: "Starlit", vi: "Đầy Sao" }, { en: "Old", vi: "Ngàn Xưa" }, { en: "Wandering", vi: "Phiêu Du" }, { en: "Blue", vi: "Xanh Biếc" },
  { en: "Drowsy", vi: "Mơ Màng" }, { en: "Cloudy", vi: "Mây Trôi" }, { en: "Singing", vi: "Chim Ca" }, { en: "Moonlit", vi: "Trăng Thanh" },
];
export const placeWord = (land: number) => Math.imul(land, 0x9e3779b1) >>> 28;

/** A name of its own for every place, such as "Misty Lake". */
export function placeName({ biome, land }: Place): LangText {
  const kind = viewOf({ biome, land }).name, word = NAMES[placeWord(land)];
  return { en: `${word.en} ${kind.en}`, vi: `${kind.vi} ${word.vi}` };
}
