import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { beautifyLabel, downloadLabel, FALLBACK_SHEET_RATIO, isCustomPrompt, pieceScaleOptions, pieceScaleValue, sheetPreviewImage, sheetPreviewKind, sheetPreviewRatio } from "../src/cheat-sheet-editor.js";
import { normalizeCheatSheetScale } from "../shared/cheat-sheet-layout.mjs";

const SAVED = { id: "s1", title: "Capsule week", originalImage: "/api/cheat-sheets/assets/s1/original.png", aiImage: null };
const SAVED_AI = { ...SAVED, aiImage: "/api/cheat-sheets/assets/s1/ai.png" };
const BANDS = { width: 2400, height: 4800, bands: [{ dataUrl: "data:," }] };

test("the size menu lists every size the layout accepts, from 50% to 150%", () => {
  const options = pieceScaleOptions();
  assert.deepEqual(options, [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5]);
  for (const option of options) assert.equal(normalizeCheatSheetScale(option), option, `${option} must save as it is`);
});

test("a piece's size shows as a size the menu has, even when it is off the steps", () => {
  assert.equal(pieceScaleValue(undefined), 1, "an old sheet without sizes is at 100%");
  assert.equal(pieceScaleValue(1.2), 1.2);
  assert.equal(pieceScaleValue(1.24), 1.2);
  assert.equal(pieceScaleValue(9), 1.5);
  assert.equal(pieceScaleValue(0.1), 0.5);
  assert.equal(pieceScaleValue(Number.NaN), 1);
});

test("the preview shows the AI finish, the saved sheet, the draft, the last saved sheet or the placeholder, in that order", () => {
  assert.equal(sheetPreviewKind({ showingAi: true, savedSheet: SAVED_AI }), "ai");
  assert.equal(sheetPreviewKind({ dirty: false, savedSheet: SAVED, preview: BANDS, renderReady: true }), "saved");
  assert.equal(sheetPreviewKind({ dirty: true, savedSheet: SAVED, title: "Capsule", preview: BANDS, renderReady: true }), "bands");
  assert.equal(sheetPreviewKind({ dirty: true, savedSheet: null, title: "Capsule", preview: BANDS }), "bands", "a draft keeps its last render while the next one composes");
  assert.equal(sheetPreviewKind({ dirty: true, savedSheet: SAVED, title: "", preview: BANDS }), "stale", "without a title the draft cannot render");
  assert.equal(sheetPreviewKind({ dirty: true, savedSheet: null, title: "" }), "placeholder");
});

test("the whole sheet fits the pane: the ratio follows what is shown", () => {
  assert.equal(sheetPreviewRatio("bands", { preview: BANDS }), 0.5);
  assert.equal(sheetPreviewRatio("saved", { savedSheet: SAVED, imageRatios: { [SAVED.originalImage]: 0.3 } }), 0.3);
  assert.equal(sheetPreviewRatio("ai", { savedSheet: SAVED_AI, imageRatios: { [SAVED.originalImage]: 0.3, [SAVED_AI.aiImage]: 0.66 } }), 0.66);
  assert.equal(sheetPreviewRatio("stale", { savedSheet: SAVED, imageRatios: {} }), FALLBACK_SHEET_RATIO, "an image not loaded yet is the shortest sheet");
  assert.equal(sheetPreviewRatio("placeholder"), FALLBACK_SHEET_RATIO);
  assert.equal(sheetPreviewRatio("bands", { preview: { width: 0, height: 0 } }), FALLBACK_SHEET_RATIO);
  assert.equal(FALLBACK_SHEET_RATIO, 0.8, "the placeholder is drawn at 4:5, the shortest sheet there is");
  assert.equal(sheetPreviewImage("placeholder", SAVED), null);
  assert.equal(sheetPreviewImage("stale", SAVED), SAVED.originalImage);
});

test("Beautify says when it saves first, and when it makes another finish", () => {
  assert.equal(beautifyLabel({ dirty: true, savedSheet: SAVED }), "Save & beautify");
  assert.equal(beautifyLabel({ dirty: false, savedSheet: null }), "Save & beautify");
  assert.equal(beautifyLabel({ dirty: false, savedSheet: SAVED }), "Beautify");
  assert.equal(beautifyLabel({ dirty: false, savedSheet: SAVED_AI }), "Beautify again");
});

test("Download names what it writes", () => {
  assert.equal(downloadLabel({ saving: true, dirty: true, canSave: true }), "Saving…");
  assert.equal(downloadLabel({ dirty: true, canSave: true }), "Save & download");
  assert.equal(downloadLabel({ dirty: true, canSave: false, savedSheet: SAVED }), "Download saved");
  assert.equal(downloadLabel({ dirty: true, canSave: false }), "Save & download");
  assert.equal(downloadLabel({ savedSheet: SAVED }), "Download");
  assert.equal(downloadLabel({ savedSheet: SAVED_AI }), "Download original");
  assert.equal(downloadLabel({ savedSheet: SAVED_AI, showingAi: true }), "Download AI finish");
});

test("a prompt counts as custom only when its words change", () => {
  assert.equal(isCustomPrompt("  Soft light.\n", "Soft light."), false);
  assert.equal(isCustomPrompt("Hard light.", "Soft light."), true);
  assert.equal(isCustomPrompt("", "Soft light."), true);
});

// The editor is JSX, which node:test cannot render: these read its source for
// the two rules the user chose (F1, variant A) and that a later edit could undo.
test("the editor has one primary action, Save, and Beautify is a light split button in the bottom bar", async () => {
  const source = await readFile(new URL("../src/cheat-sheets.jsx", import.meta.url), "utf8");
  const editor = source.slice(source.indexOf("function CheatSheetEditor("), source.indexOf("export function CheatSheetsArea("));
  const footer = editor.slice(editor.indexOf("<footer"), editor.indexOf("</footer>"));
  assert.match(footer, /cheat-editor__download[\s\S]*<BeautifySplitButton[\s\S]*cheat-editor__save/, "Download, Beautify, Save: lightest first");
  assert.doesNotMatch(editor, /GenerateButton/, "the brand-coloured generate pill would be a second primary");
  assert.doesNotMatch(editor, /cheat-beautify"/, "no Beautify panel over the pieces");
  assert.match(source, /aria-haspopup="menu"[\s\S]*Customize the prompt/, "the custom prompt opens from Beautify's arrow");
});

test("the editor stylesheets fit the whole sheet in the pane instead of cropping it", async () => {
  const css = await readFile(new URL("../src/cheat-sheets.css", import.meta.url), "utf8");
  assert.match(css, /\.cheat-editor__preview-scroll \{[^}]*container-type: size/);
  assert.match(css, /\.cheat-preview__fit \{[^}]*100cqh \* var\(--cheat-sheet-ratio/);
});
