import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ArchiveMaintenanceError, LEASE_LINGER_MS, clearStaleLeases, drainArchiveWriters, lingerArchiveLeases, withArchiveMaintenance, withArchiveWriteLease } from "../scripts/archive-coordinator.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const coordinatorUrl = pathToFileURL(path.join(repoRoot, "scripts", "archive-coordinator.mjs")).href;
const serverScript = path.join(repoRoot, "scripts", "server.mjs");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function makeData(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), "wardrobe-shared-lease-"));
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const dataDir = path.join(base, "data");
  await mkdir(dataDir);
  return { base, dataDir, leases: path.join(dataDir, ".archive-control", "leases") };
}
const leaseFiles = async (dir) => (await readdir(dir).catch(() => [])).filter((name) => name.endsWith(".json"));
const record = (pid, owner = randomUUID()) => ({ owner, text: JSON.stringify({ kind: "writer", pid, owner, createdAt: Date.now(), generation: null }) });

function cleanEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(AI_PROVIDER|OPENAI_|OPENROUTER_|GEMINI_|MINIMAX_|WARDROBE_)/.test(key)));
}
function exitOf(child) {
  return new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
}

test("overlapping writers share one lease file, which stays until the last one ends", async (t) => {
  const { dataDir, leases } = await makeData(t);
  const gates = Array.from({ length: 5 }, () => Promise.withResolvers());
  let entered = 0;
  const runs = gates.map((gate) => withArchiveWriteLease(dataDir, () => { entered += 1; return gate.promise; }));
  while (entered < gates.length) await sleep(2);
  const [name, ...others] = await leaseFiles(leases);
  assert.ok(name);
  assert.deepEqual(others, []);
  for (const gate of gates.slice(1)) gate.resolve();
  await Promise.all(runs.slice(1));
  assert.deepEqual(await leaseFiles(leases), [name], "one writer still runs");
  gates[0].resolve();
  await runs[0];
  assert.deepEqual(await leaseFiles(leases), [], "without a server the lease goes with its last writer");
});

test("nobody joins the lease once a maintenance is waiting, and the maintenance waits for its writers", async (t) => {
  const { dataDir } = await makeData(t);
  const gate = Promise.withResolvers();
  let writing = false;
  const writer = withArchiveWriteLease(dataDir, async () => { writing = true; await gate.promise; writing = false; });
  while (!writing) await sleep(2);
  let overlapped = null;
  const maintenance = withArchiveMaintenance(dataDir, () => { overlapped = writing; });
  while (!existsSync(path.join(dataDir, ".archive-control", "maintenance.json"))) await sleep(2);
  await assert.rejects(withArchiveWriteLease(dataDir, () => assert.fail("joined during a maintenance")), ArchiveMaintenanceError);
  assert.equal(overlapped, null);
  gate.resolve();
  await Promise.all([writer, maintenance]);
  assert.equal(overlapped, false);
  await withArchiveWriteLease(dataDir, () => {});
});

test("a server's lease lingers, but a maintenance and a shutdown do not wait for it", async (t) => {
  const { dataDir, leases } = await makeData(t);
  lingerArchiveLeases(dataDir);
  await withArchiveWriteLease(dataDir, () => {});
  const [first] = await leaseFiles(leases);
  assert.ok(first, "kept for the next request");
  await withArchiveWriteLease(dataDir, () => {});
  assert.deepEqual(await leaseFiles(leases), [first], "the next request reused it");
  await withArchiveMaintenance(dataDir, async () => assert.deepEqual(await leaseFiles(leases), []), { waitMs: 0 });
  await withArchiveWriteLease(dataDir, () => {});
  await drainArchiveWriters();
  assert.deepEqual(await leaseFiles(leases), [], "released by the shutdown drain");
  await withArchiveWriteLease(dataDir, () => {});
  await sleep(LEASE_LINGER_MS + 250);
  assert.deepEqual(await leaseFiles(leases), [], "released by itself");
});

test("writers never overlap the maintenance of another process", async (t) => {
  const { base, dataDir } = await makeData(t);
  const busy = path.join(dataDir, "busy");
  const script = path.join(base, "maintain.mjs");
  await writeFile(script, `
    import { rm, writeFile } from "node:fs/promises";
    import { withArchiveMaintenance } from ${JSON.stringify(coordinatorUrl)};
    for (let i = 0; i < 8; i += 1) {
      await withArchiveMaintenance(process.argv[2], async () => {
        await writeFile(process.argv[3], "x");
        await new Promise((resolve) => setTimeout(resolve, 15));
        await rm(process.argv[3], { maxRetries: 5, retryDelay: 5 });
      });
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  `);
  lingerArchiveLeases(dataDir);
  const child = spawn(process.execPath, [script, dataDir, busy], { env: cleanEnv(), stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const done = exitOf(child);
  let running = true;
  done.then(() => { running = false; });
  let admitted = 0;
  let refused = 0;
  const violations = [];
  await Promise.all(Array.from({ length: 6 }, async (_, worker) => {
    while (running) {
      try {
        await withArchiveWriteLease(dataDir, async () => {
          if (existsSync(busy)) violations.push("start");
          await sleep(worker);
          if (existsSync(busy)) violations.push("end");
        });
        admitted += 1;
      } catch (error) {
        assert.equal(error.code, "archive_maintenance");
        refused += 1;
      }
      await sleep(worker * 3);
    }
  }));
  assert.deepEqual(await done, { code: 0, signal: null }, stderr);
  assert.deepEqual(violations, []);
  assert.ok(admitted > 0 && refused > 0, `both sides ran (${admitted} admitted, ${refused} refused)`);
  await drainArchiveWriters();
});

test("clearing stale leases removes a dead process's and a reused own PID's, never a live one", async (t) => {
  const { dataDir, leases } = await makeData(t);
  assert.equal(await clearStaleLeases(dataDir), 0);
  assert.equal(existsSync(path.join(dataDir, ".archive-control")), false, "creates nothing");
  const ended = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  await exitOf(ended);
  const alive = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  t.after(() => alive.kill());
  await withArchiveWriteLease(dataDir, async () => {
    const [held] = await leaseFiles(leases);
    const dead = record(ended.pid);
    const reused = record(process.pid);
    const other = record(alive.pid);
    for (const { owner, text } of [dead, reused, other]) await writeFile(path.join(leases, `${owner}.json`), text);
    await writeFile(path.join(leases, `${randomUUID()}.json`), "not json");
    assert.equal(await clearStaleLeases(dataDir), 2);
    const left = await leaseFiles(leases);
    assert.equal(left.length, 3, "the held one, the other process's and the unreadable one");
    assert.ok(left.includes(held));
    assert.ok(left.includes(`${other.owner}.json`));
  });
});

test("a server killed while its lease lingers blocks neither a maintenance, nor import-data, nor its next start", async (t) => {
  const { base, dataDir, leases } = await makeData(t);
  await mkdir(path.join(base, "dist"));
  await writeFile(path.join(base, "dist", "index.html"), "<!doctype html><title>stub</title>");
  const source = path.join(base, "source");
  await mkdir(source);
  await writeFile(path.join(source, "library.json"), "[]\n");

  const startServer = async () => {
    const child = spawn(process.execPath, [serverScript, "--port", "0", "--root", base, "--data-dir", dataDir, "--watch-stdin", "off"], { cwd: base, env: cleanEnv(), stdio: ["ignore", "pipe", "pipe"] });
    t.after(() => child.kill("SIGKILL"));
    let output = "";
    const port = await new Promise((resolve, reject) => {
      child.once("exit", (code) => reject(new Error(`server exited with ${code}: ${output}`)));
      child.stderr.on("data", (chunk) => { output += chunk; });
      child.stdout.on("data", (chunk) => { output += chunk; if (/^READY\r?$/m.test(output)) resolve(Number(output.match(/:(\d+)\r?\n/)[1])); });
    });
    return { child, port };
  };
  const killWithLease = async () => {
    const { child, port } = await startServer();
    const ended = exitOf(child);
    await new Promise((resolve, reject) => http.get({ host: "127.0.0.1", port, path: "/api/suitcases" }, (res) => { res.resume(); res.once("end", resolve); }).once("error", reject));
    child.kill("SIGKILL");
    await ended;
    // The kill can land after the lease was released: leave what it would have left.
    if (!(await leaseFiles(leases)).length) { const left = record(child.pid); await writeFile(path.join(leases, `${left.owner}.json`), left.text); }
  };

  await killWithLease();
  await withArchiveMaintenance(dataDir, () => {}, { waitMs: 1000 });
  assert.deepEqual(await leaseFiles(leases), []);

  await killWithLease();
  const again = await startServer();
  await sleep(LEASE_LINGER_MS + 400);
  assert.deepEqual(await leaseFiles(leases), [], "the next start cleared it");
  const ended = exitOf(again.child);
  again.child.kill("SIGKILL");
  await ended;

  const left = record(again.child.pid);
  await writeFile(path.join(leases, `${left.owner}.json`), left.text);
  const importer = spawn(process.execPath, [serverScript, "import-data", "--from", source, "--to", dataDir, "--replace"], { cwd: base, env: cleanEnv(), stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  importer.stderr.on("data", (chunk) => { stderr += chunk; });
  assert.deepEqual(await exitOf(importer), { code: 0, signal: null }, stderr);
  assert.equal(await readFile(path.join(dataDir, "library.json"), "utf8"), "[]\n");
});
