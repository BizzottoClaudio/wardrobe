// Pure helpers for the outfit composer's filter column (PiecePicker, layout
// "composer", O2 · B). No React here, so node:test can reach them
// (test/piece-picker-composer.test.mjs).
import { filterByPart, filterByTags, overviewTagKey as tagKey } from "../../shared/overview-index.mjs";

/**
 * The categories the column lists, each with how many pieces tapping it would
 * show given the search and the tags already on.
 *
 * A category the wardrobe has no piece of is left out (a long list of zeros
 * helps nobody), except "All" and the one that is selected, which must stay
 * reachable. A category whose pieces the search hides stays, with 0, so the
 * list does not jump while typing.
 *
 * @param {Array<{id:string,label:string}>} types  WARDROBE_TYPES ("all" first).
 * @param {Array<{item:object}>} allEntries        Every entry of the index.
 * @param {Array<{item:object}>} searched          Entries the search keeps.
 * @param {string[]} activeTags
 * @param {string} selected                        The selected category id.
 */
export function categoryFacets(types, allEntries, searched, activeTags, selected) {
  const owned = new Set(allEntries.map((entry) => entry.item?.part));
  const tagged = filterByTags(searched, activeTags);
  return types
    .filter((type) => type.id === "all" || type.id === selected || owned.has(type.id))
    .map((type) => ({ ...type, count: filterByPart(tagged, type.id).length }));
}

/**
 * How many pieces each tag chip would leave, given the search, the category and
 * the tags already on (tags combine with AND). For a tag that is on, that is
 * what the grid shows now.
 *
 * @param {Array<{tag:string}>} chips       In display order; the order is kept.
 * @param {Array<{item:object}>} searched   Entries the search keeps.
 * @param {string} category
 * @param {string[]} activeTags
 */
export function tagFacets(chips, searched, category, activeTags) {
  const pool = filterByTags(filterByPart(searched, category), activeTags);
  const counts = new Map();
  for (const entry of pool) {
    const seen = new Set();
    for (const tag of Array.isArray(entry.item?.tags) ? entry.item.tags : []) {
      const key = tagKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return chips.map((chip) => ({ ...chip, count: counts.get(tagKey(chip.tag)) || 0 }));
}

/**
 * What the collapsed column's toggle says is on, so a narrow window still shows
 * the active filter: "Tops · #office · “linen”". Empty when nothing is on.
 */
export function filterSummary({ categoryLabel = "", tags = [], query = "" } = {}) {
  const parts = [];
  if (categoryLabel) parts.push(categoryLabel);
  for (const tag of tags) parts.push(`#${tag}`);
  const trimmed = String(query || "").trim();
  if (trimmed) parts.push(`“${trimmed}”`);
  return parts.join(" · ");
}

/**
 * Radio group keyboard (WAI-ARIA radio pattern): arrows move and wrap, Home and
 * End jump to the ends. Returns the new index, or null for any other key.
 */
export function radioKeyIndex(key, index, length) {
  if (!length) return null;
  switch (key) {
    case "ArrowDown":
    case "ArrowRight": return (index + 1) % length;
    case "ArrowUp":
    case "ArrowLeft": return (index - 1 + length) % length;
    case "Home": return 0;
    case "End": return length - 1;
    default: return null;
  }
}

/** Where focus goes after the tray piece at `index` is removed from `length` pieces: the one that took its place, else the one before, else nothing (-1). */
export function trayFocusAfterRemoval(index, length) {
  const remaining = length - 1;
  if (remaining <= 0) return -1;
  return Math.min(index, remaining - 1);
}
