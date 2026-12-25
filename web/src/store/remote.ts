import { create } from "zustand";
import { api, ApiError } from "./syncWorker";

/** Something that lives on the server alone, as the screens know it. */
export interface Remote<T> {
  /** Undefined: the server has not answered yet. */
  data?: T;
  /** The server works on what the player did. */
  busy: boolean;
  /** The last request got no usable answer. */
  failed: boolean;
}

/**
 * GET `path("")` shows it and POST `path("/op")` changes it. Both answer with all of it, and `read` checks that answer: it
 * throws an ApiError(0) when that is something else, such as the page of a captive portal.
 */
export function createRemote<T>(path: (op: string) => string, read: (reply: unknown) => T, onData?: (data: T) => void) {
  const nothing: Remote<T> = { data: undefined, busy: false, failed: false };
  const use = create<Remote<T>>(() => nothing);
  let latest = 0;
  /** Without a body it only looks. Resolves to whether the server did what was asked. */
  async function ask(op = "", body?: object): Promise<boolean> {
    if (use.getState().busy) return false; // The answer on its way is newer than this one would be.
    const mine = ++latest;
    use.setState({ busy: body !== undefined });
    try {
      const data = read(await api(path(op), body));
      if (mine !== latest) return false;
      use.setState({ data, busy: false, failed: false });
      onData?.(data);
      return true;
    } catch (error) {
      if (mine !== latest) return false;
      // Refused: something has changed on another device or with the time. So the state here is old.
      const refused = body !== undefined && error instanceof ApiError && error.status > 0;
      use.setState({ busy: false, failed: !refused });
      if (refused) await ask();
      return false;
    }
  }
  /** Drops the data, and an answer that is still on its way. */
  function forget() {
    latest++;
    use.setState(nothing);
  }
  return { use, ask, forget };
}
