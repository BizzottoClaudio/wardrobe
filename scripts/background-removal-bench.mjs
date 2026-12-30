#!/usr/bin/env node
/**
 * Time and memory of the background-removal model, one process per run, with
 * the session options the app uses and with onnxruntime's defaults. Images are
 * drawn here; the model (~490 MB) is read from --cache and downloaded there if
 * missing.
 *
 *   node scripts/background-removal-bench.mjs --cache <dir> [--pairs 2]
 *
 * Runs alternate between the two settings. `pixels` is the hash of the result:
 * equal hashes mean identical images.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import sharp from "sharp";
import { BACKGROUND_REMOVAL_MODEL, BACKGROUND_REMOVAL_OPTIONS, configureTransformersCache } from "./import-job-api.mjs";

const { values } = parseArgs({ options: { cache: { type: "string" }, pairs: { type: "string", default: "2" }, run: { type: "string" } } });
if (!values.cache) { console.error("usage: node scripts/background-removal-bench.mjs --cache <dir> [--pairs N]"); process.exit(2); }

const garment = (width, height, floor, cloth) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 900 1200"><rect width="900" height="1200" fill="${floor}"/><path d="M0 300 H900 M0 700 H900 M300 0 V1200 M640 0 V1200" stroke="#0002" stroke-width="6"/><path d="M250 250 L380 180 Q450 240 520 180 L650 250 L760 460 L650 510 L620 430 L620 960 L280 960 L280 430 L250 510 L140 460 Z" fill="${cloth}"/></svg>`);
const IMAGES = [garment(900, 1200, "#c9b79c", "#28507a"), garment(1400, 1000, "#8a8f94", "#b3402e")];

if (values.run) {
  const transformers = await import("@huggingface/transformers");
  configureTransformersCache(transformers, path.resolve(values.cache));
  const options = values.run === "app" ? structuredClone(BACKGROUND_REMOVAL_OPTIONS) : { dtype: BACKGROUND_REMOVAL_OPTIONS.dtype };
  const loading = performance.now();
  const segmenter = await transformers.pipeline("background-removal", BACKGROUND_REMOVAL_MODEL, options);
  const loadMs = performance.now() - loading;
  const imageMs = [];
  const hash = createHash("sha256");
  for (const svg of IMAGES) {
    const png = await sharp(svg).png().toBuffer();
    const began = performance.now();
    const result = await segmenter(new Blob([png]));
    imageMs.push(Math.round(performance.now() - began));
    hash.update(await result.toSharp().raw().toBuffer());
  }
  console.log(JSON.stringify({ options: values.run, loadMs: Math.round(loadMs), imageMs: imageMs.join(" / "), memoryAfterMb: Math.round(process.memoryUsage().rss / 1048576), peakMb: Math.round(process.resourceUsage().maxRSS / 1024), pixels: hash.digest("hex").slice(0, 16) }));
  process.exit(0);
}

const rows = [];
for (let pair = 0; pair < Number(values.pairs); pair += 1) {
  for (const run of pair % 2 ? ["app", "default"] : ["default", "app"]) {
    const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), "--cache", values.cache, "--run", run]);
    rows.push(JSON.parse(stdout.trim().split("\n").at(-1)));
  }
}
console.table(rows);
