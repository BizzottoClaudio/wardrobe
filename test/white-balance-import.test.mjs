// The white-sheet correction inside the import: what the AI is sent, what the
// job remembers, and that the uploaded photo itself is never altered.
// Mocked AI and temporary directories only.
import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import sharp from "sharp";
import { buildGarmentPrompt, chooseChromaKey } from "../scripts/import-job-api.mjs";
import { startServer } from "../scripts/server.mjs";
import { balanceImportPhoto } from "../scripts/white-balance.mjs";
import { readWhiteBalancePreference, whiteBalanceNote, writeWhiteBalancePreference } from "../src/white-balance.js";

const execFile = promisify(execFileCallback);
const WIDTH = 480;
const HEIGHT = 640;
const ROOM = { r: 160, g: 140, b: 110 };
const detection = {
  name: "Fixture shirt", part: "upperbody", color: "#336699", secondaryColor: null,
  tags: ["fixture"], worn: true, rotationDegrees: 0,
  boundingBox: { x: 0, y: 0, width: 1000, height: 1000 },
};

const rect = (width, height, background) => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();

// A room under warm light: a dark garment and, if asked, white paper in front of it.
async function photo({ sheet = true, level = 1 } = {}) {
  const layers = [{ input: await rect(200, 380, { r: 40, g: 44, b: 60 }), left: 140, top: 140 }];
  const paper = { r: Math.min(255, 235 * level), g: Math.min(255, 215 * level), b: Math.min(255, 180 * level) };
  if (sheet) layers.push({ input: await rect(120, 170, paper), left: 60, top: 330 });
  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: ROOM } }).composite(layers).jpeg({ quality: 95 }).toBuffer();
}

async function pixel(bytes, x, y) {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = ((y * info.width) + x) * info.channels;
  return [data[offset], data[offset + 1], data[offset + 2]];
}
const spread = (values) => Math.max(...values) - Math.min(...values);

async function tempDir(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "wardrobe-white-balance-"));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}

function request(server, pathname, { method = "GET", body } = {}) {
  const host = `localhost:${server.port}`;
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: server.port, path: pathname, method, headers: { host, origin: `http://${host}`, "content-type": "application/json" } }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        let json;
        try { json = JSON.parse(buffer.toString("utf8")); } catch { /* an image */ }
        resolve({ status: res.statusCode, buffer, json });
      });
    });
    req.on("error", reject);
    if (body !== undefined) req.write(JSON.stringify(body));
    req.end();
  });
}

async function startImport(t) {
  const root = await tempDir(t);
  await mkdir(path.join(root, "dist"), { recursive: true });
  await writeFile(path.join(root, "dist", "index.html"), "<!doctype html><title>stub</title>");
  await writeFile(path.join(root, "package.json"), JSON.stringify({ name: "wardrobe", version: "9.9.9" }));
  const dataDir = path.join(root, "data");
  await mkdir(dataDir);
  await writeFile(path.join(dataDir, "model-reference.png"), await rect(60, 90, "#b08060"));

  const cutout = await sharp({ create: { width: 96, height: 96, channels: 3, background: chooseChromaKey(detection.color) } })
    .composite([{ input: await rect(60, 72, "#eeeeee"), left: 18, top: 12 }]).png().toBuffer();
  const seen = { vision: [], garment: [] };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/responses")) {
      const [text, image] = JSON.parse(options.body).input[0].content;
      seen.vision.push({ prompt: text.text, image: Buffer.from(image.image_url.split(",")[1], "base64") });
      return Response.json({ output_text: JSON.stringify({ items: [detection] }) });
    }
    if (String(url).endsWith("/images/edits")) {
      seen.garment.push({ prompt: options.body.get("prompt") });
      return Response.json({ data: [{ b64_json: cutout.toString("base64") }] });
    }
    throw new Error(`Unexpected mocked AI request: ${url}`);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(AI_PROVIDER|OPENAI_|OPENROUTER_|GEMINI_|MINIMAX_|GOOGLE_DRIVE_|CLOUDFLARE_|WARDROBE_)/.test(key)));
  const server = await startServer({ port: 0, root, dataDir, cacheDir: path.join(root, "cache"), log: () => {}, env: { ...env, AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-only-key", OPENAI_API_BASE_URL: "http://mock.invalid/v1" } });
  t.after(() => server.close());
  const upload = async (bytes, extra = {}) => {
    const response = await request(server, "/api/import/jobs", { method: "POST", body: { filename: "look.jpg", imageDataUrl: `data:image/jpeg;base64,${bytes.toString("base64")}`, ...extra } });
    assert.equal(response.status, 202, response.buffer.toString());
    return response.json.jobs[0];
  };
  return { server, seen, upload };
}

test("with white balance on, the AI and the crop get the corrected photo and the original stays as uploaded", async (t) => {
  const { server, seen, upload } = await startImport(t);
  const source = await photo();
  assert.ok(spread(await pixel(source, 400, 60)) > 40, "the room starts with a visible cast");
  const job = await upload(source, { whiteBalance: true });

  assert.equal(job.whiteBalance.applied, true);
  assert.equal(job.whiteBalance.reason, null);
  assert.equal(job.whiteBalance.gains.length, 3);
  const xs = job.whiteBalance.sheet.map(([x]) => x * WIDTH);
  const ys = job.whiteBalance.sheet.map(([, y]) => y * HEIGHT);
  assert.ok(Math.abs(Math.min(...xs) - 60) < 8 && Math.abs(Math.max(...xs) - 180) < 8, `sheet x ${xs}`);
  assert.ok(Math.abs(Math.min(...ys) - 330) < 8 && Math.abs(Math.max(...ys) - 500) < 8, `sheet y ${ys}`);

  assert.ok(spread(await pixel(seen.vision[0].image, 120, 420)) <= 4, "the vision model sees neutral paper");
  assert.match(seen.vision[0].prompt, /white sheet of paper/);
  const crop = await request(server, job.stages.crop.assetUrl);
  assert.ok(spread(await pixel(crop.buffer, 120, 420)) <= 4, "so does the crop");
  const original = await request(server, job.originalAssetUrl);
  assert.deepEqual(original.buffer, source, "the archived original is the upload, byte for byte");

  // It survives a reload of the page, and reaches the prompt that rebuilds the garment.
  assert.deepEqual((await request(server, "/api/import/jobs")).json[0].whiteBalance, job.whiteBalance);
  await request(server, `/api/import/jobs/${job.id}/stages/crop/approve`, { method: "POST", body: {} });
  let current;
  for (let attempt = 0; attempt < 500; attempt += 1) {
    current = (await request(server, `/api/import/jobs/${job.id}`)).json;
    if (["review", "failed"].includes(current.stages.garment.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(current.stages.garment.status, "review", current.stages.garment.error);
  assert.match(seen.garment[0].prompt, /Remove the paper and the hand holding it/);
});

test("without the option nothing changes, sheet or no sheet", async (t) => {
  const { seen, upload } = await startImport(t);
  const source = await photo();
  for (const extra of [{}, { whiteBalance: false }, { whiteBalance: "true" }]) {
    const job = await upload(source, extra);
    assert.equal(job.whiteBalance, null);
  }
  const expected = await sharp(source).raw().toBuffer();
  for (const call of seen.vision) {
    assert.deepEqual(await sharp(call.image).raw().toBuffer(), expected);
    assert.doesNotMatch(call.prompt, /white sheet/);
  }
  assert.doesNotMatch(buildGarmentPrompt(detection), /White sheet/);
});

test("a missing or burnt-out sheet does not stop the import", async (t) => {
  const { seen, upload } = await startImport(t);
  const missing = await upload(await photo({ sheet: false }), { whiteBalance: true });
  assert.deepEqual(missing.whiteBalance, { applied: false, reason: "not_found", gains: null, sheet: null });
  const burnt = await upload(await photo({ level: 1.5 }), { whiteBalance: true });
  assert.equal(burnt.whiteBalance.applied, false);
  assert.equal(burnt.whiteBalance.reason, "overexposed");
  assert.equal(burnt.whiteBalance.sheet.length, 4);
  assert.ok(spread(await pixel(seen.vision[0].image, 400, 60)) > 40, "the photo goes on as it was");
});

test("a failure in the correction gives the photo back", async (t) => {
  t.mock.method(console, "warn", () => {});
  const bytes = Buffer.from("not an image");
  const result = await balanceImportPhoto(bytes);
  assert.equal(result.image, bytes);
  assert.deepEqual(result.outcome, { applied: false, reason: "failed", gains: null, sheet: null });
});

test("bulk import corrects the photos only with --white-balance, and says which", async (t) => {
  const root = await tempDir(t);
  const input = path.join(root, "photos");
  await mkdir(input);
  await writeFile(path.join(input, "with.jpg"), await photo());
  await writeFile(path.join(input, "without.jpg"), await photo({ sheet: false }));
  const generated = (await rect(80, 80, "#ececec")).toString("base64");
  const preload = path.join(root, "mock-ai.mjs");
  await writeFile(preload, `
globalThis.fetch = async (input, options) => {
  const url = String(input);
  if (url.endsWith("/responses")) {
    console.log("PROMPT_MENTIONS_SHEET=" + options.body.includes("white sheet of paper"));
    return Response.json({ output_text: JSON.stringify({ items: [${JSON.stringify(detection)}] }) });
  }
  if (url.endsWith("/images/edits")) return Response.json({ data: [{ b64_json: ${JSON.stringify(generated)} }] });
  throw new Error("Unexpected test network request: " + url);
};
`);
  const env = { PATH: process.env.PATH || "", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-only-key", OPENAI_API_BASE_URL: "http://mock.invalid/v1", WARDROBE_DATA_DIR: path.join(root, "data") };
  const run = (...args) => execFile(process.execPath, ["--import", pathToFileURL(preload).href, path.resolve("scripts/bulk-import.mjs"), "--input", input, "--dry-run", "--no-modeled", ...args], { env, maxBuffer: 1024 * 1024 });

  const balanced = (await run("--white-balance")).stdout;
  assert.match(balanced, /with\.jpg — detected 1 item\(s\), colors balanced against the white sheet/);
  assert.match(balanced, /without\.jpg — detected 1 item\(s\), colors NOT balanced \(white sheet: not_found\)/);
  assert.doesNotMatch(balanced, /PROMPT_MENTIONS_SHEET=false/);
  const plain = (await run()).stdout;
  assert.doesNotMatch(plain, /balanced|PROMPT_MENTIONS_SHEET=true/);
});

test("the tray explains every outcome and remembers the choice", () => {
  assert.equal(whiteBalanceNote(null), null);
  assert.equal(whiteBalanceNote(undefined), null, "jobs from before the option");
  assert.equal(whiteBalanceNote({ applied: true }).tone, "applied");
  const texts = ["not_found", "overexposed", "too_dark", "cast_too_strong", "failed"].map((reason) => whiteBalanceNote({ applied: false, reason }).text);
  assert.equal(new Set(texts).size, texts.length);
  for (const text of texts) assert.match(text, /colors not corrected/);

  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(readWhiteBalancePreference(storage), false, "off until chosen");
  writeWhiteBalancePreference(true, storage);
  assert.equal(readWhiteBalancePreference(storage), true);
  assert.equal(readWhiteBalancePreference({ getItem() { throw new Error("blocked"); } }), false);
});
