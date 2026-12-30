import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { createArchiveAdmissionMiddleware, withArchiveMaintenance } from "../scripts/archive-coordinator.mjs";
import { buildArchiveInventory, validateArchive } from "../scripts/archive-store.mjs";
import { importDataFolder } from "../scripts/data-import.mjs";
import { exportBackupToFile } from "../scripts/local-backup-export.mjs";
import { suitcasesApi } from "../scripts/suitcases-api.mjs";
import { SUITCASE_MAX_PIECES, SUITCASES_MAX } from "../shared/suitcases.mjs";
import { extractBackupData, seedBackupArchive, tempDir } from "./helpers/local-backup-fixture.mjs";

const ODD_ID = "import/ünïcode %2F id";
const LIBRARY = [
  { id: "shirt" }, { id: "jeans" }, { id: "boots" }, { id: ODD_ID },
  { id: "sold", status: "sell" },
];

async function startApi(t, { library = LIBRARY } = {}) {
  const root = await tempDir(t, "wardrobe-suitcases-api-");
  const file = path.join(root, "suitcases.json");
  await writeFile(path.join(root, "library.json"), JSON.stringify(library));
  const plugin = suitcasesApi({ env: { WARDROBE_DATA_DIR: root } });
  await plugin.configResolved({ root });
  let middleware;
  plugin.configureServer({ middlewares: { use(handler) { middleware = handler; } } });
  const admission = createArchiveAdmissionMiddleware(root);
  const server = http.createServer((request, response) => admission(request, response, () => middleware(request, response, () => { response.statusCode = 404; response.end(); })));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  const request = async (pathname, method = "GET", value) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/suitcases${pathname}`, {
      method,
      headers: value === undefined ? undefined : { "Content-Type": "application/json" },
      body: value === undefined ? undefined : typeof value === "string" ? value : JSON.stringify(value),
    });
    return { status: response.status, value: await response.json().catch(() => ({})) };
  };
  const create = async (title = "Lisbon") => (await request("", "POST", { title })).value.suitcase;
  const stored = async () => JSON.parse(await readFile(file, "utf8"));
  return { root, file, request, create, stored };
}

test("suitcases.json appears with the first suitcase and stays, empty, after the last", async (t) => {
  const { file, request, stored } = await startApi(t);
  assert.deepEqual(await request(""), { status: 200, value: [] });
  await assert.rejects(stat(file), { code: "ENOENT" });

  const created = await request("", "POST", { title: "  Lisbon, January " });
  assert.equal(created.status, 201);
  const { suitcase } = created.value;
  assert.equal(suitcase.title, "Lisbon, January");
  assert.deepEqual(suitcase.pieces, []);
  assert.deepEqual(await stored(), [suitcase]);

  assert.deepEqual(await request(`/${suitcase.id}`, "DELETE"), { status: 200, value: { deleted: true } });
  assert.deepEqual(await stored(), []);
  assert.equal((await request(`/${suitcase.id}`, "DELETE")).status, 404);
});

test("titles are required, trimmed and at most 120 characters", async (t) => {
  const { request, create, stored } = await startApi(t);
  for (const title of ["", "   ", undefined, 7, "x".repeat(121)]) assert.equal((await request("", "POST", { title })).status, 400);
  assert.equal((await request("", "POST", "not json")).status, 400);
  assert.equal((await request("", "POST", { title: "Rome", pieces: [] })).status, 400);
  const { id } = await create("x".repeat(120));
  assert.equal((await request(`/${id}`, "PATCH", { title: " " })).status, 400);
  const renamed = await request(`/${id}`, "PATCH", { title: " Porto " });
  assert.equal(renamed.value.suitcase.title, "Porto");
  assert.equal((await stored())[0].title, "Porto");
  assert.equal((await request("/unknown", "PATCH", { title: "Rome" })).status, 404);
});

test("pieces are added and removed as a difference, no-ops included", async (t) => {
  const { request, create } = await startApi(t);
  const { id } = await create();
  const change = (body) => request(`/${id}/pieces`, "POST", body);
  // A piece set aside still exists, so it can be packed.
  let result = await change({ add: ["shirt", "sold", "shirt"] });
  assert.equal(result.status, 200);
  assert.deepEqual(result.value.suitcase.pieces, [{ itemId: "shirt", packed: false }, { itemId: "sold", packed: false }]);

  await request(`/${id}/pieces/shirt`, "PATCH", { packed: true });
  result = await change({ add: ["shirt", "jeans"], remove: ["sold", "never-there"] });
  assert.deepEqual(result.value.suitcase.pieces, [{ itemId: "shirt", packed: true }, { itemId: "jeans", packed: false }], "a present piece keeps its tick");
  const { updatedAt } = result.value.suitcase;
  assert.equal((await change({ add: ["shirt"], remove: ["never-there"] })).value.suitcase.updatedAt, updatedAt, "nothing changed");

  await change({ remove: ["shirt"] });
  result = await change({ add: ["shirt"] });
  assert.equal(result.value.suitcase.pieces.find((piece) => piece.itemId === "shirt").packed, false, "added back unpacked");

  assert.equal((await change({ add: ["deleted"] })).status, 400);
  for (const add of ["shirt", [7], [""], ["a\nb"], ["x".repeat(513)]]) assert.equal((await change({ add })).status, 400);
  assert.equal((await request("/unknown/pieces", "POST", { add: ["shirt"] })).status, 404);
});

test("a piece deleted from the wardrobe can still be ticked and removed", async (t) => {
  const { root, request, create } = await startApi(t);
  const { id } = await create();
  await request(`/${id}/pieces`, "POST", { add: ["shirt", "jeans"] });
  await writeFile(path.join(root, "library.json"), JSON.stringify([{ id: "jeans" }, { id: "boots" }]));
  assert.equal((await request(`/${id}/pieces/shirt`, "PATCH", { packed: true })).status, 200);
  const saved = await request(`/${id}/pieces`, "POST", { add: ["boots"], remove: ["shirt"] });
  assert.deepEqual(saved.value.suitcase.pieces.map((piece) => piece.itemId), ["jeans", "boots"]);
});

test("a tick answers with the piece only, is idempotent and does not touch updatedAt", async (t) => {
  const { request, create, stored } = await startApi(t);
  const { id } = await create();
  await request(`/${id}/pieces`, "POST", { add: ["shirt", ODD_ID] });
  const [{ updatedAt }] = await stored();
  for (let round = 0; round < 2; round += 1) {
    assert.deepEqual(await request(`/${id}/pieces/${encodeURIComponent(ODD_ID)}`, "PATCH", { packed: true }), { status: 200, value: { itemId: ODD_ID, packed: true } });
  }
  assert.deepEqual((await stored())[0].pieces, [{ itemId: "shirt", packed: false }, { itemId: ODD_ID, packed: true }]);
  assert.equal((await stored())[0].updatedAt, updatedAt);
  assert.equal((await request(`/${id}/pieces/shirt`, "PATCH", { packed: "yes" })).status, 400);
  assert.equal((await request(`/${id}/pieces/jeans`, "PATCH", { packed: true })).status, 404);
  assert.equal((await request("/unknown/pieces/shirt", "PATCH", { packed: true })).status, 404);
  assert.equal((await request(`/${id}/pieces/%E0%A4%A`, "PATCH", { packed: true })).status, 400);
});

test("ticks racing a picker save all survive", async (t) => {
  const items = Array.from({ length: 12 }, (_, index) => ({ id: `piece-${index}` }));
  const { request, create, stored } = await startApi(t, { library: items });
  const { id } = await create();
  const first = items.slice(0, 8).map((item) => item.id);
  await request(`/${id}/pieces`, "POST", { add: first });
  const results = await Promise.all([
    ...first.slice(1).map((itemId) => request(`/${id}/pieces/${itemId}`, "PATCH", { packed: true })),
    request(`/${id}/pieces`, "POST", { add: ["piece-8", "piece-9"], remove: ["piece-0"] }),
  ]);
  assert.ok(results.every((result) => result.status === 200));
  const { pieces } = (await stored())[0];
  assert.deepEqual(pieces, [...first.slice(1).map((itemId) => ({ itemId, packed: true })), { itemId: "piece-8", packed: false }, { itemId: "piece-9", packed: false }]);
});

test("limits: suitcases and pieces", async (t) => {
  const items = Array.from({ length: SUITCASE_MAX_PIECES + 1 }, (_, index) => ({ id: `piece-${index}` }));
  const { file, request, create } = await startApi(t, { library: items });
  const { id } = await create();
  const ids = items.map((item) => item.id);
  assert.equal((await request(`/${id}/pieces`, "POST", { add: ids })).status, 400);
  assert.equal((await request(`/${id}/pieces`, "POST", { add: ids.slice(1) })).status, 200);
  assert.equal((await request(`/${id}/pieces`, "POST", { add: [ids[0]] })).status, 400);
  assert.equal((await request(`/${id}/pieces`, "POST", { add: [ids[0]], remove: [ids[1]] })).status, 200);
  const at = "2026-12-29T10:00:00.000Z";
  await writeFile(file, JSON.stringify(Array.from({ length: SUITCASES_MAX }, (_, index) => ({ id: `s-${index}`, title: "Trip", createdAt: at, updatedAt: at, pieces: [] }))));
  assert.equal((await request("", "POST", { title: "One more" })).status, 400);
});

test("newest first, wrong methods and unknown paths refused, neighbours left alone", async (t) => {
  const { file, request } = await startApi(t);
  const at = (day) => `2026-12-${day}T10:00:00.000Z`;
  await writeFile(file, JSON.stringify(["10", "20", "15"].map((day) => ({ id: day, title: day, createdAt: at(day), updatedAt: at(day), pieces: [] }))));
  assert.deepEqual((await request("")).value.map((suitcase) => suitcase.id), ["20", "15", "10"]);
  assert.equal((await request("", "PUT", {})).status, 405);
  assert.equal((await request("/10")).status, 405);
  assert.equal((await request("/10/pieces")).status, 405);
  assert.equal((await request("/10/other", "POST", {})).status, 404);
  assert.equal((await request("-other")).status, 404);
});

test("a damaged catalog is reported and never overwritten", async (t) => {
  const { file, request } = await startApi(t);
  await writeFile(file, "[{ broken");
  assert.equal((await request("")).status, 409);
  assert.equal((await request("", "POST", { title: "Lisbon" })).status, 409);
  assert.equal(await readFile(file, "utf8"), "[{ broken");
});

test("archive maintenance answers 503", async (t) => {
  const { root, request } = await startApi(t);
  await withArchiveMaintenance(root, async () => {
    const refused = await request("", "POST", { title: "Lisbon" });
    assert.equal(refused.status, 503);
    assert.equal(refused.value.error.code, "archive_maintenance");
  });
  assert.equal((await request("", "POST", { title: "Lisbon" })).status, 201);
});

test("the archive validator checks suitcases.json", async (t) => {
  const root = await tempDir(t);
  await seedBackupArchive(root, { decoys: false });
  const at = "2026-12-29T10:00:00.000Z";
  const valid = { id: "s", title: "Lisbon", createdAt: at, updatedAt: at, pieces: [{ itemId: "item-a", packed: true }] };
  const check = async (value) => {
    await writeFile(path.join(root, "suitcases.json"), typeof value === "string" ? value : JSON.stringify(value));
    return (await validateArchive(root, await buildArchiveInventory(root))).valid;
  };
  assert.equal(await check([]), true);
  assert.equal(await check([valid]), true);
  for (const change of [
    { id: "" }, { title: 3 }, { title: "x".repeat(121) }, { createdAt: undefined }, { pieces: undefined }, { notes: "extra" },
    { pieces: [{ itemId: "item-a" }] }, { pieces: [{ itemId: "item-a", packed: 1 }] }, { pieces: [{ itemId: "item-a", packed: true, quantity: 2 }] },
    { pieces: [{ itemId: "item-a", packed: true }, { itemId: "item-a", packed: false }] },
  ]) assert.equal(await check([{ ...valid, ...change }]), false, JSON.stringify(change));
  assert.equal(await check(""), false);
  assert.equal(await check({}), false);
});

test("suitcases travel in a local backup and in import-data; without any there is no file", async (t) => {
  const base = await tempDir(t);
  const roundTrip = async (name, suitcases) => {
    const source = path.join(base, name, "source");
    await seedBackupArchive(source, { decoys: false });
    if (suitcases) await writeFile(path.join(source, "suitcases.json"), JSON.stringify(suitcases));
    const zip = path.join(base, name, "backup.zip");
    await exportBackupToFile({ dataDir: source, to: zip });
    const extracted = path.join(base, name, "extracted");
    await extractBackupData(zip, extracted);
    const target = path.join(base, name, "target", "data");
    await importDataFolder({ from: extracted, to: target });
    return path.join(target, "suitcases.json");
  };
  const at = "2026-12-29T10:00:00.000Z";
  const suitcases = [{ id: "s", title: "Lisbon", createdAt: at, updatedAt: at, pieces: [{ itemId: "item-a", packed: true }, { itemId: "item-b", packed: false }] }];
  assert.deepEqual(JSON.parse(await readFile(await roundTrip("with", suitcases), "utf8")), suitcases);
  await assert.rejects(stat(await roundTrip("without", null)), { code: "ENOENT" });
});
