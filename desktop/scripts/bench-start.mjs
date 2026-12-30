#!/usr/bin/env node
/**
 * Times the packaged sidecar from spawn to READY, on the prepared resources.
 *
 *   node desktop/scripts/bench-start.mjs [--runs 10]
 *
 * It alternates plain starts and starts with a persistent V8 code cache
 * (NODE_COMPILE_CACHE), so a busy machine slows both alike. The first pair
 * warms the disk and fills the code cache, and is not counted.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { targetFromArgv } from "./common.mjs";
import { sidecarEnv, sidecarLayout } from "./smoke-sidecar.mjs";

const runsAt = process.argv.indexOf("--runs");
const runs = runsAt > 0 ? Number(process.argv[runsAt + 1]) : 10;
const { node, serverDir, webDir } = sidecarLayout({ target: targetFromArgv(process.argv.slice(2)) });
const work = await mkdtemp(path.join(os.tmpdir(), "wardrobe-bench-start-"));

async function once(compileCache) {
  const extra = { WARDROBE_MANAGED_CONFIG: "1" };
  if (compileCache) extra.NODE_COMPILE_CACHE = path.join(work, "cache", "node-compile-cache");
  const started = performance.now();
  const child = spawn(node, [
    path.join(serverDir, "server.cjs"), "--port", "0", "--host", "127.0.0.1", "--root", serverDir, "--dist", webDir,
    "--data-dir", path.join(work, "data"), "--cache-dir", path.join(work, "cache"), "--watch-stdin", "on",
  ], { cwd: work, env: sidecarEnv(extra), stdio: ["pipe", "pipe", "ignore"] });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const elapsed = await new Promise((resolve, reject) => {
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (/^READY$/m.test(output)) resolve(performance.now() - started);
    });
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error(`the server exited with ${code} before READY`)));
  });
  child.stdin.end();
  await exited;
  return elapsed;
}

function summary(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return { minMs: Math.round(sorted[0]), medianMs: Math.round(sorted[Math.floor(sorted.length / 2)]), maxMs: Math.round(sorted.at(-1)) };
}

try {
  const plain = [];
  const cached = [];
  for (let run = 0; run <= runs; run += 1) {
    const pair = [await once(false), await once(true)];
    if (run === 0) continue;
    plain.push(pair[0]);
    cached.push(pair[1]);
  }
  console.log(JSON.stringify({ runs, plain: summary(plain), compileCache: summary(cached) }, null, 2));
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
