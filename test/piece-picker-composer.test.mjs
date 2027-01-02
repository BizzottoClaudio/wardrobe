// O2 · B: the outfit composer's layout — filters in a column on the left with
// their counts, the chosen pieces in a tray at the bottom with the name and
// Save. The pure helpers are tested directly; the wiring (which picker uses
// the layout, the Add to outfit hand-over, the keyboard contract) is read from
// the source, as test/outfit-stage.test.mjs does for the viewer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildOverviewIndex, filterOverviewIndex } from "../shared/overview-index.mjs";
import { categoryFacets, filterSummary, radioKeyIndex, tagFacets, trayFocusAfterRemoval } from "../src/components/piece-picker-filters.js";

const TYPES = [
  { id: "all", label: "All" },
  { id: "upperbody", label: "Tops" },
  { id: "bodysuit", label: "Bodysuits" },
  { id: "lowerbody", label: "Bottoms" },
  { id: "shoes", label: "Shoes" },
];
const items = [
  { id: "shirt", name: "White poplin shirt", part: "upperbody", tags: ["cotton", "office"] },
  { id: "knit", name: "Cream knit sweater", part: "upperbody", tags: ["knit"] },
  { id: "trousers", name: "Black tailored trousers", part: "lowerbody", tags: ["Office"] },
  { id: "jeans", name: "Dark denim jeans", part: "lowerbody", tags: ["denim"] },
  { id: "loafers", name: "Brown leather loafers", part: "shoes", tags: [] },
];
const index = buildOverviewIndex(items);
const counts = (facets) => Object.fromEntries(facets.map((facet) => [facet.id ?? facet.tag, facet.count]));

test("categories: only those the wardrobe has, plus All, each counting what tapping it shows", () => {
  const facets = categoryFacets(TYPES, index, filterOverviewIndex(index, ""), [], "all");
  assert.deepEqual(facets.map((facet) => facet.label), ["All", "Tops", "Bottoms", "Shoes"], "no Bodysuits: the wardrobe has none");
  assert.deepEqual(counts(facets), { all: 5, upperbody: 2, lowerbody: 2, shoes: 1 });
});

test("categories: the search and the tags narrow the counts, and no category drops out while typing", () => {
  const searched = filterOverviewIndex(index, "denim");
  assert.deepEqual(counts(categoryFacets(TYPES, index, searched, [], "all")), { all: 1, upperbody: 0, lowerbody: 1, shoes: 0 });
  // Tags are case-insensitive, as everywhere else (overviewTagKey).
  assert.deepEqual(counts(categoryFacets(TYPES, index, filterOverviewIndex(index, ""), ["office"], "all")), { all: 2, upperbody: 1, lowerbody: 1, shoes: 0 });
});

test("categories: the selected one stays listed even when the wardrobe has none of it", () => {
  const facets = categoryFacets(TYPES, index, filterOverviewIndex(index, ""), [], "bodysuit");
  assert.ok(facets.some((facet) => facet.id === "bodysuit" && facet.count === 0));
});

test("tags: counts follow the search, the category and the tags already on; the order is kept", () => {
  const chips = [{ tag: "office", count: 2 }, { tag: "cotton", count: 1 }, { tag: "denim", count: 1 }];
  const all = filterOverviewIndex(index, "");
  assert.deepEqual(tagFacets(chips, all, "all", []).map((chip) => [chip.tag, chip.count]), [["office", 2], ["cotton", 1], ["denim", 1]]);
  assert.deepEqual(tagFacets(chips, all, "lowerbody", []).map((chip) => chip.count), [1, 0, 1]);
  // With #office on (AND), #cotton would leave the shirt only, #denim nothing.
  assert.deepEqual(tagFacets(chips, all, "all", ["office"]).map((chip) => chip.count), [2, 1, 0]);
  assert.deepEqual(tagFacets(chips, filterOverviewIndex(index, "shirt"), "all", []).map((chip) => chip.count), [1, 1, 0]);
});

test("the folded column's toggle names what is on", () => {
  assert.equal(filterSummary({}), "");
  assert.equal(filterSummary({ categoryLabel: "Tops", tags: ["office", "linen"], query: "  white " }), "Tops · #office · #linen · “white”");
  assert.equal(filterSummary({ query: "   " }), "");
});

test("categories move like a radio group: arrows wrap, Home and End jump, other keys pass", () => {
  assert.equal(radioKeyIndex("ArrowDown", 0, 4), 1);
  assert.equal(radioKeyIndex("ArrowRight", 3, 4), 0);
  assert.equal(radioKeyIndex("ArrowUp", 0, 4), 3);
  assert.equal(radioKeyIndex("ArrowLeft", 2, 4), 1);
  assert.equal(radioKeyIndex("Home", 2, 4), 0);
  assert.equal(radioKeyIndex("End", 0, 4), 3);
  assert.equal(radioKeyIndex("Enter", 0, 4), null);
  assert.equal(radioKeyIndex("ArrowDown", 0, 0), null);
});

test("removing from the tray keeps focus in the tray", () => {
  assert.equal(trayFocusAfterRemoval(1, 3), 1, "the piece that took its place");
  assert.equal(trayFocusAfterRemoval(2, 3), 1, "the last one removed: the one before");
  assert.equal(trayFocusAfterRemoval(0, 1), -1, "nothing left: the empty hint");
});

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("only the outfit composer takes the new layout; cheat sheets and Travel keep the panel", async () => {
  const [outfits, cheat, travel] = await Promise.all([source("src/outfits.jsx"), source("src/cheat-sheets.jsx"), source("src/travel.jsx")]);
  const picker = outfits.slice(outfits.indexOf("export function OutfitPicker("), outfits.indexOf("function OutfitCard("));
  assert.match(picker, /layout="composer"/);
  assert.match(picker, /confirmLabel="Save outfit"/);
  assert.match(picker, /aria-label="Outfit name"/, "the name field in the tray has a label");
  assert.doesNotMatch(cheat, /layout="composer"/);
  assert.doesNotMatch(travel, /layout="composer"/);
});

test("Add to outfit still opens the composer with the garment picked, and returns to it on close", async () => {
  const [outfits, app] = await Promise.all([source("src/outfits.jsx"), source("src/App.jsx")]);
  assert.match(outfits, /export function OutfitPicker\(\{ items, outfit, initialPieces = null, onCancel, onSave \}\)/);
  assert.match(outfits, /migrateOutfit\(\{ pieces: initialPieces \|\| \[\] \}, items\)/, "a new outfit is seeded from initialPieces");
  assert.match(app, /const OutfitComposer = deferred\(\(\) => import\("\.\/outfits\.jsx"\), "OutfitPicker"\)/);
  assert.match(app, /<OutfitComposer[\s\S]*?initialPieces=\{\[composeFrom\]\}[\s\S]*?onCancel=\{closeComposer\}[\s\S]*?onSave=\{saveComposedOutfit\}/);
  const close = app.slice(app.indexOf("const closeComposer"), app.indexOf("const saveComposedOutfit"));
  assert.match(close, /setSelectedId\(composeFrom\.itemId\)/, "the garment panel comes back after save or cancel");
});

test("the composer's keyboard and focus contract", async () => {
  const picker = await source("src/components/PiecePicker.jsx");
  const composer = picker.slice(picker.indexOf("if (composer) {"), picker.indexOf("return (\n    <ViewerPanel {...panelProps}>\n      <div className=\"piece-picker\" inert"));
  assert.match(composer, /role="radiogroup"/);
  assert.match(composer, /role="radio"[\s\S]*?aria-checked=\{checked\}[\s\S]*?tabIndex=\{checked \? 0 : -1\}/, "roving tabindex");
  assert.match(composer, /aria-expanded=\{railOpen\}[\s\S]*?aria-controls=\{railId\}/, "the folded column's toggle");
  assert.match(composer, /aria-label=\{`Remove \$\{piece\.name/, "tray pieces are buttons that say what they do");
  assert.match(composer, /aria-pressed=\{active\}/, "tags are toggle buttons");
  assert.match(picker, /else if \(railFolds && railOpen\) closeRail\(\);\s*else if \(!pending && requestClose\(\)\) onClose\(\);/, "Escape closes the drawer before the window");
  assert.match(picker, /export const COMPOSER_RAIL_QUERY = "\(max-width: 1080px\)";/);
});

test("the composer is styled in both looks, with reduced motion", async () => {
  const [classic, soft] = await Promise.all([source("src/components/piece-picker.css"), source("src/skins/neumorphic/piece-picker.css")]);
  for (const name of ["piece-picker__rail", "piece-picker__category", "piece-picker__rail-toggle", "piece-picker__tray", "piece-picker__tray-piece", "piece-picker__tray-input"]) {
    assert.match(classic, new RegExp(`\\.${name}\\b`), `classic styles .${name}`);
    assert.match(soft, new RegExp(`\\.${name}\\b`), `neumorphic styles .${name}`);
  }
  assert.match(classic, /prefers-reduced-motion: reduce\) \{\s*\.piece-picker__workspace\.is-folded \.piece-picker__rail,\s*\.piece-picker__rail-scrim \{ animation: none; \}/);
  assert.match(classic, /env\(safe-area-inset-bottom\)/);
});
