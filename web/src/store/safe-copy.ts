import { createBackup, focusText, parseBackup, restoreBackup, restoreGarden, type Backup } from "./backup";
import { useFocusStore } from "./focus";
import { usePlanStore } from "./plan";
import { useStore } from "./store";

/**
 * A phone may clear the storage of a web view when it runs out of space, and the garden is nowhere else. So the phone app
 * keeps a backup in a file of its own and reads it when the storage is empty.
 */
export interface CopyFiles {
  /** Null when there is no such file. */
  read: (name: string) => Promise<string | null>;
  write: (name: string, text: string) => Promise<void>;
}
type LocalStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Two files in turn. One that the phone cuts off while it is written leaves the other whole. */
const names = ["lifeos-copy-a.json", "lifeos-copy-b.json"];
const delay = 2_000;

function readable(text: string | null): Backup | null {
  try {
    return text === null ? null : parseBackup(text);
  } catch {
    return null;
  }
}

/** Puts back what is missing here and is in the newest copy. Returns the place in `names` that the next copy may overwrite. */
export async function restoreLost(files: CopyFiles, local: LocalStore = localStorage): Promise<number> {
  const copies = (await Promise.all(names.map(files.read))).map(readable);
  const time = (copy: Backup | null) => copy ? Date.parse(copy.exportedAt) : -1;
  const newest = time(copies[1]) > time(copies[0]) ? 1 : 0;
  const copy = copies[newest];
  if (!copy) return 0;
  const here = await createBackup(local);
  const noGarden = focusText(here) === undefined && focusText(copy) !== undefined;
  if (!here.snapshot && copy.snapshot) await restoreBackup(noGarden ? copy : { ...copy, local: here.local }, local);
  else if (noGarden) restoreGarden(copy, local);
  return 1 - newest;
}

/** Writes a copy when something has changed since the last one. Never one without a character: it would replace a good one. */
export function copyKeeper(files: CopyFiles, next: number, local: LocalStore = localStorage) {
  let last = "", work = Promise.resolve();
  const keep = async () => {
    const backup = await createBackup(local);
    const content = JSON.stringify({ ...backup, exportedAt: "" });
    if (!backup.snapshot || content === last) return;
    await files.write(names[next], JSON.stringify(backup));
    last = content;
    next = 1 - next;
  };
  // One after the other. A copy that fails, for example on a full phone, is tried again after the next change.
  return () => work = work.then(keep).catch(() => {});
}

export async function startSafeCopy(files: CopyFiles): Promise<void> {
  // When the storage cannot be read, the app says so itself, and the copies stay as they are.
  const next = await restoreLost(files).catch(() => undefined);
  if (next === undefined) return;
  const keep = copyKeeper(files, next);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => { clearTimeout(timer); timer = setTimeout(keep, delay); };
  for (const store of [useStore, usePlanStore, useFocusStore]) store.subscribe(soon);
  // Also for the vault, which no store above knows.
  document.addEventListener("visibilitychange", () => { if (document.hidden) void keep(); });
}
