// Pure decisions of the cheat sheet editor (src/cheat-sheets.jsx), kept out of
// the component so node:test can check them without a DOM.
import { CHEAT_SHEET_MAX_PIECE_SCALE, CHEAT_SHEET_MIN_LOGICAL_HEIGHT, CHEAT_SHEET_MIN_PIECE_SCALE, CHEAT_SHEET_PIECE_SCALE_STEP, CHEAT_SHEET_WIDTH, normalizeCheatSheetScale } from "../shared/cheat-sheet-layout.mjs";

/** The shortest sheet there is: the ratio to assume until the real one is known. */
export const FALLBACK_SHEET_RATIO = CHEAT_SHEET_WIDTH / CHEAT_SHEET_MIN_LOGICAL_HEIGHT;

/** Every size a piece can take on the sheet, smallest first: 50%, 60% … 150%. */
export function pieceScaleOptions() {
  const options = [];
  const steps = Math.round((CHEAT_SHEET_MAX_PIECE_SCALE - CHEAT_SHEET_MIN_PIECE_SCALE) / CHEAT_SHEET_PIECE_SCALE_STEP);
  for (let index = 0; index <= steps; index += 1) {
    options.push(Math.round((CHEAT_SHEET_MIN_PIECE_SCALE + index * CHEAT_SHEET_PIECE_SCALE_STEP) * 10) / 10);
  }
  return options;
}

/** A piece's size as the size menu lists it: a value off the steps snaps to the nearest one. */
export function pieceScaleValue(scale) {
  let wanted;
  try { wanted = normalizeCheatSheetScale(scale); } catch { wanted = Number.isFinite(scale) ? scale : 1; }
  const options = pieceScaleOptions();
  return options.reduce((best, option) => (Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best), options[0]);
}

/**
 * What the preview pane shows, in the order the editor has always chosen it:
 * the AI finish when asked for, the saved image while nothing changed, the
 * draft being composed, the last saved image while a draft cannot render, or
 * the placeholder.
 */
export function sheetPreviewKind({ showingAi = false, dirty = false, savedSheet = null, renderReady = false, title = "", preview = null }) {
  if (showingAi) return "ai";
  if (!dirty && savedSheet?.originalImage) return "saved";
  if (renderReady || (dirty && String(title).trim() && preview?.bands?.length)) return "bands";
  if (savedSheet?.originalImage) return "stale";
  return "placeholder";
}

/** The source whose pixels the preview shows, when it is an image file. */
export function sheetPreviewImage(kind, savedSheet) {
  if (kind === "ai") return savedSheet?.aiImage || null;
  if (kind === "saved" || kind === "stale") return savedSheet?.originalImage || null;
  return null;
}

/**
 * Width over height of what the preview shows, so the whole sheet fits the
 * pane. Rendered bands know their size; a saved image is known once loaded
 * (`imageRatios`, by source); anything else is the shortest sheet.
 */
export function sheetPreviewRatio(kind, { savedSheet = null, preview = null, imageRatios = {} } = {}) {
  if (kind === "bands" && preview?.width > 0 && preview?.height > 0) return preview.width / preview.height;
  const image = sheetPreviewImage(kind, savedSheet);
  const ratio = image ? imageRatios[image] : null;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : FALLBACK_SHEET_RATIO;
}

/** Beautify's label: a draft is saved first, a finish can be made again. */
export function beautifyLabel({ dirty = false, savedSheet = null }) {
  if (dirty || !savedSheet) return "Save & beautify";
  return savedSheet.aiImage ? "Beautify again" : "Beautify";
}

/** Download's label: what it will write, and whether it saves first. */
export function downloadLabel({ saving = false, dirty = false, canSave = false, savedSheet = null, showingAi = false }) {
  if (saving) return "Saving…";
  if (dirty && canSave) return "Save & download";
  if (dirty && savedSheet?.originalImage) return "Download saved";
  if (dirty) return "Save & download";
  if (showingAi) return "Download AI finish";
  return savedSheet?.aiImage ? "Download original" : "Download";
}

/** Whether the art direction differs from the suggested one (ignoring outer spaces). */
export function isCustomPrompt(prompt, suggested) {
  return String(prompt || "").trim() !== String(suggested || "").trim();
}
