import assert from "node:assert/strict";
import test from "node:test";
import { createSuitcaseStore } from "../src/suitcase-store.js";
import { groupByCategory, resolveSuitcase, suitcaseDiff } from "../shared/suitcases.mjs";

const suitcase = (packed = {}) => ({ id: "s", title: "Lisbon", createdAt: "1", updatedAt: "1", pieces: ["a", "b", "c"].map((itemId) => ({ itemId, packed: Boolean(packed[itemId]) })) });
const tick = () => new Promise((resolve) => setImmediate(resolve));

/** A request the test answers by hand, in the order the store sent them. */
function manualRequest() {
  const calls = [];
  const request = (path, options = {}) => new Promise((resolve, reject) => {
    calls.push({ path, method: options.method || "GET", body: options.body && JSON.parse(options.body), resolve, reject });
  });
  return { calls, request };
}

async function loadedStore(initial = suitcase()) {
  const { calls, request } = manualRequest();
  const store = createSuitcaseStore({ request });
  const loading = store.refresh();
  calls.shift().resolve([initial]);
  await loading;
  const packed = () => store.getSnapshot().suitcases[0].pieces.filter((piece) => piece.packed).map((piece) => piece.itemId);
  return { store, calls, packed };
}

test("ticks show at once and are sent one at a time, in order", async () => {
  const { store, calls, packed } = await loadedStore();
  const done = ["a", "b", "c"].map((itemId) => store.setPacked("s", itemId, true));
  assert.deepEqual(packed(), ["a", "b", "c"]);
  for (const itemId of ["a", "b", "c"]) {
    await tick();
    assert.equal(calls.length, 1, "one request at a time");
    const call = calls.shift();
    assert.equal(call.path, `/api/suitcases/s/pieces/${itemId}`);
    call.resolve({ itemId, packed: true });
    await tick();
    assert.deepEqual(packed(), ["a", "b", "c"]);
  }
  await Promise.all(done);
});

test("a second tick of the same piece decides, whatever happens to the first", async () => {
  const { store, calls, packed } = await loadedStore();
  const done = [store.setPacked("s", "a", true), store.setPacked("s", "a", false)];
  assert.deepEqual(packed(), []);
  await tick();
  calls.shift().reject(new Error("offline"));
  await tick();
  assert.equal(store.tickError("s", "a"), null);
  assert.deepEqual(packed(), []);
  calls.shift().resolve({ itemId: "a", packed: false });
  await Promise.all(done);
  assert.deepEqual(packed(), []);
});

test("a refused tick is undone, says why, and can be retried", async () => {
  const { store, calls, packed } = await loadedStore(suitcase({ b: true }));
  const failed = store.setPacked("s", "a", true);
  await tick();
  calls.shift().reject(new Error("offline"));
  await failed;
  assert.deepEqual(packed(), ["b"]);
  assert.deepEqual(store.tickError("s", "a"), { packed: true, message: "offline" });
  await tick();
  assert.equal(calls[0].method, "GET", "the piece may be gone on another device");
  calls.shift().resolve([suitcase({ b: true })]);
  await tick();
  const retried = store.setPacked("s", "a", true);
  assert.equal(store.tickError("s", "a"), null);
  await tick();
  calls.shift().resolve({ itemId: "a", packed: true });
  await retried;
  assert.deepEqual(packed(), ["a", "b"]);
});

test("a list read before a tick was saved is dropped and read again", async () => {
  const { store, calls, packed } = await loadedStore();
  void store.refresh();
  const saved = store.setPacked("s", "a", true);
  await tick();
  const [list, patch] = calls.splice(0);
  patch.resolve({ itemId: "a", packed: true });
  await saved;
  list.resolve([suitcase()]);
  await tick();
  assert.deepEqual(packed(), ["a"], "the old list is not shown");
  calls.shift().resolve([suitcase({ a: true, c: true })]);
  await tick();
  assert.deepEqual(packed(), ["a", "c"]);
});

test("renames show at once and come back when refused", async () => {
  const { store, calls } = await loadedStore();
  const title = () => store.getSnapshot().suitcases[0].title;
  const renamed = store.rename("s", "Porto");
  assert.equal(title(), "Porto");
  await tick();
  calls.shift().reject(new Error("offline"));
  await assert.rejects(renamed, /offline/);
  assert.equal(title(), "Lisbon");
});

test("creating, changing pieces and deleting follow the server's answer", async () => {
  const { store, calls } = await loadedStore();
  const created = store.create("Rome");
  await tick();
  calls.shift().resolve({ suitcase: { ...suitcase(), id: "new", title: "Rome", pieces: [] } });
  assert.equal((await created).id, "new");
  assert.deepEqual(store.getSnapshot().suitcases.map((entry) => entry.id), ["new", "s"]);
  await store.changePieces("s", { add: [], remove: [] });
  assert.equal(calls.length, 0, "nothing to save, nothing sent");
  const removed = store.remove("s");
  await tick();
  calls.shift().resolve({ deleted: true });
  await removed;
  assert.deepEqual(store.getSnapshot().suitcases.map((entry) => entry.id), ["new"]);
});

test("a failed first load is reported; a later one keeps the list", async () => {
  const { calls, request } = manualRequest();
  const store = createSuitcaseStore({ request });
  let loading = store.refresh();
  calls.shift().reject(new Error("offline"));
  await loading;
  assert.deepEqual([store.getSnapshot().suitcases, store.getSnapshot().loadError], [null, "offline"]);
  loading = store.refresh();
  calls.shift().resolve([]);
  await loading;
  assert.deepEqual([store.getSnapshot().suitcases, store.getSnapshot().loadError], [[], ""]);
});

test("pieces are resolved in category order, by name, without the deleted ones", () => {
  const items = [
    { id: "a", name: "White tee", part: "upperbody" }, { id: "b", name: "Boots", part: "shoes" },
    { id: "c", name: "Black tee", part: "upperbody", status: "donate" }, { id: "d", part: "cape" },
  ];
  const entry = { pieces: ["d", "b", "gone", "a", "c"].map((itemId) => ({ itemId, packed: itemId === "b" || itemId === "gone" })) };
  const { pieces, missing, packed } = resolveSuitcase(entry, new Map(items.map((item) => [item.id, item])));
  assert.deepEqual(pieces.map((piece) => piece.item.id), ["c", "a", "b", "d"]);
  assert.deepEqual(missing, ["gone"]);
  assert.equal(packed, 1);
  assert.deepEqual(groupByCategory(pieces).map((group) => [group.label, group.pieces.length]), [["Tops", 2], ["Shoes", 1], ["Other", 1]]);
});

test("the picker saves a difference, with the deleted pieces removed", () => {
  assert.deepEqual(suitcaseDiff(["a", "b"], ["b", "c"], ["gone"]), { add: ["c"], remove: ["a", "gone"] });
  assert.deepEqual(suitcaseDiff(["a"], ["a"]), { add: [], remove: [] });
});
