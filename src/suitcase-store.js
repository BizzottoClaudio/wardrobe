import { api } from "./api.js";

const ROOT = "/api/suitcases";
const pieceKey = (id, itemId) => `${id}\u0000${itemId}`;

/**
 * The Travel tab's suitcases: what the server last answered, with the ticks and
 * renames still on their way drawn over it.
 *
 * - A tick shows at once and is undone, with an error on its row, if the server
 *   refuses it. Changes to one suitcase are sent one at a time and in order, so
 *   a quick run of ticks ends the same here and on the server.
 * - A list read while something was being saved may predate it: it is dropped
 *   and read again once nothing is pending.
 */
export function createSuitcaseStore({ request = api } = {}) {
  let suitcases = null;
  let loadError = "";
  const ticks = new Map(); // pieceKey → { packed }, sent or waiting
  const titles = new Map(); // suitcase id → { title }, sent or waiting
  const tickErrors = new Map(); // pieceKey → { packed, message }
  const queues = new Map(); // suitcase id → promise of its last change
  const subscribers = new Set();
  let saving = 0;
  let changes = 0;
  let refreshing = null;
  let refreshAgain = false;
  let snapshot = { suitcases, loadError, tickErrors: new Map() };

  function publish() {
    snapshot = {
      loadError,
      tickErrors: new Map(tickErrors),
      suitcases: suitcases && suitcases.map((suitcase) => ({
        ...suitcase,
        title: titles.get(suitcase.id)?.title ?? suitcase.title,
        pieces: suitcase.pieces.map((piece) => {
          const tick = ticks.get(pieceKey(suitcase.id, piece.itemId));
          return tick ? { ...piece, packed: tick.packed } : piece;
        }),
      })),
    };
    for (const subscriber of subscribers) subscriber();
  }

  const send = (path, method, body) => request(`${ROOT}${path}`, { method, ...(body && { body: JSON.stringify(body) }) });
  const address = (id) => `/${encodeURIComponent(id)}`;
  const replace = (suitcase) => { suitcases = (suitcases || []).map((entry) => entry.id === suitcase.id ? suitcase : entry); };

  /** Runs one change after the earlier ones of the same suitcase. */
  function enqueue(id, change) {
    saving += 1;
    const run = async () => {
      try { return await change(); }
      finally {
        saving -= 1;
        changes += 1;
        if (!saving && refreshAgain) void refresh();
      }
    };
    const result = (queues.get(id) || Promise.resolve()).then(run, run);
    const settled = result.catch(() => {});
    queues.set(id, settled);
    settled.then(() => { if (queues.get(id) === settled) queues.delete(id); });
    return result;
  }

  function refresh() {
    if (saving) { refreshAgain = true; return Promise.resolve(); }
    if (refreshing) return refreshing;
    refreshAgain = false;
    const before = changes;
    refreshing = request(ROOT, { cache: "no-store" }).then((list) => {
      if (saving || changes !== before) { refreshAgain = true; return; }
      suitcases = list;
      loadError = "";
      publish();
    }, (error) => {
      // With a list on screen a failed re-read changes nothing.
      if (!suitcases) { loadError = error.message; publish(); }
    }).finally(() => {
      refreshing = null;
      if (refreshAgain && !saving) void refresh();
    });
    return refreshing;
  }

  return {
    subscribe(subscriber) { subscribers.add(subscriber); return () => subscribers.delete(subscriber); },
    getSnapshot: () => snapshot,
    refresh,

    async create(title) {
      const { suitcase } = await enqueue("", () => send("", "POST", { title }));
      suitcases = [suitcase, ...(suitcases || []).filter((entry) => entry.id !== suitcase.id)];
      publish();
      return suitcase;
    },

    remove: (id) => enqueue(id, async () => {
      await send(address(id), "DELETE");
      suitcases = (suitcases || []).filter((entry) => entry.id !== id);
      publish();
    }),

    rename(id, title) {
      const pending = { title };
      titles.set(id, pending);
      publish();
      return enqueue(id, async () => {
        try { replace((await send(address(id), "PATCH", { title })).suitcase); }
        finally { if (titles.get(id) === pending) titles.delete(id); publish(); }
      });
    },

    changePieces: (id, diff) => enqueue(id, async () => {
      if (!diff.add.length && !diff.remove.length) return;
      replace((await send(`${address(id)}/pieces`, "POST", diff)).suitcase);
      publish();
    }),

    /** Never rejects: a failure ends up in `tickErrors`. */
    setPacked(id, itemId, packed) {
      const key = pieceKey(id, itemId);
      const pending = { packed };
      ticks.set(key, pending);
      tickErrors.delete(key);
      publish();
      return enqueue(id, async () => {
        let failure = null;
        try { await send(`${address(id)}/pieces/${encodeURIComponent(itemId)}`, "PATCH", { packed }); }
        catch (error) { failure = error; }
        if (!failure) {
          suitcases = (suitcases || []).map((suitcase) => suitcase.id !== id ? suitcase : {
            ...suitcase,
            pieces: suitcase.pieces.map((piece) => piece.itemId === itemId ? { ...piece, packed } : piece),
          });
        }
        // A newer tick of the same piece is still waiting: it decides.
        if (ticks.get(key) === pending) {
          ticks.delete(key);
          if (failure) tickErrors.set(key, { packed, message: failure.message });
        }
        // The piece, or the whole suitcase, may be gone on another device.
        if (failure) refreshAgain = true;
        publish();
      });
    },

    tickError: (id, itemId) => snapshot.tickErrors.get(pieceKey(id, itemId)) || null,
  };
}

// One store per archive: it outlives the Travel tab, so coming back shows the
// list at once and ticks still being saved are not lost from view.
let current = null;
export function suitcaseStoreFor(archiveGeneration) {
  if (current?.archiveGeneration !== archiveGeneration) current = { archiveGeneration, store: createSuitcaseStore() };
  return current.store;
}
