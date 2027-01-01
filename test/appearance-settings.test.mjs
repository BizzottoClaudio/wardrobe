import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

// The modules under test are JSX: Vite compiles them (no config file, so none of
// the app's API plugins), and react-dom/server renders them without a browser.
let vite, cacheDir, appearance, settings, skin, sidebar, sidebarUi;
const saved = { window: globalThis.window, document: globalThis.document };

before(async () => {
  cacheDir = mkdtempSync(path.join(tmpdir(), "wardrobe-appearance-"));
  vite = await createServer({
    root, cacheDir, configFile: false, envFile: false, appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: "automatic" },
    resolve: { alias: { "@": path.join(root, "src") } },
  });
  appearance = await vite.ssrLoadModule("/src/appearance-settings.jsx");
  settings = await vite.ssrLoadModule("/src/settings-modal.jsx");
  skin = await vite.ssrLoadModule("/src/skin.js");
  sidebar = await vite.ssrLoadModule("/src/components/AppSidebar.jsx");
  sidebarUi = await vite.ssrLoadModule("/src/components/ui/sidebar.jsx");
});

after(async () => {
  await vite?.close();
  if (cacheDir) rmSync(cacheDir, { recursive: true, force: true });
});

function withBrowser({ search = "", stored } = {}, fn) {
  const values = new Map(stored ? [["wardrobe:skin", stored]] : []);
  const location = { search, get href() { return `http://localhost/${this.search}`; } };
  globalThis.window = {
    location,
    localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    history: { state: null, replaceState: (_state, _title, url) => { location.search = new URL(url, "http://localhost").search; } },
  };
  globalThis.document = { documentElement: { dataset: {} }, querySelector: () => null };
  try { fn({ values, location }); } finally { Object.assign(globalThis, saved); }
}

/** The props of the first element of `type` in a tree of React elements. */
function findProps(node, type) {
  if (Array.isArray(node)) return node.map((child) => findProps(child, type)).find(Boolean);
  if (!node?.props) return undefined;
  return node.type === type ? node.props : findProps(node.props.children, type);
}

const checkedRadios = (html) => [...html.matchAll(/<span[^>]*role="radio"[^>]*>/g)].map(([tag]) => ({
  name: tag.match(/aria-labelledby="appearance-(\w+)-name"/)?.[1],
  checked: tag.includes('aria-checked="true"'),
}));

test("Appearance is the last Settings tab and stays out of the sidebar", () => {
  const tabs = settings.SETTINGS_TABS;
  assert.deepEqual(tabs.map((tab) => tab.id), ["ai", "local", "appearance"]);
  assert.deepEqual(tabs.at(-1), { id: "appearance", label: "Appearance", sidebar: false });

  const html = renderToStaticMarkup(createElement(sidebarUi.SidebarProvider, null,
    createElement(sidebar.AppSidebar, { view: "wardrobe", onSelectView() {}, aiSetup: null, settingsTab: "appearance", onOpenSettings() {} })));
  for (const tab of tabs) assert.equal(html.includes(`<span>${tab.label}</span>`), tab.sidebar !== false, tab.label);
});

// N1: Overview and its sub-entries are gone; Outfits and Cheat sheets are pages
// of their own, and Pieces is a view inside Wardrobe (test/navigation.test.mjs).
test("the sidebar lists every page and marks only the open one", () => {
  const current = (view) => {
    const html = renderToStaticMarkup(createElement(sidebarUi.SidebarProvider, null,
      createElement(sidebar.AppSidebar, { view, onSelectView() {}, aiSetup: null, settingsTab: null, onOpenSettings() {} })));
    for (const label of ["Wardrobe", "Outfits", "Cheat sheets", "Inspo", "Travel"]) assert.ok(html.includes(`<span>${label}</span>`), label);
    for (const label of ["Overview", "Pieces"]) assert.ok(!html.includes(`<span>${label}</span>`), label);
    return [...html.matchAll(/<button[^>]*aria-current="page"[^>]*>(?:<svg[\s\S]*?<\/svg>)?<span>([^<]+)<\/span>/g)].map((match) => match[1]);
  };
  assert.deepEqual(current("sheets"), ["Cheat sheets"]);
  assert.deepEqual(current("wardrobe"), ["Wardrobe"]);
});

test("the options are the known skins, the default first, each with a small preview", () => {
  const { APPEARANCE_OPTIONS } = appearance;
  assert.deepEqual(APPEARANCE_OPTIONS.map(({ id, label }) => [id, label]), [["neumorphic", "Soft"], ["default", "Classic"]]);
  assert.equal(APPEARANCE_OPTIONS[0].id, skin.DEFAULT_SKIN);
  assert.deepEqual(APPEARANCE_OPTIONS.map(({ id }) => id).sort(), [...skin.SKINS].sort());
  for (const { preview, alt } of APPEARANCE_OPTIONS) {
    const file = path.join(root, "public", preview);
    assert.ok(existsSync(file), preview);
    assert.ok(statSync(file).size < 50_000, `${preview} stays small`);
    assert.ok(alt.length > 20);
  }
});

test("the picker checks the skin that readSkin reports", () => {
  for (const id of ["neumorphic", "default"]) {
    withBrowser({ stored: id }, () => {
      skin.initSkin();
      assert.equal(skin.readSkin(), id);
      const html = renderToStaticMarkup(createElement(appearance.AppearancePicker, { value: skin.readSkin(), onValueChange() {} }));
      assert.deepEqual(checkedRadios(html), ["neumorphic", "default"].map((name) => ({ name, checked: name === id })));
    });
  }
});

test("choosing an option applies and stores its skin id", async () => {
  // The real wiring: AppearanceSettings hands setSkin to the picker, and the picker to its RadioGroup.
  let pickerProps;
  const Probe = () => { pickerProps = appearance.AppearanceSettings().props; return null; };
  renderToStaticMarkup(createElement(Probe));
  assert.equal(pickerProps.onValueChange, skin.setSkin);

  const { RadioGroup } = await vite.ssrLoadModule("/src/components/ui/radio-group.jsx");
  const { onValueChange } = findProps(appearance.AppearancePicker(pickerProps), RadioGroup);
  withBrowser({}, ({ values }) => {
    for (const [id, attribute] of [["default", undefined], ["neumorphic", "neumorphic"]]) {
      onValueChange(id, { reason: "none" });
      assert.equal(values.get("wardrobe:skin"), id);
      assert.equal(document.documentElement.dataset.skin, attribute);
      assert.equal(skin.readSkin(), id);
    }
  });
});

test("?skin= wins for the visit without touching the stored choice, until one is made by hand", () => {
  withBrowser({ search: "?skin=default&view=inspo", stored: "neumorphic" }, ({ values, location }) => {
    skin.initSkin();
    assert.equal(skin.readSkin(), "default");
    assert.equal(values.get("wardrobe:skin"), "neumorphic");
    skin.setSkin("neumorphic");
    assert.equal(skin.readSkin(), "neumorphic");
    assert.equal(location.search, "?view=inspo");
    assert.equal(skin.resolveSkin(), "neumorphic");
  });
});
