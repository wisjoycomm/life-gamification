import { colorsOfSelf, lightsOf, rollTreeSelf, shiftColor, type TreeSelf } from "./tree-self";
import type { Bears } from "./tree-bears";
import { FAR_MYSTERY, FAR_PREMIUM, FAR_VARIANTS } from "./tree-colors-far";
import type { LangText } from "../../core-engine/text";
import type { LeafShape } from "./leaf-stamps";
import { growPalm, hangDates, isPalm, type Frond } from "./tree-palm";
import { decorate, growClumps, growSkirts, hangStrands, linkBranches, pointOnQuad, standUp, type LeafClump, type WillowStrand, type Crowned } from "./tree-crown";

export type TreeSpecies = "oak" | "blossom" | "fruit" | "willow" | "pine" | "palm" | "coconut" | "banyan" | "acacia" | "olive" | "maple" | "juniper";

export type GardenBiome = "hills" | "lake" | "zen" | "cliff" | "beach" | "terraces" | "bay" | "desert" | "maples" | "island" | "savanna" | "canyon";

/** The order never changes: the first land of each kind comes from its place here. `premium`: only Premium has it. */
export const GARDEN_BIOMES: readonly { id: GardenBiome; label: LangText; premium?: true }[] = [
  { id: "hills", label: { en: "Hills", vi: "Đồi cỏ" } },
  { id: "lake", label: { en: "Lake", vi: "Hồ nước" } },
  { id: "zen", label: { en: "Zen", vi: "Vườn Zen" } },
  { id: "cliff", label: { en: "Cliff", vi: "Vách đá" } },
  { id: "beach", label: { en: "Beach", vi: "Bãi biển" } },
  { id: "terraces", label: { en: "Terraces", vi: "Ruộng bậc thang" }, premium: true },
  { id: "bay", label: { en: "Karst Bay", vi: "Vịnh đá" }, premium: true },
  { id: "desert", label: { en: "Desert", vi: "Sa mạc" } },
  { id: "maples", label: { en: "Maple Hills", vi: "Đồi phong" } },
  { id: "island", label: { en: "Olive Island", vi: "Đảo ô liu" } },
  { id: "savanna", label: { en: "Savanna", vi: "Thảo nguyên" }, premium: true },
  { id: "canyon", label: { en: "Canyon", vi: "Hẻm núi" }, premium: true },
];

export type TreeColorVariant = {
  name: LangText;
  bark: readonly [number, number, number];
  foliage: readonly [number, number, number, number];
  /** Which flowers, fruit or cones it bears, see tree-bears.ts. */
  bears: Bears;
  adornmentKind: "flower" | "fruit";
  adornmentPrimary: number;
  adornmentSecondary: number;
  adornmentCenter: number;
  /** The shape of its leaves, when it is not the usual one of the species. */
  leaf?: LeafShape;
};

export type TreeAdornment = {
  kind: "flower" | "fruit";
  x: number;
  y: number;
  /** The leaves it hangs in, and its place there. */
  clump: number;
  u: number;
  v: number;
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
  /** The branch it grows from, as a place in `branches` (-1 for a trunk), and how far along that one. */
  parent: number;
  at: number;
  /** A feather of a palm. It moves with the top of the trunk, and the numbers above are its place on the grown tree. */
  frond?: Frond;
};

export type BarkStyle = "furrowed" | "lenticel" | "orchard" | "gnarled" | "scaly" | "ringed" | "scarred";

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
  summary: LangText;
}[] = [
  { id: "bird_nest", label: { en: "Bird Nest", vi: "Tổ Chim" }, weight: 3, summary: { en: "A nest with blue eggs, and a songbird that comes to visit", vi: "Tổ có trứng xanh, chim mẹ hay ghé về" } },
  { id: "fairy_house", label: { en: "Fairy Hollow", vi: "Nhà Tiên" }, weight: 2, summary: { en: "A small door and a lit window in the trunk", vi: "Cánh cửa nhỏ và ô cửa sổ sáng đèn trong thân cây" } },
  { id: "fairy_lanterns", label: { en: "Fairy Lanterns", vi: "Đèn Đom Đóm" }, weight: 2.2, summary: { en: "Drops of light that hang from the outer boughs", vi: "Những giọt sáng treo ở các cành ngoài" } },
  { id: "glow_mushrooms", label: { en: "Glow Mushrooms", vi: "Nấm Phát Sáng" }, weight: 2.5, summary: { en: "Mushrooms that glow beside the roots", vi: "Nấm tỏa sáng mọc bên gốc cây" } },
  { id: "wind_chime", label: { en: "Wind Chime", vi: "Chuông Gió" }, weight: 2, summary: { en: "A chime of glass and jade that sways under a bough", vi: "Chuông thủy tinh và ngọc đung đưa dưới cành" } },
  { id: "owl_hollow", label: { en: "Little Owl", vi: "Hốc Cú" }, weight: 1.5, summary: { en: "An owl with wide eyes that looks out of the trunk", vi: "Chú cú mắt tròn nhìn ra từ hốc cây" } },
];

export const TREE_MUTATIONS: readonly {
  id: Exclude<TreeMutation, "none">;
  label: LangText;
  rarity: MutationRarity;
  weight: number;
  summary: LangText;
}[] = [
  { id: "twin_trunks", label: { en: "Twin Trunks", vi: "Song Thụ" }, rarity: "Rare", weight: 3, summary: { en: "Two trunks that share one crown", vi: "Hai thân cùng chung một tán lá" } },
  { id: "windswept", label: { en: "Windswept", vi: "Bạt Phong" }, rarity: "Rare", weight: 3, summary: { en: "A crown that the sea wind pushed to one side", vi: "Tán lá bị gió biển thổi dạt về một phía" } },
  { id: "twisted_spiral", label: { en: "Coiled Dragon", vi: "Long Mộc" }, rarity: "Epic", weight: 2, summary: { en: "A trunk that winds like a dragon under leaves like clouds", vi: "Thân uốn khúc như rồng dưới những tầng lá như mây" } },
  { id: "lantern_canopy", label: { en: "Lantern Canopy", vi: "Đèn Trời" }, rarity: "Epic", weight: 2, summary: { en: "Wide boughs hung with glowing lanterns", vi: "Cành xòe rộng, treo đầy lồng đèn sáng" } },
  { id: "heart_arch", label: { en: "Heart Arch", vi: "Liên Lý" }, rarity: "Epic", weight: 1.5, summary: { en: "Two trunks that part and meet again in an arch of light", vi: "Hai thân tách ra rồi gặp lại nhau thành vòm sáng" } },
  { id: "ancient_banyan", label: { en: "Ancient Banyan", vi: "Cổ Thụ" }, rarity: "Mythic", weight: 1, summary: { en: "A giant old trunk with hanging roots and floating lights", vi: "Thân cây già khổng lồ, rễ buông và đốm sáng bay quanh" } },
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
  /** What no other tree of its kind has. Null for a tree that is exactly like its kind. */
  self: TreeSelf | null;
  branches: BranchSegment[];
  clumps: LeafClump[];
  adornments: TreeAdornment[];
  strands: WillowStrand[];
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
  /** `depth`: 0 far, 1 middle, 2 near. `kind` is one of the cloud pictures. */
  clouds: { x: number; y: number; speed: number; scale: number; depth: number; kind: number }[];
};

export const AVERAGE_TREE_GROWTH_MINUTES = 300;

export const TREE_SPECIES: readonly {
  id: TreeSpecies;
  label: LangText;
  short: LangText;
  growthMinutes: number;
  shapeSummary: LangText;
}[] = [
  { id: "oak", label: { en: "Oak", vi: "Cây sồi" }, short: { en: "Oak", vi: "Sồi" }, growthMinutes: 390, shapeSummary: { en: "A stout trunk and a broad crown", vi: "Thân to vững, tán xòe rộng" } },
  { id: "blossom", label: { en: "Blossom", vi: "Cây hoa" }, short: { en: "Blossom", vi: "Hoa" }, growthMinutes: 210, shapeSummary: { en: "Curved branches covered in flowers", vi: "Cành cong phủ đầy hoa" } },
  { id: "fruit", label: { en: "Fruit Tree", vi: "Cây ăn quả" }, short: { en: "Fruit", vi: "Ăn quả" }, growthMinutes: 270, shapeSummary: { en: "A small round crown, heavy with fruit", vi: "Tán tròn nhỏ, trĩu quả" } },
  { id: "willow", label: { en: "Willow", vi: "Cây liễu" }, short: { en: "Willow", vi: "Liễu" }, growthMinutes: 300, shapeSummary: { en: "An arched crown with twigs that hang down", vi: "Tán cong, cành lá buông rủ" } },
  { id: "pine", label: { en: "Cedar Pine", vi: "Cây thông" }, short: { en: "Pine", vi: "Thông" }, growthMinutes: 330, shapeSummary: { en: "A straight trunk with rings of boughs", vi: "Thân thẳng, lá xếp thành từng tầng" } },
  { id: "palm", label: { en: "Date Palm", vi: "Cây chà là" }, short: { en: "Date palm", vi: "Chà là" }, growthMinutes: 360, shapeSummary: { en: "A bare trunk with a crown of long feathers", vi: "Thân trơn, ngọn xòe lá dài" } },
  { id: "coconut", label: { en: "Coconut Palm", vi: "Cây dừa" }, short: { en: "Coconut", vi: "Dừa" }, growthMinutes: 315, shapeSummary: { en: "A slender trunk that leans to the sea", vi: "Thân mảnh, nghiêng ra biển" } },
  { id: "banyan", label: { en: "Banyan", vi: "Cây đa" }, short: { en: "Banyan", vi: "Đa" }, growthMinutes: 420, shapeSummary: { en: "A wide crown with roots that hang to the ground", vi: "Tán rộng, rễ phụ buông xuống đất" } },
  { id: "acacia", label: { en: "Umbrella Thorn", vi: "Cây keo" }, short: { en: "Acacia", vi: "Keo" }, growthMinutes: 345, shapeSummary: { en: "A flat crown, open like an umbrella", vi: "Tán phẳng, xòe như chiếc ô" } },
  { id: "olive", label: { en: "Olive Tree", vi: "Cây ô liu" }, short: { en: "Olive", vi: "Ô liu" }, growthMinutes: 375, shapeSummary: { en: "A thick, knotted trunk under silver leaves", vi: "Thân già vặn xoắn, lá ánh bạc" } },
  { id: "maple", label: { en: "Sugar Maple", vi: "Cây phong" }, short: { en: "Maple", vi: "Phong" }, growthMinutes: 285, shapeSummary: { en: "A tall round crown in the colors of autumn", vi: "Tán tròn cao, rực màu thu" } },
  { id: "juniper", label: { en: "Juniper", vi: "Cây bách xù" }, short: { en: "Juniper", vi: "Bách xù" }, growthMinutes: 405, shapeSummary: { en: "A twisted trunk that holds on to the rock", vi: "Thân vặn xoắn, bám trên đá" } },
];
/** Trees that grow in only one kind of place. There nothing else grows, and the others grow everywhere else. */
const HOMES: Partial<Record<TreeSpecies, GardenBiome>> = { palm: "desert", coconut: "beach", banyan: "bay", acacia: "savanna", olive: "island", maple: "maples", juniper: "canyon" };
export const speciesOf = (biome: GardenBiome): TreeSpecies[] => {
  const own = TREE_SPECIES.filter(({ id }) => HOMES[id] === biome);
  return (own.length > 0 ? own : TREE_SPECIES.filter(({ id }) => !HOMES[id])).map(({ id }) => id);
};
export const growsIn = (species: TreeSpecies, biome: GardenBiome) => speciesOf(biome).includes(species);

/** A species whose home only Premium opens. */
export const isPremiumSpecies = (species: TreeSpecies) => GARDEN_BIOMES.every(({ id, premium }) => premium || !growsIn(species, id));

export function getSpeciesGrowthMinutes(species: TreeSpecies): number {
  return TREE_SPECIES.find((item) => item.id === species)?.growthMinutes ?? AVERAGE_TREE_GROWTH_MINUTES;
}

export const SPECIES_VARIANTS: Record<TreeSpecies, readonly TreeColorVariant[]> = {
  ...FAR_VARIANTS,
  oak: [
    {
      name: { en: "Emerald Oak", vi: "Sồi lục bảo" },
      bark: [0x5c4433, 0x3f2d21, 0x7d604b],
      foliage: [0x1c4a39, 0x2d6d50, 0x45966f, 0x7dcf9e],
      bears: "acorn",
      adornmentKind: "fruit",
      adornmentPrimary: 0x9a7a35,
      adornmentSecondary: 0xd8bd72,
      adornmentCenter: 0xfff5d6,
    },
    {
      name: { en: "Crimson Maple", vi: "Phong đỏ thẫm" },
      bark: [0x543c39, 0x372523, 0x765853],
      foliage: [0x781d26, 0xa82a34, 0xd9483b, 0xf58458],
      bears: "keys",
      adornmentKind: "fruit",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff7ed,
      leaf: "maple",
    },
    {
      name: { en: "Golden Ginkgo", vi: "Bạch quả vàng" },
      bark: [0x614e3d, 0x423428, 0x856d57],
      foliage: [0x926114, 0xba821b, 0xe0aa26, 0xf7d24c],
      bears: "ginkgo",
      adornmentKind: "fruit",
      adornmentPrimary: 0xfacc15,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xffffff,
      leaf: "ginkgo",
    },
    {
      name: { en: "Autumn Copper", vi: "Sồi thu ánh đồng" },
      bark: [0x573b2c, 0x3a261b, 0x795642],
      foliage: [0x7c3718, 0xa84c1f, 0xd46d2c, 0xf09c48],
      bears: "acorn",
      adornmentKind: "fruit",
      adornmentPrimary: 0x9c5427,
      adornmentSecondary: 0xe0a060,
      adornmentCenter: 0xfffbeb,
    },
    {
      name: { en: "Jade Banyan", vi: "Đa ngọc bích" },
      bark: [0x5a4c42, 0x3b312a, 0x7a685b],
      foliage: [0x134e4a, 0x1d7066, 0x2c9c8c, 0x62cfb8],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xf43f5e,
      adornmentSecondary: 0xfda4af,
      adornmentCenter: 0xfff1f2,
      leaf: "leaf",
    },
    {
      name: { en: "Twilight Indigo", vi: "Sồi chàm hoàng hôn" },
      bark: [0x463d52, 0x2d2636, 0x635873],
      foliage: [0x29326b, 0x3b4991, 0x5669ba, 0x899fe3],
      bears: "oakStar",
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
      bears: "cherry",
      adornmentKind: "flower",
      adornmentPrimary: 0xfef0f4,
      adornmentSecondary: 0xf9a8d4,
      adornmentCenter: 0xfacc15,
    },
    {
      name: { en: "Wisteria Violet", vi: "Tử đằng tím" },
      bark: [0x524256, 0x362a39, 0x725e78],
      foliage: [0x543884, 0x714fae, 0x9474d1, 0xc3adeb],
      bears: "wisteria",
      adornmentKind: "flower",
      adornmentPrimary: 0xa98be8,
      adornmentSecondary: 0xdcc8fb,
      adornmentCenter: 0xfef08a,
    },
    {
      name: { en: "Flame Poinciana", vi: "Phượng vĩ đỏ" },
      bark: [0x573f33, 0x3a2920, 0x785949],
      foliage: [0x1f593b, 0x2f7d52, 0x48a36c, 0x78c78d],
      bears: "flame",
      adornmentKind: "flower",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xef4444,
      adornmentCenter: 0xfef08a,
      leaf: "leaf",
    },
    {
      name: { en: "Golden Cassia", vi: "Muồng hoàng yến" },
      bark: [0x5d4b37, 0x3f3223, 0x806950],
      foliage: [0x275d3b, 0x388253, 0x52a86e, 0x86d195],
      bears: "cassia",
      adornmentKind: "flower",
      adornmentPrimary: 0xfacc15,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xf97316,
      leaf: "leaf",
    },
    {
      name: { en: "Azure Jacaranda", vi: "Phượng tím" },
      bark: [0x4c4759, 0x322e3c, 0x6b647c],
      foliage: [0x3b429f, 0x525cc7, 0x7580e6, 0xaab4fc],
      bears: "bells",
      adornmentKind: "flower",
      adornmentPrimary: 0xa5aef5,
      adornmentSecondary: 0xd3d9ff,
      adornmentCenter: 0xfef9c3,
    },
    {
      name: { en: "Ivory Magnolia", vi: "Mộc lan ngà" },
      bark: [0x5c4c45, 0x3f332d, 0x7c6860],
      foliage: [0x1b4d3e, 0x296b57, 0x3b9177, 0x6cc4a8],
      bears: "magnolia",
      adornmentKind: "flower",
      adornmentPrimary: 0xfffcf5,
      adornmentSecondary: 0xfde2e4,
      adornmentCenter: 0xf59e0b,
      leaf: "oval",
    },
  ],
  fruit: [
    {
      name: { en: "Ruby Apple", vi: "Táo hồng ngọc" },
      bark: [0x5a3e2e, 0x3b281c, 0x7c5944],
      foliage: [0x1e4d33, 0x2d6e49, 0x439664, 0x78c790],
      bears: "apple",
      adornmentKind: "fruit",
      adornmentPrimary: 0xe11d48,
      adornmentSecondary: 0xfb7185,
      adornmentCenter: 0xffe4e6,
    },
    {
      name: { en: "Mandarin Citrus", vi: "Quýt hồng" },
      bark: [0x594230, 0x3a2b1e, 0x785b44],
      foliage: [0x1b4a34, 0x2a6b4a, 0x3e9165, 0x6ec292],
      bears: "mandarin",
      adornmentKind: "fruit",
      adornmentPrimary: 0xf97316,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff7ed,
    },
    {
      name: { en: "Sunburst Lemon", vi: "Chanh vàng" },
      bark: [0x5c4836, 0x3e3023, 0x7d644d],
      foliage: [0x245736, 0x357a4c, 0x4ca366, 0x82cf8f],
      bears: "lemon",
      adornmentKind: "fruit",
      adornmentPrimary: 0xeab308,
      adornmentSecondary: 0xfef08a,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Velvet Peach", vi: "Đào nhung" },
      bark: [0x573c38, 0x3a2623, 0x785650],
      foliage: [0x22543e, 0x337557, 0x499c74, 0x7fd1a5],
      bears: "peach",
      adornmentKind: "fruit",
      adornmentPrimary: 0xfb7185,
      adornmentSecondary: 0xfdba74,
      adornmentCenter: 0xfff1f2,
    },
    {
      name: { en: "Royal Plum", vi: "Mận hoàng gia" },
      bark: [0x4c3a44, 0x31242b, 0x6b5360],
      foliage: [0x1a473f, 0x28695c, 0x3b917f, 0x6dc4b0],
      bears: "plum",
      adornmentKind: "fruit",
      adornmentPrimary: 0x9333ea,
      adornmentSecondary: 0xc084fc,
      adornmentCenter: 0xf3e8ff,
    },
    {
      name: { en: "Golden Pear", vi: "Lê vàng" },
      bark: [0x594635, 0x3b2e22, 0x7a624b],
      foliage: [0x265432, 0x397848, 0x52a362, 0x88d18f],
      bears: "pear",
      adornmentKind: "fruit",
      adornmentPrimary: 0xb9c23a,
      adornmentSecondary: 0xf3dc62,
      adornmentCenter: 0xfffde7,
    },
  ],
  willow: [
    {
      name: { en: "Jade Willow", vi: "Liễu ngọc bích" },
      bark: [0x57483b, 0x3a2f26, 0x786554],
      foliage: [0x1d4d3e, 0x2d7059, 0x459978, 0x7cd1a8],
      bears: "catkin",
      adornmentKind: "flower",
      adornmentPrimary: 0xfef08a,
      adornmentSecondary: 0xd9f99d,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Golden Willow", vi: "Liễu vàng" },
      bark: [0x614e3a, 0x423426, 0x826b52],
      foliage: [0x4d6b1f, 0x71942c, 0x99bf3f, 0xcbe86b],
      bears: "catkin",
      adornmentKind: "flower",
      adornmentPrimary: 0xfde047,
      adornmentSecondary: 0xfef9c3,
      adornmentCenter: 0xf59e0b,
    },
    {
      name: { en: "Blossom Willow", vi: "Liễu hoa" },
      bark: [0x543c44, 0x37262c, 0x745560],
      foliage: [0x24594c, 0x367d6a, 0x50a68d, 0x86d4ba],
      bears: "pussy",
      adornmentKind: "flower",
      adornmentPrimary: 0xfbcfe8,
      adornmentSecondary: 0xf472b6,
      adornmentCenter: 0xfef08a,
    },
    {
      name: { en: "Moonlight Willow", vi: "Liễu ánh trăng" },
      bark: [0x474a5c, 0x2e303d, 0x656982],
      foliage: [0x1e4e5f, 0x2c7085, 0x4199b0, 0x75cfe0],
      bears: "pussy",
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
      bears: "barrel",
      adornmentKind: "fruit",
      adornmentPrimary: 0xb45309,
      adornmentSecondary: 0xf59e0b,
      adornmentCenter: 0xfef3c7,
    },
    {
      name: { en: "Blue Spruce", vi: "Vân sam xanh" },
      bark: [0x4c423b, 0x322b26, 0x6b5d54],
      foliage: [0x183c4f, 0x245a73, 0x357d9c, 0x62add1],
      bears: "longCone",
      adornmentKind: "fruit",
      adornmentPrimary: 0xb07a4a,
      adornmentSecondary: 0xe2b884,
      adornmentCenter: 0xf0f9ff,
    },
    {
      name: { en: "Golden Larch", vi: "Thông rụng lá vàng" },
      bark: [0x5e4736, 0x402f23, 0x80634c],
      foliage: [0x6e5418, 0x997521, 0xc79b30, 0xf2c952],
      bears: "rosette",
      adornmentKind: "fruit",
      adornmentPrimary: 0xd97706,
      adornmentSecondary: 0xfcd34d,
      adornmentCenter: 0xfffbeb,
    },
    {
      name: { en: "Jade Cypress", vi: "Bách ngọc bích" },
      bark: [0x4e4237, 0x332b23, 0x6e5e4f],
      foliage: [0x13473a, 0x1c6956, 0x2b9176, 0x56c4a4],
      bears: "globes",
      adornmentKind: "fruit",
      adornmentPrimary: 0x84cc16,
      adornmentSecondary: 0xd9f99d,
      adornmentCenter: 0xffffff,
    },
  ],
  palm: [
    {
      name: { en: "Amber Date Palm", vi: "Chà là hổ phách" },
      bark: [0x7a5c40, 0x4b3626, 0xa98660],
      foliage: [0x2c4a34, 0x4b7248, 0x7d9f5f, 0xc3cf8e],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0xc2701c,
      adornmentSecondary: 0xf2b24a,
      adornmentCenter: 0xffefc4,
    },
    {
      name: { en: "Golden Date Palm", vi: "Chà là vàng óng" },
      bark: [0x84664a, 0x523c2a, 0xb3926c],
      foliage: [0x27512f, 0x43803d, 0x79ae4b, 0xcbdc77],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0xe3a81c,
      adornmentSecondary: 0xffdc63,
      adornmentCenter: 0xfff6cf,
    },
    {
      name: { en: "Ruby Date Palm", vi: "Chà là hồng ngọc" },
      bark: [0x6f4f3c, 0x432d22, 0x9c7659],
      foliage: [0x1f4636, 0x3a6c4f, 0x67996a, 0xb0c995],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0x9c2026,
      adornmentSecondary: 0xdf5a48,
      adornmentCenter: 0xffd9c9,
    },
    {
      name: { en: "Blue Oasis Palm", vi: "Chà là ốc đảo lam" },
      bark: [0x77695c, 0x494039, 0xa3927f],
      foliage: [0x2b5260, 0x4d7f88, 0x86b1ad, 0xcfe3d4],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0x6a3420,
      adornmentSecondary: 0xb8683c,
      adornmentCenter: 0xf4d4b2,
    },
  ],
  coconut: [
    {
      name: { en: "Tall Coconut", vi: "Dừa ta" },
      bark: [0x85766a, 0x54493f, 0xb5a696],
      foliage: [0x24502f, 0x3f7a3c, 0x78a84a, 0xcfdc7e],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0x8a8a3c,
      adornmentSecondary: 0xc9b765,
      adornmentCenter: 0xfbf3cf,
    },
    {
      name: { en: "Xiem Coconut", vi: "Dừa xiêm" },
      bark: [0x8b7d70, 0x594d44, 0xbcad9d],
      foliage: [0x1d5638, 0x33854a, 0x6cb45a, 0xc6e388],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0x4f9a3f,
      adornmentSecondary: 0x9fcf62,
      adornmentCenter: 0xf4ffd8,
    },
    {
      name: { en: "Fire Coconut", vi: "Dừa lửa" },
      bark: [0x80695c, 0x4f4038, 0xae9484],
      foliage: [0x35562a, 0x5d8038, 0x97aa48, 0xdfd67e],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0xe2702a,
      adornmentSecondary: 0xffb35c,
      adornmentCenter: 0xfff0d2,
    },
    {
      name: { en: "Pandan Coconut", vi: "Dừa dứa" },
      bark: [0x887f70, 0x575147, 0xb9b09e],
      foliage: [0x205a4d, 0x388872, 0x72b78f, 0xc4e6b4],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0x8cc06a,
      adornmentSecondary: 0xd2ec9c,
      adornmentCenter: 0xfbffe6,
    },
  ],
  banyan: [
    {
      name: { en: "Village Banyan", vi: "Đa làng" },
      bark: [0x6a5d50, 0x42382f, 0x948372],
      foliage: [0x1f4a2c, 0x33703d, 0x569a4e, 0x9ccb72],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xc9542f,
      adornmentSecondary: 0xf0a050,
      adornmentCenter: 0xfff0cf,
      leaf: "oval",
    },
    {
      name: { en: "Limestone Banyan", vi: "Đa núi đá" },
      bark: [0x7c7a74, 0x4f4e4b, 0xa9a69e],
      foliage: [0x24504a, 0x3b776b, 0x64a18d, 0xaad4bb],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xa8455a,
      adornmentSecondary: 0xe08f93,
      adornmentCenter: 0xfff0ee,
      leaf: "oval",
    },
    {
      name: { en: "Golden Banyan", vi: "Đa lá vàng" },
      bark: [0x70593f, 0x463628, 0x9a7f5d],
      foliage: [0x5f6a22, 0x8f9630, 0xc2bd45, 0xeedf7c],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xb23a2c,
      adornmentSecondary: 0xee8a4a,
      adornmentCenter: 0xfff2d0,
      leaf: "oval",
    },
    {
      name: { en: "Copper Banyan", vi: "Đa lá đồng" },
      bark: [0x645049, 0x3e302d, 0x8d736a],
      foliage: [0x6a3128, 0x97493a, 0xc77354, 0xeeb083],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0x6d2f55,
      adornmentSecondary: 0xb5668f,
      adornmentCenter: 0xffe6f2,
      leaf: "oval",
    },
  ],
};

/** Colors that only a Mystery Seed grows. */
const MYSTERY_VARIANTS: Record<TreeSpecies, TreeColorVariant> = {
  ...FAR_MYSTERY,
  oak: {
    name: { en: "Nebula Oak", vi: "Sồi tinh vân" },
    bark: [0x3a3350, 0x241f36, 0x5b5078],
    foliage: [0x2f1663, 0x53249a, 0x8f45d6, 0xdc92ff],
    bears: "oakStar",
    adornmentKind: "flower",
    adornmentPrimary: 0xffd75e,
    adornmentSecondary: 0xfff3c4,
    adornmentCenter: 0xffffff,
  },
  blossom: {
    name: { en: "Aurora Blossom", vi: "Hoa cực quang" },
    bark: [0x3d4a55, 0x27313a, 0x5f707d],
    foliage: [0x0f6f78, 0x1fa9ad, 0x5fe0d2, 0xc9fff2],
    bears: "lotus",
    adornmentKind: "flower",
    adornmentPrimary: 0xff9ad5,
    adornmentSecondary: 0xffe0f3,
    adornmentCenter: 0xfff7b0,
  },
  fruit: {
    name: { en: "Stardust Fruit Tree", vi: "Cây quả bụi sao" },
    bark: [0x4a4d5c, 0x30323e, 0x6d7185],
    foliage: [0x3c4f6b, 0x5c7797, 0x8fb0cc, 0xd6ecfa],
    bears: "starfruit",
    adornmentKind: "fruit",
    adornmentPrimary: 0xffc93c,
    adornmentSecondary: 0xffefb0,
    adornmentCenter: 0xffffff,
  },
  willow: {
    name: { en: "Phoenix Willow", vi: "Liễu phượng hoàng" },
    bark: [0x4b2e2a, 0x301b19, 0x70463f],
    foliage: [0x7a1420, 0xc2321f, 0xf07a2a, 0xffd36b],
    bears: "plume",
    adornmentKind: "flower",
    adornmentPrimary: 0xffe27a,
    adornmentSecondary: 0xfff6d0,
    adornmentCenter: 0xff5a36,
  },
  pine: {
    name: { en: "Rose Quartz Pine", vi: "Thông thạch anh hồng" },
    bark: [0x51404a, 0x352831, 0x765e6c],
    foliage: [0x7d2a5a, 0xb8488a, 0xe583b8, 0xffd3ea],
    bears: "crystal",
    adornmentKind: "fruit",
    adornmentPrimary: 0x9be7ff,
    adornmentSecondary: 0xe2f9ff,
    adornmentCenter: 0xffffff,
  },
  palm: {
    name: { en: "Mirage Palm", vi: "Chà là ảo ảnh" },
    bark: [0x3f5560, 0x28383f, 0x66828d],
    foliage: [0x0f6a86, 0x1db3b0, 0x7fe6c0, 0xfff0a8],
    bears: "dates",
    adornmentKind: "fruit",
    adornmentPrimary: 0xffb74a,
    adornmentSecondary: 0xffe9a6,
    adornmentCenter: 0xffffff,
  },
  coconut: {
    name: { en: "Pearl Coconut", vi: "Dừa ngọc trai" },
    bark: [0x4a5568, 0x2f3747, 0x748198],
    foliage: [0x126a73, 0x2bb0a4, 0x93e8cf, 0xfff6e0],
    bears: "coconut",
    adornmentKind: "fruit",
    adornmentPrimary: 0xffd9e6,
    adornmentSecondary: 0xffffff,
    adornmentCenter: 0xfff6fb,
  },
  banyan: {
    name: { en: "Starlit Banyan", vi: "Đa tinh tú" },
    bark: [0x3c3a5a, 0x26253b, 0x62608a],
    foliage: [0x1d2f7a, 0x3f5fc0, 0x7fb4ee, 0xe9f2ff],
    bears: "fig",
    adornmentKind: "fruit",
    adornmentPrimary: 0xffd45e,
    adornmentSecondary: 0xfff3b8,
    adornmentCenter: 0xffffff,
    leaf: "oval",
  },
};
/** Colors that only Premium grows. A tree has one of them by its `variantIndex`, counted from PREMIUM_COLORS. */
export const PREMIUM_VARIANTS: Record<TreeSpecies, readonly TreeColorVariant[]> = {
  ...FAR_PREMIUM,
  oak: [
    {
      name: { en: "Snow Maple", vi: "Phong tuyết" },
      bark: [0x6b6f7c, 0x454956, 0x9a9fae],
      foliage: [0x8299b8, 0xb4c8de, 0xdfeaf6, 0xffffff],
      bears: "keys",
      adornmentKind: "fruit",
      adornmentPrimary: 0xd6405a,
      adornmentSecondary: 0xf58a9a,
      adornmentCenter: 0xffe3e8,
      leaf: "maple",
    },
    {
      name: { en: "Sunset Maple", vi: "Phong hoàng hôn" },
      bark: [0x54352f, 0x37211e, 0x7a5249],
      foliage: [0x7c1d52, 0xd13b4f, 0xf98b3f, 0xffdc82],
      bears: "keys",
      adornmentKind: "fruit",
      adornmentPrimary: 0xffc247,
      adornmentSecondary: 0xffe7a3,
      adornmentCenter: 0xfff6dc,
      leaf: "maple",
    },
  ],
  blossom: [
    {
      name: { en: "Midnight Cherry", vi: "Anh đào đêm" },
      bark: [0x2f2a45, 0x1d192e, 0x4f486c],
      foliage: [0x221c58, 0x4a37a0, 0x9a6ae0, 0xf7bcff],
      bears: "cherry",
      adornmentKind: "flower",
      adornmentPrimary: 0xffc4ee,
      adornmentSecondary: 0xffeafa,
      adornmentCenter: 0xffe27a,
    },
    {
      name: { en: "New Year Peach", vi: "Đào Tết" },
      bark: [0x553a3c, 0x382426, 0x7a575a],
      foliage: [0x8c1546, 0xcf2c6c, 0xf5699b, 0xffc6da],
      bears: "cherry",
      adornmentKind: "flower",
      adornmentPrimary: 0xff86b2,
      adornmentSecondary: 0xffd9e6,
      adornmentCenter: 0xffd24a,
    },
  ],
  fruit: [
    {
      name: { en: "Golden Apple", vi: "Táo vàng" },
      bark: [0x553b33, 0x382620, 0x7c594d],
      foliage: [0x5c2439, 0x954158, 0xcb747c, 0xf5bda9],
      bears: "apple",
      adornmentKind: "fruit",
      adornmentPrimary: 0xffb81f,
      adornmentSecondary: 0xffe48a,
      adornmentCenter: 0xfffbe6,
    },
    {
      name: { en: "Star Fruit of Gold", vi: "Khế trả vàng" },
      bark: [0x4d4634, 0x322d20, 0x70674d],
      foliage: [0x0d4a49, 0x19776c, 0x3fb298, 0xa6ecc8],
      bears: "starfruit",
      adornmentKind: "fruit",
      adornmentPrimary: 0xffcf3f,
      adornmentSecondary: 0xfff0a8,
      adornmentCenter: 0xffffff,
    },
  ],
  willow: [
    {
      name: { en: "Lilac Willow", vi: "Liễu tử đinh hương" },
      bark: [0x4a4054, 0x2f2837, 0x6d6078],
      foliage: [0x40296c, 0x6c4bab, 0xa988e0, 0xe8d8ff],
      bears: "catkin",
      adornmentKind: "flower",
      adornmentPrimary: 0xf4e6ff,
      adornmentSecondary: 0xffffff,
      adornmentCenter: 0xffe9a8,
    },
    {
      name: { en: "Ocean Willow", vi: "Liễu đại dương" },
      bark: [0x3d4a55, 0x27313b, 0x5d6f7e],
      foliage: [0x0a3763, 0x14669f, 0x37a9da, 0xb9eeff],
      bears: "catkin",
      adornmentKind: "flower",
      adornmentPrimary: 0xe6fbff,
      adornmentSecondary: 0xffffff,
      adornmentCenter: 0xfff2b8,
    },
  ],
  pine: [
    {
      name: { en: "Festive Fir", vi: "Thông lễ hội" },
      bark: [0x523a2c, 0x36251b, 0x755644],
      foliage: [0x0e3a2a, 0x17583d, 0x2b8055, 0x6cc08a],
      bears: "globes",
      adornmentKind: "fruit",
      adornmentPrimary: 0xe0313f,
      adornmentSecondary: 0xffc94a,
      adornmentCenter: 0xfff3c4,
    },
    {
      name: { en: "Ruby Larch", vi: "Thông hồng ngọc" },
      bark: [0x4d3230, 0x321f1e, 0x704c48],
      foliage: [0x5c0f22, 0xa02231, 0xdb4f45, 0xffad86],
      bears: "rosette",
      adornmentKind: "fruit",
      adornmentPrimary: 0xffd98a,
      adornmentSecondary: 0xfff0c8,
      adornmentCenter: 0xffffff,
    },
  ],
  palm: [
    {
      name: { en: "Moonlit Palm", vi: "Chà là ánh trăng" },
      bark: [0x6d6c7c, 0x454455, 0xa09fb2],
      foliage: [0x5f79a6, 0x93aed3, 0xcadcf1, 0xffffff],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0xf0c75a,
      adornmentSecondary: 0xfff0b8,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Sunset Palm", vi: "Chà là hoàng hôn" },
      bark: [0x5c3a3a, 0x3a2326, 0x8a5b54],
      foliage: [0x8a2453, 0xd8504f, 0xfb9a55, 0xffe08f],
      bears: "dates",
      adornmentKind: "fruit",
      adornmentPrimary: 0x7a2a68,
      adornmentSecondary: 0xd069a4,
      adornmentCenter: 0xffe0f0,
    },
  ],
  coconut: [
    {
      name: { en: "Moonlight Coconut", vi: "Dừa ánh trăng" },
      bark: [0x7a7a8c, 0x4d4c5e, 0xb0b0c6],
      foliage: [0x5470a8, 0x88a8d8, 0xc4daf4, 0xffffff],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0xe9c65c,
      adornmentSecondary: 0xfff2c0,
      adornmentCenter: 0xffffff,
    },
    {
      name: { en: "Coral Coconut", vi: "Dừa san hô" },
      bark: [0x6a4a4c, 0x412c30, 0x9a7272],
      foliage: [0x93304f, 0xdd5d5b, 0xffa274, 0xffe2ae],
      bears: "coconut",
      adornmentKind: "fruit",
      adornmentPrimary: 0x6b3a8a,
      adornmentSecondary: 0xc183d8,
      adornmentCenter: 0xfbe6ff,
    },
  ],
  banyan: [
    {
      name: { en: "Silver Banyan", vi: "Đa bạc" },
      bark: [0x6c7280, 0x454a57, 0x9ca3b3],
      foliage: [0x7590a6, 0xa8c0d0, 0xd8e6ec, 0xffffff],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xc64a78,
      adornmentSecondary: 0xf5a3c0,
      adornmentCenter: 0xffffff,
      leaf: "oval",
    },
    {
      name: { en: "Amethyst Banyan", vi: "Đa thạch anh tím" },
      bark: [0x54435f, 0x352a3e, 0x80698e],
      foliage: [0x4b2f7c, 0x7449ab, 0xa678d6, 0xdcbcf6],
      bears: "fig",
      adornmentKind: "fruit",
      adornmentPrimary: 0xf0b43e,
      adornmentSecondary: 0xffe28e,
      adornmentCenter: 0xffffff,
      leaf: "oval",
    },
  ],
};
export const PREMIUM_COLORS = 100;
export const isPremiumColor = (variant: TreeVariant) => typeof variant === "number" && variant >= PREMIUM_COLORS;
/** So many of the seeds that Premium plants have one of those colors. */
export const PREMIUM_COLOR_CHANCE = 0.25;
/** The Premium color that is in a seed, if there is one. The same seed always has the same. */
export function premiumColorOf(seed: number, species: TreeSpecies): number | undefined {
  const rng = mulberry32(((seed ^ 0x51ab3c97) >>> 0) || 1);
  return rng() < PREMIUM_COLOR_CHANCE ? PREMIUM_COLORS + Math.floor(rng() * PREMIUM_VARIANTS[species].length) : undefined;
}

/**
 * A seed is a number in two parts. The lower 32 bits are the kind: its branches, its color, its rare form and its wonders.
 * What stands above them is the self of this one tree, see tree-self.ts: two trees of one kind with another self have other colors,
 * flowers and lights. Trees from before there was a self have nothing there and stay as they were.
 */
const SELF = 0x1_0000_0000, SELVES = 0x1f_ffff;
/** New kinds end at 0x7fffffff, so one from here on can only come from a Mystery Seed. */
export const MYSTERY_SEEDS = 0xface0000;
export const isMysterySeed = (seed: number) => seed >>> 16 === MYSTERY_SEEDS >>> 16;
/** The same kind with another self: one by chance, or a certain one. */
export const withSelf = (kind: number, self = 1 + Math.floor(Math.random() * SELVES)) => self * SELF + (kind >>> 0);
export const rollSeed = () => withSelf(Math.floor(Math.random() * 0x7fffffff) + 1);
export const rollMysterySeed = () => withSelf(MYSTERY_SEEDS + Math.floor(Math.random() * 0x10000));
export function treeSelfOf(seed: number): TreeSelf | null {
  const self = Math.floor(seed / SELF);
  return self > 0 ? rollTreeSelf(mulberry32((Math.imul(self, 0x9e3779b1) ^ seed ^ 0x2c1b3c6d) >>> 0)) : null;
}
/** What is written beside a tree: the code that it shares with its kind, and its own. */
export const treeCode = (seed: number, species: TreeSpecies, variant: TreeVariant) =>
  [species.slice(0, 3), variant === "mystery" ? "X" : String(variant + 1).padStart(2, "0"), (seed >>> 0).toString(36), ...seed >= SELF ? [Math.floor(seed / SELF).toString(36)] : []].join("-").toUpperCase();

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

/** The life of a tree. Each stage starts at `from`, a share of the minutes the tree needs. */
export const GROWTH_STAGES: readonly { id: "seed" | "sprout" | "sapling" | "branching" | "lush" | "mature"; from: number; label: LangText }[] = [
  { id: "seed", from: 0, label: { en: "Seed", vi: "Hạt giống" } },
  { id: "sprout", from: 0.04, label: { en: "Sprout", vi: "Nảy mầm" } },
  { id: "sapling", from: 0.16, label: { en: "Sapling", vi: "Cây non" } },
  { id: "branching", from: 0.36, label: { en: "Branching", vi: "Ra nhánh" } },
  { id: "lush", from: 0.64, label: { en: "Lush", vi: "Sum suê" } },
  { id: "mature", from: 1, label: { en: "Mature", vi: "Trưởng thành" } },
];
/** The place in GROWTH_STAGES of a tree that has grown this far. */
export const growthStage = (progress: number) => Math.max(0, GROWTH_STAGES.filter(({ from }) => progress >= from).length - 1);
const stageStart = (id: (typeof GROWTH_STAGES)[number]["id"]) => GROWTH_STAGES.find((stage) => stage.id === id)!.from;
/** A tree keeps its secrets while it is small: the leaves tell its color, the limbs its form, the full crown its wonders. */
export const COLOR_SHOWS = stageStart("sapling"), FORM_SHOWS = stageStart("branching"), WONDERS_SHOW = stageStart("lush");

const SPECIES_BARK: Record<TreeSpecies, BarkStyle> = {
  oak: "furrowed",
  blossom: "lenticel",
  fruit: "orchard",
  willow: "gnarled",
  pine: "scaly",
  palm: "ringed",
  coconut: "scarred",
  banyan: "gnarled",
  acacia: "furrowed",
  olive: "gnarled",
  maple: "furrowed",
  juniper: "gnarled",
};

/** How the trees of the far regions are built, each number from one to another: length and width of the trunk, how it leans, how it bends, and how wide the roots are. Then how far the first limbs open, and the reach of the crown. */
const BUILD: Partial<Record<TreeSpecies, { long: Span; wide: Span; tilt: number; bend: Span; roots: Span; arc: number; reach: number }>> = {
  acacia: { long: [39, 57], wide: [10, 12.4], tilt: 0.16, bend: [0.06, 0.2], roots: [1.5, 1.8], arc: 0.8, reach: 118 },
  olive: { long: [23, 30], wide: [20, 25], tilt: 0.26, bend: [0.3, 0.52], roots: [1.6, 1.95], arc: 0.98, reach: 92 },
  maple: { long: [33, 41], wide: [15.5, 19], tilt: 0.07, bend: [0, 0.12], roots: [1.7, 2], arc: 0.74, reach: 96 },
  juniper: { long: [26, 34], wide: [18.5, 23], tilt: 0.34, bend: [0.42, 0.66], roots: [1.7, 2.1], arc: 0.92, reach: 84 },
};
type Span = readonly [number, number];
/** An umbrella thorn carries all its leaves at one height, `from` times as high as its trunk: what grows above that is pressed flat, and wider. */
const UMBRELLA = { from: 1.4, press: 0.3, widen: 1.2 };
const flatten = <P extends { x: number; y: number }>(point: P, level: number): P => {
  const up = clamp(point.y / level, 0, 1), x = point.x * (1 + (UMBRELLA.widen - 1) * up), far = Math.abs(x);
  return { ...point, x: far > 96 ? Math.sign(x) * (96 + 22 * Math.tanh((far - 96) / 22)) : x, y: point.y < level ? level + (point.y - level) * UMBRELLA.press : point.y };
};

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

function rarityOf(mutation: TreeMutation, wonders: readonly TreeWonderKind[]): { rarity: MutationRarity; label: LangText } | null {
  const form = getMutationMeta(mutation);
  const parts = [form, ...wonders.map(getWonderMeta)].flatMap((meta) => meta ? [meta.label] : []);
  if (parts.length === 0) return null;
  const rarity = form?.rarity === "Mythic" || wonders.length >= 3 ? "Mythic"
    : form?.rarity === "Epic" || wonders.length >= 2 ? "Epic" : "Rare";
  return { rarity, label: { en: parts.map(({ en }) => en).join(" \u00b7 "), vi: parts.map(({ vi }) => vi).join(" \u00b7 ") } };
}

/** What a tree that has grown this far lets you see of its rarity. */
export const shownRarity = ({ mutation, wonders }: ProceduralTree, progress: number) =>
  progress < FORM_SHOWS ? null : rarityOf(mutation, progress < WONDERS_SHOW ? [] : wonders.map(({ kind }) => kind));

/** The color of a tree: its place in SPECIES_VARIANTS, PREMIUM_COLORS plus its place in PREMIUM_VARIANTS, or the one color of the species that only a Mystery Seed gives. */
export type TreeVariant = number | "mystery";
export const variantColors = (species: TreeSpecies, variant: TreeVariant) =>
  variant === "mystery" ? MYSTERY_VARIANTS[species] : isPremiumColor(variant) ? PREMIUM_VARIANTS[species][variant - PREMIUM_COLORS] : SPECIES_VARIANTS[species][variant];
function variantOf(seed: number, species: TreeSpecies, roll: number, chosen?: number): TreeVariant {
  const count = SPECIES_VARIANTS[species].length;
  if (!isMysterySeed(seed) && chosen !== undefined && chosen >= PREMIUM_COLORS) return PREMIUM_COLORS + (Math.floor(chosen - PREMIUM_COLORS) % PREMIUM_VARIANTS[species].length);
  return isMysterySeed(seed) ? "mystery" : typeof chosen === "number" ? ((Math.floor(chosen) % count) + count) % count : Math.floor(roll * count);
}

/** Whether nothing about the tree is rare: no form and no wonder. Free only plants such seeds. */
export const isPlainSeed = (seed: number) => describeTree({ seed, species: "oak" }).rare === null;

/** The wonders in the lights of the tree that carries them. The owl, the door and the nest keep the colors of wood and feathers. */
function wonderOfSelf({ kind, scale, color, accent }: TreeWonder, self: TreeSelf, lights: readonly number[]): Partial<TreeWonder> {
  const size = { scale: scale * self.wonder.size };
  if (kind === "glow_mushrooms") return { ...size, color: shiftColor(0xd9844a, { hue: self.wonder.hue, strong: 0.95 }), accent: lights[0] };
  if (kind === "fairy_lanterns") return { ...size, color: lights[0], accent: lights[1] };
  if (kind === "wind_chime") return { ...size, color: shiftColor(color, { hue: self.wonder.hue }), accent: shiftColor(accent, { hue: self.glow.hue }) };
  return size;
}

/** What a tree is, without drawing it: quick enough for a whole forest. */
export function describeTree({ seed, species, variantIndex }: { seed: number; species: TreeSpecies; variantIndex?: number }) {
  const safeSeed = (seed >>> 0) || 1;
  const variant = variantOf(safeSeed, species, mulberry32(safeSeed)(), variantIndex);
  const mutation = rollTreeMutation(safeSeed), wonders = rollTreeWonders(safeSeed, mutation);
  return { variant, name: variantColors(species, variant).name, mutation, wonders, rare: rarityOf(mutation, wonders) };
}

export function generateProceduralTree(
  seed: number,
  options?: { species?: TreeSpecies; variantIndex?: number; mutation?: TreeMutation },
): ProceduralTree {
  const safeSeed = (seed >>> 0) || 1;
  const rng = mulberry32(safeSeed);
  const mutation: TreeMutation = options?.mutation ?? rollTreeMutation(safeSeed);
  const mutationMeta = getMutationMeta(mutation);

  const picked = options?.species
    ? (TREE_SPECIES.find((item) => item.id === options.species) ?? TREE_SPECIES[0])
    : TREE_SPECIES[Math.floor(rng() * speciesOf("hills").length)];
  const species = picked.id;
  /** A banyan grows its limbs like an oak. */
  const broad = species === "oak" || species === "banyan" || species === "maple", build = BUILD[species];
  const barkStyle = SPECIES_BARK[species];
  const kindColors = variantColors(species, variantOf(safeSeed, species, rng(), options?.variantIndex));
  const self = treeSelfOf(seed), colors = self ? colorsOfSelf(kindColors, self) : kindColors, lights = self && lightsOf(self);
  const branches: BranchSegment[] = [];
  const aerialRoots: AerialRoot[] = [];
  const glowOrbs: GlowOrb[] = [];

  // Per-seed individual tree genetics (same species shares rules; individuals vary in stature, crown spread, girth & symmetry)
  const stature = range(rng, 0.74, 1.18);
  const widthFactor = range(rng, 0.78, 1.24) * (mutation === "lantern_canopy" ? 1.18 : 1);
  const girthFactor = range(rng, 0.85, 1.18) * (mutation === "ancient_banyan" ? 1.24 : 1);
  const asymmetry = range(rng, -0.35, 0.35);

  const rootSpreadMul = mutation === "ancient_banyan" ? 1.32 : mutation === "twin_trunks" || mutation === "heart_arch" ? 1.18 : 1;
  const rootLeft = (build ? range(rng, ...build.roots) : isPalm(species) ? range(rng, 1.3, 1.5) : broad
    ? range(rng, 1.82, 2.22)
    : species === "fruit"
      ? range(rng, 1.35, 1.58)
      : range(rng, 1.48, 1.76)) * clamp(girthFactor, 0.9, 1.16) * rootSpreadMul;
  const rootRight = (build ? range(rng, ...build.roots) : isPalm(species) ? range(rng, 1.3, 1.5) : broad
    ? range(rng, 1.82, 2.22)
    : species === "fruit"
      ? range(rng, 1.35, 1.58)
      : range(rng, 1.48, 1.76)) * clamp(girthFactor, 0.9, 1.16) * rootSpreadMul;

  const leanDir = rng() < 0.5 ? -1 : 1;
  const windDir = leanDir;

  const trunkLen = (
    build ? range(rng, ...build.long) : broad
      ? range(rng, 30, 41)
      : species === "fruit"
        ? range(rng, 19, 27)
        : species === "blossom"
          ? range(rng, 38, 49)
          : species === "willow"
            ? range(rng, 36, 47)
            : range(rng, 23, 33)
  ) * stature;

  const trunkW = (
    build ? range(rng, ...build.wide) : broad
      ? range(rng, 19.5, 24.0)
      : species === "fruit"
        ? range(rng, 16.0, 19.5)
        : species === "willow"
          ? range(rng, 15.8, 19.0)
          : species === "pine"
            ? range(rng, 15.4, 18.4)
            : isPalm(species) ? range(rng, 11, 13.4)
            : range(rng, 13.4, 16.4)
  ) * girthFactor;

  const trunkTilt = mutation === "windswept"
    ? windDir * range(rng, 0.44, 0.62)
    : build ? leanDir * range(rng, 0.3, 1) * build.tilt
    : species === "blossom"
      ? leanDir * range(rng, 0.24, 0.48)
      : species === "willow"
        ? leanDir * range(rng, 0.14, 0.32)
        : species === "pine"
          ? range(rng, -0.05, 0.05)
          : species === "fruit"
            ? range(rng, -0.10, 0.10) + asymmetry * 0.08
            : range(rng, -0.13, 0.13) + asymmetry * 0.10;

  const branch = (depth: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number): BranchSegment =>
    ({ x0, y0, cx, cy, x1, y1, w0, w1, depth, startM: 0, endM: 1, parent: -1, at: 0 });
  const tiers: Parameters<typeof growSkirts>[1][number][] = [];

  type PendingBranch = {
    x0: number;
    y0: number;
    angle: number;
    length: number;
    w0: number;
    depth: number;
    bendOverride?: number;
    role?: "coiledUpper" | "heartArch" | "twinTrunk";
    customTarget?: { x1: number; y1: number; cx: number; cy: number };
  };
  const maxBranches = Math.round(range(rng, 92, 122));
  const maxAerial = mutation === "ancient_banyan" ? 11 : species === "banyan" ? 9 : 5;

  const trunkBend = mutation === "windswept"
    ? -windDir * range(rng, 0.30, 0.44) * trunkLen
    : mutation === "twisted_spiral"
      ? leanDir * range(rng, 0.42, 0.56) * trunkLen
      : build ? -leanDir * range(rng, ...build.bend) * trunkLen
      : species === "blossom"
        ? -leanDir * range(rng, 0.30, 0.50) * trunkLen
        : species === "pine"
          ? range(rng, -0.05, 0.05) * trunkLen
          : species === "willow"
            ? -leanDir * range(rng, 0.20, 0.36) * trunkLen
            : broad
              ? range(rng, -0.16, 0.16) * trunkLen
              : undefined;

  function maybePushOrb(ox: number, oy: number, appearM: number, lantern: boolean) {
    if (glowOrbs.length >= 12) return;
    const stemLen = lantern ? range(rng, 10, 21) : 0;
    const finalY = clamp(oy + stemLen, -118, -14);
    const actualStem = lantern ? Math.max(8, finalY - oy) : 0;
    glowOrbs.push({
      x: clamp(ox, -108, 108),
      y: finalY,
      r: (lantern ? range(rng, 2.5, 3.7) : range(rng, 2.0, 3.3)),
      color: lights ? lights[glowOrbs.length % 3] : glowOrbs.length % 2 === 0 ? colors.adornmentPrimary : 0xfde68a,
      appearM,
      stemLen: actualStem > 0 ? actualStem : undefined,
    });
  }

  function maybePushAerial(ax: number, ay: number) {
    if (aerialRoots.length >= maxAerial) return;
    const dropLen = mutation === "ancient_banyan"
      ? Math.min(-ay - 2, range(rng, 28, 72))
      : Math.min(-ay - 2, range(rng, 20, 44));
    if (dropLen > 12) {
      aerialRoots.push({ x: ax, y: ay, len: dropLen });
    }
  }

  const palm = isPalm(species) ? growPalm({ rng, coco: species === "coconut", mutation, stature, wide: clamp(widthFactor, 0.86, 1.14), trunkW, lean: leanDir }) : null;
  if (palm) {
    branches.push(...palm.branches);
    aerialRoots.push(...palm.roots);
    if (mutation === "lantern_canopy") for (let i = 0; i < 9; i++) { const { x, y } = palm.tips[Math.floor(i * palm.tips.length / 9)]; maybePushOrb(x * 0.9, y - 2, 0.6 + i * 0.03, true); }
    if (mutation === "ancient_banyan") for (const [i, { x, y }] of palm.tips.entries()) maybePushOrb(x + range(rng, -6, 6), y + range(rng, -14, 2), 0.66 + i * 0.02, false);
  } else if (species === "pine") {
    const tall = clamp(range(rng, 106, 126) * clamp(stature, 0.86, 1.1), 94, 130);
    const wide = range(rng, 34, 41) * clamp(widthFactor, 0.86, 1.16);
    const sway = range(rng, -5, 5);
    const twins = mutation === "twin_trunks" || mutation === "heart_arch";
    const apex = 0.62; // Where the two trunks of a Heart Arch meet.
    for (const side of twins ? [-1, 1] : [0]) {
      const high = tall * (mutation === "twin_trunks" && side > 0 ? 0.8 : mutation === "windswept" ? 0.86 : mutation === "twisted_spiral" ? 0.9 : 1);
      const end = mutation === "heart_arch" && side > 0 ? apex : 1;
      /** The line of the trunk, from 0 at the ground to 1 at the tip. */
      const line = (f: number) => ({
        x: mutation === "windswept" ? windDir * (8 * f + 30 * f * f)
          : mutation === "twisted_spiral" ? leanDir * 15 * Math.sin(f * 7.2) * (1 - 0.6 * f)
            : mutation === "twin_trunks" ? side * (2 + 20 * Math.pow(f, 0.75))
              : mutation === "heart_arch" ? side * (f < apex ? 27 * Math.sin(Math.PI * Math.pow(f / apex, 1.45)) : 0)
                : sway * f * f,
        y: -high * f,
      });
      const spine: number[] = [];
      const cuts = [0, 0.2, 0.42, 0.64, 0.84, 1].map((f) => f * end);
      const grows = [0.03, 0.1, 0.18, 0.32, 0.5, 0.68]; // A young pine is slim and tall at once: its boughs widen later.
      const thick = trunkW * (twins ? 0.7 : 0.92);
      for (let i = 0; i < 5; i++) {
        const from = line(cuts[i]), to = line(cuts[i + 1]), half = line((cuts[i] + cuts[i + 1]) / 2);
        const seg = branch(i, from.x, from.y, 2 * half.x - (from.x + to.x) / 2, 2 * half.y - (from.y + to.y) / 2, to.x, to.y, thick * (1 - 0.9 * cuts[i]), thick * (1 - 0.9 * cuts[i + 1]));
        Object.assign(seg, { startM: grows[i], endM: grows[i + 1], parent: i ? spine[i - 1] : -1, at: i ? 1 : 0 });
        spine.push(branches.push(seg) - 1);
      }

      const count = twins ? 6 : Math.floor(range(rng, 7, 9.99));
      const lowest = 0.3, highest = 0.985 * end;
      for (let i = 0; i < count; i++) {
        const f = lowest + (highest - lowest) * Math.pow(i / (count - 1), 0.94);
        const part = Math.min(4, cuts.findIndex((cut) => cut >= f) - 1);
        const at = (f - cuts[part]) / (cuts[part + 1] - cuts[part]);
        const reach = wide * (twins ? 0.74 : 1) * Math.pow((1 - f) / 0.73, 0.8) + 2.5;
        const height = high * (highest - lowest) / (count - 1) * 1.8 * (1 - 0.34 * i / (count - 1));
        // How far a bough goes to a side: with the wind, away from the other trunk, or to one side and then the other.
        const share = (way: -1 | 1) => range(rng, 0.9, 1.1) * (
          mutation === "windswept" ? (way === windDir ? 1.35 : 0.5)
            : mutation === "twisted_spiral" ? ((i % 2 ? 1 : -1) === way ? 1.2 : 0.6)
              : mutation === "heart_arch" ? (f > apex ? 1.1 : way === side ? 0.92 : 0.2)
                : mutation === "twin_trunks" ? (way === side ? 1.05 : 0.6)
                  : 1 + way * asymmetry * 0.2);
        const left = reach * share(-1), right = reach * share(1), droop = reach * 0.2;
        tiers.push({ branch: spine[part], at, left, right, height, droop, top: i === count - 1 });
        if (part > 3) continue;
        const from = pointOnQuad(branches[spine[part]], at);
        for (const way of [-1, 1] as const) {
          const long = (way < 0 ? left : right) * 0.84;
          const seg = branch(part + 1, from.x, from.y, from.x + way * long * 0.5, from.y + 1, from.x + way * long, from.y + height * 0.42 + droop * 0.7, thick * (0.3 - 0.2 * f), 1.2);
          const passed = grows[part] + (grows[part + 1] - grows[part]) * at;
          Object.assign(seg, { startM: passed + 0.02, endM: Math.max(0.76, passed + 0.12), parent: spine[part], at });
          branches.push(seg);
          if (long < 14) continue;
          if (mutation === "ancient_banyan" || mutation === "twisted_spiral" && way === leanDir) maybePushAerial(seg.x1, seg.y1);
          if (mutation === "lantern_canopy") maybePushOrb(seg.x1, seg.y1, 0.6 + i * 0.03, true);
          else if (mutation === "ancient_banyan") maybePushOrb(seg.x1 + range(rng, -6, 6), seg.y1 + range(rng, -10, 2), 0.66 + i * 0.03, false);
        }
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
          : broad
            ? range(rng, -0.36, 0.36)
            : species === "willow"
              ? range(rng, -0.32, 0.32)
              : range(rng, -0.24, 0.24)
      ) * length;

      const xBound = (species === "fruit" && mutation !== "lantern_canopy" ? clamp(72 * widthFactor, 58, 88) : build && mutation !== "lantern_canopy" ? clamp(build.reach * widthFactor, build.reach * 0.8, Math.min(118, build.reach * 1.15)) : clamp(112 * widthFactor, 86, 118));
      const yMin = -(species === "fruit" && mutation === "none" ? clamp(96 * stature, 72, 112) : clamp(118 * stature, 78, 126));
      const x1 = customTarget ? clamp(customTarget.x1, -xBound, xBound) : clamp(x0 + Math.cos(angle) * length, -xBound, xBound);
      const y1 = customTarget ? clamp(customTarget.y1, yMin, -12) : clamp(y0 + Math.sin(angle) * length, yMin, -12);
      const midX = (x0 + x1) * 0.5;
      const midY = (y0 + y1) * 0.5;
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      let cx = customTarget ? customTarget.cx : midX + nx * bend;
      let cy = customTarget ? customTarget.cy : midY + ny * bend;
      // A limb that goes on from the end of another one first follows its way, so the wood has no elbow.
      const before = customTarget ? undefined : branches.find((other) => other.depth === depth - 1 && other.x1 === x0 && other.y1 === y0);
      if (before) {
        const wayX = x0 - before.cx, wayY = y0 - before.cy, reach = Math.hypot(cx - x0, cy - y0) / (Math.hypot(wayX, wayY) || 1);
        cx += (x0 + wayX * reach - cx) * 0.6;
        cy += (y0 + wayY * reach - cy) * 0.6;
      }
      const w1 = w0 * (role === "coiledUpper" ? 0.68 : depth === 0 ? 0.62 : depth === 1 ? 0.58 : 0.56);

      const seg = branch(depth, x0, y0, cx, cy, x1, y1, w0, w1);
      branches.push(seg);

      if (mutation === "ancient_banyan") {
        if (depth >= 1 && depth <= 2 && Math.abs(x1) > 10) maybePushAerial(x1, y1);
        const middle = pointOnQuad(seg, 0.5);
        if (depth === 1 && Math.abs(middle.x) > 10) maybePushAerial(middle.x, middle.y);
      } else if ((species === "banyan" || colors.name.en === "Jade Banyan") && depth >= 1 && depth <= 2 && Math.abs(x1) > 18 && aerialRoots.length < maxAerial) {
        maybePushAerial(x1, y1);
      }

      if (mutation === "lantern_canopy" && depth >= 1 && depth <= 3) {
        const appearM = [0.5, 0.64, 0.82][depth - 1];
        maybePushOrb(x1, y1, appearM, true);
        const middle = pointOnQuad(seg, 0.5);
        if (depth === 1) maybePushOrb(middle.x, middle.y, appearM, true);
      } else if (mutation === "ancient_banyan" && depth >= 2) {
        maybePushOrb(x1 + range(rng, -5, 5), y1 + range(rng, -5, 5), 0.6 + depth * 0.07, false);
      }

      if (depth >= 4) continue;

      if (mutation === "heart_arch" && depth === 0) {
        const side = x1 < 0 ? -1 : 1;
        const apexY = -clamp(trunkLen * 2.08, 66, 92);
        const apexX = side * 2;
        const archCtrlX = x1 * 1.15 + side * 12;
        const archCtrlY = (y1 + apexY) * 0.5 - 10;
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
        const wLimbCount = rng() < 0.35 ? 3 : 4;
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
        const bCount = rng() < 0.25 ? 2 : rng() < 0.80 ? 3 : 4;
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
        const fLimbCount = Math.floor(range(rng, 4, 6.99));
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

      if ((broad || build) && depth === 0) {
        // Variable 3-5 gnarled primary limbs staggered along upper trunk
        const oakCount = rng() < 0.25 ? 3 : rng() < 0.78 ? 4 : 5;
        const spreadArc = (build?.arc ?? 1.06) * clamp(widthFactor, 0.84, 1.20);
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
          const wCount = rng() < 0.28 ? 3 : rng() < 0.78 ? 4 : 5;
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
          const fCount = depth === 1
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
        ? 4
        : depth === 1
          ? (rng() < 0.24 ? 2 : rng() < 0.86 ? 3 : 4)
          : depth === 2
            ? (rng() < 0.15 ? 1 : rng() < 0.62 ? 2 : 3)
            : rng() < 0.16
              ? 1
              : 2;
      const baseSpread = (species === "fruit"
        ? range(rng, 0.44, 0.78)
        : broad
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
  }

  if (species === "willow" && mutation !== "heart_arch") {
    // The crown of a willow is a dome. Where it has a gap, a limb arches up to there from the nearest wood.
    const ends = branches.filter(({ depth }) => depth >= 2);
    const left = Math.min(...ends.map(({ x1 }) => x1)), right = Math.max(...ends.map(({ x1 }) => x1));
    const middle = (left + right) / 2, half = Math.max(50, (right - left) / 2);
    const top = Math.min(-90 * clamp(stature, 0.92, 1.12), ...ends.map(({ y1 }) => y1 - 5));
    const wood = branches.flatMap((seg) => seg.depth <= 1 ? [0.55, 0.7, 0.85, 1].map((t) => ({ seg, ...pointOnQuad(seg, t) })) : []);
    for (let i = 0; i < 9; i++) {
      const u = ((i / 8) * 2 - 1) * 0.94;
      const x = middle + u * half + range(rng, -3, 3), y = top + (1 - Math.sqrt(1 - u * u)) * 46 + range(rng, -3, 3);
      if (ends.some(({ x1, y1 }) => Math.hypot(x1 - x, y1 - y) < 11)) continue;
      const from = wood.filter((spot) => spot.y > y + 6).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (!from) continue;
      const w0 = Math.min(6, from.seg.w1 * 0.62);
      branches.push(branch(from.seg.depth + 1, from.x, from.y, from.x + (x - from.x) * 0.3, y + (from.y - y) * 0.12, x, y, w0, w0 * 0.45));
    }
  }

  if (mutation === "heart_arch") {
    const archOrbs: [number, number][] = [[-16, -42], [16, -42], [-22, -58], [22, -58], [-12, -72], [12, -72], [0, -78]];
    archOrbs.forEach(([ox, oy], idx) => maybePushOrb(ox, oy, 0.66 + idx * 0.04, false));
  }

  if (species === "acacia" && mutation !== "heart_arch") {
    const level = branches[0].y1 * UMBRELLA.from;
    for (const seg of branches) {
      const from = flatten({ x: seg.x0, y: seg.y0 }, level), bow = flatten({ x: seg.cx, y: seg.cy }, level), to = flatten({ x: seg.x1, y: seg.y1 }, level);
      Object.assign(seg, { x0: from.x, y0: from.y, cx: bow.x, cy: bow.y, x1: to.x, y1: to.y });
    }
    for (const spot of [...aerialRoots, ...glowOrbs]) Object.assign(spot, flatten(spot, level));
    for (const root of aerialRoots) root.len = Math.min(root.len, -root.y - 2);
  }
  if (species !== "pine" && !palm) {
    standUp(branches, [...aerialRoots, ...glowOrbs], mutation === "windswept" ? 36 : 8);
    linkBranches(branches);
  }
  // The leaves have dice of their own, so the wood of a seed stays the same when the leaves change.
  const leafRng = mulberry32(((safeSeed ^ 0x2545f491) >>> 0) || 1);
  const clumps = palm ? palm.clumps : species === "pine" ? growSkirts(branches, tiers, leafRng) : growClumps(branches, species as Crowned, mutation, leafRng);
  const strands = species === "willow" ? hangStrands(clumps, leafRng) : [];
  const adornments = palm ? hangDates(clumps, palm.hearts, colors, leafRng, self?.bears) : decorate(clumps, species, colors, leafRng, self?.bears);

  const wonderKinds = rollTreeWonders(safeSeed, mutation);
  const wonders: TreeWonder[] = [];
  if (wonderKinds.length > 0) {
    const placeRng = mulberry32(((safeSeed ^ 0x243f6a88) >>> 0) || 1);
    const trunks = branches.filter((b) => b.depth === 0);
    const primaryTrunk = trunks[0] ?? branches[0];
    const limbs = palm ? branches.filter(({ frond }) => frond) : branches;
    const boughs12 = limbs.filter((b) => (b.depth === 1 || b.depth === 2) && Math.abs(b.x1) >= 10);
    const outerBoughs = limbs.filter((b) => b.depth === 2 && Math.abs(b.x1) >= 14);
    let nestBranch: BranchSegment | undefined;

    for (const kind of wonderKinds) {
      const side: -1 | 1 = placeRng() < 0.5 ? -1 : 1;
      if (kind === "fairy_house" && primaryTrunk) {
        const pt = pointOnQuad(primaryTrunk, 0.21);
        wonders.push({
          kind,
          x: pt.x + side * 0.2,
          y: pt.y,
          side,
          scale: 0.88,
          color: 0xfde68a,
          accent: 0x78350f,
          appearM: WONDERS_SHOW + 0.06,
          attach: "trunk",
        });
      } else if (kind === "owl_hollow" && primaryTrunk) {
        const pt = pointOnQuad(primaryTrunk, 0.56);
        wonders.push({
          kind,
          x: pt.x,
          y: pt.y,
          side,
          scale: 0.86,
          color: 0xfef08a,
          accent: 0x57534e,
          appearM: WONDERS_SHOW + 0.10,
          attach: "trunk",
        });
      } else if (kind === "glow_mushrooms") {
        const rootSide: -1 | 1 = wonderKinds.includes("fairy_house") ? (-side as -1 | 1) : side;
        wonders.push({
          kind,
          x: rootSide * range(placeRng, 11, 16),
          y: 1.5,
          side: rootSide,
          scale: range(placeRng, 0.9, 1.1),
          color: colors.adornmentPrimary,
          accent: 0xfef3c7,
          appearM: WONDERS_SHOW + 0.02,
          attach: "ground",
        });
      } else if (kind === "bird_nest") {
        const pool = boughs12.length > 0 ? boughs12 : branches.filter((b) => b.depth >= 1);
        const seg = pool.length > 0 ? pool[Math.floor(placeRng() * pool.length)] : primaryTrunk;
        nestBranch = seg;
        if (seg) {
          const pt = pointOnQuad(seg, palm ? 0.14 : 0.68); // On a palm the nest sits in the middle of the crown.
          wonders.push({
            kind,
            x: pt.x,
            y: pt.y - 1.5,
            side: pt.x >= 0 ? 1 : -1,
            scale: 0.98,
            color: 0x93c5fd,
            accent: 0xf97316,
            appearM: WONDERS_SHOW + 0.12,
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
            scale: 1.0,
            color: 0xa7f3d0,
            accent: 0xf43f5e,
            appearM: WONDERS_SHOW + 0.16,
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
            scale: 0.96,
            color: 0xfef08a,
            accent: 0x67e8f9,
            appearM: WONDERS_SHOW + 0.14,
            attach: "crown",
          });
        }
      }
    }
  }

  if (self && lights) for (const wonder of wonders) Object.assign(wonder, wonderOfSelf(wonder, self, lights));

  const rare = rarityOf(mutation, wonders.map(({ kind }) => kind));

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
    self,
    branches,
    clumps,
    adornments,
    strands,
    aerialRoots,
    glowOrbs,
    wonders,
    rarity: rare?.rarity ?? null,
    rarityLabel: rare?.label ?? null,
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
  const y = 134 - sinArc * (isDay ? 108 : 104);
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
  terrain?: {
    farY: number; midY: number;
    /** Null where a view has a scene of its own. Its trees stand on the banks at both sides. */
    biome?: GardenBiome | null;
    /** Where the islands of the cliff and the capes of the beach are, when the land has its own. */
    islets?: readonly { xMin: number; xMax: number; topOffset: number }[];
    headlands?: Record<"left" | "right", { xMin: number; xMax: number; topOffset: number }>;
  },
): ForestSlot[] {
  const total = Math.max(0, Math.min(Math.floor(count), MAX_FOREST_TREES));
  const farY = terrain?.farY ?? 134;
  const midY = terrain?.midY ?? 154;
  const biome = terrain?.biome === undefined ? "hills" : terrain.biome;
  const islets = terrain?.islets ?? CLIFF_ISLETS, headlands = terrain?.headlands ?? BEACH_HEADLANDS;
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
      } else if (biome === "cliff" || biome === "bay" || !biome) {
        x = isLeft ? clamp(x, 18, 124) : clamp(x, 226, 332);
        y = 171 + d * 11;
      } else if (biome === "beach" || biome === "desert") {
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

      if (!biome) {
        x = x < 175 ? clamp(x, 20, 112) : clamp(x, 238, 330);
        y = 166 + d * 4;
      } else if (biome === "lake") {
        const farSurface = sampleCurvePairY(curves.far, x);
        y = farSurface + 4 + d * 7;
      } else if (biome === "zen") {
        const farSurface = sampleCurvePairY(curves.far, x);
        if (x >= 38 && x <= 74) x = x < 56 ? 26 : 86;
        y = farSurface + 4 + d * 6;
      } else if (biome === "cliff") {
        const islet = islets[farIdx % islets.length];
        x = range(rng, islet.xMin + 8, islet.xMax - 8);
        y = farY + islet.topOffset + 2 + d * 3;
      } else if (biome === "beach" || biome === "bay") {
        const side = farIdx % 2 === 0 ? headlands.left : headlands.right;
        x = range(rng, side.xMin + 8, side.xMax - 8);
        y = farY + side.topOffset + 3 + d * 4;
      } else if (biome === "desert") {
        // At the foot of the dunes.
        y = farY + 23 + d * 6;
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
  // The hills stay where they are, so that the grown trees on them keep their places when a new seed is planted.
  const farY = 134, midY = 154;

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

  // Small slow clouds far away over the hills, larger ones above them, and the largest near the top of a tall screen.
  const clouds = ([[4, 96, 122, 0.28, 0.44, 0.9], [4, 26, 80, 0.55, 0.85, 1.9], [4, -150, -8, 0.95, 1.4, 3]] as const).flatMap(([count, top, low, small, large, speed], depth) =>
    Array.from({ length: count }, (_, i) => ({
      x: -90 + ((i + rng() * 0.7) * 540) / count, y: range(rng, top, low), scale: range(rng, small, large),
      speed: speed * range(rng, 0.85, 1.2), depth, kind: Math.floor(rng() * 4),
    })));

  return { farY, midY, grass, flowers, clouds };
}
