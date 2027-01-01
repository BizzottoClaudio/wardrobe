import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

// N1: the pages, the sidebar with its counts and Tools, the phone bar, and the
// way a page declares its primary action. JSX compiled by Vite, rendered by
// react-dom/server, as in appearance-settings.test.mjs.
const root = fileURLToPath(new URL("..", import.meta.url));
let vite, cacheDir, nav, sidebar, sidebarUi, bottomNav, actions, header, tabs;

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-navigation-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
  });
  nav = await vite.ssrLoadModule("/src/navigation.js");
  sidebar = await vite.ssrLoadModule("/src/components/AppSidebar.jsx");
  sidebarUi = await vite.ssrLoadModule("/src/components/ui/sidebar.jsx");
  bottomNav = await vite.ssrLoadModule("/src/components/BottomNav.jsx");
  actions = await vite.ssrLoadModule("/src/components/page-actions.jsx");
  header = await vite.ssrLoadModule("/src/components/PageHeader.jsx");
  tabs = await vite.ssrLoadModule("/src/components/SectionTabs.jsx");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

const renderSidebar = (props) => renderToStaticMarkup(createElement(sidebarUi.SidebarProvider, null,
  createElement(sidebar.AppSidebar, { view: "wardrobe", onSelectView() {}, aiSetup: null, settingsTab: null, onOpenSettings() {}, ...props })));
const labels = (html) => [...html.matchAll(/<span>([^<]+)<\/span>/g)].map((match) => match[1]);

test("the pages are Wardrobe, Outfits, Cheat sheets, Inspo and Travel; a tab stored as Overview opens Outfits", () => {
  assert.deepEqual(nav.PAGES.map(({ id, label }) => [id, label]), [
    ["wardrobe", "Wardrobe"], ["outfits", "Outfits"], ["sheets", "Cheat sheets"], ["inspo", "Inspo"], ["travel", "Travel"],
  ]);
  assert.equal(nav.normalizeView("overview"), "outfits");
  for (const id of nav.PAGE_IDS) assert.equal(nav.normalizeView(id), id);
  for (const stale of [null, undefined, "", "pieces", "wishlist"]) assert.equal(nav.normalizeView(stale), "wardrobe");
  assert.deepEqual(nav.WARDROBE_VIEWS.map((view) => view.id), ["gallery", "pieces"]);
});

test("the phone bar keeps four entries: Overview is now Outfits, with its tabs Outfits and Cheat sheets", () => {
  assert.deepEqual(nav.PHONE_TABS.map((tab) => tab.label), ["Wardrobe", "Outfits", "Inspo", "Travel"]);
  assert.deepEqual(nav.OUTFITS_TABS.map((tab) => tab.id), ["outfits", "sheets"]);
  // Every page is reachable from exactly one entry.
  for (const id of nav.PAGE_IDS) assert.equal(nav.PHONE_TABS.filter((tab) => tab.pages.includes(id)).length, 1, id);
  assert.equal(nav.phoneTabOf("sheets").id, "outfits");

  for (const [view, currentLabel] of [["sheets", "Outfits"], ["wardrobe", "Wardrobe"], ["travel", "Travel"]]) {
    const html = renderToStaticMarkup(createElement(bottomNav.BottomNav, { view, onSelect() {} }));
    assert.doesNotMatch(html, /Overview/);
    const current = [...html.matchAll(/<button[^>]*aria-current="page"[^>]*>[\s\S]*?bottom-nav__label">([^<]+)</g)].map((match) => match[1]);
    assert.deepEqual(current, [currentLabel], view);
  }
});

test("the sidebar draws each page's count, and no count it does not have", () => {
  const html = renderSidebar({ view: "outfits", counts: { wardrobe: 55, outfits: 10, sheets: 0, travel: 3 } });
  const count = (id) => html.match(new RegExp(`id="sidebar-count-${id}"[^>]*>(\\d+)<`))?.[1];
  assert.equal(count("wardrobe"), "55");
  assert.equal(count("outfits"), "10");
  assert.equal(count("sheets"), "0");
  assert.equal(count("travel"), "3");
  assert.equal(count("inspo"), undefined);
  // The button names the page only; the count describes it.
  assert.match(html, /aria-describedby="sidebar-count-outfits"[^>]*>[\s\S]*?<span>Outfits<\/span>/);
});

test("the Tools group holds How do I look?, My colours and Declutter, in that order, below the pages", () => {
  const tools = [
    { id: "declutter", count: 41, hint: "41 pieces you haven't worn", onOpen() {} },
    { id: "mirror", onOpen() {} },
    { id: "colors", hint: "Your palette: Deep Autumn", onOpen() {} },
  ];
  const html = renderSidebar({ tools });
  const order = labels(html);
  assert.deepEqual(order.slice(0, 5), ["Wardrobe", "Outfits", "Cheat sheets", "Inspo", "Travel"]);
  assert.deepEqual(order.slice(5, 8), ["How do I look?", "My colours", "Declutter"]);
  assert.match(html, />Tools</);
  assert.match(html, /id="sidebar-count-declutter"[^>]*>41</);
  assert.match(html, /data-tool="colors"[^>]*title="Your palette: Deep Autumn"|title="Your palette: Deep Autumn"[^>]*data-tool="colors"/);

  // Declutter with nothing to review is left out; the others stay in place.
  const without = labels(renderSidebar({ tools: tools.filter((tool) => tool.id !== "declutter") }));
  assert.ok(!without.includes("Declutter"));
  assert.deepEqual(without.slice(5, 7), ["How do I look?", "My colours"]);
  // No tools given (before App knows them): no empty group.
  assert.doesNotMatch(renderSidebar({}), />Tools</);
  // While the archive is not ready the tools cannot be opened.
  assert.equal([...renderSidebar({ tools: tools.map((tool) => ({ ...tool, disabled: true })) }).matchAll(/data-tool="[^"]+"/g)].length, 3);
  assert.equal([...renderSidebar({ tools: tools.map((tool) => ({ ...tool, disabled: true })) }).matchAll(/<button[^>]*disabled=""[^>]*data-tool=|<button[^>]*data-tool=[^>]*disabled=""/g)].length, 3);
});

test("a page's actions: secondary first, the one primary last; Wardrobe's is drawn by the import chip", () => {
  const noop = () => {};
  const declared = {
    count: 10,
    secondary: [{ id: "suggest-outfit", label: "Suggest outfit", ai: true, onActivate: noop }],
    primary: { id: "new-outfit", label: "Outfit", ariaLabel: "New outfit", haspopup: "dialog", onActivate: noop },
  };
  const html = renderToStaticMarkup(createElement(actions.PageActionButtons, { actions: declared }));
  const buttons = [...html.matchAll(/<button[^>]*data-page-action="([^"]+)"[^>]*>/g)];
  assert.deepEqual(buttons.map((match) => match[1]), ["suggest-outfit", "new-outfit"]);
  assert.match(buttons[0][0], /top-action--secondary ai-action/);
  assert.match(buttons[1][0], /top-action--primary/);
  assert.match(buttons[1][0], /aria-label="New outfit"/);
  assert.match(buttons[1][0], /aria-haspopup="dialog"/);
  assert.equal([...html.matchAll(/top-action--primary/g)].length, 1);

  // The phone row keeps the primary's label visible.
  const row = renderToStaticMarkup(createElement(actions.PageActionButtons, { actions: declared, variant: "row" }));
  assert.match(row, /class="overview-panel-head__add"[^>]*>[\s\S]*<span>Outfit<\/span>/);

  const wardrobe = { primary: { id: "add-clothes", label: "Add clothes", inHeader: false, onActivate: noop } };
  assert.equal(actions.hasShownActions(wardrobe), false);
  assert.equal(renderToStaticMarkup(createElement(actions.PageActionButtons, { actions: wardrobe })), "");
  assert.equal(actions.hasShownActions(null), false);
  assert.equal(actions.hasShownActions(declared), true);
});

test("one title per page: the header's <h1> carries the count the page declares", () => {
  const html = renderToStaticMarkup(createElement(header.PageHeader, { title: "Outfits", count: 10 }));
  assert.equal([...html.matchAll(/<h1/g)].length, 1);
  assert.match(html, /<h1[^>]*>Outfits<span[^>]*>10<\/span><\/h1>/);
  assert.match(renderToStaticMarkup(createElement(header.PageHeader, { title: "Wardrobe" })), /<h1[^>]*>Wardrobe<\/h1>/);
});

test("Wardrobe's views are tabs: Pieces is one of them", () => {
  const html = renderToStaticMarkup(createElement(tabs.SectionTabs, {
    tabs: nav.WARDROBE_VIEWS, current: "pieces", onSelect() {}, label: "Wardrobe views", idPrefix: "wardrobe", panelId: "wardrobe-panel",
  }));
  assert.match(html, /role="tablist" aria-label="Wardrobe views"/);
  const tabTags = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]+)</g)];
  assert.deepEqual(tabTags.map((match) => match[1]), ["Gallery", "Pieces"]);
  assert.match(tabTags[1][0], /aria-selected="true"/);
  assert.match(tabTags[1][0], /tabindex="0"/);
  assert.match(tabTags[0][0], /tabindex="-1"/);
  assert.match(tabTags[1][0], /id="wardrobe-tab-pieces"/);
  assert.match(tabTags[1][0], /aria-controls="wardrobe-panel"/);
});

test("the pages that lost their own header declare their actions instead", async () => {
  const read = (file) => readFile(path.join(root, "src", file), "utf8");
  const outfits = await read("outfits.jsx");
  assert.match(outfits, /<PageActions[\s\S]*?id: "suggest-outfit"[\s\S]*?id: "new-outfit"/);
  assert.doesNotMatch(outfits, /overview-panel-head/);
  const sheets = await read("cheat-sheets.jsx");
  assert.match(sheets, /<PageActions[\s\S]*?id: "new-cheat-sheet"[\s\S]*?className: "cheat-new-button"/);
  const travel = await read("travel.jsx");
  assert.match(travel, /<PageActions[\s\S]*?id: "new-suitcase"/);
  const app = await read("App.jsx");
  assert.match(app, /id: "add-inspo"/);
  assert.match(app, /id: "add-clothes"[^}]*inHeader: false/);
});
