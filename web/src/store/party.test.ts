import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useFocusStore } from "./focus";
import { cheer, enterParty, focusingFriends, friendsOnline, inviteLink, leaveParty, startParty, takeInvite, usePartyStore } from "./party";
import { useSync } from "./syncWorker";

const minute = 60_000, start = Date.parse("2027-02-10T10:00:00Z");
/** The server's clock is an hour behind this device. */
const serverTime = (ago = 0) => new Date(Date.now() - 60 * minute - ago).toISOString();
const member = (id: string, more = {}) => ({ id, name: `name of ${id}`, online: true, today: false, damage: 0, ...more });
const state = (...members: object[]) => ({ type: "party", code: "ABC", me: "me", now: serverTime(), streak: 2, members: [member("me"), ...members] });

class Socket {
  static OPEN = 1;
  static all: Socket[] = [];
  static get last() { return Socket.all.at(-1)!; }
  readyState = 0;
  sent: object[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) { Socket.all.push(this); }
  open() { this.readyState = 1; this.onopen?.(); }
  send(text: string) { this.sent.push(JSON.parse(text) as object); }
  receive(message: object) { this.onmessage?.({ data: JSON.stringify(message) }); }
  close() { this.readyState = 3; this.onclose?.(); }
}

let answer: (path: string, body?: unknown) => [status: number, reply?: unknown];
let calls: string[], page: EventTarget & { hidden: boolean }, win: EventTarget, stop: () => void;
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const party = () => usePartyStore.getState().party;

beforeEach(() => {
  vi.useFakeTimers({ now: start });
  vi.spyOn(Math, "random").mockReturnValue(1);
  Socket.all = [];
  calls = [];
  answer = () => [200, state(member("lan"))];
  page = Object.assign(new EventTarget(), { hidden: false });
  win = new EventTarget();
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("document", page);
  vi.stubGlobal("location", { origin: "https://life.example", hash: "" });
  vi.stubGlobal("history", { replaceState: vi.fn() });
  vi.stubGlobal("addEventListener", win.addEventListener.bind(win));
  vi.stubGlobal("removeEventListener", win.removeEventListener.bind(win));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/", "");
    calls.push(path);
    const [status, reply] = answer(path, init?.body && JSON.parse(init.body as string));
    if (status === 0) throw new TypeError("network");
    return new Response(status === 204 ? null : JSON.stringify(reply ?? null), { status });
  });
  usePartyStore.setState({ party: undefined, cheer: null, invite: null });
  useFocusStore.setState({ session: null, awaySince: null, duration: 50, target: "INT" });
  stop = () => {};
});
afterEach(() => { stop(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("opens no connection without a party", async () => {
  answer = () => [200, null];
  stop = startParty();
  await wait();
  expect(party()).toBeNull();
  await wait(10 * minute);
  expect([calls, Socket.all]).toEqual([["party"], []]);
});

it("shows who is focusing, whatever the clocks say", async () => {
  stop = startParty();
  await wait();
  expect(Socket.last.url).toBe("wss://life.example/ws/v1/party");
  Socket.last.open();
  Socket.last.receive(state(member("lan", { since: serverTime(10 * minute), target: "PROF" }), member("tuan", { online: false })));
  expect(party()).toMatchObject({ code: "ABC", me: "me", streak: 2 });
  expect(focusingFriends(party(), Date.now() + 2.5 * minute)).toEqual([{ id: "lan", name: "name of lan", target: "PROF", minutes: 12 }]);
  expect(focusingFriends(party(), Date.now() - 20 * minute)[0].minutes).toBe(0);
  expect(friendsOnline(party())).toBe(1);
  Socket.last.receive(state(member("lan")));
  expect(focusingFriends(party(), Date.now())).toEqual([]);
  Socket.last.receive({ type: "something new" });
  expect(party()?.members).toHaveLength(2);
});

it("never counts the player among the friends", () => {
  usePartyStore.setState({ party: { code: "ABC", me: "me", streak: 0, members: [{ ...member("me"), focusSince: start }] } });
  expect([focusingFriends(party(), start), friendsOnline(party())]).toEqual([[], 0]);
  expect([focusingFriends(undefined, start), friendsOnline(null)]).toEqual([[], 0]);
});

it("tells friends only about a session that runs on screen", async () => {
  const { toggle, observe } = useFocusStore.getState();
  toggle(Date.now());
  await wait(5 * minute);
  stop = startParty();
  await wait();
  Socket.last.open();
  expect(Socket.last.sent).toEqual([{ type: "focus", active: true, target: "INT", elapsed: 300 }]);
  Socket.last.sent = [];

  observe(Date.now(), false); // Nothing new.
  observe(Date.now(), true);
  await wait(5_000);
  observe(Date.now(), false);
  toggle(Date.now());
  await wait(10_000); // Within the pause that a session has.
  toggle(Date.now());
  const off = { type: "focus", active: false }, on = { type: "focus", active: true, target: "INT", elapsed: 305 };
  expect(Socket.last.sent).toEqual([off, on, off, on]);
  useFocusStore.getState().abandon(Date.now());
  expect(Socket.last.sent.at(-1)).toEqual(off);
});

it("sends and receives cheers", async () => {
  stop = startParty();
  await wait();
  Socket.last.open();
  cheer(party()!.members[1]);
  expect(Socket.last.sent).toEqual([{ type: "cheer", to: "lan" }]);
  expect(usePartyStore.getState().cheer).toEqual({ name: "name of lan", sent: true });
  Socket.last.receive({ type: "cheer", from: "lan", name: "Lan" });
  expect(usePartyStore.getState().cheer).toEqual({ name: "Lan" });
});

it("opens a lost connection again, first soon and then ever later", async () => {
  stop = startParty(1_000);
  await wait();
  Socket.last.open();
  Socket.last.receive(state(member("lan", { since: serverTime(), target: "INT" })));
  Socket.last.close();
  expect(party()?.members.map(({ online, focusSince }) => [online, focusSince])).toEqual([[false, undefined], [false, undefined]]);
  await wait(999);
  expect(Socket.all).toHaveLength(1);
  await wait(1);
  expect(Socket.all).toHaveLength(2);
  Socket.last.close();
  await wait(1_999);
  expect(Socket.all).toHaveLength(2);
  answer = () => [503];
  await wait(1);
  expect([calls.length, Socket.all.length]).toEqual([3, 2]);
  await wait(4_000 + 8_000 + 16_000 + 32_000 + 60_000 + 60_000);
  expect(calls).toHaveLength(9);
  answer = () => [200, state()];
  win.dispatchEvent(new Event("online")); // No need to wait any longer.
  await wait();
  Socket.last.open();
  Socket.last.receive(state());
  Socket.last.close();
  await wait(1_000);
  expect(Socket.all).toHaveLength(4);
  stop();
  await wait(10 * minute);
  expect(Socket.all).toHaveLength(4);
  expect(party()).toBeUndefined();
});

it("connects again after a minute out of sight", async () => {
  const seen = (hidden: boolean) => { page.hidden = hidden; page.dispatchEvent(new Event("visibilitychange")); };
  stop = startParty();
  await wait();
  Socket.last.open();
  seen(true);
  await wait(50_000);
  seen(false);
  await wait();
  expect(Socket.all).toHaveLength(1);
  seen(true);
  await wait(61_000);
  seen(false);
  await wait();
  expect(Socket.all.map(({ readyState }) => readyState)).toEqual([3, 0]);
});

it("leaves a session that has ended to the sync worker", async () => {
  useSync.setState({ link: { id: "main", account: { id: "user", email: "player@example.com" }, signedIn: true, rejected: [] } });
  answer = () => [401];
  stop = startParty();
  await wait();
  await vi.waitFor(() => expect(useSync.getState().link?.signedIn).toBe(false));
  expect([calls, Socket.all]).toEqual([["party", "state"], []]);
  useSync.setState({ link: null });
});

it("enters and leaves, and says why it could not", async () => {
  const errors: unknown[] = [];
  for (const status of [400, 404, 409, 503, 0]) {
    answer = () => [status];
    errors.push(await enterParty("An", "ABC"));
  }
  expect(errors).toEqual(["name", "gone", "full", "offline", "offline"]);
  expect(party()).toBeUndefined();

  const bodies: unknown[] = [];
  let mine: object | null = null;
  answer = (path, body) => {
    if (body) bodies.push([path, body]);
    if (path === "party/leave") { mine = null; return [204]; }
    if (path !== "party") mine = state();
    return [200, mine];
  };
  stop = startParty();
  await wait();
  usePartyStore.setState({ invite: "ABC" });
  expect(await enterParty("An")).toBeUndefined();
  await wait();
  expect(usePartyStore.getState()).toMatchObject({ invite: null, party: { code: "ABC" } });
  expect(inviteLink(party()!)).toBe("https://life.example/#party-ABC");
  expect(Socket.all).toHaveLength(1);
  expect(await leaveParty()).toBeUndefined();
  await wait(minute);
  expect(party()).toBeNull();
  expect(Socket.all.map(({ readyState }) => readyState)).toEqual([3]);
  await enterParty("An", "XYZ");
  expect(bodies).toEqual([["party/create", { name: "An" }], ["party/leave", {}], ["party/join", { name: "An", code: "XYZ" }]]);

  answer = () => [404];
  expect(await leaveParty()).toBeUndefined(); // Already left on another device.
  answer = () => [0];
  expect(await leaveParty()).toBe("offline");
});

it("keeps an invitation and takes its code out of the address bar", () => {
  location.hash = "#friends";
  takeInvite();
  expect(usePartyStore.getState().invite).toBeNull();
  location.hash = "#party-ABC";
  takeInvite();
  expect(usePartyStore.getState().invite).toBe("ABC");
  expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(null, "", "/#friends");
});
