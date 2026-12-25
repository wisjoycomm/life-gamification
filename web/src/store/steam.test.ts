import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLanguage, useLang } from "../config/language";
import { collectSteam, linkSteam, setSteamLimit, steamLimits, useSteamStore, watchSteam } from "./steam";

const reply = (more = {}) => ({
  available: true, account: { name: "Rabscuttle", hidden: false }, now: "2027-02-10T10:00:00Z", ends: "2027-02-15T00:00:00Z", xp: 200,
  since: "2027-02-08T00:01:00Z", looked: "2027-02-10T09:59:00Z", minutes: 75, games: [{ name: "Team Fortress 2", minutes: 75 }], limit: 0, next: 0, last: null, achievements: [], ...more,
});
let answer: (path: string) => [status: number, reply?: unknown];
let calls: [path: string, body?: unknown][], stop: () => void;

beforeEach(() => {
  calls = [];
  answer = () => [200, reply()];
  useLang.setState("en", true);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/", ""), body = init?.body && JSON.parse(init.body as string);
    calls.push(body ? [path, body] : [path]);
    const [status, data] = answer(path);
    return new Response(JSON.stringify(data ?? null), { status });
  });
  stop = watchSteam();
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});
const shown = () => vi.waitFor(() => { const { data } = useSteamStore.getState(); expect(data).toBeDefined(); return data!; });

it("shows the week, and asks again in the language that the player changes to", async () => {
  expect(await shown()).toEqual(reply());
  setLanguage("vi");
  await vi.waitFor(() => expect(calls).toEqual([["steam?lang=en"], ["steam?lang=vi"]]));
});

it("knows a server without Steam from one that does not answer, and from any other page", async () => {
  await shown();
  const show = async (status: number, data?: unknown) => { stop(); answer = () => [status, data]; stop = watchSteam(); return vi.waitFor(() => { const state = useSteamStore.getState(); expect(state.failed || state.data).toBeTruthy(); return state; }); };
  const { now, ends, xp } = reply();
  expect(await show(200, { available: false, account: null, now, ends, xp })).toMatchObject({ failed: false, data: { available: false, account: null, minutes: 0, last: null } });
  expect(await show(503)).toEqual({ busy: false, failed: true, data: undefined });
  expect(await show(200, "<html>Please pay for the Wi-Fi</html>")).toMatchObject({ failed: true, data: undefined });
  expect(await show(200, { available: true })).toMatchObject({ failed: true, data: undefined });
});

it("sets a limit and collects the reward", async () => {
  await shown();
  answer = () => [200, reply({ next: 5 })];
  expect(await setSteamLimit(5)).toBe(true);
  expect(useSteamStore.getState().data?.next).toBe(5);
  answer = (path) => (path.startsWith("steam/") ? [404] : [200, reply({ minutes: 80 })]); // The week has changed since.
  expect(await collectSteam()).toBe(false);
  expect(useSteamStore.getState()).toMatchObject({ failed: false, busy: false, data: { minutes: 80 } });
  expect(calls).toEqual([["steam?lang=en"], ["steam/limit?lang=en", { hours: 5 }], ["steam/collect?lang=en", {}], ["steam?lang=en"]]);
  expect(steamLimits.every((hours, i) => Number.isInteger(hours) && hours <= 40 && (i === 0 || hours > steamLimits[i - 1]))).toBe(true);
});

it("leaves for Steam only with an address of a web page", async () => {
  await shown();
  const assign = vi.fn();
  vi.stubGlobal("location", { assign });
  answer = () => [200, { url: "https://steamcommunity.com/openid/login?openid.ns=x" }];
  await linkSteam();
  expect(assign.mock.calls).toEqual([["https://steamcommunity.com/openid/login?openid.ns=x"]]);
  for (const bad of [[200, { url: "javascript:alert(1)" }], [200, null], [503]] as [number, unknown?][]) {
    answer = () => bad;
    await expect(linkSteam()).rejects.toThrow();
  }
  expect(assign).toHaveBeenCalledOnce();
});
