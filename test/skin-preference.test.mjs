import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

// A minimal browser: <html> with a dataset, a theme-color meta, localStorage,
// location, history and the storage event. Enough for src/skin.js and for the
// inline script in index.html.
function makeBrowser({ search = "", stored = {}, storageThrows = false, themeColor = "#f4f0e8" } = {}) {
  const values = new Map(Object.entries(stored));
  const listeners = new Map();
  const meta = { content: themeColor, getAttribute: () => meta.content, setAttribute: (_, v) => { meta.content = v; } };
  const html = { dataset: {} };
  const location = { search, pathname: "/", hash: "", get href() { return `http://localhost${this.pathname}${this.search}${this.hash}`; } };
  const localStorage = {
    getItem(key) { if (storageThrows) throw new Error("blocked"); return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { if (storageThrows) throw new Error("blocked"); values.set(key, String(value)); },
  };
  const window = {
    location,
    history: {
      state: null,
      replaceState(_state, _title, url) {
        const parsed = new URL(url, "http://localhost");
        location.pathname = parsed.pathname;
        location.search = parsed.search;
        location.hash = parsed.hash;
      },
    },
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type) { listeners.delete(type); },
  };
  Object.defineProperty(window, "localStorage", { get() { if (storageThrows === "getter") throw new Error("denied"); return localStorage; } });
  const document = {
    documentElement: html,
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? meta : null),
  };
  return { window, document, html, meta, values, listeners, location };
}

async function withBrowser(options, fn) {
  const browser = makeBrowser(options);
  const saved = { window: globalThis.window, document: globalThis.document };
  globalThis.window = browser.window;
  globalThis.document = browser.document;
  try {
    // A fresh module per browser: skin.js remembers the default theme color.
    const skin = await import(`../src/skin.js?case=${Math.random()}`);
    await fn(skin, browser);
  } finally {
    globalThis.window = saved.window;
    globalThis.document = saved.document;
  }
}

test("setSkin applies the attribute, the theme color and the stored choice, and drops ?skin=", async () => {
  await withBrowser({ search: "?skin=default&view=overview" }, async (skin, b) => {
    assert.equal(skin.readSkin(), "default");
    skin.setSkin("neumorphic");
    assert.equal(b.html.dataset.skin, "neumorphic");
    assert.equal(b.meta.content, "#f2ebdf");
    assert.equal(b.values.get("wardrobe:skin"), "neumorphic");
    assert.equal(b.location.search, "?view=overview");
    skin.setSkin("default");
    assert.equal(b.html.dataset.skin, undefined);
    assert.equal(b.meta.content, "#f4f0e8");
    assert.equal(b.values.get("wardrobe:skin"), "default");
    assert.throws(() => skin.setSkin("dark"), TypeError);
  });
});

test("the URL wins over the stored choice and is not saved", async () => {
  await withBrowser({ search: "?skin=neumorphic", stored: { "wardrobe:skin": "default" } }, async (skin, b) => {
    assert.equal(skin.resolveSkin(), "neumorphic");
    skin.initSkin();
    assert.equal(b.html.dataset.skin, "neumorphic");
    assert.equal(b.values.get("wardrobe:skin"), "default");
  });
  await withBrowser({ search: "?skin=default", stored: { "wardrobe:skin": "neumorphic" } }, async (skin) => {
    assert.equal(skin.resolveSkin(), "default");
  });
  await withBrowser({ search: "?skin=bogus", stored: { "wardrobe:skin": "neumorphic" } }, async (skin) => {
    assert.equal(skin.resolveSkin(), "neumorphic");
  });
});

test("with no choice the official look is the neumorphic one; the classic stays choosable", async () => {
  await withBrowser({}, async (skin, b) => {
    assert.equal(skin.DEFAULT_SKIN, "neumorphic");
    assert.equal(skin.resolveSkin(), "neumorphic");
    skin.initSkin();
    assert.equal(b.html.dataset.skin, "neumorphic");
    assert.equal(b.meta.content, "#f2ebdf");
  });
  await withBrowser({ stored: { "wardrobe:skin": "default" } }, async (skin, b) => {
    assert.equal(skin.resolveSkin(), "default");
    skin.initSkin();
    assert.equal(b.html.dataset.skin, undefined);
  });
  await withBrowser({ stored: { "wardrobe:skin": "bogus" } }, async (skin) => {
    assert.equal(skin.resolveSkin(), "neumorphic");
  });
});

test("a storage that throws never breaks the skin", async () => {
  for (const storageThrows of [true, "getter"]) {
    await withBrowser({ storageThrows }, async (skin, b) => {
      assert.equal(skin.resolveSkin(), "neumorphic");
      skin.setSkin("default");
      assert.equal(b.html.dataset.skin, undefined);
      skin.setSkin("neumorphic");
      assert.equal(b.html.dataset.skin, "neumorphic");
    });
  }
});

test("a choice made in another tab arrives through the storage event", async () => {
  await withBrowser({}, async (skin, b) => {
    let calls = 0;
    const unsubscribe = skin.subscribeSkin(() => { calls += 1; });
    b.values.set("wardrobe:skin", "neumorphic");
    b.listeners.get("storage")({ key: "wardrobe:skin" });
    assert.equal(b.html.dataset.skin, "neumorphic");
    assert.equal(calls, 1);
    b.listeners.get("storage")({ key: "something-else" });
    assert.equal(calls, 1);
    unsubscribe();
    assert.equal(b.listeners.has("storage"), false);
  });
});

for (const page of ["index.html", "showcase.html"]) {
  test(`the inline script in ${page} follows the same key, list and rules`, async () => {
    const htmlText = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    const script = htmlText.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(script, "inline skin script present");
    assert.ok(htmlText.indexOf("<script>") < htmlText.indexOf("<title>"), "script before <title>");
    if (page === "index.html") assert.ok(htmlText.indexOf('name="theme-color"') < htmlText.indexOf("<script>"), "script after theme-color");

    const { SKIN_STORAGE_KEY, SKIN_THEME_COLORS } = await import("../src/skin.js");
    assert.ok(script.includes(JSON.stringify(SKIN_STORAGE_KEY)), "same storage key");
    const skins = script.match(/skins = (\{[^}]*\})/)?.[1];
    assert.deepEqual(JSON.parse(JSON.stringify(vm.runInNewContext(`(${skins})`))), { ...SKIN_THEME_COLORS }, "same skins and theme colors");

    const cases = [
      [{ search: "?skin=neumorphic" }, "neumorphic"],
      [{ stored: { "wardrobe:skin": "neumorphic" } }, "neumorphic"],
      [{ search: "?skin=default", stored: { "wardrobe:skin": "neumorphic" } }, undefined],
      [{ stored: { "wardrobe:skin": "default" } }, undefined],
      [{ search: "?skin=bogus", stored: { "wardrobe:skin": "default" } }, undefined],
      [{}, "neumorphic"],
      [{ stored: { "wardrobe:skin": "bogus" } }, "neumorphic"],
      [{ storageThrows: true }, "neumorphic"],
    ];
    for (const [options, expected] of cases) {
      const b = makeBrowser(options);
      vm.runInNewContext(script, { document: b.document, location: b.location, localStorage: b.window.localStorage, URLSearchParams });
      assert.equal(b.html.dataset.skin, expected, JSON.stringify(options));
      assert.equal(b.meta.content, SKIN_THEME_COLORS[expected ?? "default"]);
    }
  });
}
