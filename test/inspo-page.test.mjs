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

// Inspo is one page (I1): Looks on top, Wishlist below, no filters, and every
// wish shows the photo it was detected out of. InspoBoard is the pure part of
// the page, so it renders here without a browser or a server.
let vite, cacheDir, inspo;

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-inspo-page-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
    css: { postcss: { plugins: [] } },
  });
  inspo = await vite.ssrLoadModule("/src/inspo.jsx");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const pin = (id, name, extra = {}) => ({ id, name, image: `inspo-assets/${id}.jpg`, category: null, notes: "", detectStatus: null, ...extra });
const wish = (id, name, part, sourcePinId, extra = {}) => ({
  id, name, part, sourcePinId, image: `wishlist-assets/${id}.png`, thumbnail: `wishlist-assets/${id}.png`, generateStatus: null, ...extra,
});

const render = (props) => renderToStaticMarkup(createElement(inspo.InspoBoard, { pins: [], wishlistItems: [], ...props }));
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("looks come first and the wishlist below, each with its count, and no filter row", () => {
  const html = render({
    pins: [pin("p1", "Cream on cream", { category: "full_look" }), pin("p2", "Black coat, white shirt")],
    wishlistItems: [wish("w1", "White linen shirt", "upperbody", "p2"), wish("w2", "Cream trench coat", "wholebody_up", "p2"), wish("w3", "Black ballet flats", "shoes", "p2")],
  });
  const looks = html.indexOf('id="inspo-looks-title"');
  const wishlist = html.indexOf('id="inspo-wishlist-title"');
  assert.ok(looks > -1 && wishlist > looks, "Looks heading before Wishlist heading");
  assert.match(text(html), /Looks 2 .*Wishlist 3/);
  // The old category pills (Sources | All, Tops…) are gone, and so is "N items".
  assert.doesNotMatch(html, /category-nav|aria-pressed="(true|false)"[^>]*>(Sources|All)</);
  assert.doesNotMatch(text(html), /\bSources\b|\d+ items?\b/);
  // Both sections are labelled by their heading.
  assert.match(html, /<section[^>]*aria-labelledby="inspo-looks-title"/);
  assert.match(html, /<section[^>]*aria-labelledby="inspo-wishlist-title"/);
  // Every look is in the Looks grid, with how many pieces were saved from it.
  assert.equal((html.match(/data-testid="inspo-pin-/g) || []).length, 2);
  assert.match(text(html), /Black coat, white shirt Unclassified · 3 saved/);
});

test("each wish shows the look it came from: its photo and its name", () => {
  const html = render({
    pins: [pin("p2", "Black coat, white shirt")],
    wishlistItems: [wish("w1", "White linen shirt", "upperbody", "p2")],
  });
  const card = html.slice(html.indexOf('data-testid="inspo-wish-w1"'));
  assert.match(card, /White linen shirt/);
  assert.match(card, /Tops/);
  assert.match(card, /<img(?=[^>]*class="inspo-wish__source-photo")(?=[^>]*src="[^"]*inspo-assets\/p2\.jpg")[^>]*>/);
  assert.match(text(card), /from Black coat, white shirt/);
  assert.match(html, /aria-label="View White linen shirt, from Black coat, white shirt"/);
});

test("a wish whose photo was deleted says so, and a nameless look still reads", () => {
  const html = render({
    pins: [pin("p3", "")],
    wishlistItems: [wish("w1", "Silk scarf", "accessories_up", "gone"), wish("w2", "", "upperbody", "p3"), wish("w3", "Belt", "accessories_up", null)],
  });
  assert.match(text(html), /Silk scarf .*Its photo was deleted/);
  assert.match(text(html), /from an untitled look/);
  // A piece with no source at all (none on disk today) gets no source line.
  const belt = html.slice(html.indexOf('data-testid="inspo-wish-w3"'), html.indexOf("</li>", html.indexOf('data-testid="inspo-wish-w3"')));
  assert.doesNotMatch(belt, /inspo-wish__source/);
});

test("empty states: nothing at all, no looks, no wishes", () => {
  const nothing = text(render({}));
  assert.match(nothing, /Add a photo you like to start your board/);
  assert.doesNotMatch(nothing, /Looks|Wishlist/);

  const noWishes = text(render({ pins: [pin("p1", "Rust and denim")] }));
  assert.match(noWishes, /Looks 1 .*Wishlist 0 .*Nothing on your wishlist yet/);

  const noLooks = text(render({ wishlistItems: [wish("w1", "Cream trench coat", "wholebody_up", "gone")] }));
  assert.match(noLooks, /Looks 0 No looks yet\. .*Wishlist 1/);
});

test("loading and errors use the shared page status", () => {
  const loading = render({ loading: true });
  assert.match(loading, /data-page-status="loading"/);
  assert.doesNotMatch(loading, /inspo-looks-title/);

  const failed = render({ error: "Could not reach the server", pins: [pin("p1", "Weekend whites")] });
  assert.match(failed, /data-page-status="error"/);
  assert.match(text(failed), /Could not reach the server/);
  assert.match(failed, /inspo-looks-title/, "what loaded stays on the page under the error");
});

test("a failed cutout offers Retry beside the card, a running one says so, a selected wish is marked", () => {
  const html = render({
    pins: [pin("p1", "Look")],
    wishlistItems: [
      wish("w1", "Cream trench coat", "wholebody_up", "p1", { generateStatus: "error", generateError: "boom" }),
      wish("w2", "Black ballet flats", "shoes", "p1", { generateStatus: "processing" }),
    ],
    selectedItemId: "w2",
  });
  const first = html.slice(html.indexOf("<li"), html.indexOf("</li>") + 5);
  assert.match(first, /class="inspo-wish is-failed"/);
  assert.match(first, /aria-label="Retry generating a clean image for Cream trench coat"/);
  // Retry is a sibling of the card's button, never nested inside it.
  assert.equal((first.match(/<button/g) || []).length, 2);
  assert.ok(first.indexOf("</button>") < first.indexOf("inspo-wish__retry"));
  assert.match(text(html), /Black ballet flats Making the cutout…/);
  assert.match(html, /class="inspo-wish selected"/);
  assert.match(html, /aria-pressed="true"[^>]*data-testid="inspo-wish-w2"/);
});

// ─── A look's detail (I2 · A) ──────────────────────────────────────────────────
// The photo whole, the pieces found in it beside it as tiles that open them,
// category and notes as rows, Delete look as the only footer. Rendered on the
// server the panel has no portal, so its markup lands straight in the string.
const renderLook = (pinProps, props = {}) => renderToStaticMarkup(createElement(inspo.PinViewer, {
  pin: pin("p2", "Black coat, white shirt", { createdAt: "2026-12-28T10:00:00.000Z", ...pinProps }),
  pieces: [],
  onClose() {}, onSave() {}, onDelete() {}, onDetect: async () => ({}),
  ...props,
}));
const threePieces = [
  wish("w1", "White linen shirt", "upperbody", "p2"),
  wish("w2", "Cream trench coat", "wholebody_up", "p2"),
  wish("w3", "Black ballet flats", "shoes", "p2"),
];

test("a look shows its photo whole and the pieces found in it, each opening its wish", () => {
  const html = renderLook({}, { pieces: threePieces });
  // The photo is its own contained image, not the cropped hero with a pill on it.
  assert.match(html, /<img(?=[^>]*class="inspo-look__img")(?=[^>]*src="[^"]*inspo-assets\/p2\.jpg")[^>]*>/);
  assert.doesNotMatch(html, /modeled-hero|stage-action|stage-chip/);
  // The date is in the machine's locale, so only its place is checked.
  assert.match(text(html), /^Black coat, white shirt Added \S.* Found in this look/);
  // Which three, not "3 in wishlist".
  assert.match(text(html), /Found in this look White linen shirt Cream trench coat Black ballet flats/);
  assert.doesNotMatch(text(html), /in wishlist/);
  for (const id of ["w1", "w2", "w3"]) assert.match(html, new RegExp(`<button[^>]*data-testid="inspo-look-piece-${id}"`));
  assert.match(html, /aria-label="View Cream trench coat"/);
  // Re-detect is small and comes after the pieces; there is no primary Detect.
  const redetect = html.indexOf("inspo-look__redetect");
  assert.ok(redetect > html.indexOf('data-testid="inspo-look-piece-w3"'), "Re-detect under the pieces");
  assert.match(text(html), /Re-detect items/);
  assert.doesNotMatch(html, /generate-button/);
});

test("a look's category and notes are rows, and Delete look is the only footer", () => {
  const html = renderLook({ category: "shoes", notes: "Saw it in Lisbon" }, { pieces: threePieces });
  const rows = html.slice(html.indexOf("inspo-look__rows"));
  assert.ok(rows.indexOf("inspo-look-row--select") < rows.indexOf("inspo-look-row--notes"), "Category row, then Notes row");
  assert.match(rows, /<select[^>]*aria-label="Category"/);
  assert.match(text(rows), /^.*Category Shoes/);
  // Notes has a row of its own, with its label and its field in one <label>: the
  // old "Notes" heading sat glued to the field above it.
  assert.match(rows, /<label class="inspo-look-row inspo-look-row--notes"><span class="inspo-look-row__label">Notes<\/span><textarea[^>]*>Saw it in Lisbon<\/textarea><\/label>/);
  // One way to close (the ✕), and Delete says what it deletes.
  assert.equal((html.match(/aria-label="Close"/g) || []).length, 1);
  assert.doesNotMatch(html, /secondary-button|viewer-actions/);
  assert.match(text(html), /Delete look$/);
});

test("a look without pieces has Detect items as its one primary action", () => {
  const html = renderLook({});
  assert.match(text(html), /Nothing detected yet\./);
  assert.match(html, /class="inspo-look__pieces is-empty"/);
  assert.match(html, /generate-button/);
  assert.match(text(html), /Detect items/);
  assert.doesNotMatch(text(html), /Re-detect items|Retry detecting/);
  // An unset category reads as a placeholder, not as a value.
  assert.match(html, /class="inspo-look-row__value is-placeholder"[^>]*>Choose a category</);
});

test("a look being detected says so, and a failed one offers Retry even over its pieces", () => {
  const busy = renderLook({ detectStatus: "processing" });
  assert.match(busy, /role="status"[^>]*>.*Detecting items…/s);
  assert.match(busy, /aria-busy="true"/);
  assert.doesNotMatch(text(busy), /Nothing detected yet|Detect items/);
  assert.doesNotMatch(busy, /generate-button|inspo-look__redetect/);

  const failed = renderLook({ detectStatus: "error", detectError: "The vision service timed out." }, { pieces: threePieces.slice(0, 1) });
  assert.match(failed, /role="alert"[^>]*>The vision service timed out\./);
  assert.match(text(failed), /Retry detecting items/);
  assert.doesNotMatch(failed, /inspo-look__redetect/);
  assert.match(failed, /data-testid="inspo-look-piece-w1"/, "what was found before stays");
});

test("a look keeps a category stored by an older version, and a piece still cutting out says so", () => {
  const html = renderLook({ category: "full_look" }, {
    pieces: [wish("w1", "", "shoes", "p2", { generateStatus: "processing" })],
  });
  assert.match(html, /<option value="full_look" selected="">Full look<\/option>/);
  assert.match(text(html), /Category Full look/);
  assert.match(text(html), /Found in this look Shoes Making the cutout…/);
  assert.match(html, /aria-label="View Shoes, making the cutout…"/);
});
