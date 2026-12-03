import { reconcile } from "../core-engine";
import { fromRow, type SnapshotRow } from "./db";
import { db, useStore } from "./store";

type ServerReply = { status: "confirmed" } | { status: "reconciled"; snapshot: SnapshotRow };

/**
 * Send outbox items in order. Auth is the httpOnly session cookie (credentials: "include");
 * no token is read from or written to IndexedDB.
 * Stops on the first network/HTTP error and leaves the item queued for the next run.
 */
export async function flushOutbox(fetchImpl: typeof fetch = fetch): Promise<void> {
  for (;;) {
    const item = await db.syncOutbox.orderBy("seq").first();
    if (!item) return;
    let reply: ServerReply;
    try {
      const res = await fetchImpl("/api/v1/actions", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(item.action),
      });
      if (!res.ok) return;
      reply = await res.json();
    } catch { return; }
    await db.syncOutbox.delete(item.seq!);
    if (reply.status === "reconciled") {
      const rest = (await db.syncOutbox.orderBy("seq").toArray()).map(r => r.action);
      await useStore.getState().setEngine(reconcile(fromRow(reply.snapshot), rest));
    }
  }
}

/** Run flushOutbox on an interval and when the browser comes back online. Returns a stop function. */
export function startSyncWorker(everyMs = 15_000): () => void {
  let busy = false;
  const run = async () => { if (busy) return; busy = true; try { await flushOutbox(); } finally { busy = false; } };
  const t = setInterval(run, everyMs);
  addEventListener("online", run);
  void run();
  return () => { clearInterval(t); removeEventListener("online", run); };
}
