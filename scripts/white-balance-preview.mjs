#!/usr/bin/env node
// Tries the white-sheet white balance on real photos, without importing
// anything: for each photo it writes a before/after sheet (the detected paper
// is outlined on the "before" half) and prints what was found.
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { balanceWithWhiteReference } from "./white-balance.mjs";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".avif", ".bmp", ".heic", ".heif"]);
const PREVIEW_HEIGHT = 1100;
const GAP = 16;
const PREVIEW_SUFFIX = ".wb.jpg";
const SIDES = ["right", "left", "any"];

const HELP = `Usage: node scripts/white-balance-preview.mjs --input <folder|photo> --out <folder> [options]

  --side right|left|any   half of the photo the sheet is held in (default: any)
  --exposure              also bring the sheet to the brightness of white paper

Writes <file name>.wb.jpg (before | after) for every photo and report.json to --out.
Nothing is imported and the source photos are not modified.`;

function parseArgs(argv) {
  const options = { side: "any", exposure: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--help" || flag === "-h") options.help = true;
    else if (flag === "--exposure") options.exposure = true;
    else if (["--input", "--out", "--side"].includes(flag)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
      options[flag.slice(2)] = value;
      index += 1;
    }
    else throw new Error(`Unknown option: ${flag}`);
  }
  if (!SIDES.includes(options.side)) throw new Error(`--side must be one of ${SIDES.join(", ")}`);
  return options;
}

async function listPhotos(input) {
  if ((await stat(input)).isFile()) return [input];
  const entries = await readdir(input, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) && !entry.name.endsWith(PREVIEW_SUFFIX))
    .map((entry) => path.join(input, entry.name))
    .sort();
}

async function comparison(before, after, quad) {
  const meta = await sharp(before).metadata();
  const scale = Math.min(1, PREVIEW_HEIGHT / meta.height);
  const width = Math.round(meta.width * scale);
  const height = Math.round(meta.height * scale);
  const outline = quad && Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${quad.map(([x, y]) => `${(x * width).toFixed(1)},${(y * height).toFixed(1)}`).join(" ")}" fill="none" stroke="#ff2d95" stroke-width="${Math.max(2, Math.round(height / 300))}"/></svg>`);
  const left = await sharp(before).resize(width, height).composite(outline ? [{ input: outline }] : []).png().toBuffer();
  const right = await sharp(after).resize(width, height).png().toBuffer();
  return sharp({ create: { width: (width * 2) + GAP, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: left, left: 0, top: 0 }, { input: right, left: width + GAP, top: 0 }])
    .jpeg({ quality: 88 })
    .toBuffer();
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.input || !options.out) {
    console.log(HELP);
    process.exitCode = options.help ? 0 : 2;
    return;
  }
  const photos = await listPhotos(options.input);
  if (!photos.length) throw new Error(`No photos found in ${options.input}`);
  await mkdir(options.out, { recursive: true });

  const report = [];
  for (const photo of photos) {
    const name = path.basename(photo);
    try {
      // Same normalisation as the import, so the result here is the one the import would get.
      const normalized = await sharp(photo).rotate().toColorspace("srgb").png().toBuffer();
      const result = await balanceWithWhiteReference(normalized, { side: options.side, exposure: options.exposure });
      const output = path.join(options.out, `${name}${PREVIEW_SUFFIX}`);
      await writeFile(output, await comparison(normalized, result.image, result.detection.quad));
      report.push({ file: name, applied: result.applied, reason: result.reason, confidence: result.detection.confidence ?? null, sheet: result.detection.reference?.srgb ?? null, gains: result.gains ?? null, areaShare: result.detection.areaShare ?? null, preview: output });
      const detail = result.applied
        ? `corrected  sheet rgb(${result.detection.reference.srgb.join(",")})  gains ${result.gains.map((gain) => gain.toFixed(2)).join(" / ")}  confidence ${result.detection.confidence}`
        : `unchanged  ${result.reason}${result.detection.found ? `  confidence ${result.detection.confidence}` : ""}`;
      console.log(`${name.padEnd(40)} ${detail}`);
    } catch (error) {
      report.push({ file: name, applied: false, reason: "unreadable", error: error.message });
      console.log(`${name.padEnd(40)} skipped    ${error.message}`);
    }
  }
  await writeFile(path.join(options.out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const corrected = report.filter((entry) => entry.applied).length;
  console.log(`\n${corrected} of ${report.length} corrected. Previews and report.json are in ${options.out}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
