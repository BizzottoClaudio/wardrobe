// Search, category counts and sort for Wardrobe (G1). Pure, so both of
// Wardrobe's views (Gallery and Pieces) and the tests read the same rules.
//
// Search is Pieces' search (overview-index.mjs: name, category, tags, colour
// family and the material/pattern/use words in the name or tags, English and
// Italian), widened with what G1 asked for:
//   - the colour's own name, as the app prints it (colorName: "cream", "rust",
//     "sky blue"), for the main and the secondary colour;
//   - the colour's hex code ("#a2502e", or its start while typing);
//   - an unfinished last word ("cre" finds "cream") while typing.
// Fabric has no field of its own in an item record: it lives in the name and
// the tags ("linen", "wool", "cotton"…), which is where the search reads it.

import { colorName, normalizeHex } from "./colors.mjs";
import { GARMENT_PARTS } from "./garments.mjs";
import { buildOverviewIndex, filterOverviewIndex, normalizeOverviewText } from "./overview-index.mjs";

/**
 * The sort orders. "category" is the order the gallery always had (the
 * category order, then a stable id order), so it is the default.
 * `needsWear`: only offered once the wear stats have loaded.
 */
export const WARDROBE_SORTS = [
  { id: "category", label: "Category" },
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name A–Z" },
  { id: "most-worn", label: "Most worn", needsWear: true },
  { id: "least-worn", label: "Least worn", needsWear: true },
];

export const DEFAULT_WARDROBE_SORT = "category";

const PART_ORDER = Object.fromEntries(GARMENT_PARTS.map((part, index) => [part.id, index]));

/** The sorts that can run with what has loaded. */
export function availableWardrobeSorts({ hasWear = false } = {}) {
  return WARDROBE_SORTS.filter((sort) => hasWear || !sort.needsWear);
}

/** A sort id made valid: an unknown one, or a wear sort without wear stats, is the default. */
export function resolveWardrobeSort(sort, { hasWear = false } = {}) {
  return availableWardrobeSorts({ hasWear }).some((entry) => entry.id === sort) ? sort : DEFAULT_WARDROBE_SORT;
}

function colorWords(value) {
  const hex = normalizeHex(value);
  if (!hex) return "";
  return `${colorName(hex) || ""} ${hex.replace("#", "")}`;
}

/**
 * Pieces' search index, with each piece's colour names and hex codes added to
 * the text it is searched by. Entries keep every field of buildOverviewIndex,
 * so the Pieces sections and facets work on it unchanged.
 */
export function buildWardrobeIndex(items = []) {
  return buildOverviewIndex(items).map((entry) => {
    const extra = normalizeOverviewText(`${colorWords(entry.item.color)} ${colorWords(entry.item.secondaryColor)}`);
    if (!extra) return entry;
    return { ...entry, searchText: `${entry.searchText} ${extra}`.trim(), typeSearchText: `${entry.typeSearchText} ${extra}`.trim() };
  });
}

/** Options every Wardrobe search passes to overview-index: the last word may be unfinished. */
export const WARDROBE_SEARCH = Object.freeze({ prefix: true });

/** Index entries that match the query (all of them for an empty one). */
export function searchWardrobe(index, query = "", facet = null) {
  return filterOverviewIndex(index, query, facet, WARDROBE_SEARCH);
}

function addedTime(item) {
  const time = Date.parse(item?.createdAt || item?.addedAt || "");
  return Number.isFinite(time) ? time : null;
}

/** Today's gallery order: category order, then id. */
export function compareByCategory(first, second) {
  return ((PART_ORDER[first.part] ?? 99) - (PART_ORDER[second.part] ?? 99))
    || String(first.id).localeCompare(String(second.id));
}

const byName = (first, second) => normalizeOverviewText(first.name).localeCompare(normalizeOverviewText(second.name), "en");

/**
 * A comparator over items for a sort id. Every order falls back to the
 * category order, so equal keys never shuffle between renders. A piece with no
 * date goes last in both date orders, as does a piece with no wear record in
 * both wear orders (the stats cover every active piece, so that is rare).
 *
 * @param {string} sort
 * @param {{ wearByItem?: Record<string, { wearCount?: number, lastWornAt?: string|null }> }} [context]
 */
export function wardrobeComparator(sort, { wearByItem = null } = {}) {
  const dated = (direction) => (first, second) => {
    const a = addedTime(first), b = addedTime(second);
    if (a === null || b === null) return (a === null) - (b === null);
    return direction * (a - b);
  };
  const worn = (direction) => (first, second) => {
    const a = wearByItem?.[first.id], b = wearByItem?.[second.id];
    if (!a || !b) return (!a) - (!b);
    const count = direction * ((a.wearCount || 0) - (b.wearCount || 0));
    if (count) return count;
    // Same count: the one worn more recently first when looking for the most
    // worn, the one left longest when looking for the least.
    const at = (entry) => Date.parse(entry.lastWornAt || "") || 0;
    return direction * (at(a) - at(b));
  };
  const primary = {
    newest: dated(-1),
    oldest: dated(1),
    name: byName,
    "most-worn": wearByItem ? worn(-1) : null,
    "least-worn": wearByItem ? worn(1) : null,
  }[sort];
  return primary ? (first, second) => primary(first, second) || compareByCategory(first, second) : compareByCategory;
}

/** A sorted copy. */
export function sortWardrobeItems(items, sort, context) {
  return [...items].sort(wardrobeComparator(sort, context));
}

/**
 * Everything the gallery shows for a query, a category, an optional extra
 * filter (the palette match) and a sort.
 *
 * `counts` has one number per category and `all`: what each category pill
 * would show with the same query and extra filter, so a search says where its
 * matches are.
 *
 * @returns {{ items: object[], counts: Record<string, number>, matched: number }}
 */
export function browseWardrobe(index, { query = "", type = "all", extraFilter = null, sort = DEFAULT_WARDROBE_SORT, wearByItem = null } = {}) {
  const matching = searchWardrobe(index, query).map((entry) => entry.item).filter((item) => !extraFilter || extraFilter(item));
  const counts = { all: matching.length };
  for (const item of matching) counts[item.part] = (counts[item.part] || 0) + 1;
  const inType = type === "all" ? matching : matching.filter((item) => item.part === type);
  return { items: sortWardrobeItems(inType, sort, { wearByItem }), counts, matched: matching.length };
}
