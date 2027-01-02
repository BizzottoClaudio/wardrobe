import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { OUTFIT_STAGE_VIEWS, initialOutfitStage, modelStageKind, modelTabSignal, stageViewForKey } from "../src/outfit-stage.js";

const FLAT = { id: "o1", name: "Weekend layers", modeledImage: null, modeledStatus: null };
const PHOTO = { ...FLAT, modeledImage: "outfits-assets/o1-modeled.png" };
const MAKING = { ...FLAT, modeledStatus: "processing" };
const FAILED = { ...FLAT, modeledStatus: "error", modeledError: "The image provider timed out." };

test("the switch reads Pieces, then On model", () => {
  assert.deepEqual(OUTFIT_STAGE_VIEWS.map((view) => view.label), ["Pieces", "On model"]);
});

test("the panel opens on the photo when there is one, on the pieces otherwise", () => {
  assert.equal(initialOutfitStage(PHOTO), "model");
  assert.equal(initialOutfitStage(FLAT), "pieces");
  assert.equal(initialOutfitStage(null), "pieces", "an outfit still loading opens on the pieces");
});

test("a photo being made, or a failed one, opens On model, where its progress and error live", () => {
  assert.equal(initialOutfitStage(MAKING), "model");
  assert.equal(initialOutfitStage(FAILED), "model");
  assert.equal(initialOutfitStage({ ...PHOTO, modeledStatus: "error" }), "model");
});

test("On model shows the photo, the progress of the first one, or the empty invitation", () => {
  assert.equal(modelStageKind(PHOTO), "photo");
  assert.equal(modelStageKind({ ...PHOTO, modeledStatus: "processing" }), "photo", "a refine in progress keeps the old photo in view");
  assert.equal(modelStageKind(MAKING), "making");
  assert.equal(modelStageKind(FLAT), "empty");
  assert.equal(modelStageKind(FAILED), "empty", "a failed first photo offers the button again");
});

test("the On model tab signals a photo being made or a failed one, seen from Pieces too", () => {
  assert.equal(modelTabSignal(FLAT), null);
  assert.equal(modelTabSignal(PHOTO), null);
  assert.equal(modelTabSignal(MAKING), "making");
  assert.equal(modelTabSignal(FAILED), "failed");
  assert.equal(modelTabSignal(FLAT, "Could not start generating a model photo."), "failed", "a request the server refused counts too");
  assert.equal(modelTabSignal({ ...FAILED, modeledStatus: "processing" }, ""), "making", "a new attempt replaces the old failure");
});

test("arrow keys move between the two views and wrap; Home and End jump; other keys do nothing", () => {
  assert.equal(stageViewForKey("pieces", "ArrowRight"), "model");
  assert.equal(stageViewForKey("model", "ArrowRight"), "pieces");
  assert.equal(stageViewForKey("pieces", "ArrowLeft"), "model");
  assert.equal(stageViewForKey("model", "Home"), "pieces");
  assert.equal(stageViewForKey("pieces", "End"), "model");
  assert.equal(stageViewForKey("pieces", "ArrowDown"), null, "up and down still scroll the panel");
  assert.equal(stageViewForKey("pieces", "Enter"), null);
});

// The panel's AI lives only in On model: no generate, refine or quality control
// is drawn outside the branches that render that view.
test("outside On model the outfit panel draws no AI control", async () => {
  const source = await readFile(new URL("../src/outfits.jsx", import.meta.url), "utf8");
  const viewer = source.slice(source.indexOf("function OutfitViewer("), source.indexOf("// One nudge at a time"));
  assert.ok(viewer.length > 0);
  const piecesBranch = viewer.slice(viewer.indexOf("if (!onModel) {"), viewer.indexOf("} else if (modelKind === \"photo\")"));
  assert.match(piecesBranch, /OutfitFlatLay/);
  assert.doesNotMatch(piecesBranch, /GenerateButton|StageChip|RefineComposer|StageStatus/);
  const details = viewer.slice(viewer.indexOf('<div className="viewer-details editing">'));
  assert.doesNotMatch(details, /GenerateButton|StageChip|RefineComposer|StageStatus|StageError/, "the details under the stage hold no AI control");
  assert.match(viewer, /\{onModel && failed && \(/, "the error shows only in On model");
  assert.match(viewer, /\{onModel && modelKind === "photo" && \(\s*<RefineComposer/, "the composer mounts only in On model");
});
