#!/usr/bin/env node
/**
 * Measures the standalone server: startup, API latency (p50/p95), a gallery's
 * worth of images over the six connections a browser opens, transferred bytes
 * and memory. No AI, no provider keys, never a real archive.
 *
 *   node docs/screenshots/neumorphic/seed.mjs <dir> [--many 284]
 *   node scripts/server-bench.mjs --data <dir> [--root <checkout>] [--dist <dir>]
 *     [--starts 5] [--samples 40] [--json <file>]
 *
 * --root measures another checkout (a base worktree) with the same script and
 * the same data. The archive is copied first, so the seed is never written to.
 */
import { execFile, spawn } from "node:child_process";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const run = promisify(execFile);
const beganAt = performance.now();
const { values } = parseArgs({ options: {
  data: { type: "string" }, root: { type: "string" }, dist: { type: "string" },
  starts: { type: "string", default: "5" }, samples: { type: "string", default: "40" }, json: { type: "string" },
} });
if (!values.data) { console.error("usage: node scripts/server-bench.mjs --data <seeded dir> [--root <checkout>] [--dist <dir>] [--starts N] [--samples N] [--json <file>]"); process.exit(2); }
const root = path.resolve(values.root || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const dist = path.resolve(values.dist || path.join(root, "dist"));
const starts = Number(values.starts);
const samples = Number(values.samples);

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/(_API_KEY(_TEST|_PROD)?|^AI_PROVIDER|^WARDROBE_|^OPENAI_|^GEMINI_|^OPENROUTER_|^MINIMAX_)/.test(name)));

const percentile = (list, p) => { const sorted = [...list].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]; };
const round = (value, digits = 1) => Number(value.toFixed(digits));

async function start(dataDir, cacheDir) {
  const began = performance.now();
  const child = spawn(process.execPath, [path.join(root, "scripts", "server.mjs"), "--port", "0", "--data-dir", dataDir, "--cache-dir", cacheDir, "--dist", dist, "--watch-stdin", "on"], { cwd: root, env, stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  const failed = new Promise((_, reject) => child.once("error", reject));
  child.stderr.on("data", (chunk) => { output += chunk; });
  const port = await Promise.race([failed, new Promise((resolve, reject) => {
    child.once("exit", (code) => reject(new Error(`server exited ${code}: ${output}`)));
    child.stdout.on("data", (chunk) => { output += chunk; if (/^READY\r?$/m.test(output)) resolve(Number(output.match(/listening on http:\/\/[^\s]+:(\d+)/)[1])); });
  })]);
  const readyMs = performance.now() - began;
  const stop = () => new Promise((resolve) => { child.removeAllListeners("exit"); child.once("exit", resolve); child.stdin.end(); });
  return { child, port, readyMs, stop };
}

async function memoryMb(pid) {
  if (process.platform === "win32") {
    const { stdout } = await run("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"]);
    const cells = stdout.trim().split('","');
    return round(Number(cells.at(-1).replace(/\D/g, "")) / 1024, 0);
  }
  const { stdout } = await run("ps", ["-o", "rss=", "-p", String(pid)]);
  return round(Number(stdout) / 1024, 0);
}

const agent = new http.Agent({ keepAlive: true, maxSockets: 6 });
function get(port, url, headers = {}) {
  const began = performance.now();
  return new Promise((resolve, reject) => {
    http.get({ port, host: "127.0.0.1", path: url, agent, headers: { "Accept-Encoding": "gzip, br", ...headers } }, (res) => {
      let bytes = 0;
      const chunks = [];
      res.on("data", (chunk) => { bytes += chunk.length; chunks.push(chunk); });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, bytes, ms: performance.now() - began, body: () => Buffer.concat(chunks) }));
      res.on("error", reject);
    }).on("error", reject);
  });
}

// At most `count` samples or `budgetMs`, whichever ends first (never fewer than
// ten): a slow build is still measured, without the run taking minutes.
async function latency(port, url, count = samples, budgetMs = 1500) {
  const times = [];
  const began = performance.now();
  let last;
  while (times.length < count && (times.length < 10 || performance.now() - began < budgetMs)) { last = await get(port, url); times.push(last.ms); }
  return { status: last.status, p50: round(percentile(times, 0.5)), p95: round(percentile(times, 0.95)), bytes: last.bytes, encoding: last.headers["content-encoding"] || "-" };
}

async function burst(port, urls) {
  const began = performance.now();
  const results = await Promise.all(urls.map((url) => get(port, url)));
  const failed = results.filter((result) => result.status !== 200).length;
  return { requests: urls.length, failed, ms: round(performance.now() - began, 0), bytes: results.reduce((sum, result) => sum + result.bytes, 0) };
}

const work = await mkdtemp(path.join(tmpdir(), "wardrobe-server-bench-"));
let running;
try {
  const dataDir = path.join(work, "archive");
  const cacheDir = path.join(work, "cache");
  await cp(path.resolve(values.data), dataDir, { recursive: true, filter: (source) => path.basename(source) !== ".archive-control" });

  const readyTimes = [];
  for (let i = 0; i < starts; i += 1) {
    const server = await start(dataDir, cacheDir);
    readyTimes.push(server.readyMs);
    await server.stop();
  }
  running = await start(dataDir, cacheDir);
  const { port, child } = running;
  const report = { root, startupMs: { p50: round(percentile(readyTimes, 0.5), 0), min: round(Math.min(...readyTimes), 0), max: round(Math.max(...readyTimes), 0) }, idleMemoryMb: await memoryMb(child.pid), latency: {}, bursts: {} };

  const index = (await get(port, "/", { "Accept-Encoding": "identity" })).body().toString("utf8");
  const assets = [...index.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
  const library = JSON.parse(await readFile(path.join(dataDir, "library.json"), "utf8"));
  const images = library.map((item) => `/api/${item.image.replace(/^imported\//, "import/library/")}?archiveGeneration=1`);
  const photo = (await readdir(path.join(dataDir, "outfits-assets")))[0];
  const paths = ["/", ...assets, "/api/health", "/api/browser-state", "/api/import/wardrobe", "/api/outfits", "/api/outfits/index", "/api/preferences/wear", "/api/suitcases", "/api/import/jobs", images[0], `/api/outfits/assets/${photo}`];
  for (const url of paths) report.latency[url.split("?")[0].replace(/(import|[a-f0-9]{8})-[a-f0-9-]{27,}[\w-]*/, "<id>")] = await latency(port, url);
  const season = (await readdir(path.join(dist, "seasons")).catch(() => [])).find((name) => /\.(png|jpe?g|webp)$/.test(name));
  if (season) report.latency["/_ipx (repeated)"] = await latency(port, `/_ipx/w_640,q_80/seasons/${season}`, Math.min(samples, 12));

  report.bursts.api = await burst(port, ["/api/browser-state", "/api/import/config", "/api/import/wardrobe", "/api/outfits/index", "/api/preferences/wear", "/api/import/mode", "/api/import/jobs", "/api/color-profile/status"]);
  const gallery = Array.from({ length: 120 }, (_, i) => images[i % images.length].replace("=1", `=1&n=${i}`));
  report.bursts.gallery = await burst(port, gallery);
  report.loadedMemoryMb = await memoryMb(child.pid);
  if (values.json) await writeFile(values.json, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`root     ${root}`);
  console.log(`startup  p50 ${report.startupMs.p50} ms (${report.startupMs.min}-${report.startupMs.max}, ${starts} starts)`);
  console.log(`memory   ${report.idleMemoryMb} MB idle, ${report.loadedMemoryMb} MB after the run`);
  console.table(report.latency);
  console.table(report.bursts);
  console.log(`measured in ${round((performance.now() - beganAt) / 1000)} s`);
} finally {
  agent.destroy();
  await running?.stop();
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
