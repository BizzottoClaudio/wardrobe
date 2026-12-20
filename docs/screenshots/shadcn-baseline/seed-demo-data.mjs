// Seeds a synthetic demo archive (9 flat garment shapes, 2 outfits) for the
// baseline screenshots. Usage: node seed-demo-data.mjs <emptyDataDir>
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
const require = createRequire(new URL("../../../package.json", import.meta.url));
const sharp = require("sharp");
const dir = process.argv[2];
const shapes = {
  upperbody: (c) => `<path d="M150 80 L230 60 Q256 100 282 60 L362 80 L440 170 L390 220 L360 190 L360 440 L152 440 L152 190 L122 220 L72 170 Z" fill="${c}"/>`,
  wholebody_up: (c) => `<path d="M150 70 L230 50 L256 120 L282 50 L362 70 L450 200 L400 470 L360 470 L360 200 L360 470 L152 470 L152 200 L112 470 L62 200 Z" fill="${c}"/><path d="M256 120 L256 470" stroke="#0003" stroke-width="4"/>`,
  lowerbody: (c) => `<path d="M170 50 L342 50 L380 470 L290 470 L256 180 L222 470 L132 470 Z" fill="${c}"/>`,
  skirt: (c) => `<path d="M190 80 L322 80 L400 430 L112 430 Z" fill="${c}"/>`,
  dress: (c) => `<path d="M200 40 L230 40 Q256 80 282 40 L312 40 L330 200 L420 480 L92 480 L182 200 Z" fill="${c}"/>`,
  shoes: (c) => `<path d="M80 300 L200 300 L260 350 L440 370 Q460 420 420 430 L80 430 Z" fill="${c}"/>`,
  accessories_up: (c) => `<rect x="130" y="200" width="252" height="200" rx="30" fill="${c}"/><path d="M190 200 Q256 80 322 200" stroke="${c}" stroke-width="18" fill="none"/>`,
};
const pieces = [
  ["Cream knit sweater", "upperbody", "#e8dcc4", ["knit", "cozy"]],
  ["Navy oxford shirt", "upperbody", "#2c3e60", ["cotton"]],
  ["Camel wool coat", "wholebody_up", "#b8875a", ["wool", "winter"]],
  ["Dark denim jeans", "lowerbody", "#34405a", ["denim"]],
  ["Olive pleated skirt", "skirt", "#6b7046", []],
  ["Rust midi dress", "dress", "#a2502e", ["autumn"]],
  ["Brown leather loafers", "shoes", "#5a3a26", ["leather"]],
  ["Black tote bag", "accessories_up", "#222222", []],
  ["Sage linen trousers", "lowerbody", "#9aab8c", ["linen", "summer"]],
];
await mkdir(path.join(dir, "imported"), { recursive: true });
await writeFile(path.join(dir, "archive-metadata.json"), JSON.stringify({ schemaVersion: 1, archiveGeneration: 1, referenceSources: {} }, null, 2));
await writeFile(path.join(dir, "browser-state.json"), JSON.stringify({ version: 1, archiveGeneration: 1, revision: 1, migrationSealed: false, migratedFields: ["onboardingDismissed"], declutterKeptIds: [], dismissedNudges: [], modelTier: "standard", onboardingDismissed: true, wornToday: { day: "", ids: [] } }, null, 2));
const library = [];
for (const [name, part, color, tags] of pieces) {
  const id = `import-${randomUUID()}`;
  const file = `${id}-garment.png`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${shapes[part](color)}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(dir, "imported", file));
  library.push({ id, name, part, color, secondaryColor: null, palette: [color], tags, image: `/api/import/library/${file}`, thumbnail: `/api/import/library/${file}`, modeledImage: null, modeledStatus: null, modeledError: null, modeledTier: null, importJobId: id.slice(7), sourceOriginal: null, references: [], createdAt: new Date().toISOString() });
}
await writeFile(path.join(dir, "library.json"), JSON.stringify(library, null, 2));
const look = (name, idx) => ({ id: randomUUID(), name, pieces: idx.map((i) => ({ itemId: library[i].id, variantId: null })), itemIds: idx.map((i) => library[i].id), modeledImage: null, modeledStatus: null, modeledError: null, modeledTier: null, description: null, tags: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
await writeFile(path.join(dir, "outfits.json"), JSON.stringify([look("Weekend layers", [0, 3, 6]), look("Office autumn", [1, 2, 4, 6, 7])], null, 2));
console.log("seeded", library.length);
