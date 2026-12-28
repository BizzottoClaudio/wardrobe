// Which look the web app wears (docs/neumorphic-restyle-plan.md, D1-D2).
//
// The skin is an attribute on <html>, `data-skin="neumorphic"`, read by the CSS
// in src/skins/neumorphic/. Without it the app is the classic look, unchanged.
//
// The choice is per browser, like the sidebar: localStorage["wardrobe:skin"]. It
// never travels in a backup and never reaches the server. `?skin=neumorphic` and
// `?skin=default` in the URL win over it and are not saved.
//
// The inline script in index.html and showcase.html applies the same rules before
// the first paint; test/skin-preference.test.mjs keeps the two in step.
import { useSyncExternalStore } from "react";

export const SKIN_STORAGE_KEY = "wardrobe:skin";
export const DEFAULT_SKIN = "default";
/** Every skin besides the default, with the theme-color its ground paints. */
export const SKIN_THEME_COLORS = Object.freeze({ neumorphic: "#f2ebdf" });
export const SKINS = Object.freeze([DEFAULT_SKIN, ...Object.keys(SKIN_THEME_COLORS)]);

const listeners = new Set();
let defaultThemeColor = null;

const isSkin = (value) => typeof value === "string" && SKINS.includes(value);
const root = () => (typeof document === "undefined" ? null : document.documentElement);

function storage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readStored() {
  try {
    const value = storage()?.getItem(SKIN_STORAGE_KEY);
    return isSkin(value) ? value : null;
  } catch {
    return null;
  }
}

function readUrl() {
  try {
    const value = new URLSearchParams(window.location.search).get("skin");
    return isSkin(value) ? value : null;
  } catch {
    return null;
  }
}

/** The skin on <html> right now: what the user sees. */
export function readSkin() {
  const value = root()?.dataset.skin;
  return isSkin(value) ? value : DEFAULT_SKIN;
}

function themeColorMeta() {
  return typeof document === "undefined" ? null : document.querySelector('meta[name="theme-color"]');
}

function apply(skin) {
  const html = root();
  if (!html) return;
  const meta = themeColorMeta();
  if (meta && defaultThemeColor === null && readSkin() === DEFAULT_SKIN) {
    defaultThemeColor = meta.getAttribute("content");
  }
  if (skin === DEFAULT_SKIN) {
    delete html.dataset.skin;
    if (meta && defaultThemeColor !== null) meta.setAttribute("content", defaultThemeColor);
  } else {
    html.dataset.skin = skin;
    meta?.setAttribute("content", SKIN_THEME_COLORS[skin]);
  }
  for (const listener of listeners) listener();
}

function dropUrlParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("skin")) return;
    url.searchParams.delete("skin");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch {
    // No history API (or a sandboxed frame): the parameter simply stays.
  }
}

/**
 * Chooses a skin by hand: applied at once, remembered in this browser, and the
 * `?skin=` parameter is removed so a reload shows what was chosen.
 */
export function setSkin(skin) {
  if (!isSkin(skin)) throw new TypeError(`Unknown skin: ${skin}`);
  try {
    storage()?.setItem(SKIN_STORAGE_KEY, skin);
  } catch {
    // Private mode or blocked storage: the choice lasts until the page closes.
  }
  dropUrlParam();
  apply(skin);
}

/** The skin the rules pick from the URL and the stored choice. */
export function resolveSkin() {
  return readUrl() ?? readStored() ?? DEFAULT_SKIN;
}

/** Re-applies the resolved skin; the inline script normally already has. */
export function initSkin() {
  const skin = resolveSkin();
  if (skin !== readSkin()) apply(skin);
  return skin;
}

function onStorage(event) {
  if (event.key !== null && event.key !== SKIN_STORAGE_KEY) return;
  if (readUrl()) return; // the URL wins in this tab
  const next = readStored() ?? DEFAULT_SKIN;
  if (next !== readSkin()) apply(next);
}

export function subscribeSkin(listener) {
  if (listeners.size === 0 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => DEFAULT_SKIN;

/** The active skin, re-rendering when it changes here or in another tab. */
export function useSkin() {
  return useSyncExternalStore(subscribeSkin, readSkin, serverSnapshot);
}
