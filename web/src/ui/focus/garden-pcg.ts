import type { LangText } from "../../core-engine/text";

export type TreeSpecies = "oak" | "blossom" | "fruit" | "willow" | "pine";

export type GardenBiome = "hills" | "lake" | "zen" | "cliff" | "beach";

export const GARDEN_BIOMES: readonly { id: GardenBiome; label: LangText }[] = [
  { id: "hills", label: { en: "Hills", vi: "Đồi cỏ" } },
  { id: "lake", label: { en: "Lake", vi: "Hồ nước" } },
  { id: "zen", label: { en: "Zen", vi: "Vườn Zen" } },
  { id: "cliff", label: { en: "Cliff", vi: "Vách đá" } },
  { id: "beach", label: { en: "Beach", vi: "Bãi biển" } },
];

export type TreeColorVariant = {
  name: LangText;
  bark: readonly [number, number, number];
  foliage: readonly [number, number, number, number];
  adornmentKind: "flower" | "fruit";
  adornmentPrimary: number;
  adornmentSecondary: number;
  adornmentCenter: number;
};

export type TreeAdornment = {
  kind: "flower" | "fruit";
  x: number;
  y: number;
  r: number;
  rot: number;
  color: number;
  secondary: number;
  center: number;
  appearM: number;
};

export type BranchSegment = {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  w0: number;
  w1: number;
  depth: number;
  startM: number;
  endM: number;
};

export type LeafDab = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  shade: 0 | 1 | 2 | 3;
  blossom: boolean;
  appearM: number;
  sway: number;
};

export type WillowTendril = {
  x: number;
  y: number;
  length: number;
  phase: number;
  appearM: number;
};

export type BarkStyle = "furrowed" | "lenticel" | "orchard" | "gnarled" | "scaly";

export type AerialRoot = {
  x: number;
  y: number;
  len: number;
};

export type TreeMutation =
  | "none"
  | "twin_trunks"
  | "windswept"
  | "twisted_spiral"
  | "lantern_canopy"
  | "heart_arch"
  | "ancient_banyan";

export type MutationRarity = "Rare" | "Epic" | "Mythic";

export const RARITY_LABELS: Record<MutationRarity, LangText> = {
  Rare: { en: "Rare", vi: "Hiếm" },
  Epic: { en: "Epic", vi: "Sử thi" },
  Mythic: { en: "Mythic", vi: "Thần thoại" },
};

export type GlowOrb = {
  x: number;
  y: number;
  r: number;
  color: number;
  appearM: number;
  stemLen?: number;
};

export type TreeWonderKind =
  | "bird_nest"
  | "fairy_house"
  | "fairy_lanterns"
  | "glow_mushrooms"
  | "wind_chime"
  | "owl_hollow";

export type TreeWonder = {
  kind: TreeWonderKind;
  x: number;
  y: number;
  side: -1 | 1;
  scale: number;
  color: number;
  accent: number;
  appearM: number;
  attach: "trunk" | "crown" | "ground";
};

export const MUTATION_CHANCE = 0.18;
export const RARE_WONDER_CHANCE = 0.12;

export const TREE_WONDERS: readonly {
  id: TreeWonderKind;
  label: LangText;
  weight: number;
  summary: string;
}[] = [
  { id: "bird_nest", label: { en: "Bird Nest", vi: "Tổ Chim" }, weight: 3, summary: "A woven twig nest with robin-blue eggs and a perched songbird" },
  { id: "fairy_house", label: { en: "Fairy Hollow", vi: "Nhà Tiên" }, weight: 2, summary: "A warm arched wooden door & glowing window tucked inside the trunk" },
  { id: "fairy_lanterns", label: { en: "Fairy Lanterns", vi: "Đèn Đom Đóm" }, weight: 2.2, summary: "Tiny hanging dewdrops glowing along the outer boughs" },
  { id: "glow_mushrooms", label: { en: "Glow Mushrooms", vi: "Nấm Phát Sáng" }, weight: 2.5, summary: "Luminous forest toadstools sprouting beside the roots" },
  { id: "wind_chime", label: { en: "Wind Chime", vi: "Chuông Gió" }, weight: 2, summary: "A glass & jade wind chime swaying softly under a bough" },
  { id: "owl_hollow", label: { en: "Little Owl", vi: "Hốc Cú" }, weight: 1.5, summary: "A cozy upper hollow with a wide-eyed golden owl peeking out" },
];

export const TREE_MUTATIONS: readonly {
  id: Exclude<TreeMutation, "none">;
  label: LangText;
  rarity: MutationRarity;
  weight: number;
  summary: string;
}[] = [
  { id: "twin_trunks", label: { en: "Twin Trunks", vi: "Song Thụ" }, rarity: "Rare", weight: 3, summary: "Dual curving trunks sharing an intertwined crown" },
  { id: "windswept", label: { en: "Windswept", vi: "Bạt Phong" }, rarity: "Rare", weight: 3, summary: "Coastal cliff bonsai swept dramatically by wind" },
  { id: "twisted_spiral", label: { en: "Coiled Dragon", vi: "Long Mộc" }, rarity: "Epic", weight: 2, summary: "S-coiled braided dragon trunk with cloud crown" },
  { id: "lantern_canopy", label: { en: "Lantern Canopy", vi: "Đèn Trời" }, rarity: "Epic", weight: 2, summary: "Overarching umbrella boughs hung with glowing lanterns" },
  { id: "heart_arch", label: { en: "Heart Arch", vi: "Liên Lý" }, rarity: "Epic", weight: 1.5, summary: "Twin trunks curving out and meeting in a luminous arch" },
  { id: "ancient_banyan", label: { en: "Ancient Banyan", vi: "Cổ Thụ" }, rarity: "Mythic", weight: 1, summary: "Monumental spirit trunk with cascading aerial roots & golden orbs" },
];

export type ProceduralTree = {
  seed: number;
  species: TreeSpecies;
  label: LangText;
  variantName: LangText;
  barkStyle: BarkStyle;
  mutation: TreeMutation;
  mutationLabel: LangText | null;
  mutationRarity: MutationRarity | null;
  colors: TreeColorVariant;
  branches: BranchSegment[];
  leaves: LeafDab[];
  adornments: TreeAdornment[];
  tendrils: WillowTendril[];
  aerialRoots: AerialRoot[];
  glowOrbs: GlowOrb[];
  wonders: TreeWonder[];
  rarity: MutationRarity | null;
  rarityLabel: LangText | null;
  rootLeft: number;
  rootRight: number;
};

export type MeadowLayout = {
  farY: number;
  midY: number;
  grass: { x: number; y: number; s: number; lean: number }[];
  flowers: { x: number; y: number; s: number; kind: number }[];
  clouds: { x: number; y: number; speed: number; scale: number; lobes: number }[];
};

export const AVERAGE_TREE_GROWTH_MINUTES = 300;

export const TREE_SPECIES: readonly {
  id: TreeSpecies;
  label: LangText;
  short: LangText;
  growthMinutes: number;
  shapeSummary: string;
}[] = [
  { id: "oak", label: { en: "Oak", vi: "Cây sồi" }, short: { en: "Oak", vi: "Sồi" }, growthMinutes: 390, shapeSummary: "Tall stout trunk & broad spreading crown" },
  { id: "blossom", label: { en: "Blossom", vi: "Cây hoa" }, short: { en: "Blossom", vi: "Hoa" }, growthMinutes: 210, shapeSummary: "Curving branches covered in 5-petal blooms" },
  { id: "fruit", label: { en: "Fruit Tree", vi: "Cây ăn quả" }, short: { en: "Fruit", vi: "Ăn quả" }, growthMinutes: 270, shapeSummary: "Compact orchard dome heavy with hanging fruit" },
  { id: "willow", label: { en: "Willow", vi: "Cây liễu" }, short: { en: "Willow", vi: "Liễu" }, growthMinutes: 300, shapeSummary: "Graceful arched crown & cascading leafy vines" },
  { id: "pine", label: { en: "Cedar Pine", vi: "Cây thông" }, short: { en: "Pine", vi: "Thông" }, growthMinutes: 330, shapeSummary: "Straight leader with tiered conical boughs" },
];

export function getSpeciesGrowthMinutes(species: TreeSpecies): number {
  return TREE_SPECIES.find((item) => item.id === species)?.growthMinutes ?? AVERAGE_TREE_GROWTH_MINUTES;
}

export const SPECIES_VARIANTS: Record<TreeSpecies, readonly TreeColorVariant[]> = {
  oak: [
    {
      name: { en: "Emerald Oak", vi: "Sồi lục bảo" },
      bark: [0x5c4433, 0x3f2d21, 0x7d604b],
      foliage: [0x1c4a39, 0x2d6d50, 0x45966f, 0x7dcf9e],
      adornmentKind: "flower",
      adornmentPrimary: 0xf7d66a,
      adornmentSecondary: 0xfff5d6,
      adornmentCenter: 0xd97706,
    },
    {
      name: { en: "Crimson Maple", vi: "Phong đỏ thẫm" },
      bark: [0x543c39, 0x372523, 0x765853],
      foliage: [0x781d26, 0xa82a34, 0xd9483b, 0xf58458],
      adornmentKind: "fruit",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff7ed,
    },
    {
      name: { en: "Golden Ginkgo", vi: "Bạch quả vàng" },
      bark: [0x614e3d, 0x423428, 0x856d57],
      foliage: [0x926114, 0xba821b, 0xe0aa26, 0xf7d24c],
      adornmentKind: "fruit",
      adornmentPrimary: 0xfacc15,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Autumn Copper", vi: "Sồi thu ánh đồng" },
      bark: [0x573b2c, 0x3a261b, 0x795642],
      foliage: [0x7c3718, 0xa84c1f, 0xd46d2c, 0xf09c48],
      adornmentKind: "fruit",
      adornmentPrimary: 0xef4444,
      adornmentSecondary: 0xfca5a5,
      adornmentCenter: 0xfffbeb,
    },
    {
      name: { en: "Jade Banyan", vi: "Đa ngọc bích" },
      bark: [0x5a4c42, 0x3b312a, 0x7a685b],
      foliage: [0x134e4a, 0x1d7066, 0x2c9c8c, 0x62cfb8],
      adornmentKind: "fruit",
      adornmentPrimary: 0xf43f5e,
      adornmentSecondary: 0xfda4af,
      adornmentCenter: 0xfff1f2,
    },
    {
      name: { en: "Twilight Indigo", vi: "Sồi chàm hoàng hôn" },
      bark: [0x463d52, 0x2d2636, 0x635873],
      foliage: [0x29326b, 0x3b4991, 0x5669ba, 0x899fe3],
      adornmentKind: "flower",
      adornmentPrimary: 0xe9d5ff,
      adornmentSecondary: 0xf5d0fe,
      adornmentCenter: 0xfde047,
    },
  ],
  blossom: [
    {
      name: { en: "Sakura Rose", vi: "Anh đào hồng" },
      bark: [0x593d44, 0x3a262b, 0x7a5760],
      foliage: [0xc75c79, 0xe07b95, 0xf2a0b5, 0xfde0e8],
      adornmentKind: "flower",
      adornmentPrimary: 0xfef0f4,
      adornmentSecondary: 0xf9a8d4,
      adornmentCenter: 0xfacc15,
    },
    {
      name: { en: "Wisteria Violet", vi: "Tử đằng tím" },
      bark: [0x524256, 0x362a39, 0x725e78],
      foliage: [0x543884, 0x714fae, 0x9474d1, 0xc3adeb],
      adornmentKind: "flower",
      adornmentPrimary: 0xede9fe,
      adornmentSecondary: 0xd8b4fe,
      adornmentCenter: 0xfef08a,
    },
    {
      name: { en: "Flame Poinciana", vi: "Phượng vĩ đỏ" },
      bark: [0x573f33, 0x3a2920, 0x785949],
      foliage: [0x1f593b, 0x2f7d52, 0x48a36c, 0x78c78d],
      adornmentKind: "flower",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xef4444,
      adornmentCenter: 0xfef08a,
    },
    {
      name: { en: "Golden Cassia", vi: "Muồng hoàng yến" },
      bark: [0x5d4b37, 0x3f3223, 0x806950],
      foliage: [0x275d3b, 0x388253, 0x52a86e, 0x86d195],
      adornmentKind: "flower",
      adornmentPrimary: 0xfacc15,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xf97316,
    },
    {
      name: { en: "Azure Jacaranda", vi: "Phượng tím" },
      bark: [0x4c4759, 0x322e3c, 0x6b647c],
      foliage: [0x3b429f, 0x525cc7, 0x7580e6, 0xaab4fc],
      adornmentKind: "flower",
      adornmentPrimary: 0xe0e7ff,
      adornmentSecondary: 0xc7d2fe,
      adornmentCenter: 0xfef9c3,
    },
    {
      name: { en: "Ivory Magnolia", vi: "Mộc lan ngà" },
      bark: [0x5c4c45, 0x3f332d, 0x7c6860],
      foliage: [0x1b4d3e, 0x296b57, 0x3b9177, 0x6cc4a8],
      adornmentKind: "flower",
      adornmentPrimary: 0xfffcf5,
      adornmentSecondary: 0xfde2e4,
      adornmentCenter: 0xf59e0b,
    },
  ],
  fruit: [
    {
      name: { en: "Ruby Apple", vi: "Táo hồng ngọc" },
      bark: [0x5a3e2e, 0x3b281c, 0x7c5944],
      foliage: [0x1e4d33, 0x2d6e49, 0x439664, 0x78c790],
      adornmentKind: "fruit",
      adornmentPrimary: 0xe11d48,
      adornmentSecondary: 0xfb7185,
      adornmentCenter: 0xffe4e6,
    },
    {
      name: { en: "Mandarin Citrus", vi: "Quýt hồng" },
      bark: [0x594230, 0x3a2b1e, 0x785b44],
      foliage: [0x1b4a34, 0x2a6b4a, 0x3e9165, 0x6ec292],
      adornmentKind: "fruit",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff7ed,
    },
    {
      name: { en: "Sunburst Lemon", vi: "Chanh vàng" },
      bark: [0x5c4836, 0x3e3023, 0x7d644d],
      foliage: [0x245736, 0x357a4c, 0x4ca366, 0x82cf8f],
      adornmentKind: "fruit",
      adornmentPrimary: 0xeab308,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Velvet Peach", vi: "Đào nhung" },
      bark: [0x573c38, 0x3a2623, 0x785650],
      foliage: [0x22543e, 0x337557, 0x499c74, 0x7fd1a5],
      adornmentKind: "fruit",
      adornmentPrimary: 0xfb7185,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff1f2,
    },
    {
      name: { en: "Royal Plum", vi: "Mận hoàng gia" },
      bark: [0x4c3a44, 0x31242b, 0x6b5360],
      foliage: [0x1a473f, 0x28695c, 0x3b917f, 0x6dc4b0],
      adornmentKind: "fruit",
      adornmentPrimary: 0x9333ea,
      adornmentSecondary: 0xc084fc,
      adornmentCenter: 0xf3e8ff,
    },
    {
      name: { en: "Golden Pear", vi: "Lê vàng" },
      bark: [0x594635, 0x3b2e22, 0x7a624b],
      foliage: [0x265432, 0x397848, 0x52a362, 0x88d18f],
      adornmentKind: "fruit",
      adornmentPrimary: 0x84cc16,
      adornmentSecondary: 0xfde047,
      adornmentCenter: 0xf7fee7,
    },
  ],
  willow: [
    {
      name: { en: "Jade Willow", vi: "Liễu ngọc bích" },
      bark: [0x57483b, 0x3a2f26, 0x786554],
      foliage: [0x1d4d3e, 0x2d7059, 0x459978, 0x7cd1a8],
      adornmentKind: "flower",
      adornmentPrimary: 0xfef08a,
      adornmentSecondary: 0xd9f99d,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Golden Willow", vi: "Liễu vàng" },
      bark: [0x614e3a, 0x423426, 0x826b52],
      foliage: [0x4d6b1f, 0x71942c, 0x99bf3f, 0xcbe86b],
      adornmentKind: "flower",
      adornmentPrimary: 0xfde047,
      adornmentSecondary: 0xfef9c3,
      adornmentCenter: 0xf59e0b,
    },
    {
      name: { en: "Blossom Willow", vi: "Liễu hoa" },
      bark: [0x543c44, 0x37262c, 0x745560],
      foliage: [0x24594c, 0x367d6a, 0x50a68d, 0x86d4ba],
      adornmentKind: "flower",
      adornmentPrimary: 0xfbcfe8,
      adornmentSecondary: 0xf472b6,
      adornmentCenter: 0xfef08a,
    },
    {
      name: { en: "Moonlight Willow", vi: "Liễu ánh trăng" },
      bark: [0x474a5c, 0x2e303d, 0x656982],
      foliage: [0x1e4e5f, 0x2c7085, 0x4199b0, 0x75cfe0],
      adornmentKind: "flower",
      adornmentPrimary: 0xe0f2fe,
      adornmentSecondary: 0xa5f3fc,
      adornmentCenter: 0xfef08a,
    },
  ],
  pine: [
    {
      name: { en: "Forest Cedar", vi: "Tuyết tùng rừng" },
      bark: [0x573b2c, 0x3a261b, 0x785440],
      foliage: [0x143d32, 0x1e5c4a, 0x2e8267, 0x59b895],
      adornmentKind: "fruit",
      adornmentPrimary: 0xb45309,
      adornmentSecondary: 0xf59e0b,
      adornmentCenter: 0xfef3c7,
    },
    {
      name: { en: "Blue Spruce", vi: "Vân sam xanh" },
      bark: [0x4c423b, 0x322b26, 0x6b5d54],
      foliage: [0x183c4f, 0x245a73, 0x357d9c, 0x62add1],
      adornmentKind: "fruit",
      adornmentPrimary: 0x0ea5e9,
      adornmentSecondary: 0xbae6fd,
      adornmentCenter: 0xf0f9ff,
    },
    {
      name: { en: "Golden Larch", vi: "Thông rụng lá vàng" },
      bark: [0x5e4736, 0x402f23, 0x80634c],
      foliage: [0x6e5418, 0x997521, 0xc79b30, 0xf2c952],
      adornmentKind: "fruit",
      adornmentPrimary: 0xd97706,
      adornmentSecondary: 0xfcd34d,
      adornmentCenter: 0xfffbeb,
    },
    {
      name: { en: "Jade Cypress", vi: "Bách ngọc bích" },
      bark: [0x4e4237, 0x332b23, 0x6e5e4f],
      foliage: [0x13473a, 0x1c6956, 0x2b9176, 0x56c4a4],
      adornmentKind: "fruit",
      adornmentPrimary: 0x84cc16,
      adornmentSecondary: 0xd9f99d,
      adornmentCenter: 0xffffff,
    },
  ],
};

/** Colors that only a Mystery Seed grows. */
const MYSTERY_VARIANTS: Record<TreeSpecies, TreeColorVariant> = {
  oak: {
    name: { en: "Nebula Oak", vi: "Sồi tinh vân" },
    bark: [0x3a3350, 0x241f36, 0x5b5078],
    foliage: [0x2f1663, 0x53249a, 0x8f45d6, 0xdc92ff],
    adornmentKind: "flower",
    adornmentPrimary: 0xffd75e,
    adornmentSecondary: 0xfff3c4,
    adornmentCenter: 0xffffff,
  },
  blossom: {
    name: { en: "Aurora Blossom", vi: "Hoa cực quang" },
    bark: [0x3d4a55, 0x27313a, 0x5f707d],
    foliage: [0x0f6f78, 0x1fa9ad, 0x5fe0d2, 0xc9fff2],
    adornmentKind: "flower",
    adornmentPrimary: 0xff9ad5,
    adornmentSecondary: 0xffe0f3,
    adornmentCenter: 0xfff7b0,
  },
  fruit: {
    name: { en: "Stardust Fruit Tree", vi: "Cây quả bụi sao" },
    bark: [0x4a4d5c, 0x30323e, 0x6d7185],
    foliage: [0x3c4f6b, 0x5c7797, 0x8fb0cc, 0xd6ecfa],
    adornmentKind: "fruit",
    adornmentPrimary: 0xffc93c,
    adornmentSecondary: 0xffefb0,
    adornmentCenter: 0xffffff,
  },
  willow: {
    name: { en: "Phoenix Willow", vi: "Liễu phượng hoàng" },
    bark: [0x4b2e2a, 0x301b19, 0x70463f],
    foliage: [0x7a1420, 0xc2321f, 0xf07a2a, 0xffd36b],
    adornmentKind: "flower",
    adornmentPrimary: 0xffe27a,
    adornmentSecondary: 0xfff6d0,
    adornmentCenter: 0xff5a36,
  },
  pine: {
    name: { en: "Rose Quartz Pine", vi: "Thông thạch anh hồng" },
    bark: [0x51404a, 0x352831, 0x765e6c],
    foliage: [0x7d2a5a, 0xb8488a, 0xe583b8, 0xffd3ea],
    adornmentKind: "fruit",
    adornmentPrimary: 0x9be7ff,
    adornmentSecondary: 0xe2f9ff,
    adornmentCenter: 0xffffff,
  },
};
/** Free new seeds end at 0x7fffffff, so a seed from here on can only come from a Mystery Seed. */
const MYSTERY_SEEDS = 0xface0000;
export const isMysterySeed = (seed: number) => seed >>> 16 === MYSTERY_SEEDS >>> 16;
export const rollMysterySeed = () => MYSTERY_SEEDS + Math.floor(Math.random() * 0x10000);

export function getSpeciesVariants(species: TreeSpecies): readonly TreeColorVariant[] {
  return SPECIES_VARIANTS[species];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function range(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function growthStageLabel(progress: number, _hasSession: boolean, grownDone: boolean): LangText {
  if (grownDone || progress >= 0.88) return { en: "Mature", vi: "Trưởng thành" };
  if (progress < 0.04) return { en: "Seed", vi: "Hạt giống" };
  if (progress < 0.16) return { en: "Sprout", vi: "Nảy mầm" };
  if (progress < 0.36) return { en: "Sapling", vi: "Cây non" };
  if (progress < 0.64) return { en: "Branching", vi: "Ra nhánh" };
  return { en: "Lush", vi: "Sum suê" };
}

const SPECIES_BARK: Record<TreeSpecies, BarkStyle> = {
  oak: "furrowed",
  blossom: "lenticel",
  fruit: "orchard",
  willow: "gnarled",
  pine: "scaly",
};

function pointOnQuad(
  seg: Pick<BranchSegment, "x0" | "y0" | "cx" | "cy" | "x1" | "y1">,
  t: number,
): { x: number; y: number } {
  const inv = 1 - t;
  return {
    x: inv * inv * seg.x0 + 2 * inv * t * seg.cx + t * t * seg.x1,
    y: inv * inv * seg.y0 + 2 * inv * t * seg.cy + t * t * seg.y1,
  };
}

export function rollTreeMutation(seed: number): TreeMutation {
  const safeSeed = (seed >>> 0) || 1;
  const salted = ((safeSeed ^ 0x517cc1b7) >>> 0) || 1;
  const mrng = mulberry32(salted);
  const mystery = isMysterySeed(safeSeed);
  if (mrng() >= MUTATION_CHANCE && !mystery) return "none";
  const pool = mystery ? TREE_MUTATIONS.filter(({ rarity }) => rarity !== "Rare") : TREE_MUTATIONS;
  const totalWeight = pool.reduce((acc, item) => acc + item.weight, 0);
  let pick = mrng() * totalWeight;
  for (const item of pool) {
    pick -= item.weight;
    if (pick <= 0) return item.id;
  }
  return pool[0].id;
}

export function getMutationMeta(mutation: TreeMutation) {
  if (mutation === "none") return null;
  return TREE_MUTATIONS.find((item) => item.id === mutation) ?? null;
}

export function findSeedForMutation(
  mutation: Exclude<TreeMutation, "none">,
  startSeed = 1,
): number {
  let cursor = ((Math.floor(startSeed) % 0x7fffffff) + 0x7fffffff) % 0x7fffffff || 1;
  for (let i = 0; i < 50_000; i++) {
    if (rollTreeMutation(cursor) === mutation) return cursor;
    cursor = (cursor % 0x7fffffff) + 1;
  }
  return cursor;
}

export function getWonderMeta(kind: TreeWonderKind) {
  return TREE_WONDERS.find((item) => item.id === kind) ?? null;
}

function pickWeightedWonder(rng: () => number, exclude: ReadonlySet<TreeWonderKind>): TreeWonderKind {
  const pool = TREE_WONDERS.filter((item) => !exclude.has(item.id));
  if (pool.length === 0) return TREE_WONDERS[0].id;
  const total = pool.reduce((acc, item) => acc + item.weight, 0);
  let pick = rng() * total;
  for (const item of pool) {
    pick -= item.weight;
    if (pick <= 0) return item.id;
  }
  return pool[0].id;
}

export function rollTreeWonders(seed: number, mutation: TreeMutation = "none"): TreeWonderKind[] {
  const safeSeed = (seed >>> 0) || 1;
  const salted = ((safeSeed ^ 0x9e3779b9) >>> 0) || 1;
  const wrng = mulberry32(salted);
  const picked = new Set<TreeWonderKind>();
  const addRandom = () => {
    picked.add(pickWeightedWonder(wrng, picked));
  };

  if (mutation === "ancient_banyan") {
    picked.add("fairy_house");
    picked.add("bird_nest");
    picked.add(wrng() < 0.5 ? "glow_mushrooms" : "fairy_lanterns");
    return [...picked];
  }

  const mutMeta = getMutationMeta(mutation);
  if (mutMeta?.rarity === "Epic") {
    addRandom();
    if (wrng() < 0.45) addRandom();
    return [...picked];
  }

  if (mutMeta?.rarity === "Rare") {
    if (wrng() < 0.55) addRandom();
    return [...picked];
  }

  if (wrng() >= RARE_WONDER_CHANCE) return [];
  addRandom();
  if (wrng() < 0.14) addRandom();
  return [...picked];
}

export function findSeedForWonder(kind: TreeWonderKind, startSeed = 1): number {
  let cursor = ((Math.floor(startSeed) % 0x7fffffff) + 0x7fffffff) % 0x7fffffff || 1;
  for (let i = 0; i < 50_000; i++) {
    const mut = rollTreeMutation(cursor);
    if (rollTreeWonders(cursor, mut).includes(kind)) return cursor;
    cursor = (cursor % 0x7fffffff) + 1;
  }
  return cursor;
}

export function generateProceduralTree(
  seed: number,
  options?: { maxDepth?: number; scale?: number; species?: TreeSpecies; variantIndex?: number; mutation?: TreeMutation },
): ProceduralTree {
  const safeSeed = (seed >>> 0) || 1;
  const rng = mulberry32(safeSeed);
  const maxDepth = options?.maxDepth ?? 4;
  const scale = options?.scale ?? 1;
  const mutation: TreeMutation = options?.mutation ?? rollTreeMutation(safeSeed);
  const mutationMeta = getMutationMeta(mutation);

  const picked = options?.species
    ? (TREE_SPECIES.find((item) => item.id === options.species) ?? TREE_SPECIES[0])
    : TREE_SPECIES[Math.floor(rng() * TREE_SPECIES.length)];
  const species = picked.id;
  const barkStyle = SPECIES_BARK[species];
  const variantPool = SPECIES_VARIANTS[species];
  const randomVariantIdx = Math.floor(rng() * variantPool.length);
  const resolvedVariantIdx = typeof options?.variantIndex === "number"
    ? ((Math.floor(options.variantIndex) % variantPool.length) + variantPool.length) % variantPool.length
    : randomVariantIdx;
  const colors = isMysterySeed(safeSeed) ? MYSTERY_VARIANTS[species] : variantPool[resolvedVariantIdx];
  const branches: BranchSegment[] = [];
  const leaves: LeafDab[] = [];
  const adornments: TreeAdornment[] = [];
  const tendrils: WillowTendril[] = [];
  const aerialRoots: AerialRoot[] = [];
  const glowOrbs: GlowOrb[] = [];

  // Per-seed individual tree genetics (same species shares rules; individuals vary in stature, crown spread, girth & symmetry)
  const stature = range(rng, 0.74, 1.18);
  const widthFactor = range(rng, 0.78, 1.24) * (mutation === "lantern_canopy" ? 1.18 : 1);
  const girthFactor = range(rng, 0.85, 1.18) * (mutation === "ancient_banyan" ? 1.24 : 1);
  const asymmetry = range(rng, -0.35, 0.35);

  const rootSpreadMul = mutation === "ancient_banyan" ? 1.32 : mutation === "twin_trunks" || mutation === "heart_arch" ? 1.18 : 1;
  const rootLeft = (species === "oak"
    ? range(rng, 1.82, 2.22)
    : species === "fruit"
      ? range(rng, 1.35, 1.58)
      : range(rng, 1.48, 1.76)) * clamp(girthFactor, 0.9, 1.16) * rootSpreadMul;
  const rootRight = (species === "oak"
    ? range(rng, 1.82, 2.22)
    : species === "fruit"
      ? range(rng, 1.35, 1.58)
      : range(rng, 1.48, 1.76)) * clamp(girthFactor, 0.9, 1.16) * rootSpreadMul;

  const depthWindows: readonly [number, number][] = [
    [0.06, 0.24],
    [0.16, 0.38],
    [0.32, 0.58],
    [0.50, 0.78],
    [0.68, 0.94],
  ];

  const leanDir = rng() < 0.5 ? -1 : 1;
  const windDir = leanDir;
  const compMul = maxDepth <= 2 ? 0.58 : 1;

  const trunkLen = (
    species === "oak"
      ? range(rng, 30, 41)
      : species === "fruit"
        ? range(rng, 19, 27)
        : species === "blossom"
          ? range(rng, 38, 49)
          : species === "willow"
            ? range(rng, 36, 47)
            : range(rng, 23, 33)
  ) * scale * stature;

  const trunkW = (
    species === "oak"
      ? range(rng, 19.5, 24.0)
      : species === "fruit"
        ? range(rng, 16.0, 19.5)
        : species === "willow"
          ? range(rng, 15.8, 19.0)
          : species === "pine"
            ? range(rng, 15.4, 18.4)
            : range(rng, 13.4, 16.4)
  ) * scale * compMul * girthFactor;

  const trunkTilt = mutation === "windswept"
    ? windDir * range(rng, 0.44, 0.62)
    : species === "blossom"
      ? leanDir * range(rng, 0.24, 0.48)
      : species === "willow"
        ? leanDir * range(rng, 0.14, 0.32)
        : species === "pine"
          ? range(rng, -0.05, 0.05)
          : species === "fruit"
            ? range(rng, -0.10, 0.10) + asymmetry * 0.08
            : range(rng, -0.13, 0.13) + asymmetry * 0.10;

  function addLeafCluster(cx: number, cy: number, depth: number, radiusScale: number, baseAppear: number, countOverride?: number) {
    const isHero = maxDepth >= 4;
    const count = countOverride ?? (isHero ? (depth >= 4 ? 4 : depth === 3 ? 5 : 6) : (depth >= 2 ? 3 : 4));
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = (species === "pine" ? range(rng, 0, 8.2) : species === "willow" ? range(rng, 0, 6.2) : range(rng, 0, 7.0)) * radiusScale * scale;
      const lx = cx + Math.cos(ang) * dist;
      const yOffset = species === "oak" ? -range(rng, 0, 2.2) * radiusScale * scale : species === "willow" ? range(rng, 0, 2.2) * radiusScale * scale : 0;
      const yStretch = species === "pine" ? 0.30 : species === "willow" ? 1.1 : species === "oak" ? 0.65 : 0.78;
      const ly = cy + yOffset + Math.sin(ang) * dist * yStretch;

      let rx: number;
      let ry: number;
      let rot: number;
      if (species === "willow") {
        rx = range(rng, 2.2, 3.5) * radiusScale * scale;
        ry = range(rng, 7.2, 11.2) * radiusScale * scale;
        rot = range(rng, -0.18, 0.18);
      } else if (species === "pine") {
        rx = range(rng, 7.5, 12.2) * radiusScale * scale;
        ry = range(rng, 2.3, 3.7) * radiusScale * scale;
        rot = range(rng, -0.16, 0.16);
      } else if (species === "oak") {
        rx = range(rng, 6.0, 9.6) * radiusScale * scale;
        ry = range(rng, 4.5, 7.0) * radiusScale * scale;
        rot = range(rng, -0.5, 0.5);
      } else if (species === "fruit") {
        rx = range(rng, 5.2, 7.8) * radiusScale * scale;
        ry = range(rng, 4.8, 7.0) * radiusScale * scale;
        rot = range(rng, -0.7, 0.7);
      } else {
        rx = range(rng, 4.4, 7.2) * radiusScale * scale;
        ry = range(rng, 3.4, 5.4) * radiusScale * scale;
        rot = range(rng, -0.7, 0.7);
      }

      const lightScore = clamp(0.55 - lx / (95 * scale) - (ly + 70 * scale) / (135 * scale) + range(rng, -0.18, 0.18), 0, 1);
      const shade: 0 | 1 | 2 | 3 = lightScore > 0.74 ? 3 : lightScore > 0.50 ? 2 : lightScore > 0.26 ? 1 : 0;

      const blossomChance = species === "blossom" ? 0.26 : species === "oak" ? 0.05 : species === "fruit" ? 0.04 : 0.02;
      const blossom = rng() < blossomChance;
      const appearM = clamp(baseAppear + range(rng, 0.0, 0.08) + (blossom ? 0.03 : 0), Math.max(0.42, baseAppear), 0.96);

      leaves.push({
        x: lx,
        y: ly,
        rx,
        ry,
        rot,
        shade,
        blossom,
        appearM,
        sway: range(rng, 0.6, 1.4),
      });
    }

    let adornCount = 0;
    if (isHero) {
      if (species === "blossom") adornCount = adornments.length < 68 ? (depth >= 4 ? (rng() < 0.7 ? 2 : 1) : 2) : 0;
      else if (species === "fruit") adornCount = adornments.length < 40 ? (depth >= 3 ? (rng() < 0.72 ? 1 : 0) : 1) : 0;
      else adornCount = adornments.length < 18 && rng() < 0.45 ? 1 : 0;
    } else {
      if (species === "blossom") adornCount = adornments.length < 6 ? 1 : 0;
      else if (species === "fruit") adornCount = adornments.length < 4 ? 1 : 0;
      else adornCount = adornments.length < 3 && rng() < 0.35 ? 1 : 0;
    }

    for (let i = 0; i < adornCount; i++) {
      const isFruit = colors.adornmentKind === "fruit";
      const ax = isFruit
        ? cx + range(rng, -5.0, 5.0) * radiusScale * scale
        : cx + range(rng, -5.8, 5.8) * radiusScale * scale;
      const ay = isFruit
        ? cy + range(rng, 1.5, 4.8) * radiusScale * scale
        : cy + range(rng, -4.6, 4.6) * radiusScale * scale;
      const r = (isFruit ? range(rng, 2.8, 3.9) : species === "blossom" ? range(rng, 2.3, 3.5) : range(rng, 1.9, 2.8)) * radiusScale * scale;
      const useAlt = rng() < 0.38;
      adornments.push({
        kind: colors.adornmentKind,
        x: ax,
        y: ay,
        r,
        rot: range(rng, 0, Math.PI * 2),
        color: useAlt ? colors.adornmentSecondary : colors.adornmentPrimary,
        secondary: useAlt ? colors.adornmentPrimary : colors.adornmentSecondary,
        center: colors.adornmentCenter,
        appearM: clamp(baseAppear + range(rng, isFruit ? 0.06 : 0.03, 0.14), Math.max(0.56, baseAppear), 0.96),
      });
    }
  }

  type PendingBranch = {
    x0: number;
    y0: number;
    angle: number;
    length: number;
    w0: number;
    depth: number;
    bendOverride?: number;
    pineTier?: boolean;
    role?: "coiledUpper" | "heartArch" | "twinTrunk";
    customTarget?: { x1: number; y1: number; cx: number; cy: number };
  };
  const maxBranches = maxDepth >= 4 ? Math.round(range(rng, 92, 122)) : 24;
  const maxTendrils = maxDepth >= 4 ? Math.round(range(rng, 26, 38)) : 8;
  const maxOrbs = maxDepth >= 4 ? 12 : 4;
  const maxAerial = mutation === "ancient_banyan" ? (maxDepth >= 4 ? 11 : 4) : mutation === "twisted_spiral" ? 4 : 5;

  const trunkBend = mutation === "windswept"
    ? -windDir * range(rng, 0.30, 0.44) * trunkLen
    : mutation === "twisted_spiral"
      ? leanDir * range(rng, 0.42, 0.56) * trunkLen
      : species === "blossom"
        ? -leanDir * range(rng, 0.30, 0.50) * trunkLen
        : species === "pine"
          ? range(rng, -0.05, 0.05) * trunkLen
          : species === "willow"
            ? -leanDir * range(rng, 0.20, 0.36) * trunkLen
            : species === "oak"
              ? range(rng, -0.16, 0.16) * trunkLen
              : undefined;

  function maybePushOrb(ox: number, oy: number, startM: number, lantern: boolean) {
    if (glowOrbs.length >= maxOrbs) return;
    const stemLen = lantern ? range(rng, 10, 21) * scale : 0;
    const finalY = clamp(oy + stemLen, -118 * scale, -14 * scale);
    const actualStem = lantern ? Math.max(8 * scale, finalY - oy) : 0;
    glowOrbs.push({
      x: clamp(ox, -108 * scale, 108 * scale),
      y: finalY,
      r: (lantern ? range(rng, 2.5, 3.7) : range(rng, 2.0, 3.3)) * scale,
      color: glowOrbs.length % 2 === 0 ? colors.adornmentPrimary : 0xfde68a,
      appearM: clamp(startM + 0.12, 0.56, 0.94),
      stemLen: actualStem > 0 ? actualStem : undefined,
    });
  }

  function maybePushAerial(ax: number, ay: number) {
    if (aerialRoots.length >= maxAerial || maxDepth < 4) return;
    const dropLen = mutation === "ancient_banyan"
      ? Math.min(-ay - 2 * scale, range(rng, 28, 72) * scale)
      : Math.min(-ay - 2 * scale, range(rng, 20, 44) * scale);
    if (dropLen > 12 * scale) {
      aerialRoots.push({ x: ax, y: ay, len: dropLen });
    }
  }

  if (species === "pine") {
    const [sStart, sEnd] = depthWindows[0];
    const pineTopY = -clamp(range(rng, 96, 120) * clamp(stature, 0.84, 1.15), 82, 122) * scale;
    const pineQueue: PendingBranch[] = [];

    if (mutation === "twin_trunks" || mutation === "heart_arch") {
      const spread = mutation === "heart_arch" ? range(rng, 0.40, 0.50) : range(rng, 0.18, 0.28);
      const tLenBase = clamp(trunkLen, 22 * scale, 34 * scale);
      const spineRoots: { side: -1 | 1; tipX: number; tipY: number; w: number; topY: number }[] = [];

      for (const side of [-1, 1] as const) {
        const tilt = side * spread;
        const tLen = (side === 1 && mutation === "twin_trunks" ? tLenBase * 0.88 : tLenBase * 1.02);
        const w0 = trunkW * (side === 1 && mutation === "twin_trunks" ? 0.68 : 0.76);
        const w1 = w0 * 0.68;
        const x1 = clamp(Math.cos(-Math.PI / 2 + tilt) * tLen, -32 * scale, 32 * scale);
        const y1 = -clamp(Math.abs(Math.sin(-Math.PI / 2 + tilt) * tLen), 22 * scale, 34 * scale);
        const cx = x1 * (mutation === "heart_arch" ? 0.75 : 0.45) + side * (mutation === "heart_arch" ? 8 * scale : 2 * scale);
        const cy = y1 * 0.5;
        branches.push({ x0: 0, y0: 0, cx, cy, x1, y1, w0, w1, depth: 0, startM: sStart, endM: sEnd });
        spineRoots.push({
          side,
          tipX: x1,
          tipY: y1,
          w: w1,
          topY: side === 1 && mutation === "twin_trunks" ? pineTopY * 0.82 : pineTopY,
        });
      }

      if (mutation === "heart_arch") {
        // Connect left & right trunks into a luminous alpine heart arch + crowning spire
        const apexY = -clamp(trunkLen * 2.1, 66, 86) * scale;
        for (const root of spineRoots) {
          const [wA, wB] = depthWindows[1];
          const archSeg: BranchSegment = {
            x0: root.tipX,
            y0: root.tipY,
            cx: root.tipX * 1.18 + root.side * 12 * scale,
            cy: (root.tipY + apexY) * 0.5 - 8 * scale,
            x1: root.side * 2 * scale,
            y1: apexY,
            w0: root.w,
            w1: root.w * 0.60,
            depth: 1,
            startM: wA,
            endM: wB,
          };
          branches.push(archSeg);
          const archMid = pointOnQuad(archSeg, 0.5);
          addLeafCluster(archMid.x, archMid.y, 2, 0.82, (wA + wB) * 0.5);
          // Outward low needle tier keeping iconic wide bottom silhouette
          pineQueue.push({
            x0: root.tipX,
            y0: root.tipY,
            angle: root.side < 0 ? Math.PI - 0.14 : 0.14,
            length: range(rng, 52, 62) * widthFactor * scale,
            w0: root.w * 0.65,
            depth: 1,
            pineTier: true,
          });
          // Mid shoulder needle tier
          const midPt = pointOnQuad(archSeg, 0.52);
          pineQueue.push({
            x0: midPt.x,
            y0: midPt.y,
            angle: root.side < 0 ? Math.PI - 0.10 : 0.10,
            length: range(rng, 36, 44) * widthFactor * scale,
            w0: root.w * 0.45,
            depth: 2,
            pineTier: true,
          });
        }
        // Central alpine peak above arch apex
        let prevX = 0;
        let prevY = apexY;
        let prevW = trunkW * 0.36;
        for (let d = 2; d <= Math.min(maxDepth, 4); d++) {
          const nextY = apexY + (pineTopY - apexY) * ((d - 1) / 3);
          const nextX = prevX + range(rng, -1.5, 1.5) * scale;
          const nextW = prevW * 0.65;
          const [wA, wB] = depthWindows[Math.min(d, depthWindows.length - 1)];
          branches.push({ x0: prevX, y0: prevY, cx: (prevX + nextX) * 0.5, cy: (prevY + nextY) * 0.5, x1: nextX, y1: nextY, w0: prevW, w1: nextW, depth: d, startM: wA, endM: wB });
          for (const side of [-1, 1] as const) {
            pineQueue.push({
              x0: nextX,
              y0: nextY,
              angle: side < 0 ? Math.PI - 0.12 : 0.12,
              length: Math.max(9, (26 - d * 4) * scale),
              w0: nextW * 0.72,
              depth: d,
              pineTier: true,
            });
          }
          if (d === Math.min(maxDepth, 4)) addLeafCluster(nextX, nextY - 2 * scale, d, 0.72, wB - 0.04, 6);
          prevX = nextX;
          prevY = nextY;
          prevW = nextW;
        }
        // Luminous spirit orbs framing the open heart portal
        const archOrbs: [number, number][] = [[-16, -42], [16, -42], [-22, -58], [22, -58], [-12, -72], [12, -72], [0, -78]];
        archOrbs.slice(0, maxOrbs).forEach(([ox, oy], idx) => {
          maybePushOrb(ox * scale, oy * scale, 0.55 + idx * 0.04, false);
        });
      } else {
        // twin_trunks pine: two independent alpine spires
        for (const root of spineRoots) {
          let prevX = root.tipX;
          let prevY = root.tipY;
          let prevW = root.w;
          const spireSegs: BranchSegment[] = [];
          for (let sIdx = 0; sIdx < 4; sIdx++) {
            const d = Math.min(maxDepth, sIdx + 1);
            if (d > maxDepth) break;
            const frac = (sIdx + 1) / 4;
            const nextY = root.tipY + (root.topY - root.tipY) * frac;
            const nextX = prevX + root.side * 3.5 * scale + range(rng, -1.5, 1.5) * scale;
            const nextW = prevW * 0.62;
            const [wA, wB] = depthWindows[Math.min(d, depthWindows.length - 1)];
            const seg: BranchSegment = { x0: prevX, y0: prevY, cx: (prevX + nextX) * 0.5, cy: (prevY + nextY) * 0.5, x1: nextX, y1: nextY, w0: prevW, w1: nextW, depth: d, startM: wA, endM: wB };
            branches.push(seg);
            spireSegs.push(seg);
            if (sIdx === 3 || d === maxDepth) addLeafCluster(nextX, nextY - 2 * scale, Math.max(2, d), 0.72, wB - 0.04, 6);
            prevX = nextX;
            prevY = nextY;
            prevW = nextW;
          }
          const tiers = maxDepth >= 4 ? 5 : 3;
          for (let tIdx = 0; tIdx < tiers; tIdx++) {
            const frac = tiers > 1 ? tIdx / (tiers - 1) : 0;
            const tierY = root.tipY * 0.92 + (root.topY * 0.9 - root.tipY * 0.92) * frac;
            const depth = frac < 0.34 ? 1 : frac < 0.68 ? 2 : frac < 0.88 ? 3 : 4;
            if (depth > maxDepth) continue;
            const segMatch = spireSegs.find((s) => tierY <= s.y0 && tierY >= s.y1) ?? spireSegs[0];
            const sx = segMatch ? pointOnQuad(segMatch, 0.5).x : root.tipX;
            for (const side of [-1, 1] as const) {
              const isOuter = side === root.side;
              const len = (50 - frac * 38) * (isOuter ? 1.12 : 0.58) * widthFactor;
              pineQueue.push({
                x0: sx,
                y0: clamp(tierY + range(rng, -2.5, 2.5) * scale, root.topY + 6 * scale, -18 * scale),
                angle: side < 0 ? Math.PI - range(rng, 0.06, 0.22) : range(rng, 0.06, 0.22),
                length: Math.max(9, len) * scale,
                w0: root.w * (0.58 - frac * 0.32),
                depth,
                pineTier: true,
              });
            }
          }
        }
      }
    } else {
      const spineX0 = mutation === "windswept"
        ? windDir * range(rng, 7, 11) * scale
        : mutation === "twisted_spiral"
          ? leanDir * range(rng, 7, 11) * scale
          : Math.cos(-Math.PI / 2 + trunkTilt) * trunkLen;
      const spineY0 = -clamp(trunkLen, 20 * scale, 34 * scale);
      branches.push({
        x0: 0,
        y0: 0,
        cx: spineX0 * 0.35 + (mutation === "twisted_spiral" ? leanDir * 5 * scale : 0),
        cy: spineY0 * 0.5,
        x1: spineX0,
        y1: spineY0,
        w0: trunkW,
        w1: trunkW * 0.66,
        depth: 0,
        startM: sStart,
        endM: sEnd,
      });

      const spineFracs = [0.30, 0.58, 0.82, 1.0];
      const spineSegments: BranchSegment[] = [branches[0]];
      let prevX = spineX0;
      let prevY = spineY0;
      let prevW = trunkW * 0.66;
      for (let sIdx = 0; sIdx < spineFracs.length; sIdx++) {
        const d = Math.min(maxDepth, sIdx + 1);
        if (d > maxDepth) break;
        const nextY = spineY0 + (pineTopY - spineY0) * spineFracs[sIdx];
        const nextX = mutation === "windswept"
          ? prevX + windDir * range(rng, 4.5, 7.5) * scale
          : mutation === "twisted_spiral"
            ? (sIdx % 2 === 0 ? -leanDir : leanDir) * (12 - sIdx * 1.8) * scale
            : prevX + range(rng, -2.0, 2.0) * scale;
        const nextW = prevW * 0.62;
        const [winA, winB] = depthWindows[Math.min(d, depthWindows.length - 1)];
        const spineSeg: BranchSegment = {
          x0: prevX,
          y0: prevY,
          cx: (prevX + nextX) * 0.5 + (mutation === "twisted_spiral" ? (sIdx % 2 === 0 ? leanDir : -leanDir) * 6 * scale : 0),
          cy: (prevY + nextY) * 0.5,
          x1: nextX,
          y1: nextY,
          w0: prevW,
          w1: nextW,
          depth: d,
          startM: winA,
          endM: winB,
        };
        branches.push(spineSeg);
        spineSegments.push(spineSeg);
        if (sIdx === spineFracs.length - 1 || d === maxDepth) {
          addLeafCluster(nextX, nextY - 2 * scale, Math.max(2, d), 0.72, winB - 0.04, 6);
        }
        prevX = nextX;
        prevY = nextY;
        prevW = nextW;
      }

      const spineXAtY = (targetY: number): number => {
        for (const seg of spineSegments) {
          if (targetY <= seg.y0 && targetY >= seg.y1) {
            const span = seg.y0 - seg.y1;
            const t = span > 0.01 ? clamp((seg.y0 - targetY) / span, 0, 1) : 0;
            return pointOnQuad(seg, t).x;
          }
        }
        return spineSegments[spineSegments.length - 1]?.x1 ?? 0;
      };

      const tierCount = maxDepth >= 4 ? Math.floor(range(rng, 5, 8.99)) : 4;
      const baseY = spineY0 * 0.88;
      const topTierY = pineTopY * 0.88;
      for (let tIdx = 0; tIdx < tierCount; tIdx++) {
        const frac = tierCount > 1 ? tIdx / (tierCount - 1) : 0;
        const tierY = baseY + (topTierY - baseY) * frac;
        const depth = frac < 0.30 ? 1 : frac < 0.66 ? 2 : frac < 0.86 ? 3 : 4;
        if (depth > maxDepth) continue;
        const baseLen = (58 - frac * 45) * widthFactor;
        const tierW = trunkW * (0.48 - frac * 0.31);
        for (const side of [-1, 1] as const) {
          const yJitter = range(rng, -3.5, 3.5) * scale;
          const y0 = clamp(tierY + yJitter, pineTopY + 6 * scale, -18 * scale);
          const windMul = mutation === "windswept" ? (side === windDir ? 1.35 : 0.42) : 1;
          const sideAsym = (1 + side * asymmetry * 0.26) * windMul;
          const ang = mutation === "windswept"
            ? (windDir > 0 ? range(rng, -0.10, 0.24) : Math.PI - range(rng, -0.10, 0.24))
            : side < 0 ? Math.PI - range(rng, 0.05, 0.24) : range(rng, 0.05, 0.24);
          pineQueue.push({
            x0: spineXAtY(y0),
            y0,
            angle: ang,
            length: Math.max(9, baseLen * sideAsym * range(rng, 0.86, 1.14)) * scale,
            w0: tierW,
            depth,
            pineTier: true,
          });
        }
      }
    }

    while (pineQueue.length > 0 && branches.length < maxBranches) {
      const job = pineQueue.shift()!;
      const { x0, y0, angle, length, w0, depth } = job;
      const x1 = clamp(x0 + Math.cos(angle) * length, -108 * scale, 108 * scale);
      const y1 = clamp(y0 + Math.sin(angle) * length + length * 0.08, -124 * scale, -10 * scale);
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5 + 2.5 * scale;
      const w1 = w0 * 0.56;
      const [startM, endM] = depthWindows[Math.min(depth, depthWindows.length - 1)];

      const pSeg: BranchSegment = { x0, y0, cx, cy, x1, y1, w0, w1, depth, startM, endM };
      branches.push(pSeg);
      const rScale = depth <= 1 ? 0.96 : depth === 2 ? 0.88 : depth === 3 ? 0.78 : 0.68;
      addLeafCluster(x1, y1, depth, rScale, endM - 0.04);
      if (depth <= 2) {
        const pMid = pointOnQuad(pSeg, 0.5);
        addLeafCluster(pMid.x, pMid.y, depth, rScale * 0.9, (startM + endM) * 0.5, maxDepth >= 4 ? 5 : 3);
      }

      if (mutation === "ancient_banyan" && depth <= 2 && Math.abs(x1) > 14 * scale) {
        maybePushAerial(x1, y1);
        if (Math.abs(cx) > 12 * scale) maybePushAerial(cx, cy);
      } else if (mutation === "twisted_spiral" && depth === 1 && Math.abs(x1) > 18 * scale) {
        maybePushAerial(x1, y1);
      }

      if (mutation === "lantern_canopy" && depth >= 1 && depth <= 3) {
        maybePushOrb(x1, y1, startM, true);
        if (depth === 1) maybePushOrb(cx, cy, startM, true);
      } else if (mutation === "ancient_banyan" && depth >= 2) {
        maybePushOrb(x1 + range(rng, -6, 6) * scale, y1 + range(rng, -6, 6) * scale, startM, false);
      }

      if (depth >= maxDepth) continue;
      const side = mutation === "windswept" ? windDir : (Math.cos(angle) >= 0 ? 1 : -1);
      const subCount = depth === 1 ? (rng() < 0.35 ? 3 : 2) : rng() < 0.20 ? 1 : 2;
      for (let i = 0; i < subCount; i++) {
        const nextAng = (side > 0 ? 0 : Math.PI) + (i === 0 ? -0.18 : i === 1 ? 0.22 : 0.03) * side + range(rng, -0.07, 0.07);
        const attachT = i === 0 ? range(rng, 0.42, 0.62) : i === 1 ? range(rng, 0.82, 1.0) : range(rng, 0.65, 0.85);
        const pt = pointOnQuad({ x0, y0, cx, cy, x1, y1 }, attachT);
        pineQueue.push({
          x0: pt.x,
          y0: pt.y,
          angle: nextAng,
          length: length * range(rng, 0.45, 0.64),
          w0: w1,
          depth: depth + 1,
          pineTier: true,
        });
      }
    }
  } else {
    const queue: PendingBranch[] = [];
    if (mutation === "twin_trunks") {
      queue.push(
        {
          x0: 0,
          y0: 0,
          angle: -Math.PI / 2 - range(rng, 0.26, 0.38),
          length: trunkLen * range(rng, 0.95, 1.08),
          w0: trunkW * 0.78,
          depth: 0,
          bendOverride: -range(rng, 0.20, 0.32) * trunkLen,
        },
        {
          x0: 0,
          y0: 0,
          angle: -Math.PI / 2 + range(rng, 0.22, 0.36),
          length: trunkLen * range(rng, 0.82, 0.94),
          w0: trunkW * 0.68,
          depth: 0,
          bendOverride: range(rng, 0.20, 0.32) * trunkLen,
        },
      );
    } else if (mutation === "heart_arch") {
      queue.push(
        {
          x0: 0,
          y0: 0,
          angle: -Math.PI / 2 - range(rng, 0.44, 0.56),
          length: trunkLen * 0.96,
          w0: trunkW * 0.72,
          depth: 0,
          bendOverride: -0.36 * trunkLen,
        },
        {
          x0: 0,
          y0: 0,
          angle: -Math.PI / 2 + range(rng, 0.44, 0.56),
          length: trunkLen * 0.96,
          w0: trunkW * 0.72,
          depth: 0,
          bendOverride: 0.36 * trunkLen,
        },
      );
    } else {
      queue.push({
        x0: 0,
        y0: 0,
        angle: -Math.PI / 2 + trunkTilt,
        length: mutation === "twisted_spiral" ? trunkLen * 0.78 : trunkLen,
        w0: trunkW,
        depth: 0,
        bendOverride: trunkBend,
      });
    }

    while (queue.length > 0 && branches.length < maxBranches) {
      const job = queue.shift()!;
      const { x0, y0, angle, length, w0, depth, bendOverride, customTarget, role } = job;
      const bend = bendOverride ?? (
        species === "blossom"
          ? range(rng, -0.44, 0.44)
          : species === "oak"
            ? range(rng, -0.36, 0.36)
            : species === "willow"
              ? range(rng, -0.32, 0.32)
              : range(rng, -0.24, 0.24)
      ) * length;

      const xBound = (species === "fruit" && mutation !== "lantern_canopy" ? clamp(72 * widthFactor, 58, 88) : clamp(112 * widthFactor, 86, 118)) * scale;
      const yMin = -(species === "fruit" && mutation === "none" ? clamp(96 * stature, 72, 112) : clamp(118 * stature, 78, 126)) * scale;
      const x1 = customTarget ? clamp(customTarget.x1, -xBound, xBound) : clamp(x0 + Math.cos(angle) * length, -xBound, xBound);
      const y1 = customTarget ? clamp(customTarget.y1, yMin, -12 * scale) : clamp(y0 + Math.sin(angle) * length, yMin, -12 * scale);
      const midX = (x0 + x1) * 0.5;
      const midY = (y0 + y1) * 0.5;
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      const cx = customTarget ? customTarget.cx : midX + nx * bend;
      const cy = customTarget ? customTarget.cy : midY + ny * bend;
      const w1 = w0 * (role === "coiledUpper" ? 0.68 : depth === 0 ? 0.62 : depth === 1 ? 0.58 : 0.56);
      const [startM, endM] = depthWindows[Math.min(depth, depthWindows.length - 1)];

      const seg: BranchSegment = { x0, y0, cx, cy, x1, y1, w0, w1, depth, startM, endM };
      branches.push(seg);

      if (mutation === "ancient_banyan") {
        if (depth >= 1 && depth <= 2 && Math.abs(x1) > 10 * scale) maybePushAerial(x1, y1);
        if (depth === 1 && Math.abs(cx) > 10 * scale) maybePushAerial(cx, cy);
      } else if (mutation === "twisted_spiral") {
        if (depth >= 1 && depth <= 2 && Math.abs(x1) > 16 * scale) maybePushAerial(x1, y1);
      } else if (species === "oak" && colors.name.en === "Jade Banyan" && maxDepth >= 4 && depth >= 1 && depth <= 2 && Math.abs(x1) > 18 * scale && aerialRoots.length < 5) {
        maybePushAerial(x1, y1);
      }

      const skipHeartPortal = mutation === "heart_arch" && Math.abs(x1) < 12 * scale && y1 > -60 * scale && y1 < -22 * scale;
      if ((depth >= 2 || (maxDepth <= 2 && depth >= 1)) && !skipHeartPortal) {
        const rScale = depth === 1 ? 0.92 : depth === 2 ? 0.88 : depth === 3 ? 0.84 : 0.74;
        addLeafCluster(x1, y1, depth, rScale, endM - 0.04);
        if (species === "blossom" && depth === 1 && maxDepth >= 4) {
          const segMid = pointOnQuad(seg, 0.5);
          addLeafCluster(segMid.x, segMid.y, depth, rScale * 0.85, (startM + endM) * 0.5, 4);
        }
        if (species === "willow" && depth >= 2 && tendrils.length < maxTendrils) {
          const drop = Math.min(range(rng, 24, 50) * scale * stature, Math.max(12 * scale, -y1 - 8 * scale));
          if (drop >= 12 * scale) {
            tendrils.push({
              x: x1,
              y: y1,
              length: drop,
              phase: range(rng, 0, Math.PI * 2),
              appearM: clamp(startM + 0.08, 0.52, 0.93),
            });
          }
        }
      }

      if (mutation === "lantern_canopy" && depth >= 1 && depth <= 3) {
        maybePushOrb(x1, y1, startM, true);
        if (depth === 1) maybePushOrb(cx, cy, startM, true);
      } else if (mutation === "ancient_banyan" && depth >= 2) {
        maybePushOrb(x1 + range(rng, -5, 5) * scale, y1 + range(rng, -5, 5) * scale, startM, false);
      }

      if (depth >= maxDepth) continue;

      if (mutation === "heart_arch" && depth === 0) {
        const side = x1 < 0 ? -1 : 1;
        const apexY = -clamp(trunkLen * 2.08, 66, 92) * scale;
        const apexX = side * 2 * scale;
        const archCtrlX = x1 * 1.15 + side * 12 * scale;
        const archCtrlY = (y1 + apexY) * 0.5 - 10 * scale;
        // Arching inward rim limb closing the heart frame
        queue.push({
          x0: x1,
          y0: y1,
          angle: Math.atan2(apexY - y1, apexX - x1),
          length: Math.hypot(apexX - x1, apexY - y1),
          w0: w1 * 0.82,
          depth: 1,
          role: "heartArch",
          customTarget: { x1: apexX, y1: apexY, cx: archCtrlX, cy: archCtrlY },
        });
        // Two outer shoulder boughs framing exterior crown
        const outerPt = pointOnQuad(seg, range(rng, 0.74, 0.96));
        queue.push(
          {
            x0: outerPt.x,
            y0: outerPt.y,
            angle: -Math.PI / 2 + side * range(rng, 0.68, 1.05),
            length: length * range(rng, 0.72, 0.92),
            w0: w1 * 0.76,
            depth: 1,
          },
          {
            x0: x1,
            y0: y1,
            angle: -Math.PI / 2 + side * range(rng, 0.20, 0.45),
            length: length * range(rng, 0.65, 0.82),
            w0: w1 * 0.70,
            depth: 1,
          },
        );
        continue;
      }

      if (mutation === "twisted_spiral" && depth === 0) {
        // Sharp reverse coil forming iconic braided S-curve dragon trunk
        const upperLen = trunkLen * 0.84;
        const upperAng = -Math.PI / 2 - leanDir * range(rng, 0.36, 0.54);
        queue.push({
          x0: x1,
          y0: y1,
          angle: upperAng,
          length: upperLen,
          w0: w1 * 0.94,
          depth: 1,
          role: "coiledUpper",
          bendOverride: -leanDir * range(rng, 0.48, 0.62) * upperLen,
        });
        // Two staggered bonsai cloud arms along the lower coil
        const accentPt = pointOnQuad(seg, range(rng, 0.68, 0.92));
        queue.push({
          x0: accentPt.x,
          y0: accentPt.y,
          angle: -Math.PI / 2 + leanDir * range(rng, 0.72, 1.08),
          length: length * range(rng, 0.72, 0.94),
          w0: w1 * 0.74,
          depth: 1,
        });
        const lowPadPt = pointOnQuad(seg, range(rng, 0.48, 0.70));
        queue.push({
          x0: lowPadPt.x,
          y0: lowPadPt.y,
          angle: -Math.PI / 2 - leanDir * range(rng, 0.78, 1.12),
          length: length * range(rng, 0.62, 0.82),
          w0: w1 * 0.66,
          depth: 1,
        });
        continue;
      }

      if (mutation === "windswept" && depth === 0) {
        // Coastal cliff Fukinagashi sweep: limbs stream downwind
        const wLimbCount = maxDepth >= 4 ? (rng() < 0.35 ? 3 : 4) : 2;
        for (let i = 0; i < wLimbCount; i++) {
          const frac = wLimbCount > 1 ? i / (wLimbCount - 1) : 0.5;
          const attachT = clamp(0.62 + frac * 0.38, 0.60, 1.0);
          const pt = pointOnQuad(seg, attachT);
          const sweepOff = windDir * range(rng, 0.42 + frac * 0.45, 0.74 + frac * 0.52);
          queue.push({
            x0: pt.x,
            y0: pt.y,
            angle: clamp(-Math.PI / 2 + sweepOff, -Math.PI + 0.16, -0.16),
            length: length * range(rng, 0.78, 1.08),
            w0: w1 * range(rng, 0.68, 0.84),
            depth: 1,
          });
        }
        continue;
      }

      if (mutation === "twin_trunks" && depth === 0) {
        const side = x1 < 0 ? -1 : 1;
        const limbAngles = [-Math.PI / 2 + side * range(rng, 0.78, 1.05), -Math.PI / 2 + side * range(rng, 0.18, 0.42), -Math.PI / 2 - side * range(rng, 0.15, 0.42)];
        limbAngles.forEach((ang, idx) => {
          const pt = pointOnQuad(seg, idx === 0 ? range(rng, 0.68, 0.90) : range(rng, 0.86, 1.0));
          queue.push({
            x0: pt.x,
            y0: pt.y,
            angle: clamp(ang, -Math.PI + 0.25, -0.25),
            length: length * range(rng, 0.68, 0.92),
            w0: w1 * range(rng, 0.72, 0.84),
            depth: 1,
          });
        });
        continue;
      }

      if (species === "blossom" && depth === 0) {
        // Variable 2-4 asymmetric bonsai limbs staggered along upper trunk
        const bCount = maxDepth >= 4 ? (rng() < 0.25 ? 2 : rng() < 0.80 ? 3 : 4) : 2;
        const sweepPt = pointOnQuad(seg, range(rng, 0.68, 0.96));
        queue.push({
          x0: sweepPt.x,
          y0: sweepPt.y,
          angle: -Math.PI / 2 + leanDir * range(rng, 0.72, 1.12) * clamp(widthFactor, 0.85, 1.15),
          length: length * range(rng, 0.80, 1.02) * clamp(widthFactor, 0.88, 1.15),
          w0: w1 * 0.85,
          depth: 1,
        });
        const crownPt = pointOnQuad(seg, range(rng, 0.86, 1.0));
        queue.push({
          x0: crownPt.x,
          y0: crownPt.y,
          angle: -Math.PI / 2 + leanDir * range(rng, 0.08, 0.44),
          length: length * range(rng, 0.56, 0.74),
          w0: w1 * 0.78,
          depth: 1,
        });
        if (bCount >= 3) {
          const counterPt = pointOnQuad(seg, range(rng, 0.58, 0.88));
          queue.push({
            x0: counterPt.x,
            y0: counterPt.y,
            angle: -Math.PI / 2 - leanDir * range(rng, 0.50, 0.92) * clamp(widthFactor, 0.85, 1.15),
            length: length * range(rng, 0.54, 0.76),
            w0: w1 * 0.68,
            depth: 1,
          });
        }
        if (bCount >= 4) {
          const spurPt = pointOnQuad(seg, range(rng, 0.64, 0.94));
          queue.push({
            x0: spurPt.x,
            y0: spurPt.y,
            angle: -Math.PI / 2 - leanDir * range(rng, 0.14, 0.44),
            length: length * range(rng, 0.52, 0.70),
            w0: w1 * 0.64,
            depth: 1,
          });
        }
        continue;
      }

      if (species === "fruit" && depth === 0) {
        // Variable 4-6 open-vase low-forking orchard limbs staggered near crown fork
        const fLimbCount = maxDepth >= 4 ? Math.floor(range(rng, 4, 6.99)) : 3;
        const arc = 1.02 * clamp(widthFactor, 0.85, 1.18);
        for (let i = 0; i < fLimbCount; i++) {
          const frac = fLimbCount > 1 ? (i / (fLimbCount - 1)) * 2 - 1 : 0;
          const off = frac * arc + range(rng, -0.10, 0.10);
          const attachT = Math.abs(frac) > 0.55 ? range(rng, 0.66, 0.94) : range(rng, 0.84, 1.0);
          const pt = pointOnQuad(seg, attachT);
          const sideBias = 1 + (frac >= 0 ? 1 : -1) * asymmetry * 0.20;
          queue.push({
            x0: pt.x,
            y0: pt.y,
            angle: clamp(-Math.PI / 2 + off, -Math.PI + 0.28, -0.28),
            length: length * range(rng, 0.88, 1.22) * sideBias,
            w0: w1 * range(rng, 0.70, 0.84),
            depth: 1,
          });
        }
        continue;
      }

      if (species === "oak" && depth === 0) {
        // Variable 3-5 gnarled primary limbs staggered along upper trunk
        const oakCount = maxDepth >= 4 ? (rng() < 0.25 ? 3 : rng() < 0.78 ? 4 : 5) : 3;
        const spreadArc = 1.06 * clamp(widthFactor, 0.84, 1.20);
        for (let i = 0; i < oakCount; i++) {
          const frac = oakCount > 1 ? (i / (oakCount - 1)) * 2 - 1 : 0;
          const off = frac * spreadArc + range(rng, -0.12, 0.12);
          const attachT = Math.abs(frac) > 0.55 ? range(rng, 0.60, 0.90) : range(rng, 0.82, 1.0);
          const pt = pointOnQuad(seg, attachT);
          const sideBias = 1 + (frac >= 0 ? 1 : -1) * asymmetry * 0.24;
          queue.push({
            x0: pt.x,
            y0: pt.y,
            angle: clamp(-Math.PI / 2 + off, -Math.PI + 0.28, -0.28),
            length: length * range(rng, 0.84, 1.14) * sideBias,
            w0: w1 * range(rng, 0.74, 0.88),
            depth: 1,
          });
        }
        continue;
      }

      if (species === "willow") {
        if (depth === 0) {
          const wCount = maxDepth >= 4 ? (rng() < 0.28 ? 3 : rng() < 0.78 ? 4 : 5) : 3;
          const arc = 0.92 * clamp(widthFactor, 0.84, 1.18);
          for (let i = 0; i < wCount; i++) {
            const frac = wCount > 1 ? (i / (wCount - 1)) * 2 - 1 : 0;
            const off = frac * arc + range(rng, -0.14, 0.14);
            const attachT = Math.abs(frac) > 0.5 ? range(rng, 0.66, 0.94) : range(rng, 0.84, 1.0);
            const pt = pointOnQuad(seg, attachT);
            const sideBias = 1 + (frac >= 0 ? 1 : -1) * asymmetry * 0.22;
            queue.push({
              x0: pt.x,
              y0: pt.y,
              angle: clamp(-Math.PI / 2 + off, -Math.PI + 0.35, -0.35),
              length: length * range(rng, 0.72, 0.96) * sideBias,
              w0: w1 * range(rng, 0.74, 0.86),
              depth: 1,
            });
          }
        } else {
          const fCount = depth === 1 && maxDepth >= 4
            ? (rng() < 0.25 ? 2 : 3)
            : depth >= 2 && rng() < 0.15
              ? 1
              : 2;
          for (let i = 0; i < fCount; i++) {
            const outSide = mutation === "windswept" ? windDir : (angle > -Math.PI / 2 && angle < Math.PI / 2 ? 1 : -1);
            let nextAng: number;
            if (depth >= 2) {
              // Outer weeping boughs arch past horizontal & actively droop downward
              const droopBase = outSide > 0 ? range(rng, 0.22, 0.96) : Math.PI - range(rng, 0.22, 0.96);
              nextAng = droopBase + (i === 0 ? -0.18 : 0.18) + range(rng, -0.08, 0.08);
            } else {
              const outwardPush = outSide * range(rng, 0.38, 0.82) * clamp(widthFactor, 0.85, 1.18) + (i - (fCount - 1) / 2) * 0.28;
              nextAng = clamp(angle + outwardPush, -Math.PI + 0.12, -0.12);
            }
            const attachT = i === 0 && fCount >= 2 ? range(rng, 0.76, 1.0) : 1;
            const pt = attachT < 1 ? pointOnQuad(seg, attachT) : { x: x1, y: y1 };
            queue.push({
              x0: pt.x,
              y0: pt.y,
              angle: nextAng,
              length: length * range(rng, 0.62, 0.80) * clamp(widthFactor, 0.88, 1.12),
              w0: w1,
              depth: depth + 1,
            });
          }
        }
        continue;
      }

      const forkCount = role === "coiledUpper"
        ? (maxDepth >= 4 ? 4 : 2)
        : depth === 1
          ? (maxDepth >= 4 ? (rng() < 0.24 ? 2 : rng() < 0.86 ? 3 : 4) : 2)
          : depth === 2 && maxDepth >= 4
            ? (rng() < 0.15 ? 1 : rng() < 0.62 ? 2 : 3)
            : rng() < 0.16 && maxDepth >= 4
              ? 1
              : 2;
      const baseSpread = (species === "fruit"
        ? range(rng, 0.44, 0.78)
        : species === "oak"
          ? range(rng, 0.46, 0.80)
          : range(rng, 0.36, 0.68)) * clamp(widthFactor, 0.84, 1.18);

      for (let i = 0; i < forkCount; i++) {
        const centerIdx = (forkCount - 1) / 2;
        const delta = forkCount === 1
          ? range(rng, -0.25, 0.25)
          : (i - centerIdx) * baseSpread * range(rng, 0.82, 1.16) + range(rng, -0.10, 0.10);
        const rawAngle = role === "heartArch"
          ? -Math.PI / 2 + range(rng, -0.85, 0.85)
          : mutation === "windswept"
            ? clamp(-Math.PI / 2 + windDir * range(rng, 0.65, 1.28) + (i - centerIdx) * 0.28, -Math.PI + 0.16, -0.16)
            : clamp(angle + delta, -Math.PI + 0.22, -0.22);
        const sideSign = Math.cos(rawAngle) >= 0 ? 1 : -1;
        const sideBias = 1 + sideSign * asymmetry * 0.18;
        const lenFactor = (species === "fruit"
          ? range(rng, 0.58, 0.74)
          : species === "blossom"
            ? range(rng, 0.58, 0.74)
            : range(rng, 0.64, 0.80)) * sideBias * (role === "heartArch" ? 0.62 : 1);
        const attachT = role === "heartArch"
          ? range(rng, 0.55, 1.0)
          : forkCount >= 3 && i === 0
            ? range(rng, 0.72, 0.96)
            : 1;
        const pt = attachT < 1 ? pointOnQuad(seg, attachT) : { x: x1, y: y1 };
        queue.push({ x0: pt.x, y0: pt.y, angle: rawAngle, length: length * lenFactor, w0: w1, depth: depth + 1 });
      }
    }

    if (mutation === "heart_arch") {
      const archOrbs: [number, number][] = [[-16, -42], [16, -42], [-22, -58], [22, -58], [-12, -72], [12, -72], [0, -78]];
      archOrbs.forEach(([ox, oy], idx) => maybePushOrb(ox * scale, oy * scale, 0.55 + idx * 0.04, false));
    }

    // Attach accent crown clusters directly to the highest real branches (never floating in open sky)
    if (maxDepth >= 4 && mutation !== "heart_arch") {
      const topBranches = branches
        .filter((b) => b.depth >= 2)
        .sort((a, b) => a.y1 - b.y1)
        .slice(0, 2);
      for (const topSeg of topBranches) {
        const pt = pointOnQuad(topSeg, 0.78);
        addLeafCluster(pt.x, pt.y, 3, 0.86, topSeg.endM - 0.04, 6);
      }
    }
  }

  // Sort leaves back-to-front by shade so deep shadow layer paints behind highlights
  leaves.sort((a, b) => a.shade - b.shade);

  const wonderKinds = rollTreeWonders(safeSeed, mutation);
  const wonders: TreeWonder[] = [];
  if (wonderKinds.length > 0) {
    const placeRng = mulberry32(((safeSeed ^ 0x243f6a88) >>> 0) || 1);
    const trunks = branches.filter((b) => b.depth === 0);
    const primaryTrunk = trunks[0] ?? branches[0];
    const boughs12 = branches.filter((b) => (b.depth === 1 || b.depth === 2) && Math.abs(b.x1) >= 10);
    const outerBoughs = branches.filter((b) => b.depth === 2 && Math.abs(b.x1) >= 14);
    let nestBranch: BranchSegment | undefined;

    for (const kind of wonderKinds) {
      const side: -1 | 1 = placeRng() < 0.5 ? -1 : 1;
      if (kind === "fairy_house" && primaryTrunk) {
        const pt = pointOnQuad(primaryTrunk, 0.21);
        wonders.push({
          kind,
          x: pt.x + side * 0.2 * scale,
          y: pt.y,
          side,
          scale: 0.88 * scale,
          color: 0xfde68a,
          accent: 0x78350f,
          appearM: 0.50,
          attach: "trunk",
        });
      } else if (kind === "owl_hollow" && primaryTrunk) {
        const pt = pointOnQuad(primaryTrunk, 0.56);
        wonders.push({
          kind,
          x: pt.x,
          y: pt.y,
          side,
          scale: 0.86 * scale,
          color: 0xfef08a,
          accent: 0x57534e,
          appearM: 0.56,
          attach: "trunk",
        });
      } else if (kind === "glow_mushrooms") {
        const rootSide: -1 | 1 = wonderKinds.includes("fairy_house") ? (-side as -1 | 1) : side;
        wonders.push({
          kind,
          x: rootSide * range(placeRng, 11, 16) * scale,
          y: 1.5 * scale,
          side: rootSide,
          scale: range(placeRng, 0.9, 1.1) * scale,
          color: colors.adornmentPrimary,
          accent: 0xfef3c7,
          appearM: 0.40,
          attach: "ground",
        });
      } else if (kind === "bird_nest") {
        const pool = boughs12.length > 0 ? boughs12 : branches.filter((b) => b.depth >= 1);
        const seg = pool.length > 0 ? pool[Math.floor(placeRng() * pool.length)] : primaryTrunk;
        nestBranch = seg;
        if (seg) {
          const pt = pointOnQuad(seg, 0.68);
          wonders.push({
            kind,
            x: pt.x,
            y: pt.y - 1.5 * scale,
            side: pt.x >= 0 ? 1 : -1,
            scale: 0.98 * scale,
            color: 0x93c5fd,
            accent: 0xf97316,
            appearM: 0.62,
            attach: "crown",
          });
        }
      } else if (kind === "wind_chime") {
        const pool = outerBoughs.length > 0 ? outerBoughs : boughs12;
        const seg = pool.length > 0 ? pool[Math.floor(placeRng() * pool.length)] : primaryTrunk;
        if (seg) {
          const pt = pointOnQuad(seg, 0.85);
          wonders.push({
            kind,
            x: pt.x,
            y: pt.y,
            side: pt.x >= 0 ? 1 : -1,
            scale: 1.0 * scale,
            color: 0xa7f3d0,
            accent: 0xf43f5e,
            appearM: 0.68,
            attach: "crown",
          });
        }
      } else if (kind === "fairy_lanterns") {
        const filtered = outerBoughs.filter((b) => b !== nestBranch);
        const pool = filtered.length > 0 ? filtered : (boughs12.length > 0 ? boughs12 : branches);
        const seg = pool[Math.floor(placeRng() * pool.length)];
        if (seg) {
          const pt = pointOnQuad(seg, 0.9);
          wonders.push({
            kind,
            x: pt.x,
            y: pt.y,
            side: pt.x >= 0 ? 1 : -1,
            scale: 0.96 * scale,
            color: 0xfef08a,
            accent: 0x67e8f9,
            appearM: 0.66,
            attach: "crown",
          });
        }
      }
    }
  }

  const rarity: MutationRarity | null = mutationMeta?.rarity === "Mythic" || wonders.length >= 3
    ? "Mythic"
    : mutationMeta?.rarity === "Epic" || wonders.length >= 2
      ? "Epic"
      : mutationMeta?.rarity === "Rare" || wonders.length >= 1
        ? "Rare"
        : null;

  const labelParts: LangText[] = [];
  if (mutationMeta) labelParts.push(mutationMeta.label);
  for (const w of wonders) {
    const meta = getWonderMeta(w.kind);
    if (meta) labelParts.push(meta.label);
  }
  const rarityLabel: LangText | null = labelParts.length > 0 ? {
    en: labelParts.map((part) => part.en).join(" \u00b7 "),
    vi: labelParts.map((part) => part.vi).join(" \u00b7 "),
  } : null;

  return {
    seed: safeSeed,
    species,
    label: picked.label,
    variantName: colors.name,
    barkStyle,
    mutation,
    mutationLabel: mutationMeta?.label ?? null,
    mutationRarity: mutationMeta?.rarity ?? null,
    colors,
    branches,
    leaves,
    adornments,
    tendrils,
    aerialRoots,
    glowOrbs,
    wonders,
    rarity,
    rarityLabel,
    rootLeft,
    rootRight,
  };
}

export type CelestialState = {
  kind: "sun" | "moon";
  x: number;
  y: number;
  daylight: number;
  twilight: number;
  starAlpha: number;
  bodyAlpha: number;
};

export const SYNODIC_MONTH = 29.530588853;
const REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

export type MoonPhaseState = {
  phase: number;
  illumination: number;
  waxing: boolean;
  lunarDay: number;
  label: string;
};

export function computeMoonPhase(date: Date = new Date(), phaseOverride?: number | null): MoonPhaseState {
  let phase: number;
  if (typeof phaseOverride === "number" && Number.isFinite(phaseOverride)) {
    const wrapped = phaseOverride % 1;
    phase = wrapped < 0 ? wrapped + 1 : wrapped;
  } else {
    const days = (date.getTime() - REF_NEW_MOON_MS) / 86_400_000;
    const raw = (days / SYNODIC_MONTH) % 1;
    phase = raw < 0 ? raw + 1 : raw;
  }

  const illumination = (1 - Math.cos(phase * Math.PI * 2)) * 0.5;
  const waxing = phase < 0.5;
  const lunarDay = Math.min(30, Math.floor(phase * SYNODIC_MONTH) + 1);

  let label = "Waning Crescent";
  if (phase < 0.03 || phase >= 0.97) label = "New Moon";
  else if (phase < 0.22) label = "Waxing Crescent";
  else if (phase < 0.28) label = "First Quarter";
  else if (phase < 0.47) label = "Waxing Gibbous";
  else if (phase < 0.53) label = "Full Moon";
  else if (phase < 0.72) label = "Waning Gibbous";
  else if (phase < 0.78) label = "Last Quarter";

  return {
    phase,
    illumination,
    waxing,
    lunarDay,
    label,
  };
}

export function computeCelestial(rawHour: number): CelestialState {
  const hour = ((rawHour % 24) + 24) % 24;
  const isDay = hour >= 6 && hour < 18;
  const arcT = isDay ? (hour - 6) / 12 : ((hour >= 18 ? hour - 18 : hour + 6) / 12);
  const sinArc = Math.sin(arcT * Math.PI);
  const x = 42 + arcT * 266;
  const y = 144 - sinArc * (isDay ? 98 : 96);
  const bodyAlpha = clamp(sinArc * 3.2, 0.25, 1);

  let daylight = 0;
  if (hour >= 7 && hour <= 17) daylight = 1;
  else if (hour > 5 && hour < 7) daylight = (hour - 5) / 2;
  else if (hour > 17 && hour < 19) daylight = (19 - hour) / 2;

  const dawnDist = Math.abs(hour - 6);
  const duskDist = Math.abs(hour - 18);
  const twilight = clamp(Math.max(1 - dawnDist / 1.5, 1 - duskDist / 1.5), 0, 1);
  const starAlpha = clamp(1 - daylight * 1.4, 0, 1);

  return {
    kind: isDay ? "sun" : "moon",
    x,
    y,
    daylight,
    twilight,
    starAlpha,
    bodyAlpha,
  };
}

export const MAX_FOREST_TREES = 36;

export type ForestSlot = {
  x: number;
  y: number;
  scale: number;
  tier: "near" | "far";
  fog: number;
};

export type QuadBezierSegment = {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
};

export type HillCurvePair = {
  left: QuadBezierSegment;
  right: QuadBezierSegment;
};

export type TerrainCurves = {
  far: HillCurvePair;
  mid: HillCurvePair;
  meadow: HillCurvePair;
};

function quadBezierYAtX(x: number, seg: QuadBezierSegment): number {
  if (x <= seg.x0) return seg.y0;
  if (x >= seg.x1) return seg.y1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const mt = 1 - mid;
    const bx = mt * mt * seg.x0 + 2 * mt * mid * seg.cx + mid * mid * seg.x1;
    if (bx < x) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) * 0.5;
  const mt = 1 - t;
  return mt * mt * seg.y0 + 2 * mt * t * seg.cy + t * t * seg.y1;
}

export function getHillCurves(farY: number, midY: number): TerrainCurves {
  return {
    far: {
      left: { x0: -40, y0: farY + 4, cx: 60, cy: farY - 14, x1: 170, y1: farY },
      right: { x0: 170, y0: farY, cx: 275, cy: farY + 10, x1: 390, y1: farY - 8 },
    },
    mid: {
      left: { x0: -40, y0: midY + 2, cx: 85, cy: midY - 14, x1: 195, y1: midY },
      right: { x0: 195, y0: midY, cx: 290, cy: midY + 10, x1: 390, y1: midY - 8 },
    },
    meadow: {
      left: { x0: -40, y0: 184, cx: 75, cy: 170, x1: 175, y1: 176 },
      right: { x0: 175, y0: 176, cx: 275, cy: 183, x1: 390, y1: 170 },
    },
  };
}

function sampleCurvePairY(pair: HillCurvePair, x: number): number {
  return x <= pair.left.x1 ? quadBezierYAtX(x, pair.left) : quadBezierYAtX(x, pair.right);
}

export function sampleFarHillY(x: number, farY: number): number {
  return sampleCurvePairY(getHillCurves(farY, farY + 20).far, x);
}

export function sampleMidHillY(x: number, midY: number): number {
  return sampleCurvePairY(getHillCurves(midY - 20, midY).mid, x);
}

export function sampleMeadowY(x: number): number {
  return sampleCurvePairY(getHillCurves(134, 154).meadow, x);
}

const NEAR_WOODLAND_BASES: readonly { x: number; depth: number; scale: number; fog: number }[] = [
  { x: 56, depth: 0.45, scale: 0.44, fog: 0.04 },
  { x: 292, depth: 0.48, scale: 0.44, fog: 0.04 },
  { x: 98, depth: 0.14, scale: 0.38, fog: 0.12 },
  { x: 248, depth: 0.18, scale: 0.39, fog: 0.12 },
  { x: 24, depth: 0.88, scale: 0.48, fog: 0.0 },
  { x: 326, depth: 0.85, scale: 0.47, fog: 0.0 },
  { x: 122, depth: 0.36, scale: 0.37, fog: 0.10 },
  { x: 226, depth: 0.38, scale: 0.37, fog: 0.10 },
  { x: 78, depth: 0.72, scale: 0.45, fog: 0.02 },
  { x: 268, depth: 0.74, scale: 0.45, fog: 0.02 },
  { x: 40, depth: 0.22, scale: 0.40, fog: 0.11 },
  { x: 310, depth: 0.25, scale: 0.40, fog: 0.11 },
];

const FAR_RIDGE_BASES: readonly { x: number; depth: number; scale: number; fog: number }[] = [
  { x: 16, depth: 0.50, scale: 0.28, fog: 0.34 },
  { x: 334, depth: 0.46, scale: 0.28, fog: 0.34 },
  { x: 146, depth: 0.28, scale: 0.25, fog: 0.40 },
  { x: 204, depth: 0.32, scale: 0.25, fog: 0.40 },
  { x: 74, depth: 0.24, scale: 0.27, fog: 0.36 },
  { x: 276, depth: 0.52, scale: 0.27, fog: 0.36 },
  { x: 174, depth: 0.14, scale: 0.23, fog: 0.44 },
  { x: 112, depth: 0.44, scale: 0.29, fog: 0.30 },
  { x: 238, depth: 0.58, scale: 0.29, fog: 0.30 },
  { x: 44, depth: 0.18, scale: 0.24, fog: 0.42 },
  { x: 306, depth: 0.22, scale: 0.24, fog: 0.42 },
  { x: 132, depth: 0.80, scale: 0.31, fog: 0.28 },
  { x: 218, depth: 0.84, scale: 0.31, fog: 0.28 },
  { x: 88, depth: 0.72, scale: 0.30, fog: 0.29 },
  { x: 262, depth: 0.78, scale: 0.30, fog: 0.29 },
  { x: 160, depth: 0.70, scale: 0.27, fog: 0.35 },
  { x: 190, depth: 0.76, scale: 0.27, fog: 0.35 },
  { x: 28, depth: 0.86, scale: 0.30, fog: 0.30 },
  { x: 322, depth: 0.90, scale: 0.30, fog: 0.30 },
  { x: 60, depth: 0.64, scale: 0.28, fog: 0.32 },
  { x: 292, depth: 0.68, scale: 0.28, fog: 0.32 },
  { x: 120, depth: 0.08, scale: 0.23, fog: 0.45 },
  { x: 228, depth: 0.08, scale: 0.23, fog: 0.45 },
  { x: 184, depth: 0.06, scale: 0.22, fog: 0.46 },
];

export const CLIFF_ISLETS = [
  { xMin: 16, xMax: 96, topOffset: 5 },
  { xMin: 132, xMax: 218, topOffset: 13 },
  { xMin: 254, xMax: 334, topOffset: 7 },
] as const;

export const BEACH_HEADLANDS = {
  left: { xMin: 10, xMax: 112, topOffset: 4 },
  right: { xMin: 238, xMax: 340, topOffset: 5 },
} as const;

export function generateForestSlots(
  count: number,
  seeds: readonly number[],
  terrain?: { farY: number; midY: number; biome?: GardenBiome },
): ForestSlot[] {
  const total = Math.max(0, Math.min(Math.floor(count), MAX_FOREST_TREES));
  const farY = terrain?.farY ?? 134;
  const midY = terrain?.midY ?? 154;
  const biome = terrain?.biome ?? "hills";
  const curves = getHillCurves(farY, midY);
  const slots: ForestSlot[] = [];

  for (let i = 0; i < total; i++) {
    const rng = mulberry32((seeds[i] ?? (i + 1) * 7919) >>> 0 || 1);
    if (i < NEAR_WOODLAND_BASES.length) {
      const base = NEAR_WOODLAND_BASES[i];
      let x = base.x + range(rng, -4.5, 4.5);
      const isLeft = x < 175;
      const d = clamp(base.depth + range(rng, -0.08, 0.08), 0, 1);
      let y = 160;

      if (biome === "lake") {
        x = isLeft ? clamp(x, 14, 118) : clamp(x, 232, 336);
        const midSurface = sampleCurvePairY(curves.mid, x);
        const minY = midSurface + 6;
        const maxY = midSurface + 15;
        y = minY + (maxY - minY) * d;
      } else if (biome === "zen") {
        x = isLeft ? clamp(x, 16, 122) : clamp(x, 228, 334);
        y = 158 + d * 14;
      } else if (biome === "cliff") {
        x = isLeft ? clamp(x, 18, 124) : clamp(x, 226, 332);
        y = 171 + d * 11;
      } else if (biome === "beach") {
        x = isLeft ? clamp(x, 18, 122) : clamp(x, 228, 332);
        y = 172 + d * 12;
      } else {
        const midSurface = sampleCurvePairY(curves.mid, x);
        const meadowSurface = sampleCurvePairY(curves.meadow, x);
        const minY = midSurface + 5;
        const maxY = Math.max(minY + 3, meadowSurface - 1);
        y = minY + (maxY - minY) * d;
      }

      slots.push({
        x,
        y,
        scale: base.scale * range(rng, 0.94, 1.06),
        tier: "near",
        fog: base.fog,
      });
    } else {
      const farIdx = i - NEAR_WOODLAND_BASES.length;
      const base = FAR_RIDGE_BASES[farIdx];
      let x = base.x + range(rng, -4, 4);
      const d = clamp(base.depth + range(rng, -0.08, 0.08), 0, 1);
      let y = farY + 6;

      if (biome === "lake") {
        const farSurface = sampleCurvePairY(curves.far, x);
        y = farSurface + 4 + d * 7;
      } else if (biome === "zen") {
        const farSurface = sampleCurvePairY(curves.far, x);
        if (x >= 38 && x <= 74) x = x < 56 ? 26 : 86;
        y = farSurface + 4 + d * 6;
      } else if (biome === "cliff") {
        const islet = CLIFF_ISLETS[farIdx % CLIFF_ISLETS.length];
        x = range(rng, islet.xMin + 8, islet.xMax - 8);
        y = farY + islet.topOffset + 2 + d * 3;
      } else if (biome === "beach") {
        const side = farIdx % 2 === 0 ? BEACH_HEADLANDS.left : BEACH_HEADLANDS.right;
        x = range(rng, side.xMin + 8, side.xMax - 8);
        y = farY + side.topOffset + 3 + d * 4;
      } else {
        const farSurface = sampleCurvePairY(curves.far, x);
        const midSurface = sampleCurvePairY(curves.mid, x);
        const minY = farSurface + 4.5;
        const maxY = Math.max(minY + 3, midSurface + 2);
        y = minY + (maxY - minY) * d;
      }

      slots.push({
        x,
        y,
        scale: base.scale * range(rng, 0.92, 1.08),
        tier: "far",
        fog: base.fog,
      });
    }
  }
  return slots;
}

export function generateMeadowLayout(seed: number): MeadowLayout {
  const rng = mulberry32((seed >>> 0) || 1);
  const farY = range(rng, 130, 138);
  const midY = Math.max(farY + 14, range(rng, 150, 158));

  const grass = Array.from({ length: 12 }, (_, i) => {
    const x = 24 + i * 28 + range(rng, -8, 8);
    return {
      x,
      y: Math.max(sampleMeadowY(x) + 6, 184) + range(rng, 0, 18),
      s: range(rng, 0.74, 1.05),
      lean: range(rng, -0.14, 0.14),
    };
  });

  const flowers = Array.from({ length: 6 }, (_, i) => {
    const x = 42 + i * 52 + range(rng, -14, 14);
    return {
      x,
      y: Math.max(sampleMeadowY(x) + 5, 186) + range(rng, 0, 12),
      s: range(rng, 0.78, 1.08),
      kind: i % 2,
    };
  });

  const clouds = [
    { x: range(rng, 30, 100), y: range(rng, 28, 44), speed: range(rng, 2.2, 3.3), scale: range(rng, 0.82, 1.02), lobes: 3 },
    { x: range(rng, 160, 235), y: range(rng, 22, 38), speed: range(rng, 1.7, 2.6), scale: range(rng, 0.68, 0.88), lobes: 4 },
    { x: range(rng, 270, 335), y: range(rng, 42, 58), speed: range(rng, 2.0, 2.9), scale: range(rng, 0.60, 0.78), lobes: 3 },
  ];

  return { farY, midY, grass, flowers, clouds };
}
