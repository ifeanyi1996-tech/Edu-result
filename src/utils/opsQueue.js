// ─── opsQueue ─────────────────────────────────────────────────────────────────
// A persistent outbox of field-level changes. Changes are stored in
// localStorage first, then sent to the server in order. A change is removed
// from the outbox only AFTER the server confirms it, so closing the app,
// losing signal or a failed upload never loses work: it is retried next time.
//
// The network calls are injected (send / sendFull) so the logic is testable.

import { groupOps } from "./docDiff";

const isNotFound = (e) =>
  !!e && (e.code === "not-found" || /no document to update|not[_ -]found/i.test(String(e.message || "")));

const messageOf = (e) => (e && e.message) || String(e);

export function createOpsQueue({ key, storage, send, sendFull, getFullDoc, chunkSize = 100 }) {
  const read = () => {
    try { return JSON.parse(storage.getItem(key) || "[]"); } catch (e) { return []; }
  };
  const write = (list) => {
    if (list.length) storage.setItem(key, JSON.stringify(list));
    else storage.removeItem(key);
  };

  let inflight = null;
  let again = false;

  function enqueue(ops) {
    if (ops.length) write(read().concat(ops));
  }

  function pending() {
    return read();
  }

  async function drain() {
    for (;;) {
      const queue = read();
      if (queue.length === 0) return { ok: true };

      let regroup = false;
      for (const group of groupOps(queue, chunkSize)) {
        try {
          await send(group);
          write(read().slice(group.length)); // remove only what the server confirmed
        } catch (e) {
          if (!isNotFound(e)) return { ok: false, message: messageOf(e) };

          // The school record does not exist yet: create it from the full local copy.
          const full = getFullDoc();
          if (!full) return { ok: false, message: "No local copy available to create the school record." };
          try {
            const n = read().length; // everything queued so far is inside `full`
            await sendFull(full);
            write(read().slice(n));
          } catch (e2) {
            return { ok: false, message: messageOf(e2) };
          }
          regroup = true;
        }
        if (regroup) break;
      }
    }
  }

  function flush() {
    if (inflight) { again = true; return inflight; }
    inflight = (async () => {
      let res;
      do { again = false; res = await drain(); } while (again && res.ok);
      return res;
    })().finally(() => { inflight = null; });
    return inflight;
  }

  return { enqueue, pending, flush };
}
