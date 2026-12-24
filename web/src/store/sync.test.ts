import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState, newProfile, settle, type EngineState } from "../core-engine";
import { applyIntent, toAction, type Intent } from "../core-engine/intents";
import { resolveChoice, signIn, signOut } from "./account";
import { db, useStore } from "./store";
import { pauseSync, startSyncWorker, sync, syncLabel, useSync } from "./syncWorker";

const at = "2026-01-02T10:00:00.000Z";
const email = "player@example.com", password = "a long password";

/** Stands in for the Go API: same routes, reply shapes and once-only claims. The Go tests check the real one. */
function fakeServer() {
  type Account = { id: string; password: string; state: EngineState; revision: number; done: Set<string> };
  const accounts = new Map<string, Account>();
  let cookie: Account | undefined;
  const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  const view = ({ state, revision, id }: Account) => ({ profile: { ...state.profile, maintenanceDay: state.maintenanceDay, id, revision }, days: Object.fromEntries(state.days) });
  function apply(account: Account, intent: Intent) {
    const { clientEventId } = intent;
    if (account.done.has(clientEventId)) return { clientEventId, status: "confirmed" };
    const action = toAction(intent, settle(account.state, intent.occurredAt));
    const claim = intent.kind === "quest_complete" ? intent.questId : undefined;
    const reason = typeof action === "string" ? action : claim && account.done.has(claim) ? "already_claimed" : undefined;
    if (reason) return { clientEventId, status: "rejected", reason };
    account.state = applyIntent(account.state, intent);
    account.revision++;
    account.done.add(clientEventId);
    if (claim) account.done.add(claim);
    return { clientEventId, status: "confirmed" };
  }
  const server = {
    accounts, calls: [] as string[], batches: [] as number[],
    /** Set to answer the next requests in another way. */
    fail: undefined as ((path: string) => Response | undefined | Promise<Response | undefined>) | undefined,
    keepsCookie: true,
    expire: () => { cookie = undefined; },
    async fetch(url: string, init?: RequestInit) {
      const path = url.replace("/api/v1/", "");
      server.calls.push(path);
      const failure = await server.fail?.(path);
      if (failure) return failure;
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
      if (path === "auth/logout") { cookie = undefined; return reply(204); }
      if (path.startsWith("auth/")) {
        let account = accounts.get(body.email);
        if (path === "auth/register") {
          if (account) return reply(409);
          account = { id: `user-${accounts.size + 1}`, password: body.password, state: initialState(newProfile(at)), revision: 0, done: new Set() };
          accounts.set(body.email, account);
        }
        if (account?.password !== body.password) return reply(401);
        if (server.keepsCookie) cookie = account;
        return reply(200, { id: account!.id });
      }
      if (!cookie) return reply(401);
      if (path === "state") return reply(200, view(cookie));
      const account = cookie;
      server.batches.push(body.length);
      const results = body.map((intent: Intent) => apply(account, intent));
      const { profile, days } = view(account);
      const touched = new Set(body.flatMap((intent: Intent) => [-1, 0, 1].map((shift) =>
        new Date(Date.parse(intent.occurredAt) + shift * 86_400_000).toISOString().slice(0, 10))));
      return reply(200, { results, profile, days: Object.fromEntries(Object.entries(days).filter(([day]) => touched.has(day))) });
    },
  };
  return server;
}
let server: ReturnType<typeof fakeServer>;

/** Empties this device. The server and its accounts stay, so what follows is a second device. */
async function newDevice(withCharacter = true) {
  await Promise.all(db.tables.map((table) => table.clear()));
  useSync.setState({ link: null, busy: false, problem: null });
  await useStore.getState().load(newProfile(at));
  if (withCharacter) await useStore.getState().setEngine(initialState(newProfile(at)));
}
const focus = (statKey: "INT" | "PROF" = "INT", occurredAt = at): Intent =>
  ({ clientEventId: crypto.randomUUID(), occurredAt, kind: "focus_complete", statKey, durationMinutes: 25 });
const quest = (): Intent =>
  ({ clientEventId: crypto.randomUUID(), occurredAt: at, kind: "quest_complete", questId: "2026-01-02:STR:str-start:0", proofType: "timer_output" });
const act = (intent: Intent) => useStore.getState().dispatch(intent);
const idle = () => vi.waitFor(() => { if (useSync.getState().busy) throw new Error("still syncing"); });
const register = async (address = email) => { expect(await signIn("register", address, password)).toEqual({}); await idle(); };
const login = async (address = email) => { const result = await signIn("login", address, password); await idle(); return result; };
const stats = (state = useStore.getState().engine!) => {
  const { INT, PROF, STR } = state.profile.stats;
  return [INT.value, PROF.value, STR.xp];
};
const onServer = (address = email) => stats(server.accounts.get(address)!.state);
const waiting = () => db.syncOutbox.count();

beforeEach(async () => {
  server = fakeServer();
  vi.stubGlobal("fetch", server.fetch);
  await newDevice();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("sends nothing without an account", async () => {
  await act(focus());
  await sync(true);
  expect(server.calls).toEqual([]);
  expect(syncLabel(useSync.getState(), 1, "en")).toBe("Local ready");
});

it("moves the character of a device into a new account without asking", async () => {
  await act(focus());
  await act(quest());
  await register("  Player@Example.com ");
  expect(server.accounts.has("  Player@Example.com ")).toBe(true); // The server trims it itself.
  expect(useSync.getState().link).toMatchObject({ account: { id: "user-1", email }, signedIn: true, rejected: [] });
  expect(onServer("  Player@Example.com ")).toEqual([1.1, 1, 90]);
  expect(stats()).toEqual([1.1, 1, 90]);
  expect(await waiting()).toBe(0);
  expect(syncLabel(useSync.getState(), 0, "en")).toBe("Sync on");
});

it("brings the character to an empty device, and onboarding is skipped", async () => {
  await act(focus());
  await register();
  await newDevice(false);
  expect(useStore.getState().fresh).toBe(true);
  expect(await login()).toEqual({});
  expect(stats()).toEqual([1.1, 1, 0]);
  expect(useStore.getState().fresh).toBe(false);
  await useStore.getState().load(newProfile(at));
  expect(stats()).toEqual([1.1, 1, 0]);
});

it("keeps onboarding open when a new account meets an empty device", async () => {
  await newDevice(false);
  await register();
  expect(useStore.getState().fresh).toBe(true);
  await useStore.getState().setEngine(initialState(newProfile(at)));
  await act(focus());
  await sync();
  expect(onServer()).toEqual([1.1, 1, 0]);
});

it("adds up what two devices did and reports the quest both of them finished", async () => {
  await act(quest());
  await register();
  await newDevice(false);
  await login();
  await act(focus());
  await act(quest()); // The other device already finished this one today.
  expect(stats()).toEqual([1.1, 1, 180 - 100]);
  await sync();
  expect(stats()).toEqual([1.1, 1, 90]);
  expect(onServer()).toEqual([1.1, 1, 90]);
  expect(await waiting()).toBe(0);
  expect((await db.sync.get("main"))!.rejected).toMatchObject([{ intent: { kind: "quest_complete" }, reason: "already_claimed" }]);
  expect(syncLabel(useSync.getState(), 0, "en")).toBe("Sync on \u00b7 1 not accepted");
});

it("reports a Rest Day the server had no room for, but not one it already has", async () => {
  await register();
  const event = () => ({ clientEventId: crypto.randomUUID(), occurredAt: at });
  const rest = (day: string): Intent => ({ clientEventId: crypto.randomUUID(), occurredAt: `${day}T10:00:00.000Z`, kind: "rest_day_activate", day });
  const elsewhere = (...intents: Intent[]) => { // What another device did in the meantime.
    const account = server.accounts.get(email)!;
    account.state = intents.reduce(applyIntent, account.state);
  };
  elsewhere(rest("2026-01-01"), rest("2026-01-02"), { ...event(), kind: "tempo_change", tempoMode: "sprint" });
  await act(rest("2026-01-02"));
  await act({ ...event(), kind: "tempo_change", tempoMode: "sprint" });
  await act({ ...event(), kind: "focus_abandon" });
  await sync();
  expect(await waiting()).toBe(0);
  expect(useSync.getState().link!.rejected).toEqual([]);

  elsewhere(rest("2026-01-10"), rest("2026-01-11")); // The week has only two.
  const late = rest("2026-01-12");
  await act(late);
  expect(useStore.getState().engine!.days.get("2026-01-12")?.rest).toBe(true);
  await sync();
  expect(useSync.getState().link!.rejected).toEqual([{ intent: late, reason: "no_effect" }]);
  expect(useStore.getState().engine!.days.get("2026-01-12")?.rest).toBeFalsy();
});

it("keeps actions while the server is away and sends them in batches later", async () => {
  await register();
  server.fail = () => { throw new TypeError("offline"); };
  for (let n = 0; n < 70; n++) await act(focus(n % 2 ? "PROF" : "INT"));
  const before = stats();
  await sync();
  expect(useSync.getState()).toMatchObject({ problem: "offline", busy: false });
  expect(syncLabel(useSync.getState(), 70, "en")).toBe("Offline \u00b7 70 waiting");
  expect(syncLabel(useSync.getState(), 70, "vi")).toBe("Mất kết nối \u00b7 70 mục đang chờ");
  expect(stats()).toEqual(before);
  server.fail = undefined;
  await sync();
  expect(server.batches).toEqual([64, 6]);
  expect(useSync.getState().problem).toBe(null);
  expect(await waiting()).toBe(0);
  expect(stats()).toEqual(before);
  expect(onServer()).toEqual(before);
});

it.each([
  ["a login page of a public network", () => new Response("<html>", { status: 200 }), "offline"],
  ["an answer of another shape", () => Response.json({ profile: { stats: {} }, days: {} }), "offline"],
  ["an answer that skips an action", () => Response.json({ results: [], profile: { ...newProfile(at), revision: 1 }, days: {} }), "offline"],
  ["too many requests", () => new Response("", { status: 429 }), "offline"],
  ["a request it cannot read", () => new Response("", { status: 400 }), "refused"],
] as const)("loses nothing when the server sends %s", async (_, answer, problem) => {
  await register();
  await act(focus());
  server.fail = answer;
  await sync(true);
  await sync();
  expect(useSync.getState()).toMatchObject({ problem, link: { signedIn: true, rejected: [] } });
  expect(stats()).toEqual([1.1, 1, 0]);
  expect(await waiting()).toBe(1);
});

it("asks to sign in again when the session ended, then sends what waited", async () => {
  await register();
  server.expire();
  await act(focus());
  await sync();
  expect(useSync.getState()).toMatchObject({ problem: null, link: { signedIn: false } });
  expect(syncLabel(useSync.getState(), 1, "en")).toBe("Signed out \u00b7 1 waiting");
  expect(await login()).toEqual({});
  expect(onServer()).toEqual([1.1, 1, 0]);
});

/** Holds every request back until the returned function is called. */
function holdRequests() {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  server.fail = async () => { await gate; return undefined; };
  return release;
}

it("does not lose an action done while a request is on its way", async () => {
  await register();
  await act(focus());
  const release = holdRequests();
  const running = sync();
  await act(focus("PROF"));
  release();
  await running;
  expect(stats()).toEqual([1.1, 1.1, 0]);
  expect(onServer()).toEqual([1.1, 1.1, 0]);
  expect(await waiting()).toBe(0);
});

it("fetches again when that was asked for during a running sync", async () => {
  await register();
  await act(focus());
  server.calls.length = 0;
  const release = holdRequests();
  const running = sync();
  void sync(true);
  release();
  await running;
  expect(server.calls).toEqual(["actions", "state"]);
});

it("keeps the daily limits of every day the server knows", async () => {
  const day = (n: number) => `2026-01-0${n}T10:00:00.000Z`;
  await act(focus("INT", day(3)));
  await register();
  await act(focus("INT", day(4)));
  await sync();
  const { engine } = useStore.getState();
  expect([...engine!.days].map(([key, { credited }]) => [key, credited])).toEqual([["2026-01-03", 100], ["2026-01-04", 100]]);
});

it("brings tempo, items, Rest Days and the last closed day to another device", async () => {
  const start = { ...newProfile("2027-01-01T10:00:00.000Z"), level: 3, peakLevel: 3 };
  for (const stat of Object.values(start.stats)) Object.assign(stat, { value: 3.4, rankCeiling: 4 });
  await register();
  const account = server.accounts.get(email)!;
  account.state = { ...initialState(start), maintenanceDay: "2027-01-03" };
  account.revision = 1;
  await sync(true);
  const send = (occurredAt: string, what: object) =>
    act({ clientEventId: crypto.randomUUID(), occurredAt, ...what } as Intent);
  await send("2027-01-08T23:00:00.000Z", { kind: "tempo_change", tempoMode: "sprint" });
  await send("2027-01-08T23:00:00.000Z", { kind: "rest_day_activate", day: "2027-01-09" });
  await send("2027-01-20T10:00:00.000Z", { kind: "focus_complete", statKey: "INT", durationMinutes: 25 });
  await sync();
  const mine = useStore.getState().saved!;
  expect(mine).toMatchObject({ maintenanceDay: "2027-01-18", profile: { tempoMode: "sprint" } });
  expect(mine.days.get("2027-01-09")).toMatchObject({ rest: true });
  expect(mine.profile.stats.STR.value).toBeLessThan(3);
  await newDevice(false);
  await login();
  const other = useStore.getState().saved!;
  expect([other.profile, other.maintenanceDay, other.days]).toEqual([mine.profile, mine.maintenanceDay, mine.days]);
});

async function twoSides() {
  await act(focus("PROF"));
  await register();
  await newDevice();
  await act(focus("INT"));
  const { choice } = await signIn("login", email, password);
  expect(choice).toMatchObject({ account: { id: "user-1" }, waiting: 1, server: { revision: 1 } });
  expect(choice!.owner).toBeUndefined();
  expect([choice!.local, choice!.server.base, choice!.merged].map(stats)).toEqual([[1.1, 1, 0], [1, 1.1, 0], [1.1, 1.1, 0]]);
  expect(useSync.getState().link).toBe(null);
  return choice!;
}

it("lets the player combine two characters", async () => {
  expect(await resolveChoice(await twoSides(), "merge")).toEqual({});
  await idle();
  expect(stats()).toEqual([1.1, 1.1, 0]);
  expect(onServer()).toEqual([1.1, 1.1, 0]);
});

it("lets the player take the account's character, and the dropped actions never reach it", async () => {
  expect(await resolveChoice(await twoSides(), "replace")).toEqual({});
  await idle();
  await useStore.getState().load(newProfile(at));
  await sync(true);
  expect(stats()).toEqual([1, 1.1, 0]);
  expect(onServer()).toEqual([1, 1.1, 0]);
  expect(await waiting()).toBe(0);
});

it("never sends dropped actions, even when saving the account's character fails", async () => {
  const choice = await twoSides();
  vi.spyOn(db.snapshot, "put").mockRejectedValueOnce(new Error("disk full"));
  server.fail = (path) => path === "state" ? new Response("", { status: 503 }) : undefined;
  expect(await resolveChoice(choice, "replace")).toEqual({});
  await idle();
  server.fail = undefined;
  await useStore.getState().load(newProfile(at));
  await sync(true);
  expect(onServer()).toEqual([1, 1.1, 0]);
  expect(stats()).toEqual([1, 1.1, 0]);
});

it("changes nothing when the player cancels, and ends the session", async () => {
  await resolveChoice(await twoSides(), "cancel");
  expect(server.calls.at(-1)).toBe("auth/logout");
  expect(useSync.getState().link).toBe(null);
  expect(stats()).toEqual([1.1, 1, 0]);
  expect(await waiting()).toBe(1);
});

it("asks before a device changes hands and never gives one account's actions to another", async () => {
  await act(focus("INT"));
  await register();
  await signOut();
  await act(focus("INT"));
  const { choice } = await signIn("register", "other@example.com", password);
  expect(choice).toMatchObject({ owner: email, account: { email: "other@example.com" }, waiting: 1 });
  await resolveChoice(choice!, "replace");
  await idle();
  expect(useSync.getState().link).toMatchObject({ account: { id: "user-2", email: "other@example.com" }, signedIn: true });
  expect(stats()).toEqual([1, 1, 0]);
  expect(onServer("other@example.com")).toEqual([1, 1, 0]);
  expect(onServer()).toEqual([1.1, 1, 0]);
});

it("asks before a device changes hands even when the other account is ahead", async () => {
  await register("other@example.com");
  await act(focus("INT"));
  await sync();
  await newDevice();
  await register();
  await signOut();
  expect((await signIn("login", "other@example.com", password)).choice).toMatchObject({ owner: email, waiting: 0 });
});

it("asks when a new account could not hold everything this device shows", async () => {
  const engine = initialState(newProfile(at));
  engine.profile.stats.STR.xp = 40; // For example from a backup made after everything was sent to another account.
  await useStore.getState().setEngine(engine);
  expect((await signIn("register", email, password)).choice).toMatchObject({ waiting: 0, server: { revision: 0 } });
});

it("ignores a late answer after a backup was restored", async () => {
  await register();
  await act(focus());
  const release = holdRequests();
  const running = sync(true);
  const resume = pauseSync();
  await useStore.getState().setEngine(initialState(newProfile(at)));
  release();
  await running;
  expect(stats()).toEqual([1, 1, 0]);
  resume(); // As when the restore failed: what waited is still sent.
  expect(useSync.getState().link?.signedIn).toBe(true);
  await vi.waitFor(async () => { expect(await waiting()).toBe(0); });
  await idle();
  expect(useSync.getState().problem).toBe(null);
});

it.each([
  ["login", 401, "credentials"], ["register", 409, "taken"], ["register", 400, "invalid"], ["login", 429, "limited"],
  ["login", 403, "insecure"], ["login", 404, "unavailable"], ["login", 502, "unavailable"],
] as const)("explains a failed %s with status %i", async (mode, status, error) => {
  server.fail = () => new Response("", { status });
  expect(await signIn(mode, email, password)).toEqual({ error });
  expect(useSync.getState().link).toBe(null);
});

it("notices a browser that drops the session cookie", async () => {
  server.keepsCookie = false;
  expect(await signIn("register", email, password)).toEqual({ error: "insecure" });
});

it("does not connect when this device cannot save it", async () => {
  vi.spyOn(db.sync, "put").mockRejectedValueOnce(new Error("disk full"));
  await act(focus());
  expect(await signIn("register", email, password)).toEqual({ error: "storage" });
  expect(useSync.getState().link).toBe(null);
  expect(await waiting()).toBe(1);
});

it("reads an error to its end, so the connection is free for the next request", async () => {
  const answer = new Response("rate limited", { status: 429 });
  server.fail = () => answer;
  await signIn("login", email, password);
  expect(answer.bodyUsed).toBe(true);
});

it("signs out only when the server agrees, and keeps the character here", async () => {
  await register();
  await act(focus());
  await sync();
  server.fail = () => new Response("", { status: 503 });
  expect(await signOut()).toBe(false);
  expect(useSync.getState().link?.signedIn).toBe(true);
  server.fail = undefined;
  expect(await signOut()).toBe(true);
  expect((await db.sync.get("main"))!.signedIn).toBe(false);
  const { length } = server.calls;
  await act(focus());
  await sync(true);
  expect(server.calls.length).toBe(length);
  expect(stats()).toEqual([1.2, 1, 0]);
});

function openPage() {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", page);
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
  return page;
}

it("tries again soon after a failure, then ever later, and soon again when the connection returns", async () => {
  await register();
  const page = openPage();
  server.calls.length = 0;
  const stop = startSyncWorker();
  await vi.waitFor(() => { expect(server.calls).toEqual(["state"]); });
  await idle();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  server.fail = () => { throw new TypeError("offline"); };
  await act(focus());
  const nextTry = async (seconds: number) => {
    const { length } = server.calls;
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
    expect(server.calls.length).toBe(length);
    await vi.advanceTimersByTimeAsync(1);
    expect(server.calls.length).toBe(length + 1);
  };
  for (const seconds of [2, 4, 8, 16, 32, 60, 60]) await nextTry(seconds);
  page.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(0);
  await nextTry(2);
  await nextTry(4);
  stop();
  const { length } = server.calls;
  await vi.advanceTimersByTimeAsync(120_000);
  expect(server.calls.length).toBe(length);
});

it("runs by itself: at the start, after an action, when the page is shown again and while something waits", async () => {
  await register();
  const page = openPage();
  useSync.setState({ link: null }); // As after a page load: the link is read from disk.
  server.calls.length = 0;
  const stop = startSyncWorker(20);
  const called = (...paths: string[]) => vi.waitFor(() => { expect(server.calls).toEqual(paths); });
  await called("state");
  await idle();
  await act(focus());
  await called("state", "actions");
  await idle();
  page.dispatchEvent(new Event("visibilitychange"));
  await called("state", "actions", "state");
  await idle();
  server.fail = () => new Response("", { status: 503 });
  await act(focus());
  await vi.waitFor(() => { expect(server.calls.length).toBeGreaterThan(5); });
  server.fail = undefined;
  await vi.waitFor(async () => { expect(await waiting()).toBe(0); });
  expect(onServer()).toEqual([1.2, 1, 0]);
  await idle();
  stop();
  const { length } = server.calls;
  page.dispatchEvent(new Event("visibilitychange"));
  await act(focus());
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(server.calls.length).toBe(length);
});
