// Seeds a synthetic demo archive for the neumorphic test bench. No real photos,
// no AI: every image is drawn here from SVG with the repo's `sharp`.
//
//   node docs/screenshots/neumorphic/seed.mjs <emptyDataDir> [--many N]
//   node docs/screenshots/neumorphic/seed.mjs <emptyDataDir> --heavy [--many N]   (cutouts as big as real ones)
//   node docs/screenshots/neumorphic/seed.mjs <emptyDataDir> --empty   (empty archive, onboarding dismissed)
//
// Contents (names are used by surfaces.mjs, keep them in sync):
// - pieces in white, cream and black next to colours, schema v2 with variants
//   ("Black wool coat" has three, "White poplin shirt" has a modeled photo);
// - one sold piece ("Navy oxford shirt"), so an outfit is "Out of date" and
//   Declutter has pieces set aside;
// - outfits: flat-lay worn today, with photo, generating, failed, out of date;
// - 14 days of wear history and old never-worn pieces: Declutter is unlocked;
// - two suitcases in Travel, one half packed (with a sold piece) and one empty;
// - inspo pins (full-bleed photos), wishlist pieces, one saved cheat sheet
//   with an AI version.
// --many N adds N more pieces (shapes and colours cycled) for performance runs.
// --heavy draws every image at the size a real import has (1254 px cutouts,
// 1024x1536 photos) with a fabric grain, so that a PNG weighs 1-2 MB like them.
import { createRequire } from "node:module";
import { mkdir, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const require = createRequire(new URL("../../../package.json", import.meta.url));
const sharp = require("sharp");

const args = process.argv.slice(2);
const dir = args.find((arg) => !arg.startsWith("--") && args[args.indexOf(arg) - 1] !== "--many");
const many = args.includes("--many") ? Number(args[args.indexOf("--many") + 1]) : 0;
if (!dir || !Number.isInteger(many) || many < 0) { console.error("usage: node seed.mjs <emptyDataDir> [--many N]"); process.exit(2); }
if (path.basename(path.resolve(dir)) === "data" && existsSync(path.join(path.resolve(dir), "..", "package.json"))) { console.error("refusing a repo's data/ folder"); process.exit(2); }
if (existsSync(dir) && (await readdir(dir)).length) { console.error(`${dir} is not empty`); process.exit(2); }

// Deterministic ids and dates: two seeds of the same commit give the same archive.
let counter = 0;
const uuid = () => { counter++; const h = counter.toString(16).padStart(12, "0"); return `00000000-0000-4000-8000-${h}`; };
const DAY = 86_400_000;
const empty = args.includes("--empty");
const NOW = Date.now();
const iso = (daysAgo, hour = 10) => new Date(Math.floor((NOW - daysAgo * DAY) / DAY) * DAY + hour * 3_600_000).toISOString();
const localDay = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();

// --- drawing -----------------------------------------------------------------
const shapes = {
  upperbody: (c) => `<path d="M150 80 L230 60 Q256 100 282 60 L362 80 L440 170 L390 220 L360 190 L360 440 L152 440 L152 190 L122 220 L72 170 Z" fill="${c}"/>`,
  shirt: (c) => `<path d="M150 80 L226 58 L256 110 L286 58 L362 80 L440 190 L392 226 L360 196 L360 450 L152 450 L152 196 L120 226 L72 190 Z" fill="${c}"/><path d="M256 110 L256 450" stroke="#0002" stroke-width="3"/><g fill="#0003"><circle cx="256" cy="170" r="5"/><circle cx="256" cy="240" r="5"/><circle cx="256" cy="310" r="5"/><circle cx="256" cy="380" r="5"/></g>`,
  turtleneck: (c) => `<path d="M216 40 L296 40 L300 76 L362 86 L440 180 L392 226 L360 196 L360 450 L152 450 L152 196 L120 226 L72 180 L150 86 L212 76 Z" fill="${c}"/>`,
  wholebody_up: (c) => `<path d="M150 70 L230 50 L256 120 L282 50 L362 70 L450 200 L400 470 L360 470 L360 200 L360 470 L152 470 L152 200 L112 470 L62 200 Z" fill="${c}"/><path d="M256 120 L256 470" stroke="#0003" stroke-width="4"/>`,
  coatBelted: (c) => `<path d="M150 70 L230 50 L256 120 L282 50 L362 70 L450 200 L400 470 L152 470 L112 470 L62 200 Z" fill="${c}"/><rect x="140" y="270" width="232" height="26" fill="#0004"/><path d="M256 120 L256 470" stroke="#0003" stroke-width="4"/>`,
  coatOpen: (c) => `<path d="M150 70 L230 50 L240 470 L152 470 L112 470 L62 200 Z M362 70 L282 50 L272 470 L360 470 L400 470 L450 200 Z" fill="${c}"/><rect x="240" y="90" width="32" height="380" fill="#e8dcc4"/>`,
  lowerbody: (c) => `<path d="M170 50 L342 50 L380 470 L290 470 L256 180 L222 470 L132 470 Z" fill="${c}"/>`,
  skirt: (c) => `<path d="M190 80 L322 80 L400 430 L112 430 Z" fill="${c}"/>`,
  dress: (c) => `<path d="M200 40 L230 40 Q256 80 282 40 L312 40 L330 200 L420 480 L92 480 L182 200 Z" fill="${c}"/>`,
  shoes: (c) => `<path d="M80 300 L200 300 L260 350 L440 370 Q460 420 420 430 L80 430 Z" fill="${c}"/><path d="M80 410 L430 410" stroke="#0002" stroke-width="10"/>`,
  accessories_up: (c) => `<rect x="130" y="200" width="252" height="200" rx="30" fill="${c}"/><path d="M190 200 Q256 80 322 200" stroke="${c}" stroke-width="18" fill="none"/>`,
};
// A light outline so white garments stay visible on white, like a real cutout's edge shading.
const heavy = args.includes("--heavy");
const GRAIN = `<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .5 0 0 0 0" result="a"/><feComposite in="a" in2="SourceAlpha" operator="in" result="g"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/></feMerge></filter>`;
const garmentSvg = (shape, color, size = 512) => {
  const side = heavy ? 1254 : size;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 512 512">${heavy ? GRAIN : ""}<g stroke="#00000014" stroke-width="2"${heavy ? ' filter="url(#grain)"' : ""}>${shapes[shape](color)}</g></svg>`;
};
// A stylised, faceless figure on a studio backdrop: a stand-in for a modeled photo.
const photoSvg = ({ bg = ["#d9cbb5", "#efe6d8"], top = "#f5f2ea", bottom = "#2a2a2a", accent = "#7a5236", w = heavy ? 1024 : 768, h = heavy ? 1536 : 1024 }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 768 1024">
  ${heavy ? GRAIN : ""}<g${heavy ? ' filter="url(#grain)"' : ""}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient>
  <radialGradient id="l" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <rect width="768" height="1024" fill="url(#g)"/><rect width="768" height="1024" fill="url(#l)"/>
  <ellipse cx="384" cy="975" rx="170" ry="22" fill="#0002"/>
  <circle cx="384" cy="170" r="62" fill="#c9a88a"/><rect x="362" y="222" width="44" height="40" fill="#c9a88a"/>
  <path d="M270 262 L498 262 L540 520 L500 530 L476 400 L476 560 L292 560 L292 400 L268 530 L228 520 Z" fill="${top}" stroke="#0000001a" stroke-width="2"/>
  <path d="M292 556 L476 556 L470 940 L404 940 L384 640 L364 940 L298 940 Z" fill="${bottom}"/>
  <path d="M290 936 L366 936 L370 966 L276 966 Z M402 936 L478 936 L492 966 L398 966 Z" fill="${accent}"/></g>
</svg>`;
const sheetSvg = (tiles, { ai = false } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600"><rect width="1200" height="1600" fill="${ai ? "#f6efe4" : "#ffffff"}"/>
  <text x="80" y="140" font-family="Georgia, serif" font-size="72" fill="#2b2420">Capsule week</text>
  ${tiles.map((c, i) => `<rect x="${80 + (i % 2) * 540}" y="${220 + Math.floor(i / 2) * 440}" width="500" height="400" rx="${ai ? 28 : 8}" fill="${ai ? "#fffaf2" : "#f4f1ec"}"/><circle cx="${330 + (i % 2) * 540}" cy="${420 + Math.floor(i / 2) * 440}" r="120" fill="${c}" stroke="#0001"/>`).join("")}
</svg>`;

if (empty) {
  await mkdir(dir, { recursive: true });
  const put = (name, value) => writeFile(path.join(dir, name), JSON.stringify(value, null, 2) + "\n");
  await put("archive-metadata.json", { schemaVersion: 1, archiveGeneration: 1, referenceSources: {} });
  await put("browser-state.json", { version: 1, archiveGeneration: 1, revision: 0, migrationSealed: true, migratedFields: ["itemEdits", "deletedIds", "colorProfile", "declutterKeptIds", "dismissedNudges", "modelTier", "onboardingDismissed", "wornToday"], declutterKeptIds: [], dismissedNudges: [], modelTier: "standard", onboardingDismissed: true, wornToday: { day: "", ids: [] } });
  await put("library.json", []);
  console.log(`seeded ${dir}: empty archive`);
  process.exit(0);
}

const png = (svg, file) => sharp(Buffer.from(svg)).png().toFile(path.join(dir, file));
const jpg = (svg, file) => sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toFile(path.join(dir, file));

for (const folder of ["imported", "outfits-assets", "inspo-assets", "wishlist-assets", "cheat-sheets-assets"]) await mkdir(path.join(dir, folder), { recursive: true });

// --- pieces ------------------------------------------------------------------
// [name, part, shape, colour, tags, options]
const PIECES = [
  ["White poplin shirt", "upperbody", "shirt", "#f7f5f0", ["cotton", "office"], { modeled: { top: "#f7f5f0", bottom: "#34405a" } }],
  ["Cream knit sweater", "upperbody", "upperbody", "#e8dcc4", ["knit", "cozy"], {}],
  ["Black wool coat", "wholebody_up", "wholebody_up", "#1c1b1a", ["wool", "winter"], { variants: [["Belted", "coatBelted"], ["Worn open", "coatOpen"]], modeled: { top: "#1c1b1a", bottom: "#1c1b1a", bg: ["#cdbfa9", "#e9e0d1"] } }],
  ["Black turtleneck", "upperbody", "turtleneck", "#151515", ["merino"], {}],
  ["Ivory silk camisole", "upperbody", "upperbody", "#fbf7ee", ["silk", "evening"], {}],
  ["Navy oxford shirt", "upperbody", "shirt", "#2c3e60", ["cotton"], { status: "sell" }],
  ["Camel wool coat", "wholebody_up", "wholebody_up", "#b8875a", ["wool", "winter"], {}],
  ["Dark denim jeans", "lowerbody", "lowerbody", "#34405a", ["denim"], {}],
  ["Black tailored trousers", "lowerbody", "lowerbody", "#1a1a1a", ["office"], {}],
  ["Cream wide-leg trousers", "lowerbody", "lowerbody", "#efe5d2", ["linen", "summer"], {}],
  ["Olive pleated skirt", "skirt", "skirt", "#6b7046", [], { createdDaysAgo: 120 }],
  ["Rust midi dress", "dress", "dress", "#a2502e", ["autumn"], { createdDaysAgo: 200 }],
  ["Brown leather loafers", "shoes", "shoes", "#5a3a26", ["leather"], {}],
  ["White leather sneakers", "shoes", "shoes", "#f4f4f1", ["leather", "weekend"], {}],
  ["Black tote bag", "accessories_up", "accessories_up", "#222222", [], { createdDaysAgo: 90 }],
  ["Sage linen trousers", "lowerbody", "lowerbody", "#9aab8c", ["linen", "summer"], { createdDaysAgo: 75 }],
];
const MANY_COLORS = ["#f7f5f0", "#e8dcc4", "#1c1b1a", "#b8875a", "#34405a", "#6b7046", "#a2502e", "#9aab8c", "#7d6a8a", "#c9b79c", "#3d3d3d", "#d8cfc0"];
const MANY_SHAPES = [["upperbody", "upperbody"], ["upperbody", "shirt"], ["lowerbody", "lowerbody"], ["skirt", "skirt"], ["dress", "dress"], ["shoes", "shoes"], ["wholebody_up", "wholebody_up"], ["accessories_up", "accessories_up"]];
for (let i = 0; i < many; i++) {
  const [part, shape] = MANY_SHAPES[i % MANY_SHAPES.length];
  PIECES.push([`Bench piece ${String(i + 1).padStart(3, "0")}`, part, shape, MANY_COLORS[i % MANY_COLORS.length], ["bench"], { small: true }]);
}

const library = [];
const garmentFile = async (file, shape, color, size) => { await png(garmentSvg(shape, color, size), `imported/${file}`); return `imported/${file}`; };
for (const [name, part, shape, color, tags, opt] of PIECES) {
  const id = `import-${uuid()}`;
  const created = iso(opt.createdDaysAgo ?? 3);
  const size = opt.small ? 320 : 512;
  const variantList = [["Standard", shape], ...(opt.variants || [])];
  const variants = [];
  for (const [vName, vShape] of variantList) {
    const vid = `${id}-${vName.toLowerCase().replace(/\W+/g, "-")}`;
    const image = await garmentFile(`${vid}-garment.png`, vShape, color, size);
    let modeled = { image: null, status: null, error: null, tier: null };
    if (opt.modeled && vName === "Standard") {
      await png(photoSvg(opt.modeled), `imported/${vid}-modeled.png`);
      modeled = { image: `imported/${vid}-modeled.png`, status: "approved", error: null, tier: "standard", revision: 1, sourceRevision: 1 };
    }
    variants.push({
      id: vid, name: vName, description: "", tags: [], origin: "photo", sourceRefs: [], approvalStatus: "approved", assetRevision: 1,
      cutout: { image, thumbnail: image, revision: 1, status: "current" }, image, thumbnail: image,
      modeledPhoto: modeled, modeledImage: modeled.image, modeledStatus: modeled.status, modeledError: null, modeledTier: modeled.tier,
      createdAt: created, updatedAt: created,
    });
  }
  const main = variants[0];
  library.push({
    schemaVersion: 2, id, name, part, color, secondaryColor: null, palette: [color], tags, createdAt: created, updatedAt: created,
    defaultVariantId: main.id, variants, references: [],
    image: main.image, thumbnail: main.thumbnail, modeledImage: main.modeledImage, modeledStatus: main.modeledStatus, modeledError: null, modeledTier: main.modeledTier,
    ...(opt.status ? { status: opt.status, statusAt: iso(1) } : {}),
  });
}
const piece = (name) => { const item = library.find((x) => x.name === name); if (!item) throw new Error(name); return item; };
const ref = (name) => ({ itemId: piece(name).id, variantId: piece(name).defaultVariantId });

// --- outfits -------------------------------------------------------------------
const outfits = [];
async function outfit(name, names, extra = {}, photo) {
  const id = uuid();
  let modeledImage = null;
  if (photo) { await png(photoSvg(photo), `outfits-assets/${id}-modeled.png`); modeledImage = `outfits-assets/${id}-modeled.png`; }
  outfits.push({
    schemaVersion: 2, id, name, pieces: names.map(ref), itemIds: names.map((n) => piece(n).id),
    modeledImage, modeledStatus: null, modeledError: null, modeledTier: photo ? "standard" : null,
    description: null, tags: [], createdAt: iso(2), updatedAt: iso(2), ...extra,
  });
  return id;
}
const worn = await outfit("Weekend layers", ["Cream knit sweater", "Dark denim jeans", "White leather sneakers"]);
await outfit("Gallery opening", ["Black turtleneck", "Black tailored trousers", "Brown leather loafers"], {
  description: "Tonal black with one warm leather note: sharp without trying.", tags: ["evening", "minimal"],
}, { top: "#151515", bottom: "#1a1a1a", bg: ["#d4c6b0", "#eee5d6"] });
await outfit("Rainy commute", ["Camel wool coat", "White poplin shirt", "Black tailored trousers"], { modeledStatus: "processing" });
await outfit("Dinner in black", ["Ivory silk camisole", "Black wool coat", "Black tailored trousers"], { modeledStatus: "error", modeledError: "The image provider timed out. Try again in a minute." });
await outfit("Office autumn", ["Navy oxford shirt", "Camel wool coat", "Cream wide-leg trousers", "Brown leather loafers"], {
  description: "Navy and camel, the classic pair.", tags: ["office"],
}, { top: "#2c3e60", bottom: "#efe5d2", accent: "#5a3a26" });
await outfit("All white summer", ["Ivory silk camisole", "Cream wide-leg trousers", "White leather sneakers"]);

// --- wear history: 14 days unlock Declutter --------------------------------------
const signals = [];
for (let d = 1; d <= 16; d++) {
  const names = d % 2 ? ["Cream knit sweater", "Dark denim jeans", "White leather sneakers"] : ["Black turtleneck", "Black tailored trousers", "Brown leather loafers"];
  signals.push({ type: "outfit_worn", at: iso(d, 9), itemIds: names.map((n) => piece(n).id), name: d % 2 ? "Weekend layers" : "Gallery opening", source: "outfits" });
}

// --- inspo and wishlist ----------------------------------------------------------
const PINS = [
  { name: "Cream on cream", photo: { top: "#efe5d2", bottom: "#e8dcc4", bg: ["#c8b89f", "#e6dccb"] } },
  { name: "Black coat, white shirt", photo: { top: "#f7f5f0", bottom: "#151515", bg: ["#a9a39a", "#d7d1c7"], accent: "#151515" } },
  { name: "Rust and denim", photo: { top: "#a2502e", bottom: "#34405a", bg: ["#d9c7ad", "#f1e7d6"] } },
  { name: "Weekend whites", photo: { top: "#fbf7ee", bottom: "#f4f4f1", bg: ["#bfcfd6", "#e7eef0"], accent: "#e9e4da" } },
];
const inspo = [];
for (const [i, pin] of PINS.entries()) {
  const id = `inspo-${uuid()}`;
  await jpg(photoSvg({ ...pin.photo, w: 768, h: i % 2 ? 1152 : 1024 }), `inspo-assets/${id}.jpg`);
  inspo.push({ id, sourceUrl: null, sourceOriginal: null, sourceFilename: `${pin.name.toLowerCase().replace(/\W+/g, "-")}.jpg`, image: `inspo-assets/${id}.jpg`, category: i === 0 ? "full_look" : null, name: pin.name, notes: "", colors: [pin.photo.top, pin.photo.bottom], detectStatus: null, detectError: null, createdAt: iso(5 + i), updatedAt: iso(5 + i) });
}
const wishlist = [];
for (const [name, part, shape, color] of [["Cream trench coat", "wholebody_up", "coatBelted", "#e3d5bc"], ["Black ballet flats", "shoes", "shoes", "#121212"], ["White linen shirt", "upperbody", "shirt", "#faf8f2"]]) {
  const id = `wishlist-${uuid()}`;
  await png(garmentSvg(shape, color), `wishlist-assets/${id}-cutout.png`);
  wishlist.push({ id, name, part, color, secondaryColor: null, worn: false, rotationDegrees: 0, palette: [color], tags: [], image: `wishlist-assets/${id}-cutout.png`, thumbnail: `wishlist-assets/${id}-cutout.png`, cropImage: `wishlist-assets/${id}-cutout.png`, generateStatus: null, generateError: null, sourcePinId: inspo[1].id, sourceUrl: null, sourceOriginal: null, createdAt: iso(4), updatedAt: iso(4) });
}

// --- cheat sheet ----------------------------------------------------------------
const sheetPieces = ["White poplin shirt", "Black turtleneck", "Black wool coat", "Cream wide-leg trousers", "Black tailored trousers", "Brown leather loafers"];
const tiles = sheetPieces.map((n) => piece(n).color);
await png(sheetSvg(tiles), "cheat-sheets-assets/sheet-capsule-original.png");
await sharp(Buffer.from(sheetSvg(tiles))).resize(480).png().toFile(path.join(dir, "cheat-sheets-assets/sheet-capsule-thumb.png"));
await png(sheetSvg(tiles, { ai: true }), "cheat-sheets-assets/sheet-capsule-ai.png");
await sharp(Buffer.from(sheetSvg(tiles, { ai: true }))).resize(480).png().toFile(path.join(dir, "cheat-sheets-assets/sheet-capsule-ai-thumb.png"));
const cheatSheets = [{
  id: "sheet-capsule-week", title: "Capsule week", description: "Six pieces, five days.",
  pieces: sheetPieces.map((n) => ({ ...ref(n), scale: 1 })), revision: 1, layoutVersion: 5,
  createdAt: iso(1), updatedAt: iso(1),
  originalImage: "cheat-sheets-assets/sheet-capsule-original.png", thumbnailImage: "cheat-sheets-assets/sheet-capsule-thumb.png",
  aiImage: "cheat-sheets-assets/sheet-capsule-ai.png", aiThumbnailImage: "cheat-sheets-assets/sheet-capsule-ai-thumb.png", beautifyStatus: "ready", beautifyTier: "standard",
}];

// --- suitcases -------------------------------------------------------------------
const packing = [["Cream knit sweater", true], ["White poplin shirt", true], ["Dark denim jeans", true], ["Navy oxford shirt", false], ["Black wool coat", false], ["White leather sneakers", false], ["Black tote bag", false]];
const suitcases = [
  { id: uuid(), title: "Lisbon in spring", createdAt: iso(2), updatedAt: iso(1), pieces: packing.map(([name, packed]) => ({ itemId: piece(name).id, packed })) },
  { id: uuid(), title: "Mountain weekend", createdAt: iso(3), updatedAt: iso(3), pieces: [] },
];

// --- catalogs -------------------------------------------------------------------
const write = (name, value) => writeFile(path.join(dir, name), JSON.stringify(value, null, 2) + "\n");
await write("archive-metadata.json", { schemaVersion: 1, archiveGeneration: 1, referenceSources: {} });
await write("browser-state.json", {
  version: 1, archiveGeneration: 1, revision: 0, migrationSealed: true,
  migratedFields: ["itemEdits", "deletedIds", "colorProfile", "declutterKeptIds", "dismissedNudges", "modelTier", "onboardingDismissed", "wornToday"],
  declutterKeptIds: [], dismissedNudges: [], modelTier: "standard", onboardingDismissed: true, wornToday: { day: localDay, ids: [worn] },
});
await write("library.json", library);
await write("outfits.json", outfits);
await write("inspo.json", inspo);
await write("wishlist.json", wishlist);
await write("cheat-sheets.json", cheatSheets);
await write("suitcases.json", suitcases);
await write("preferences.json", { version: 1, signals });
console.log(`seeded ${dir}: ${library.length} pieces (${library.filter((x) => x.status).length} sold), ${outfits.length} outfits, ${inspo.length} pins, ${wishlist.length} wishlist, ${cheatSheets.length} cheat sheet, ${suitcases.length} suitcases`);
