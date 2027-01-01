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
// are tiles, two per row, in one grid without headings; a desktop keeps the rows. Vite compiles the JSX and
// react-dom/server renders it without a browser, as in appearance-settings.
let vite, cacheDir, travel, suitcases;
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
  suitcases = await vite.ssrLoadModule("/shared/suitcases.mjs");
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

const coat = { id: "coat", name: "Black wool coat", part: "wholebody_up", image: "/imported/coat.png" };
const jeans = { id: "jeans", name: "Dark denim jeans", part: "lowerbody", image: "/imported/jeans.png" };

// Stored out of order: resolveSuitcase sorts by category, then name, as the app does.
const view = () => {
  const items = [jeans, coat, shirt, sweater];
  const { pieces, packed } = suitcases.resolveSuitcase(
    { pieces: items.map((item) => ({ itemId: item.id, packed: item === sweater })) },
    new Map(items.map((item) => [item.id, item])),
  );
  return renderToStaticMarkup(createElement(travel.SuitcaseView, {
    store: { tickError: () => null },
    suitcase: { id: "lisbon", title: "Lisbon in spring" },
    pieces, packed, deleted: [], items,
    onOpenItem() {}, onBack() {},
  }));
};
const names = (html, slot) => [...html.matchAll(new RegExp(`data-slot="${slot}"[\\s\\S]*?Open ([^"]+)"`, "g"))].map((match) => match[1]);

test("the phone gets one continuous grid of tiles two per row, in category order, without headings", () => {
  const phone = withViewport(true, view);
  const lists = phone.match(/<ul[^>]*data-slot="suitcase-pieces"[^>]*>/g);
  assert.equal(lists.length, 1, "one grid, not one per category");
  assert.match(lists[0], /data-layout="tiles"[^>]*grid-cols-2/);
  assert.doesNotMatch(phone, /data-slot="suitcase-group"/, "no category headings: six pieces fit a screen");
  assert.doesNotMatch(phone, /data-slot="suitcase-piece"/);
  // Tops (by name), then jackets, then bottoms: pieces of a kind stay side by side.
  assert.deepEqual(names(phone, "suitcase-tile"), ["Cream knit sweater", "Navy oxford shirt", "Black wool coat", "Dark denim jeans"]);
});

test("a desktop keeps today's rows under category headings, and both keep the filters", () => {
  const desktop = withViewport(false, view);
  const lists = desktop.match(/<ul[^>]*data-slot="suitcase-pieces"[^>]*>/g);
  assert.equal(lists.length, 3);
  for (const list of lists) assert.match(list, /data-layout="rows"/);
  assert.deepEqual([...desktop.matchAll(/data-slot="suitcase-group"[^>]*>([^<]+)</g)].map((match) => match[1]), ["Tops", "Jackets", "Bottoms"]);
  assert.deepEqual(names(desktop, "suitcase-piece"), ["Cream knit sweater", "Navy oxford shirt", "Black wool coat", "Dark denim jeans"]);
  assert.doesNotMatch(desktop, /data-slot="suitcase-tile"/);

  for (const html of [withViewport(true, view), desktop]) {
    for (const label of ["All", "To pack", "Packed"]) assert.match(html, new RegExp(`>${label}</button>`), label);
  }
});
