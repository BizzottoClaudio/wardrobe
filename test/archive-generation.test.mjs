import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, it } from "node:test";
import sharp from "sharp";
import { buildArchiveInventory, inspectArchiveCatalogs, prepareArchiveDirectory, readReferenceBytes, validateArchive } from "../scripts/archive-store.mjs";
import { wardrobeImportApi } from "../scripts/import-job-api.mjs";
import { migrateDataDirectory } from "../scripts/wardrobe-data.mjs";
import { archiveImageSource } from "../src/archive-image-source.js";
import { createBrowserStateClient } from "../src/browser-state.js";

const roots = new Set();
const root = path.resolve(".");

async function tempRoot() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "wardrobe-generation-"));
  roots.add(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all([...roots].map((directory) => rm(directory, { recursive: true, force: true })));
  roots.clear();
});

async function seedArchive(directory, { id = null, generation = 1, preferences = { version: 1, signals: [] } } = {}) {
  await mkdir(directory, { recursive: true });
  const catalogs = {
    "library.json": id ? [{ id }] : [],
    "outfits.json": [],
    "inspo.json": [],
    "wishlist.json": [],
    "cheat-sheets.json": [],
    "preferences.json": preferences,
    "color-profile.json": null,
    "browser-state.json": {
      version: 1, archiveGeneration: generation, revision: 1, migrationSealed: true,
      migratedFields: ["itemEdits", "deletedIds", "colorProfile", "declutterKeptIds", "dismissedNudges", "modelTier", "onboardingDismissed", "wornToday"],
      declutterKeptIds: [], dismissedNudges: [], modelTier: "standard", onboardingDismissed: false,
      wornToday: { day: "", ids: [] },
    },
    "archive-metadata.json": { schemaVersion: 1, archiveGeneration: generation, referenceSources: {} },
    "ai-mode.json": { mode: "prod" },
  };
  for (const [name, value] of Object.entries(catalogs)) await writeFile(path.join(directory, name), `${JSON.stringify(value)}\n`);
  return catalogs;
}

async function requestPlugin(plugin, url, method = "GET", value) {
  let middleware;
  plugin.configureServer({ middlewares: { use(handler) { middleware = handler; } } });
  assert.ok(middleware);
  const request = Readable.from(value === undefined ? [] : [Buffer.from(JSON.stringify(value))]);
  request.url = url;
  request.method = method;
  request.headers = { origin: "http://localhost" };
  const response = {
    statusCode: 200,
    headers: {},
    setHeader(name, content) { this.headers[name.toLowerCase()] = content; },
    end(value = "") { this.body = Buffer.isBuffer(value) ? value : Buffer.from(value); },
  };
  await middleware(request, response, () => { response.statusCode = 404; response.end(); });
  return { status: response.statusCode, value: JSON.parse(response.body.toString("utf8")) };
}

it("skips startup migration without normalizing a JSON-valid but malformed user catalog", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  await seedArchive(dataDir);
  const invalidLibrary = Buffer.from('[{"id":"legacy-item","variants":17}]\n');
  await writeFile(path.join(dataDir, "library.json"), invalidLibrary);
  assert.deepEqual(await inspectArchiveCatalogs(dataDir), { valid: false, invalidCatalogs: ["library.json"], busyCatalogs: [] });

  const migration = await migrateDataDirectory(dataDir);
  assert.equal(migration.skipped, true);
  assert.deepEqual(await readFile(path.join(dataDir, "library.json")), invalidLibrary);
});

it("changes same-path media cache keys by generation and rejects stale browser-state replies", async () => {
  const oldUrl = archiveImageSource("outfit-images/look.png", 7);
  const newUrl = archiveImageSource("outfit-images/look.png", 8);
  assert.equal(oldUrl, "/api/archive/assets/outfit-images/look.png?archiveGeneration=7");
  assert.equal(newUrl, "/api/archive/assets/outfit-images/look.png?archiveGeneration=8");
  assert.notEqual(oldUrl, newUrl, "same-path restored bytes receive a different browser and IPX cache key");
  assert.equal(archiveImageSource("/api/import/library/item.png?variant=front", 12), "/api/import/library/item.png?variant=front&archiveGeneration=12");
  assert.equal(archiveImageSource("/outfit-images/look.png", 12), "/api/archive/assets/outfit-images/look.png?archiveGeneration=12", "public-style aliases use a generation-keyed archive route instead of losing the key in IPX normalization");
  assert.equal(archiveImageSource("/public/brand-mark.svg", 12), "/public/brand-mark.svg");

  let releaseOldReply;
  const laterState = { archiveGeneration: 3, revision: 1, migrationSealed: true, migratedFields: [] };
  const windowMock = {
    addEventListener() {},
    setInterval() { return 1; },
    document: { visibilityState: "visible", addEventListener() {} },
  };
  let migrationCalls = 0;
  const client = createBrowserStateClient({
    getWindow: () => windowMock,
    request: (url) => {
      if (url === "/api/browser-state/migrate") {
        migrationCalls += 1;
        return Promise.resolve({ state: { ...laterState, archiveGeneration: migrationCalls === 1 ? 1 : 3 } });
      }
      return new Promise((resolve) => { releaseOldReply = () => resolve({ archiveGeneration: 2, revision: 99 }); });
    },
  });
  await client.ensureReady();
  const oldReply = client.refresh();
  await new Promise((resolve) => setImmediate(resolve));
  await client.bootstrap();
  releaseOldReply();
  await oldReply;
  assert.equal(client.getSnapshot().state.archiveGeneration, 3);
  assert.equal(client.getSnapshot().state.revision, 1);
});

it("blocks CLI backfill reviews prepared before the current archive generation", async () => {
  const run = (script, dataDir, args = []) => spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, WARDROBE_DATA_DIR: dataDir }, timeout: 20_000,
  });
  for (const script of ["backfill-garment-parts.mjs", "backfill-item-dates.mjs"]) {
    const dataDir = path.join(await tempRoot(), script.replaceAll(".", "-"));
    await seedArchive(dataDir, { generation: 1 });
    await writeFile(path.join(dataDir, "library.json"), JSON.stringify([{
      id: "dress", name: "Evening dress", part: "upperbody",
    }]) + "\n");
    await mkdir(path.join(dataDir, "imported"), { recursive: true });
    await writeFile(path.join(dataDir, "imported", "dress-garment.png"), Buffer.from("backfill timestamp fixture"));
    const report = run(script, dataDir);
    assert.equal(report.status, 0, script + " report failed: " + report.stderr);
    const reviewFile = path.join(dataDir, script === "backfill-garment-parts.mjs"
      ? "backfill-garment-parts.review.json" : "backfill-item-dates.review.json");
    assert.equal(JSON.parse(await readFile(reviewFile, "utf8")).provenanceGeneration, 1);
    const metadata = JSON.parse(await readFile(path.join(dataDir, "archive-metadata.json"), "utf8"));
    await writeFile(path.join(dataDir, "archive-metadata.json"), JSON.stringify({ ...metadata, archiveGeneration: 2 }) + "\n");
    const before = await readFile(path.join(dataDir, "library.json"));
    const apply = run(script, dataDir, ["--apply"]);
    assert.notEqual(apply.status, 0, script + " accepted a generation-1 review after restore");
    assert.match(apply.stderr + apply.stdout, /no archive-generation provenance|stale/i);
    assert.deepEqual(await readFile(path.join(dataDir, "library.json")), before);
  }
});

it("keeps canonical restored references ahead of stale external bootstrap settings", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const externalPath = path.join(rootDir, "old-model.png");
  const canonical = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#12a34a" } }).png().toBuffer();
  const staleExternal = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#1234ab" } }).png().toBuffer();
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(dataDir, "model-reference.png"), canonical);
  await writeFile(path.join(dataDir, "archive-metadata.json"), `${JSON.stringify({ schemaVersion: 1, archiveGeneration: 2, referenceSources: {} })}\n`);
  await writeFile(externalPath, staleExternal);
  const setting = (name, fallback = "") => name === "WARDROBE_MODEL_REFERENCE" ? externalPath : fallback;
  const reference = await readReferenceBytes({ root: rootDir, dataDir, setting });
  assert.deepEqual(reference.data, canonical);
  await prepareArchiveDirectory({ root: rootDir, dataDir, setting });
  assert.deepEqual(await readFile(path.join(dataDir, "model-reference.png")), canonical);
});

it("keeps restored canonical JPEG references and deliberate reference absence over stale external paths", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const externalPath = path.join(rootDir, "old-model.png");
  const restoredJpeg = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#12a34a" } }).jpeg().toBuffer();
  const staleExternal = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#1234ab" } }).png().toBuffer();
  const setting = (name, fallback = "") => name === "WARDROBE_MODEL_REFERENCE" ? externalPath : fallback;
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(dataDir, "archive-metadata.json"), `${JSON.stringify({ schemaVersion: 1, archiveGeneration: 2, referenceSources: {} })}\n`);
  await writeFile(path.join(dataDir, "model-reference.jpg"), restoredJpeg);
  await writeFile(externalPath, staleExternal);

  assert.deepEqual((await readReferenceBytes({ root: rootDir, dataDir, setting })).data, restoredJpeg);
  await prepareArchiveDirectory({ root: rootDir, dataDir, setting });
  await assert.rejects(readFile(path.join(dataDir, "model-reference.png")), { code: "ENOENT" });
  await assert.rejects(readFile(path.join(dataDir, "originals")), { code: "ENOENT" });

  const withoutReferenceDir = path.join(rootDir, "without-reference");
  await mkdir(withoutReferenceDir, { recursive: true });
  await writeFile(path.join(withoutReferenceDir, "archive-metadata.json"), `${JSON.stringify({ schemaVersion: 1, archiveGeneration: 3, referenceSources: {} })}\n`);
  assert.equal(await readReferenceBytes({ root: rootDir, dataDir: withoutReferenceDir, setting }), null);
  await prepareArchiveDirectory({ root: rootDir, dataDir: withoutReferenceDir, setting });
  await assert.rejects(readFile(path.join(withoutReferenceDir, "model-reference.png")), { code: "ENOENT" });
  await assert.rejects(readFile(path.join(withoutReferenceDir, "originals")), { code: "ENOENT" });
});

it("aligns shared browser-state validation with the API's supported legacy revision and migration markers", async () => {
  const dataDir = path.join(await tempRoot(), "browser-state");
  await seedArchive(dataDir, { generation: 2 });
  const file = path.join(dataDir, "browser-state.json");
  const state = JSON.parse(await readFile(file, "utf8"));
  delete state.revision;
  await writeFile(file, JSON.stringify(state) + "\n");
  const inventory = await buildArchiveInventory(dataDir);
  assert.equal((await validateArchive(dataDir, inventory)).valid, true, "revisionless supported legacy state stays valid");
  const { readBrowserState } = await import("../scripts/browser-state-api.mjs");
  assert.equal((await readBrowserState(dataDir)).revision, 0);

  state.migratedFields = ["invalid-user-marker"];
  await writeFile(file, JSON.stringify(state) + "\n");
  assert.equal((await validateArchive(dataDir, await buildArchiveInventory(dataDir))).valid, false);
  await assert.rejects(readBrowserState(dataDir), /migration marker is invalid/);
});

it("quarantines stale web review jobs before startup replay and rejects later approval", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const catalogs = await seedArchive(dataDir, { generation: 2 });
  const jobId = randomUUID();
  const jobDir = path.join(dataDir, "jobs", jobId);
  await mkdir(jobDir, { recursive: true });
  const job = {
    id: jobId, status: "complete", provenanceGeneration: 1, metadata: { name: "Old review" },
    stages: {
      crop: { status: "approved", decision: "approved" },
      garment: { status: "approved", decision: "approved", attempts: 1, assetUrl: `/api/import/assets/${jobId}/garment-1.png` },
    },
    internal: { originalFile: "original.png", cropFile: "crop.png", sourceOriginal: "originals/old-source.png" },
  };
  await writeFile(path.join(jobDir, "garment-1.png"), Buffer.from("old generated asset"));
  await writeFile(path.join(jobDir, "job.json"), `${JSON.stringify(job)}\n`);

  const plugin = wardrobeImportApi({ env: { WARDROBE_DATA_DIR: "data" } });
  await plugin.configResolved({ root: rootDir });
  assert.deepEqual(JSON.parse(await readFile(path.join(dataDir, "library.json"), "utf8")), catalogs["library.json"]);
  const quarantined = JSON.parse(await readFile(path.join(jobDir, "job.json"), "utf8"));
  assert.equal(quarantined.status, "stale");
  assert.equal(quarantined.staleReason, "archive_generation_changed");
  assert.equal(quarantined.stages.garment.status, "approved");

  const response = await requestPlugin(plugin, `/api/import/jobs/${jobId}/stages/garment/approve`, "POST", {});
  assert.equal(response.status, 409);
  assert.deepEqual(JSON.parse(await readFile(path.join(dataDir, "library.json"), "utf8")), catalogs["library.json"]);
});
