import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

// R1 · B (docs/tinder-ui/DECISIONI.md): one piece at a time, the photo halved
// and the facts beside it; Keep is the primary, Sell and Donate secondary, and
// "Decide later" puts the piece at the end of the queue. Vite compiles the JSX
// and react-dom/server renders the deck without a browser, as in travel-tiles.
let vite, cacheDir, declutter;

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-declutter-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
  });
  declutter = await vite.ssrLoadModule("/src/declutter.jsx");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const dress = { id: "dress", name: "Rust midi dress", part: "dress", image: "/imported/dress.png", createdAt: "2025-03-10T10:00:00.000Z" };
const skirt = { id: "skirt", name: "Olive pleated skirt", part: "skirt", image: "/imported/skirt.png" };
const itemsById = { dress, skirt };
const candidate = (extra) => ({ id: "dress", name: "Rust midi dress", confidence: "styled", lastWornAt: null, reason: "Styled, but never worn", rank: 300, ...extra });

function deck(props = {}) {
  const session = { laterIds: [], setLaterIds() {}, decidedIds: new Set(), setDecidedIds() {}, ...props.session };
  return renderToStaticMarkup(createElement(declutter.TriageDeck, {
    candidates: [candidate({ addedAt: dress.createdAt, wearCount: 0, outfits: [{ id: "o1", name: "Rust dress, camel coat" }] }), { id: "skirt", name: "Olive pleated skirt", reason: "Never worn, never styled" }],
    itemsById,
    byItem: {},
    onDecide: async () => true,
    onOpenOutfit() {},
    ...props,
    session,
  }));
}

test("the facts sit beside the photo: worn, outfits by name, since when", () => {
  const html = deck();
  assert.match(html, /class="declutter-card__grid"[\s\S]*class="declutter-card__art"[\s\S]*<ul class="declutter-facts" aria-label="About Rust midi dress"/);
  assert.match(html, /declutter-fact__value">Never worn</);
  assert.match(html, /declutter-fact__value">In 1 outfit</);
  assert.match(html, /<button[^>]*class="declutter-fact__outfit"[^>]*aria-label="Open the outfit Rust dress, camel coat"[^>]*>Rust dress, camel coat</,
    "an outfit name opens the outfit");
  assert.match(html, /declutter-fact__value">Since Mar 2025</);
  assert.match(html, /<h3 class="declutter-card__name">Rust midi dress<\/h3>/);
});

test("progress reads '1 of 2' and is a labelled progress bar", () => {
  const html = deck();
  assert.match(html, /declutter-deck__count"[^>]*>1 of 2</);
  assert.match(html, /role="progressbar"[^>]*aria-valuenow="1"[^>]*aria-valuemin="1"[^>]*aria-valuemax="2"[^>]*aria-label="Piece 1 of 2"/);
});

test("Keep is the one primary; Sell and Donate stay, and Decide later is new", () => {
  const html = deck();
  const primaries = html.match(/class="primary-button[^"]*"/g) || [];
  assert.equal(primaries.length, 1, "one primary per zone");
  assert.match(html, /<button[^>]*class="primary-button declutter-actions__keep"[^>]*aria-keyshortcuts="K"[^>]*>[\s\S]*?Keep it<\/button>/);
  assert.match(html, /<button[^>]*class="secondary-button"[^>]*aria-keyshortcuts="S"[^>]*>[\s\S]*?Sell<\/button>/);
  assert.match(html, /<button[^>]*class="secondary-button"[^>]*aria-keyshortcuts="D"[^>]*>[\s\S]*?Donate<\/button>/);
  assert.match(html, /<button[^>]*class="declutter-later"[^>]*aria-keyshortcuts="L"[^>]*>Decide later<\/button>/);
  assert.match(html, /class="declutter-live" aria-live="polite"/, "the next piece is announced");
});

test("a piece with no facts yet still reads plainly, and missing outfits are not links", () => {
  const html = deck({ candidates: [{ id: "skirt", name: "Olive pleated skirt", reason: "Never worn, never styled" }], onOpenOutfit: undefined });
  assert.match(html, /declutter-fact__value">Never worn</);
  assert.match(html, /declutter-fact__value">In no outfits</);
  assert.match(html, /declutter-fact__value">Added date unknown</);
  assert.doesNotMatch(html, /declutter-fact__outfits/);
});

test("the facts fall back on the wear stats and the item when the payload lacks them", () => {
  const html = deck({
    candidates: [candidate({ id: "dress" })],
    byItem: { dress: { wearCount: 3, lastWornAt: "2025-05-01T10:00:00.000Z" } },
  });
  assert.match(html, /declutter-fact__value">Worn 3 times</);
  assert.match(html, /declutter-fact__value">Since Mar 2025</, "the item's own createdAt");
});

test("a put-off piece waits at the end: the next one shows, and the count moves on", () => {
  const html = deck({ session: { laterIds: ["dress"] } });
  assert.match(html, /<h3 class="declutter-card__name">Olive pleated skirt<\/h3>/);
  assert.match(html, /aria-label="Piece 2 of 2"/);
});

test("end of the queue: every piece seen, the put-off ones offered again", () => {
  const html = deck({ session: { laterIds: ["dress", "skirt"] } });
  assert.match(html, /You’ve seen every piece\./);
  assert.match(html, /2 are left for later/);
  assert.match(html, /<button[^>]*class="primary-button"[^>]*>Go through them again<\/button>/);
  assert.doesNotMatch(html, /declutter-actions/);
});

test("all decided this session, or nothing to review: the two endings differ", () => {
  const done = deck({ candidates: [], hasPiles: true, onShowPiles() {}, session: { decidedIds: new Set(["a", "b"]) } });
  assert.match(done, /That’s all of them\./);
  assert.match(done, /See the piles/);
  const none = deck({ candidates: [] });
  assert.match(none, /Nothing is going unworn\./);
});

test("the phone keeps the buttons pinned and stacks photo, name and facts", () => {
  const css = readFileSync(path.join(root, "src/declutter.css"), "utf8");
  assert.match(css, /\.declutter-actions \{\s*position: sticky;\s*bottom: 0;/);
  const phone = css.slice(css.indexOf("@media (max-width: 860px)"));
  assert.match(phone, /\.declutter-card__grid \{ display: contents; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.declutter-card \{ animation: none; \}/);
});
