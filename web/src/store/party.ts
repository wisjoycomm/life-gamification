import { create } from "zustand";
import { focusRemaining, useFocusStore, type FocusTarget } from "./focus";
import { api, ApiError, sync } from "./syncWorker";

export interface Member {
  id: string;
  name: string;
  online: boolean;
  /** Finished a Focus session today (UTC). */
  today: boolean;
  /** When the running Focus session began, on this device's clock. */
  focusSince?: number;
  target?: FocusTarget;
  /** To the raid boss this week. */
  damage: number;
}
/** Of the Boss Raid. Beaten at 0 hp. */
export interface Boss { level: number; hp: number; maxHp: number }
/** `me` is the ID of this player. `streak` counts days in a row on which two members finished a Focus session. */
export interface Party { code: string; me: string; streak: number; members: Member[]; boss?: Boss & { ends: string } }
export type PartyError = "name" | "gone" | "full" | "offline";

interface PartyState {
  /** Null: in no party. Undefined: not signed in, or the server has not answered yet. */
  party: Party | null | undefined;
  /** The last cheer, from this friend or (`sent`) to this friend. The shell shows it and then clears it. */
  cheer: { name: string; sent?: true } | null;
  /** The code of the invite link this app was opened with. */
  invite: string | null;
}
export const usePartyStore = create<PartyState>(() => ({ party: undefined, cheer: null, invite: null }));

const INVITE = "party-";
export const isInvite = (hash: string) => hash.startsWith(INVITE);
export const inviteLink = ({ code }: Party) => `${location.origin}/#${INVITE}${code}`;
/** Remembers the invitation, which can wait for a sign-in, and takes its code out of the address bar. */
export function takeInvite() {
  const hash = location.hash.slice(1);
  if (!isInvite(hash)) return;
  usePartyStore.setState({ invite: hash.slice(INVITE.length) });
  history.replaceState(null, "", "/#friends");
}

/** Friends in a Focus session, for the garden. */
export function focusingFriends(party: Party | null | undefined, now: number) {
  return (party?.members ?? []).flatMap(({ id, name, target, focusSince }) => id === party?.me || focusSince === undefined ? []
    : [{ id, name, target, minutes: Math.max(0, Math.floor((now - focusSince) / 60_000)) }]);
}
export const friendsOnline = (party: Party | null | undefined) =>
  party?.members.filter(({ id, online }) => online && id !== party.me).length ?? 0;

type Reply = Partial<Omit<Party, "members">> & { now?: string; members?: (Member & { since?: string })[] } | null;
function readParty(reply: Reply): Party {
  if (typeof reply?.code !== "string" || !Array.isArray(reply.members)) throw new ApiError(0);
  const { code, me = "", streak = 0, now = "", members, boss } = reply;
  const ahead = Date.now() - Date.parse(now) || 0; // Two clocks differ.
  return {
    code, me, streak, boss,
    members: members.map(({ id, name, online, today, since, target, damage = 0 }) =>
      ({ id, name, online, today, target, damage, focusSince: since ? Date.parse(since) + ahead : undefined })),
  };
}

/** Set while signed in. */
let reconnect: (() => void) | undefined;
let socket: WebSocket | undefined;
const send = (message: object) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };

/** Creates a party, or joins the one with that code. Its members then see `name`. A member who joins again changes the name. */
export async function enterParty(name: string, code?: string): Promise<PartyError | undefined> {
  try {
    const reply = await api(code === undefined ? "party/create" : "party/join", { name, code });
    usePartyStore.setState({ party: readParty(reply as Reply), invite: null });
  } catch (error) {
    return ({ 400: "name", 404: "gone", 409: "full" } as const)[error instanceof ApiError ? error.status : 0] ?? "offline";
  }
  reconnect?.();
}

export async function leaveParty(): Promise<PartyError | undefined> {
  try {
    await api("party/leave", {});
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) return "offline";
  }
  usePartyStore.setState({ party: null });
  reconnect?.();
}

export function cheer({ id, name }: Pick<Member, "id" | "name">) {
  send({ type: "cheer", to: id });
  usePartyStore.setState({ cheer: { name, sent: true } });
}

/** What friends may see: only a session that runs and is on screen. */
const focusing = ({ session, awaySince, target }: ReturnType<typeof useFocusStore.getState>) =>
  session?.status === "running" && awaySince === null ? target : null;
function tellFriends() {
  const state = useFocusStore.getState();
  const target = focusing(state);
  const elapsed = Math.round(state.duration * 60 - focusRemaining(state, Date.now()) / 1000);
  send(target ? { type: "focus", active: true, target, elapsed } : { type: "focus", active: false });
}

/**
 * Call while signed in. Keeps the party up to date and tells it about Focus sessions. Without a party no
 * connection stays open. A lost one is opened again, first soon and then ever later. Returns a stop function.
 */
export function startParty(firstRetryMs = 2_000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined, wait = 0, attempt = 0, hiddenAt = 0;
  const retry = () => {
    wait = Math.min(60_000, wait * 2 || firstRetryMs);
    timer = setTimeout(() => void connect(), wait * (0.5 + Math.random() / 2)); // Not everyone at once after a restart.
  };
  const close = () => {
    clearTimeout(timer);
    attempt++;
    const old = socket;
    socket = undefined; // Before closing, so that its end does not count as a lost connection.
    old?.close();
  };
  async function connect() {
    close();
    const mine = attempt;
    let party: Party | null;
    try {
      const reply = await api("party");
      party = reply === null ? null : readParty(reply as Reply);
    } catch (error) {
      if (mine !== attempt) return;
      if (error instanceof ApiError && error.status === 401) void sync(true); // It notices the end of the session, and then this stops.
      else retry();
      return;
    }
    if (mine !== attempt) return;
    usePartyStore.setState({ party });
    if (!party) return;
    const next = socket = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws/v1/party`);
    next.onopen = () => { if (focusing(useFocusStore.getState())) tellFriends(); };
    next.onmessage = ({ data }) => {
      if (socket !== next) return;
      const message = JSON.parse(data as string) as { type: string; name: string };
      if (message.type === "cheer") usePartyStore.setState({ cheer: { name: message.name } });
      if (message.type !== "party") return;
      wait = 0;
      usePartyStore.setState({ party: readParty(message as Reply) });
    };
    next.onclose = () => {
      if (socket !== next) return;
      socket = undefined;
      const { party: last } = usePartyStore.getState();
      if (last) usePartyStore.setState({ party: { ...last, members: last.members.map(({ focusSince: _, ...member }) => ({ ...member, online: false })) } });
      retry();
    };
  }
  const wake = () => { wait = 0; void connect(); };
  // A phone in the pocket loses its connection without a word.
  const seen = () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (socket?.readyState !== WebSocket.OPEN || Date.now() - hiddenAt > 60_000) wake();
  };
  const stopWatching = useFocusStore.subscribe((now, before) => { if (focusing(now) !== focusing(before)) tellFriends(); });
  addEventListener("online", wake);
  document.addEventListener("visibilitychange", seen);
  reconnect = wake;
  void connect();
  return () => {
    close();
    stopWatching();
    removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", seen);
    reconnect = undefined;
    usePartyStore.setState({ party: undefined, cheer: null });
  };
}
