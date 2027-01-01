import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cardLink, cardOf } from "../ui/trees/cards";
import { describeForest } from "../ui/trees/kinds";
import { fetchCards, giveCard } from "./cards";
import { useFocusStore, type MatureTreeRecord } from "./focus";

const tree = (id: string, owner = "An"): MatureTreeRecord => ({
  id, owner, seed: 4, species: "pine", grownMinutes: 180, targetMinutes: 180, completedAt: 1_798_000_000_000,
  sessions: [{ at: 1_798_000_000_000, minutes: 90, note: "secret", sight: { place: { biome: "lake", land: 5 }, weather: "aurora", at: 1_798_000_000_000, wild: true } }],
});
const card = (id: string) => cardOf(describeForest([tree(id)])[0]);
let answer: [number, unknown], sent: unknown[];
beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (_: string, init?: RequestInit) => {
    if (init?.body) sent.push(JSON.parse(init.body as string));
    return new Response(JSON.stringify(answer[1]), { status: answer[0] });
  }));
  useFocusStore.setState({ forest: [tree("a"), tree("b")], received: [] });
});
afterEach(() => vi.unstubAllGlobals());

it("takes a given card out of the collection, and the tree still counts", async () => {
  answer = [200, { mine: [], gone: ["a"] }];
  expect(await giveCard(card("a"), "binh", "An")).toBeUndefined();
  expect(sent).toEqual([{ id: "a", card: cardLink(card("a"), "An"), to: "binh" }]);
  const { forest } = useFocusStore.getState();
  expect(forest.map(({ given }) => given)).toEqual([true, undefined]);
  // A card that comes home is there again, under the name that it has now.
  answer = [200, { mine: [{ id: "a", name: "An mới", card: cardLink(card("a")) }], gone: [] }];
  await fetchCards();
  expect(useFocusStore.getState().forest[0]).toMatchObject({ given: undefined, owner: "An mới" });
  expect(useFocusStore.getState().received).toEqual([]);
});

it("keeps the number of a card from a friend, and signs it with the new name", async () => {
  answer = [200, { mine: [{ id: "c", name: "Bình", card: cardLink(card("c")) }, { id: "d", name: "Bình", card: "card-broken" }], gone: [] }];
  await fetchCards();
  const { received } = useFocusStore.getState();
  expect(received).toHaveLength(1);
  expect(received[0]).toMatchObject({ id: "c", owner: "Bình", sessions: [{ sight: { weather: "aurora" } }] });
  expect(JSON.stringify(received)).not.toContain("secret");
});

it("changes nothing when the server refuses or is away", async () => {
  const before = useFocusStore.getState().forest;
  for (const [status, error] of [[409, "taken"], [404, "gone"], [500, "offline"]] as const) {
    answer = [status, null];
    expect(await giveCard(card("a"), "binh", "An")).toBe(error);
  }
  answer = [200, "captive portal"];
  await fetchCards();
  expect(useFocusStore.getState().forest).toBe(before);
});
