// The outfit panel's stage has two views behind a switch (C2 · B): the pieces
// themselves, and the same pieces on the model. Everything AI — the generate
// button, how long it takes, the quality — lives in the second one only.

export const OUTFIT_STAGE_VIEWS = [
  { id: "pieces", label: "Pieces" },
  { id: "model", label: "On model" },
];

/**
 * Where the panel opens. On model when there is something to see there: a
 * photo, one being made, or the reason the last one failed (the error lives in
 * that view, so opening on Pieces would hide it). Otherwise Pieces, which is
 * always there and costs nothing.
 */
export function initialOutfitStage(outfit) {
  if (!outfit) return "pieces";
  if (outfit.modeledImage) return "model";
  if (outfit.modeledStatus === "processing" || outfit.modeledStatus === "error") return "model";
  return "pieces";
}

/**
 * What the On model view shows: the photo (with its refine chip, or the
 * progress over it), the progress alone while the first one is made, or the
 * empty invitation with the button.
 */
export function modelStageKind(outfit) {
  if (outfit?.modeledImage) return "photo";
  if (outfit?.modeledStatus === "processing") return "making";
  return "empty";
}

/**
 * A small sign on the On model tab while you look at Pieces, so a photo being
 * made or a failed one is not out of sight: "making", "failed" or null.
 */
export function modelTabSignal(outfit, generateError = "") {
  if (outfit?.modeledStatus === "processing") return "making";
  if (generateError || outfit?.modeledStatus === "error") return "failed";
  return null;
}

/**
 * The tab a key moves to, in the WAI-ARIA tabs pattern with automatic
 * activation: arrows wrap, Home and End jump. Null for any other key.
 */
export function stageViewForKey(current, key) {
  const ids = OUTFIT_STAGE_VIEWS.map((view) => view.id);
  const index = Math.max(0, ids.indexOf(current));
  if (key === "ArrowRight") return ids[(index + 1) % ids.length];
  if (key === "ArrowLeft") return ids[(index - 1 + ids.length) % ids.length];
  if (key === "Home") return ids[0];
  if (key === "End") return ids.at(-1);
  return null;
}
