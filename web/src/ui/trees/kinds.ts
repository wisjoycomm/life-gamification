import type { LangText } from "../../core-engine/text";
import type { MatureTreeRecord } from "../../store/focus";
import {
  describeTree,
  getMutationMeta,
  isPremiumColor,
  MYSTERY_SEEDS,
  PREMIUM_COLORS,
  PREMIUM_VARIANTS,
  rollTreeMutation,
  rollTreeWonders,
  SPECIES_VARIANTS,
  TREE_MUTATIONS,
  TREE_SPECIES,
  TREE_WONDERS,
  variantColors,
  type MutationRarity,
  type TreeMutation,
  type TreeSpecies,
  type TreeVariant,
  type TreeWonderKind,
} from "../focus/garden-pcg";

/** What the garden needs to grow a tree. */
export type TreeSeed = { seed: number; species: TreeSpecies; variantIndex?: number };
export type Trait = TreeMutation | TreeWonderKind;
/** A kind of tree: a species in one of its colors, plain or with a rare form or a wonder. */
export type Kind = { species: TreeSpecies; variant: TreeVariant; trait: Trait };
export type Traits = ReturnType<typeof describeTree> & { species: TreeSpecies };
/** `nth` picks the tree on its picture, so that not all of them have the same branches. */
export type AlbumItem = { id: string; name: LangText; rarity?: MutationRarity; kind: Kind; nth: number; has: (tree: Traits) => boolean };

const isForm = (trait: Trait): trait is Exclude<TreeMutation, "none"> => TREE_MUTATIONS.some(({ id }) => id === trait);
export const traitMeta = (trait: Trait) => trait === "none" ? null
  : getMutationMeta(trait as TreeMutation) ?? { ...TREE_WONDERS.find(({ id }) => id === trait)!, rarity: "Rare" as const };

/** What a tree of that color can have. A Mystery Seed never grows a plain or a Rare form. */
export const traitsFor = (variant: TreeVariant): Trait[] => [
  ...variant === "mystery" ? [] : ["none" as const],
  ...TREE_MUTATIONS.filter(({ rarity }) => variant !== "mystery" || rarity !== "Rare").map(({ id }) => id),
  ...TREE_WONDERS.map(({ id }) => id),
];

function fits(seed: number, { variant, trait }: Kind) {
  const form = rollTreeMutation(seed);
  if (isForm(trait)) return form === trait;
  const wonders = rollTreeWonders(seed, form);
  // A wonder stands alone on a plain tree, so nothing else draws the eye.
  return variant === "mystery" ? wonders.includes(trait as TreeWonderKind)
    : form === "none" && (trait === "none" ? wonders.length === 0 : wonders.length === 1 && wonders[0] === trait);
}

/** A tree of this kind. Every seed is a tree of its own, and each `nth` gives the next one. */
export function treeOf(kind: Kind, nth = 0): TreeSeed {
  const first = kind.variant === "mystery" ? MYSTERY_SEEDS : 1;
  let found = first;
  for (let seed = first, left = nth; seed < first + 0x10000; seed++) {
    if (!fits(seed, kind)) continue;
    found = seed;
    if (left-- === 0) break;
  }
  return { seed: found, species: kind.species, variantIndex: kind.variant === "mystery" ? undefined : kind.variant };
}

/** Which species shows a form or a wonder best, and in which color. */
const MODELS: Record<Exclude<Trait, "none">, readonly [TreeSpecies, number]> = {
  twin_trunks: ["oak", 3], windswept: ["blossom", 0], twisted_spiral: ["willow", 3],
  lantern_canopy: ["oak", 0], heart_arch: ["blossom", 1], ancient_banyan: ["willow", 0],
  bird_nest: ["fruit", 1], fairy_house: ["oak", 2], fairy_lanterns: ["willow", 0],
  glow_mushrooms: ["pine", 1], wind_chime: ["blossom", 4], owl_hollow: ["oak", 1],
};
/** The form in which the album shows the tree of a Mystery Seed. */
const MYSTERY_FORMS: Record<TreeSpecies, TreeMutation> = {
  oak: "lantern_canopy", blossom: "heart_arch", fruit: "heart_arch", willow: "ancient_banyan", pine: "twisted_spiral",
};
const traitItem = (trait: Exclude<Trait, "none">, has: AlbumItem["has"]): AlbumItem => {
  const [species, variant] = MODELS[trait], { label, rarity } = traitMeta(trait)!;
  return { id: trait, name: label, rarity, kind: { species, variant, trait }, nth: 0, has };
};

/** Every color of a species: the ones that anybody grows, the ones of Premium and the one of a Mystery Seed. */
export const colorsOf = (species: TreeSpecies): TreeVariant[] => [...SPECIES_VARIANTS[species].keys(), ...[...PREMIUM_VARIANTS[species].keys()].map((n) => PREMIUM_COLORS + n), "mystery"];
/** What Free never grows: rare forms, wonders, and the colors of Premium and of a Mystery Seed. */
export const needsPremium = ({ variant, trait }: Pick<Kind, "variant" | "trait">) => trait !== "none" || variant === "mystery" || isPremiumColor(variant);

/** Every kind of tree that can grow. */
export const ALBUM: readonly { id: TreeSpecies | "forms" | "wonders"; items: AlbumItem[] }[] = [
  ...TREE_SPECIES.map(({ id: species }) => ({
    id: species,
    items: colorsOf(species).map((variant, nth): AlbumItem => ({
      id: `${species}-${variant}`, name: variantColors(species, variant).name, nth: variant === "mystery" ? 0 : nth,
      kind: { species, variant, trait: variant === "mystery" ? MYSTERY_FORMS[species] : "none" }, has: (tree) => tree.species === species && tree.variant === variant,
    })),
  })),
  { id: "forms", items: TREE_MUTATIONS.map(({ id }) => traitItem(id, ({ mutation }) => mutation === id)) },
  { id: "wonders", items: TREE_WONDERS.map(({ id }) => traitItem(id, ({ wonders }) => wonders.includes(id))) },
];
export const ALBUM_SIZE = ALBUM.reduce((sum, { items }) => sum + items.length, 0);

/** Whether a tree is of this kind. A plain kind takes every tree of its color. */
export const isKind = ({ species, variant, trait }: Kind) => (tree: Traits) =>
  tree.species === species && tree.variant === variant && (trait === "none" || tree.mutation === trait || tree.wonders.includes(trait as TreeWonderKind));

/** How many of the trees are of each kind in the album, by its ID. */
export const countKinds = (trees: readonly Traits[]) =>
  new Map(ALBUM.flatMap(({ items }) => items.map(({ id, has }) => [id, trees.filter(has).length] as const)));

const SAMPLE = 10_000;
let tally: Map<Trait, number> | undefined;
/** About one seed in how many has this form or wonder. */
export function oneIn(trait: Exclude<Trait, "none">) {
  if (!tally) {
    tally = new Map();
    for (let seed = 1; seed <= SAMPLE; seed++) {
      const form = rollTreeMutation(seed);
      for (const found of [form, ...rollTreeWonders(seed, form)]) tally.set(found, (tally.get(found) ?? 0) + 1);
    }
  }
  return Math.round(SAMPLE / (tally.get(trait) ?? 1));
}

export type GrownTree = MatureTreeRecord & Traits & { index: number };
export const describeForest = (forest: readonly MatureTreeRecord[]): GrownTree[] =>
  forest.map((tree, index) => ({ ...tree, ...describeTree(tree), index }));

export const ORDERS = ["new", "old", "rare"] as const;
export type Order = (typeof ORDERS)[number];
export type Filter = TreeSpecies | "all" | "rare";
const rank = ({ rare }: Traits) => rare ? ["Rare", "Epic", "Mythic"].indexOf(rare.rarity) : -1;

export function arrange(trees: readonly GrownTree[], filter: Filter, order: Order) {
  const shown = trees.filter((tree) => filter === "all" || (filter === "rare" ? tree.rare !== null : tree.species === filter));
  // The forest is a list from old to new.
  return order === "old" ? shown : shown.sort((a, b) => (order === "rare" ? rank(b) - rank(a) : 0) || b.index - a.index);
}
