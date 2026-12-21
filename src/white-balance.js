// What the import tray says about the white-sheet correction, and the choice
// this browser remembers for it. No React here, so node can test it.

// Like the sidebar state, a habit of whoever sits at this browser: it does not
// belong to the archive, so it stays out of browser-state.js.
const PREFERENCE_KEY = "wardrobe:import-white-balance";

export function readWhiteBalancePreference(storage = globalThis.localStorage) {
  try { return storage.getItem(PREFERENCE_KEY) === "true"; } catch { return false; }
}

export function writeWhiteBalancePreference(value, storage = globalThis.localStorage) {
  try { storage.setItem(PREFERENCE_KEY, String(Boolean(value))); } catch { /* private mode: this window only */ }
}

const NOT_CORRECTED = {
  not_found: "White sheet not found, colors not corrected",
  overexposed: "White sheet overexposed, colors not corrected",
  too_dark: "White sheet too dark, colors not corrected",
  cast_too_strong: "Light too strongly tinted, colors not corrected",
};

/** `whiteBalance` of an import job: null when the correction was not asked for. */
export function whiteBalanceNote(whiteBalance) {
  if (!whiteBalance) return null;
  if (whiteBalance.applied) return { tone: "applied", text: "Colors balanced with the white sheet" };
  return { tone: "skipped", text: NOT_CORRECTED[whiteBalance.reason] || "White balance failed, colors not corrected" };
}
