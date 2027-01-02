import { afterEach, expect, test } from "vitest";
import { GARDEN_BIOMES, generateForestSlots, growsIn, speciesOf, TREE_SPECIES, type GardenBiome } from "../ui/focus/garden-pcg";
import { landShape, OLD, placeName, viewOf, VIEWS, WIDE_LAND } from "../ui/focus/garden-place";
import { treeIn, useFocusStore } from "./focus";
import { useSync } from "./syncWorker";
import { currentPlace, dewOf, findLand, firstPlace, ownedPlaces, placePrice, TREES_TO_OPEN } from "./places";

const trees = (count: number) => Array.from({ length: count }, (_, i) => ({ seed: i + 1, species: "oak" as const, grownMinutes: 390, targetMinutes: 390, completedAt: i }));
const start = useFocusStore.getState();
const asPremium = () => useSync.setState({ link: { id: "main", account: { id: "a", email: "" }, signedIn: true, premium: true, rejected: [] } });
afterEach(() => useSync.setState({ link: null }));
const reset = (grown: number) => useFocusStore.setState({ ...start, home: 77, bought: [], kept: [], spent: 0, place: null, forest: trees(grown), activeTree: { ...start.activeTree, grownMinutes: 10 } });

test("grown trees open the kinds of places one after another", () => {
  reset(0);
  expect(ownedPlaces(useFocusStore.getState(), false)).toEqual([firstPlace(77, "hills")]);
  useFocusStore.setState({ forest: trees(TREES_TO_OPEN.zen) });
  expect(ownedPlaces(useFocusStore.getState(), false).map(({ biome }) => biome)).toEqual(["hills", "lake", "zen"]);
  useFocusStore.setState({ forest: [], kept: ["cliff"] });
  expect(ownedPlaces(useFocusStore.getState(), false).map(({ biome }) => biome)).toEqual(["hills", "cliff"]);
});

test("the places of Premium need it, not trees, and wait when it ends", () => {
  reset(8);
  const free = ownedPlaces(useFocusStore.getState(), false), store = useFocusStore.getState(), terraces = firstPlace(77, "terraces"), more = { biome: "bay", land: 5 } as const;
  expect(free.map(({ biome }) => biome)).toEqual(["hills", "lake", "zen", "beach", "cliff"]);
  expect(ownedPlaces(useFocusStore.getState(), true).map(({ biome }) => biome)).toEqual([...free.map(({ biome }) => biome), "terraces", "bay", "savanna", "canyon"]);
  store.visit(terraces);
  store.buyPlace(more);
  expect(useFocusStore.getState()).toMatchObject({ place: null, spent: 0, bought: [] });
  asPremium();
  store.visit(terraces);
  expect(currentPlace(useFocusStore.getState(), true)).toEqual(terraces);
  store.buyPlace(more);
  expect(currentPlace(useFocusStore.getState(), true)).toEqual(more);
  expect(currentPlace(useFocusStore.getState(), false)).toEqual(firstPlace(77, "hills"));
});

test("a place is paid once with dew, and only when its kind is open", () => {
  reset(1);
  const store = useFocusStore.getState(), lake = { biome: "lake", land: 5 } as const;
  expect(dewOf(store)).toBe(400);
  store.buyPlace({ biome: "beach", land: 5 });
  expect(useFocusStore.getState().spent).toBe(0);
  store.buyPlace(lake);
  store.buyPlace(lake);
  expect(useFocusStore.getState()).toMatchObject({ bought: [lake], spent: 200, place: lake });
  expect(placePrice(useFocusStore.getState())).toBe(300);
  store.buyPlace({ biome: "lake", land: 6 }); // 200 drops are left and 300 are needed.
  expect(useFocusStore.getState().bought).toHaveLength(1);
  store.visit({ biome: "lake", land: 999 });
  expect(currentPlace(useFocusStore.getState(), false)).toEqual(lake);
  store.visit(firstPlace(77, "hills"));
  expect(currentPlace(useFocusStore.getState(), false)).toEqual(firstPlace(77, "hills"));
});

test("two players have different lands, and one land never changes", () => {
  for (const { id } of GARDEN_BIOMES) {
    const mine = firstPlace(77, id), yours = firstPlace(78, id);
    expect(mine.land).not.toBe(yours.land);
    expect(placeName(mine)).toEqual(placeName(firstPlace(77, id)));
    const line = (land: number) => [0, 90, 180, 270].map((x) => [landShape(land).ranges[0](x), landShape(land).bank(x), landShape(land).tide(x)]);
    expect(line(mine.land)).toEqual(line(mine.land));
    expect(line(mine.land)).not.toEqual(line(yours.land));
  }
  const owned = Array.from({ length: 8 }, (_, i) => ({ biome: "lake" as const, land: (i + 1) * 7919 }));
  expect(owned.map(({ land }) => land)).not.toContain(findLand("lake", owned).land);
});

test("every region is seen from four sides, and the lands that players already have keep the first one", () => {
  for (const { id: biome } of GARDEN_BIOMES) {
    expect(new Set(VIEWS[biome].map(({ id }) => id)).size).toBe(4);
    const seen = (from: number) => Array.from({ length: 400 }, (_, i) => VIEWS[biome].indexOf(viewOf({ biome, land: from + i * 104_729 })));
    const counts = [0, 1, 2, 3].map((view) => seen(WIDE_LAND + 1).filter((other) => other === view).length);
    expect(Math.min(...counts), biome).toBeGreaterThan(60);
    if (OLD.includes(biome)) expect(new Set(seen(1)), biome).toEqual(new Set([0]));
    // Who buys more land sees the other sides first.
    const owned = [firstPlace(WIDE_LAND + 77, biome)];
    for (let i = 0; i < 3; i++) owned.push(findLand(biome, owned));
    expect(new Set(owned.map(viewOf)).size, biome).toBe(4);
  }
  expect(firstPlace(77, "zen").land).toBeLessThan(WIDE_LAND);
  expect(firstPlace(WIDE_LAND + 77, "zen").land).toBeGreaterThanOrEqual(WIDE_LAND);
});

test("each species grows somewhere, and a tree of a far place only at home", () => {
  for (const { id } of TREE_SPECIES) expect(GARDEN_BIOMES.some(({ id: biome }) => growsIn(id, biome)), id).toBe(true);
  expect(["desert", "beach", "bay", "savanna", "island", "maples", "canyon"].map((biome) => speciesOf(biome as GardenBiome))).toEqual([["palm"], ["coconut"], ["banyan"], ["acacia"], ["olive"], ["maple"], ["juniper"]]);
  expect(speciesOf("zen")).toEqual(["oak", "blossom", "fruit", "willow", "pine"]);
});

test("the grown trees stand on every land", () => {
  const turned = Array.from({ length: 300 }, (_, i) => landShape(i + 1).side).filter((side) => side < 0).length;
  expect(Math.abs(turned - 150)).toBeLessThan(45);
  for (let land = 1; land < 300; land++) {
    const shape = landShape(land), slots = generateForestSlots(36, [], { farY: 134, midY: 154, biome: "lake" });
    for (const { x, y, tier } of slots) {
      expect(y - (tier === "near" ? shape.midHill(x, 154) : shape.farHill(x, 134))).toBeGreaterThan(-0.5);
      if (tier === "near") expect(shape.bank(x) - y).toBeLessThan(12);
    }
    for (const { xMin, xMax } of shape.islets) expect(xMax - xMin).toBeGreaterThan(40);
  }
});

test("the desert has a tree of its own, and the one of home waits for its player", () => {
  reset(TREES_TO_OPEN.desert);
  const store = useFocusStore.getState(), oak = store.activeTree, desert = firstPlace(77, "desert"), hills = firstPlace(77, "hills");
  store.visit(firstPlace(77, "lake"));
  expect(useFocusStore.getState()).toMatchObject({ activeTree: oak, waiting: [] });
  store.visit(desert);
  const palm = useFocusStore.getState().activeTree;
  expect(palm).toMatchObject({ species: "palm", grownMinutes: 0 });
  expect(useFocusStore.getState().waiting).toEqual([oak]);
  expect(treeIn(useFocusStore.getState(), "lake")).toEqual(oak);
  // What both have grown is worth dew.
  useFocusStore.setState({ activeTree: { ...palm, grownMinutes: 45 } });
  expect(dewOf(useFocusStore.getState())).toBe(390 * TREES_TO_OPEN.desert + 10 + 45);
  // During a session the tree cannot leave.
  store.toggle(1000);
  store.visit(hills);
  expect(useFocusStore.getState()).toMatchObject({ place: desert, activeTree: { seed: palm.seed } });
  useFocusStore.setState({ session: null });
  store.visit(hills);
  expect(useFocusStore.getState()).toMatchObject({ activeTree: oak, waiting: [{ seed: palm.seed, grownMinutes: 45 }] });
  store.visit(desert);
  expect(useFocusStore.getState()).toMatchObject({ activeTree: { seed: palm.seed, grownMinutes: 45 }, waiting: [oak] });
});

test("the choice of Premium counts only where the tree grows", () => {
  reset(TREES_TO_OPEN.desert);
  asPremium();
  useFocusStore.setState({ preferredSpecies: "blossom" });
  const store = useFocusStore.getState();
  store.visit(firstPlace(77, "desert"));
  expect(useFocusStore.getState().activeTree.species).toBe("palm");
  store.selectSpecies("palm");
  store.visit(firstPlace(77, "hills"));
  useFocusStore.setState({ waiting: [], activeTree: { ...start.activeTree, species: "palm" }, place: firstPlace(77, "desert") });
  store.visit(firstPlace(77, "zen"));
  expect(useFocusStore.getState().activeTree.species).not.toBe("palm");
});
