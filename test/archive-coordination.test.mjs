import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, truncate, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, it } from "node:test";
import sharp from "sharp";
import { archiveMaintenanceStatus, createArchiveAdmissionMiddleware, withArchiveMaintenance, withArchiveWriteLease } from "../scripts/archive-coordinator.mjs";
import { inspoApi } from "../scripts/inspo-api.mjs";
import { variantApi } from "../scripts/variant-api.mjs";

const roots = new Set();
const root = path.resolve(".");

async function tempRoot() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "wardrobe-coordination-"));
  roots.add(directory);
  return directory;
}

/**
 * A path whose read blocks until `release(content)`. POSIX gets a FIFO. On
 * Windows Git's `mkfifo` succeeds but makes a file Node reads as empty at once,
 * so a named pipe stands in: reading it connects to this server and waits for
 * the content.
 */
async function blockingManifest(directory) {
  if (process.platform !== "win32") {
    const file = path.join(directory, "manifest.pipe");
    execFileSync("mkfifo", [file]);
    return { path: file, release: (content) => writeFile(file, content), close: async () => {} };
  }
  const pipe = `\\\\.\\pipe\\wardrobe-test-${randomUUID()}`;
  const server = net.createServer();
  const sockets = new Set();
  server.on("connection", (socket) => { sockets.add(socket); socket.on("close", () => sockets.delete(socket)); });
  const connection = new Promise((resolve) => server.once("connection", resolve));
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(pipe, resolve);
  });
  return {
    path: pipe,
    release: async (content) => { (await connection).end(content); },
    // close() waits for every connection, so one left open by a test that
    // failed before release() must not be able to hold it up.
    close: () => new Promise((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(() => resolve());
    }),
  };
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

it("releases the admission lease when the client hung up before it was granted", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  await seedArchive(dataDir);
  const admission = createArchiveAdmissionMiddleware(dataDir);
  const req = { url: "/api/browser-state", method: "GET", headers: {} };
  // A page reload aborts its fetches while the lease is still being acquired,
  // so the close event fires before anything can listen for it.
  const res = new EventEmitter();
  res.closed = true;
  res.destroyed = true;
  res.setHeader = () => {};
  res.end = () => {};
  let nextCalled = false;
  admission(req, res, () => { nextCalled = true; });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(await withArchiveMaintenance(dataDir, async () => "entered", { waitMs: 2_000 }), "entered");
  assert.equal(nextCalled, false, "no handler runs for a client that is already gone");
});

it("drains a real async API handler after HTTP abort before archive maintenance", async (t) => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const plugin = inspoApi({ env: { WARDROBE_DATA_DIR: "data" } });
  await plugin.configResolved({ root: rootDir });
  let handler;
  plugin.configureServer({ middlewares: { use(value) { handler = value; } } });
  const admission = createArchiveAdmissionMiddleware(dataDir);
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#4488aa" } }).png().toBuffer();
  const oldFetch = global.fetch;
  let releaseFetch;
  let fetchStarted;
  const fetchStartedPromise = new Promise((resolve) => { fetchStarted = resolve; });
  const fetchGate = new Promise((resolve) => { releaseFetch = resolve; });
  t.after(() => { global.fetch = oldFetch; });
  global.fetch = async () => {
    fetchStarted();
    await fetchGate;
    return { ok: true, headers: { get() { return "image/png"; } }, async arrayBuffer() { return png; } };
  };

  const req = Readable.from([Buffer.from(JSON.stringify({ url: "https://images.example.test/look.png" }))]);
  req.url = "/api/inspo";
  req.method = "POST";
  req.headers = { origin: "http://localhost" };
  const res = new EventEmitter();
  res.statusCode = 200;
  res.headers = {};
  res.setHeader = function setHeader(name, value) { this.headers[name.toLowerCase()] = value; };
  res.end = function end(value = "") {
    this.body = Buffer.isBuffer(value) ? value : Buffer.from(value);
    this.headersSent = true;
    this.writableEnded = true;
    this.emit("finish");
  };
  let handlerPromise;
  admission(req, res, () => { handlerPromise = handler(req, res, () => {}); });
  await fetchStartedPromise;
  res.emit("close");

  let maintenanceEntered = false;
  const maintenance = withArchiveMaintenance(dataDir, async () => { maintenanceEntered = true; });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(maintenanceEntered, false, "an aborted client cannot release the handler's real async writer promise");
  await assert.rejects(readFile(path.join(dataDir, "inspo.json")), { code: "ENOENT" });

  releaseFetch();
  await handlerPromise;
  await maintenance;
  assert.equal(maintenanceEntered, true);
  assert.equal(JSON.parse(await readFile(path.join(dataDir, "inspo.json"), "utf8")).length, 1);
});

it("treats a gate removed between contention lstat and read as an ordinary retry", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  await seedArchive(dataDir);
  const writes = await Promise.all(Array.from({ length: 32 }, (_, index) => withArchiveWriteLease(dataDir, async () => {
    await new Promise((resolve) => setTimeout(resolve, index % 3));
    return index;
  })));
  assert.deepEqual(writes.sort((a, b) => a - b), Array.from({ length: 32 }, (_, index) => index));
  assert.equal(await lstat(path.join(dataDir, ".archive-control", "gate.lock")).then(() => true, () => false), false);
});

it("rejects oversized sparse coordination controls before reading them and preserves the files", async () => {
  const temporary = await tempRoot();
  const dataDir = path.join(temporary, "data");
  const maintenance = path.join(dataDir, ".archive-control", "maintenance.json");
  const gateDataDir = path.join(temporary, "oversized-gate");
  const gate = path.join(gateDataDir, ".archive-control", "gate.lock");
  await mkdir(path.dirname(maintenance), { recursive: true });
  await mkdir(path.dirname(gate), { recursive: true });
  await writeFile(maintenance, "x");
  await truncate(maintenance, 16 * 1024 + 1);
  await writeFile(gate, "x");
  await truncate(gate, 16 * 1024 + 1);

  assert.deepEqual(await archiveMaintenanceStatus(dataDir), { active: true, error: "archive_control_invalid" });
  assert.equal((await lstat(maintenance)).size, 16 * 1024 + 1, "invalid maintenance record remains available for diagnosis");
  await assert.rejects(withArchiveWriteLease(gateDataDir, () => {}), { code: "archive_control_invalid" });
  assert.equal((await lstat(gate)).size, 16 * 1024 + 1, "oversized gate remains available for diagnosis");
});

it("holds maintenance behind the actual delayed modeled-image pipeline after its API returns 202", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const importedDir = path.join(dataDir, "imported");
  await mkdir(importedDir, { recursive: true });
  const png = await sharp({ create: { width: 24, height: 24, channels: 4, background: "#13a2e0" } }).png().toBuffer();
  await writeFile(path.join(dataDir, "model-reference.png"), png);
  await writeFile(path.join(importedDir, "coat.png"), png);
  await writeFile(path.join(dataDir, "library.json"), `${JSON.stringify([{
    id: "coat-1", name: "Coat", part: "upperbody", color: "#13a2e0", image: "imported/coat.png", thumbnail: "imported/coat.png",
    variants: [{ id: "front", name: "Front", approvalStatus: "approved", image: "imported/coat.png", cutout: { image: "imported/coat.png", status: "current" }, assetRevision: 1 }],
    defaultVariantId: "front",
  }])}\n`);

  let releaseProvider;
  let providerStarted;
  const providerWaiting = new Promise((resolve) => { providerStarted = resolve; });
  const providerGate = new Promise((resolve) => { releaseProvider = resolve; });
  const env = {
    WARDROBE_DATA_DIR: dataDir,
    WARDROBE_MODEL_REFERENCE: "data/model-reference.png",
    AI_PROVIDER: "openai", OPENAI_API_KEY: "fake-local-test-key",
    OPENAI_API_BASE_URL: "https://local-provider.invalid/v1",
    OPENAI_MODELED_MODEL: "gpt-image-1", OPENAI_MODELED_QUALITY: "medium",
  };
  const plugin = variantApi({ env });
  await plugin.configResolved({ root: rootDir });
  let route;
  plugin.configureServer({ middlewares: { use(handler) { route = handler; } } });
  const admission = createArchiveAdmissionMiddleware(dataDir);
  let maintenanceEntered = false;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url) !== "https://local-provider.invalid/v1/images/edits") throw new Error("Unexpected network request in fake provider test");
      providerStarted();
      await providerGate;
      return new Response(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const req = Readable.from([Buffer.from("{}")]);
    req.method = "POST";
    req.url = "/api/wardrobe/items/coat-1/variants/front/modeled";
    req.headers = { "content-type": "application/json" };
    const res = new EventEmitter();
    res.headersSent = false;
    res.writableEnded = false;
    res.statusCode = 200;
    res.headers = {};
    res.setHeader = (name, value) => { res.headers[name] = value; };
    res.end = (body = "") => {
      res.body = String(body);
      res.headersSent = true;
      res.writableEnded = true;
      queueMicrotask(() => res.emit("finish"));
    };
    const responseFinished = new Promise((resolve) => res.once("finish", resolve));
    admission(req, res, () => { void route(req, res, () => res.end("not found")); });
    await responseFinished;
    assert.equal(res.statusCode, 202, res.body);
    await providerWaiting;
    const maintenance = withArchiveMaintenance(dataDir, async () => {
      maintenanceEntered = true;
      const records = JSON.parse(await readFile(path.join(dataDir, "library.json"), "utf8"));
      assert.equal(records[0].variants[0].modeledStatus, "approved", "post-response pipeline writes finish before maintenance can enter");
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(maintenanceEntered, false, "maintenance waits on the real provider request and its subsequent archive writes");
    releaseProvider();
    await maintenance;
    assert.equal(maintenanceEntered, true);
  } finally {
    releaseProvider();
    globalThis.fetch = originalFetch;
  }
});

it("drains a separate CLI process lease and rejects new writers while a replacement is waiting", async () => {
  const rootDir = await tempRoot();
  const dataDir = path.join(rootDir, "data");
  const imagesDir = path.join(rootDir, "images");
  await mkdir(dataDir, { recursive: true });
  await mkdir(imagesDir, { recursive: true });
  await writeFile(path.join(dataDir, "archive-metadata.json"), JSON.stringify({ schemaVersion: 1, archiveGeneration: 4, referenceSources: {} }));
  // The CLI must block reading its manifest while it holds the lease.
  const manifest = await blockingManifest(rootDir);
  let child = null;
  try {
    child = spawn(process.execPath, [
      path.join(root, "scripts/apply-prepared-outfits.mjs"),
      "--manifest", manifest.path, "--images", imagesDir, "--repo", rootDir,
    ], { cwd: root, env: { ...process.env, WARDROBE_DATA_DIR: "data" }, stdio: ["ignore", "pipe", "pipe"] });
    const exited = new Promise((resolve) => child.once("close", (code, signal) => resolve({ code, signal })));
    let childOutput = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { childOutput += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { childOutput += chunk; });
    const leaseDir = path.join(dataDir, ".archive-control", "leases");
    let leaseFound = false;
    for (let i = 0; i < 300 && !leaseFound; i += 1) {
      const leases = await readdir(leaseDir).catch((error) => error.code === "ENOENT" ? [] : Promise.reject(error));
      // A lease is written to a `.tmp` file and renamed into place, so skip
      // those and tolerate a record that vanished or is still half written.
      for (const name of leases.filter((entry) => entry.endsWith(".json"))) {
        const record = await readFile(path.join(leaseDir, name), "utf8").then(JSON.parse).catch(() => null);
        if (record?.pid === child.pid) leaseFound = true;
      }
      if (!leaseFound) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(leaseFound, true, "CLI acquired a process-safe archive lease before reading its manifest");

    let maintenanceEntered = false;
    const maintenance = withArchiveMaintenance(dataDir, async () => { maintenanceEntered = true; });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(maintenanceEntered, false, "maintenance waits for the live CLI writer lease");
    await assert.rejects(withArchiveWriteLease(dataDir, async () => {}), { code: "archive_maintenance" });
    await manifest.release("{}");
    const exit = await exited;
    assert.equal(exit.code, 1);
    assert.match(childOutput, /Prepared outfits are stale/);
    await maintenance;
    assert.equal(maintenanceEntered, true);
  } finally {
    // A failed assertion must not leave the CLI blocked on its manifest.
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    await manifest.close();
  }
});
