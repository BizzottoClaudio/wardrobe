import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

// T1 · A (docs/tinder-ui/DECISIONI.md): a suitcase's card in the list says how
// many pieces are left to pack and shows those; a finished one says "Ready to
// go", an empty one invites to add pieces. Rendered without a browser, as in
// travel-tiles.
let vite, cacheDir, travel, suitcases;

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-travel-list-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
  });
  travel = await vite.ssrLoadModule("/src/travel.jsx");
  suitcases = await vite.ssrLoadModule("/shared/suitcases.mjs");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const item = (n) => ({ id: `piece-${String(n).padStart(2, "0")}`, name: `Piece ${String(n).padStart(2, "0")}`, part: "upperbody", image: `/imported/${n}.png` });
/** A suitcase of `total` pieces with the first `packed` of them ticked, as the list resolves it. */
function resolved(total, packed, missing = []) {
  const items = Array.from({ length: total }, (_, i) => item(i + 1));
  const suitcase = { id: "s", title: "Lisbon in spring", pieces: [...items.map((entry, i) => ({ itemId: entry.id, packed: i < packed })), ...missing.map((itemId) => ({ itemId, packed: false }))] };
  return suitcases.resolveSuitcase(suitcase, new Map(items.map((entry) => [entry.id, entry])));
}
const card = ({ pieces, packed }, props = {}) => renderToStaticMarkup(createElement(travel.SuitcaseCard, { title: "Lisbon in spring", pieces, packed, onOpen() {}, onAddPieces() {}, ...props }));
const tag = (html, pattern) => html.match(pattern)?.[0] ?? "";
const openButton = (html) => tag(html, /<button[^>]*data-slot="suitcase-open"[^>]*>/);
const photos = (html) => [...tag(html, /<div[^>]*data-slot="suitcase-photos"[\s\S]*?<\/div>/).matchAll(/src="\/imported\/(\d+)\.png/g)].map((match) => Number(match[1]));

test("a suitcase being packed leads with what is left and shows the pieces still out", () => {
  const html = card(resolved(14, 5));
  assert.match(html, /data-slot="suitcase-status"[^>]*>9 to pack</);
  assert.match(openButton(html), /aria-label="Lisbon in spring, 9 to pack"/, "the card's name says its state");
  assert.match(html, />5 of 14 in the bag</);
  assert.match(html, /role="progressbar"/);
  // Nine pieces out: three photos and "+6", none of the five already packed.
  assert.deepEqual(photos(html), [6, 7, 8]);
  assert.match(html, /data-slot="suitcase-more"[^>]*>\+6</);
  assert.doesNotMatch(html, /Add pieces/);
});

test("up to four pieces out show all four photos, with no overflow", () => {
  const html = card(resolved(6, 2));
  assert.deepEqual(photos(html), [3, 4, 5, 6]);
  assert.doesNotMatch(html, /suitcase-more/);
  assert.match(openButton(html), /aria-label="Lisbon in spring, 4 to pack"/);
});

test("a finished suitcase says Ready, calmly, with no photos since none is out", () => {
  const html = card(resolved(9, 9));
  assert.match(html, /data-state="ready"/);
  assert.match(html, /data-slot="suitcase-status"[^>]*><svg[\s\S]*?<\/svg>Ready to go</, "a tick before the words, not colour alone");
  assert.match(openButton(html), /aria-label="Lisbon in spring, ready to go"/);
  assert.match(html, />All 9 pieces are in the bag\.</);
  assert.doesNotMatch(html, /role="progressbar"/, "no full bar to read as an alarm");
  assert.doesNotMatch(html, /text-primary/, "no accent: nothing to do here");
  assert.doesNotMatch(html, /suitcase-photos|suitcase-more|<img/, "the photos are those of the pieces still out");
  assert.match(card(resolved(1, 1)), />All 1 piece is in the bag\.</);
});

test("an empty suitcase invites to add pieces with its own button", () => {
  let added = 0;
  const html = card(resolved(0, 0), { onAddPieces: () => { added += 1; } });
  assert.match(html, /data-slot="suitcase-status"[^>]*>Empty for now</);
  assert.match(openButton(html), /aria-label="Lisbon in spring, empty for now"/);
  const add = tag(html, /<button[^>]*aria-label="Add pieces to Lisbon in spring"[^>]*>/);
  assert.ok(add, "named with the suitcase: several empty cards are told apart");
  assert.match(add, /\brelative\b/, "above the title's overlay, so it takes its own clicks");
  assert.match(add, /\bz-10\b/);
  assert.doesNotMatch(html, /suitcase-photos|role="progressbar"/);
});

test("pieces gone from the wardrobe are never to pack, and the card says they are gone", () => {
  const { pieces, packed, missing } = resolved(3, 1, ["sold-1", "sold-2"]);
  assert.equal(missing.length, 2);
  const html = card({ pieces, packed }, { deleted: 2 });
  assert.match(openButton(html), /aria-label="Lisbon in spring, 2 to pack"/, "as in the open suitcase, they are not counted");
  assert.match(html, />1 of 3 in the bag</);
  assert.match(html, /data-slot="suitcase-gone"[^>]*>2 pieces are no longer in your wardrobe\.</);
  const described = openButton(html).match(/aria-describedby="([^"]*)"/)[1].split(" ");
  assert.equal(described.length, 2, "the count and the note describe the card");
  for (const id of described) assert.ok(html.includes(`id="${id}"`), `${id} is on the page`);
  // All of them gone: an empty suitcase, still with the note.
  const emptied = card(resolved(0, 0, ["sold-1"]), { deleted: 1 });
  assert.match(emptied, /Empty for now/);
  assert.match(emptied, />1 piece is no longer in your wardrobe\.</);
});

test("a long title wraps inside the card instead of widening it", () => {
  const title = "Christmas at my parents' house in the mountains, with the whole family and the dog";
  const html = card(resolved(2, 0), { title });
  assert.match(openButton(html), /\bwrap-anywhere\b/);
  assert.match(html, new RegExp(`>${title.replace(/'/g, "&#x27;")}</button>`));
});

test("the card state follows the ticks, the deleted pieces left out", () => {
  const state = (total, packed) => travel.suitcaseCardState(resolved(total, packed).pieces, packed);
  assert.equal(state(0, 0).state, "empty");
  assert.deepEqual([state(4, 1).state, state(4, 1).toPack, state(4, 1).shown.length], ["packing", 3, 3]);
  assert.deepEqual([state(4, 4).state, state(4, 4).shown.length], ["ready", 0]);
});
