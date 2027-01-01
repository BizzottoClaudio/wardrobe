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
