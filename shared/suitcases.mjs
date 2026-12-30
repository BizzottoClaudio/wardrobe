// What a suitcase is, shared by the server (scripts/suitcases-api.mjs, the
// archive validator) and the Travel tab: a title and a set of wardrobe pieces,
// each with its own `packed` check. See docs/travel-suitcases-plan.md.
import { GARMENT_PARTS } from "./garments.mjs";

export const SUITCASE_TITLE_LIMIT = 120;
export const SUITCASE_MAX_PIECES = 1000;
export const SUITCASES_MAX = 200;

/**
 * A suitcase's pieces against the wardrobe on hand: `{ pieces, missing, packed }`.
 * `pieces` are `{ item, packed }` in wardrobe category order, then by name (the
 * stored order means nothing); `missing` are the ids of pieces deleted from the
 * wardrobe, which no count includes.
 */
export function resolveSuitcase(suitcase, itemsById) {
  const pieces = [];
  const missing = [];
  for (const { itemId, packed } of suitcase.pieces) {
    const item = itemsById.get(itemId);
    if (item) pieces.push({ item, packed });
    else missing.push(itemId);
  }
  const rank = (item) => {
    const index = GARMENT_PARTS.findIndex((part) => part.id === item.part);
    return index < 0 ? GARMENT_PARTS.length : index;
  };
  pieces.sort((a, b) => rank(a.item) - rank(b.item)
    || String(a.item.name || "").localeCompare(String(b.item.name || ""))
    || a.item.id.localeCompare(b.item.id));
  return { pieces, missing, packed: pieces.filter((piece) => piece.packed).length };
}

/** Sorted pieces (from resolveSuitcase) as `[{ id, label, pieces }]`, empty categories left out. */
export function groupByCategory(pieces) {
  const groups = [];
  for (const piece of pieces) {
    const part = GARMENT_PARTS.find((entry) => entry.id === piece.item.part);
    const id = part?.id ?? "other";
    if (groups.at(-1)?.id !== id) groups.push({ id, label: part?.label ?? "Other", pieces: [] });
    groups.at(-1).pieces.push(piece);
  }
  return groups;
}

/**
 * What saving the picker sends. A difference from what the picker started
 * with, not the whole list, so a piece added or ticked on another device in the
 * meantime is left alone. `missing` pieces (deleted from the wardrobe) go too.
 */
export function suitcaseDiff(startIds, confirmedIds, missing = []) {
  const start = new Set(startIds);
  const confirmed = new Set(confirmedIds);
  return {
    add: [...confirmed].filter((id) => !start.has(id)),
    remove: [...[...start].filter((id) => !confirmed.has(id)), ...missing],
  };
}
