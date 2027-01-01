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

// T2 (docs/tinder-ui/DECISIONI.md): on the phone the pieces of an open suitcase
// are tiles, two per row; a desktop keeps the rows. Vite compiles the JSX and
// react-dom/server renders it without a browser, as in appearance-settings.
let vite, cacheDir, travel;
const saved = { window: globalThis.window };

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-travel-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
  });
  travel = await vite.ssrLoadModule("/src/travel.jsx");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const sweater = { id: "sweater", name: "Cream knit sweater", part: "upperbody", image: "/imported/sweater.png" };
const shirt = { id: "shirt", name: "Navy oxford shirt", part: "upperbody", status: "sell", image: "/imported/shirt.png" };
const longName = { id: "long", name: "Sand striped boatneck jumper with a very long name indeed", part: "upperbody", image: "/imported/long.png" };

const tile = (props) => renderToStaticMarkup(createElement(travel.PieceTile, { onToggle() {}, onOpen() {}, error: null, ...props }));
const tag = (html, pattern) => html.match(pattern)?.[0] ?? "";

test("a tile is one checkbox button for the whole piece, with the sheet behind its own button", () => {
  const html = tile({ item: sweater, packed: false });
  const toggle = tag(html, /<button[^>]*data-slot="suitcase-tile"[^>]*>/);
  assert.match(toggle, /type="button"/, "a native button: Enter and Space both toggle it");
  assert.match(toggle, /role="checkbox"/);
  assert.match(toggle, /aria-checked="false"/);
  assert.match(html, /<button[^>]*aria-label="Open Cream knit sweater"/, "the i is a button of its own");
  // The sheet's button is a sibling, not nested in the toggle (invalid HTML).
  const inner = html.slice(html.indexOf(toggle), html.indexOf("</button>") + 9);
  assert.doesNotMatch(inner.slice(toggle.length), /<button/);
  assert.match(html, /<img[^>]*alt=""/, "the photo is decoration: the name labels the tile");
});

test("packed shows with a tick, not with colour alone", () => {
  const off = tile({ item: sweater, packed: false });
  const on = tile({ item: sweater, packed: true });
  assert.match(tag(on, /<button[^>]*data-slot="suitcase-tile"[^>]*>/), /aria-checked="true"/);
  const tick = (html) => html.match(/<span[^>]*data-slot="suitcase-tile-check"[^>]*>([\s\S]*?)<\/span>/);
  assert.match(tick(on)[0], /aria-hidden="true"/, "the state is read from aria-checked, not twice");
  assert.match(tick(on)[1], /<svg/, "a check mark when packed");
  assert.doesNotMatch(tick(off)[1], /<svg/, "an empty circle when not");
});

test("tap targets are at least 44px and long names end with an ellipsis", () => {
  const html = tile({ item: longName, packed: false });
  assert.match(tag(html, /<button[^>]*aria-label="Open [^"]*"[^>]*>/), /\bsize-11\b/, "the i is 44 × 44");
  assert.match(tag(html, /<span[^>]*data-slot="suitcase-tile-name"[^>]*>/), /\btruncate\b/);
  assert.match(tag(html, /<button[^>]*data-slot="suitcase-tile"[^>]*>/), /title="Sand striped boatneck jumper with a very long name indeed"/, "the whole name stays reachable");
});

test("a tile keeps the status badge, a fallback name, and the retry of a tick that was not saved", () => {
  assert.match(tile({ item: shirt, packed: false }), />To sell</);
  assert.match(tile({ item: { ...sweater, name: "" }, packed: false }), /aria-label="Open Untitled piece"/);
  const failed = tile({ item: sweater, packed: false, error: { message: "Offline", packed: true } });
  assert.match(failed, /role="alert"[^>]*>[\s\S]*Not saved: Offline[\s\S]*Retry/);
});

function withViewport(phone, fn) {
  globalThis.window = { matchMedia: (query) => ({ matches: phone && query === "(max-width: 860px)", addEventListener() {}, removeEventListener() {} }) };
  try { return fn(); } finally { globalThis.window = saved.window; }
}

const view = () => renderToStaticMarkup(createElement(travel.SuitcaseView, {
  store: { tickError: () => null },
  suitcase: { id: "lisbon", title: "Lisbon in spring" },
  pieces: [{ item: sweater, packed: true }, { item: shirt, packed: false }],
  packed: 1,
  deleted: [],
  items: [sweater, shirt],
  onOpenItem() {},
  onBack() {},
}));

test("the phone gets tiles two per row, a desktop keeps today's rows, with the same filters", () => {
  const phone = withViewport(true, view);
  assert.match(tag(phone, /<ul[^>]*data-slot="suitcase-pieces"[^>]*>/), /data-layout="tiles"[^>]*grid-cols-2/);
  assert.equal(phone.match(/data-slot="suitcase-tile"/g)?.length, 2);
  assert.doesNotMatch(phone, /data-slot="suitcase-piece"/);

  const desktop = withViewport(false, view);
  assert.match(tag(desktop, /<ul[^>]*data-slot="suitcase-pieces"[^>]*>/), /data-layout="rows"/);
  assert.equal(desktop.match(/data-slot="suitcase-piece"/g)?.length, 2);
  assert.doesNotMatch(desktop, /data-slot="suitcase-tile"/);

  for (const html of [phone, desktop]) {
    for (const label of ["All", "To pack", "Packed"]) assert.match(html, new RegExp(`>${label}</button>`), label);
    assert.match(html, /data-slot="suitcase-group"[^>]*>Tops</, "grouped by category, as today");
  }
});
