import test from "node:test";
import assert from "node:assert/strict";
import { filterOverviewIndex, buildOverviewIndex } from "../shared/overview-index.mjs";
import {
  DEFAULT_WARDROBE_SORT, WARDROBE_SORTS, availableWardrobeSorts, browseWardrobe, buildWardrobeIndex,
  compareByCategory, resolveWardrobeSort, searchWardrobe, sortWardrobeItems,
} from "../shared/wardrobe-browse.mjs";

const item = (id, name, part, color, extra = {}) => ({ id, name, part, color, tags: [], ...extra });
const ITEMS = [
  item("b-shirt", "White poplin shirt", "upperbody", "#f7f5f0", { tags: ["cotton", "office"], createdAt: "2026-12-20T10:00:00Z" }),
  item("a-sweater", "Cream knit sweater", "upperbody", "#e8dcc4", { tags: ["knit"], createdAt: "2026-12-28T10:00:00Z" }),
  item("c-coat", "Camel wool coat", "wholebody_up", "#b8875a", { tags: ["wool", "winter"], createdAt: "2026-11-01T10:00:00Z" }),
  item("d-dress", "Midi dress", "dress", "#b7410e", { secondaryColor: "#2a8c87", createdAt: "2026-06-01T10:00:00Z" }),
  item("e-jeans", "Dark jeans", "lowerbody", "#34405a", { tags: ["denim"] }),
  item("f-trousers", "Sage trousers", "lowerbody", "#9aab8c", { tags: ["linen", "summer"], createdAt: "2026-12-30T10:00:00Z" }),
];
const index = buildWardrobeIndex(ITEMS);
const ids = (entries) => entries.map((entry) => entry.id ?? entry.item?.id);
const find = (query) => ids(searchWardrobe(index, query)).sort();

test("search reads the name, the category and the tags, as Pieces did", () => {
  assert.deepEqual(find("poplin"), ["b-shirt"]);
  assert.deepEqual(find("coat"), ["c-coat"]);
  assert.deepEqual(find("office"), ["b-shirt"]);
  assert.deepEqual(find(""), ids(ITEMS).sort());
  assert.deepEqual(find("   "), ids(ITEMS).sort());
});

test("search finds a colour by the name the app prints for it, main or secondary", () => {
  // #b7410e is "rust" and #2a8c87, its secondary, "teal": nothing else in the
  // record says so, and neither word is one of Pieces' colour families.
  assert.deepEqual(find("rust"), ["d-dress"]);
  assert.deepEqual(find("teal"), ["d-dress"]);
  // A name that is also a family word finds the family, as in Pieces: "tan" is brown.
  assert.ok(find("tan").includes("c-coat"));
  // A colour name combines with a garment word as an AND term.
  assert.deepEqual(find("rust dress"), ["d-dress"]);
  assert.deepEqual(find("rust coat"), []);
});

test("search finds a colour by its hex code, with or without #, and by its start while typing", () => {
  assert.deepEqual(find("#b7410e"), ["d-dress"]);
  assert.deepEqual(find("B7410E"), ["d-dress"]);
  assert.deepEqual(find("#b741"), ["d-dress"]);
  assert.deepEqual(find("2a8c87"), ["d-dress"]);
});

test("search finds fabric in the tags and the name", () => {
  assert.deepEqual(find("wool"), ["c-coat"]);
  assert.deepEqual(find("linen"), ["f-trousers"]);
  assert.deepEqual(find("denim"), ["e-jeans"]);
  // Italian fabric words map to the same material, as in Pieces.
  assert.deepEqual(find("lana"), ["c-coat"]);
});

test("the last word may be unfinished; earlier words and a trailing space are whole words", () => {
  assert.deepEqual(find("cre"), ["a-sweater"]);
  assert.deepEqual(find("came"), ["c-coat"]);
  assert.deepEqual(find("came "), []);
  assert.deepEqual(find("kni swe"), []);
  assert.deepEqual(find("knit swe"), ["a-sweater"]);
  // A matched multi-word phrase does not widen through its last word.
  assert.deepEqual(find("zzz"), []);
});

test("Pieces' whole-word search is unchanged unless a caller asks for the prefix", () => {
  const plain = buildOverviewIndex(ITEMS);
  assert.deepEqual(ids(filterOverviewIndex(plain, "cre")), []);
  assert.deepEqual(ids(filterOverviewIndex(plain, "cre", null, { prefix: true })), ["a-sweater"]);
  assert.deepEqual(ids(filterOverviewIndex(plain, "cream")), ["a-sweater"]);
});

test("the default sort is the gallery's order before G1: category order, then id", () => {
  assert.equal(DEFAULT_WARDROBE_SORT, "category");
  assert.equal(WARDROBE_SORTS[0].id, DEFAULT_WARDROBE_SORT);
  const shuffled = [...ITEMS].reverse();
  const before = [...shuffled].sort((a, b) => {
    const order = ["upperbody", "bodysuit", "wholebody_up", "dress", "jumpsuit", "lowerbody"];
    return (order.indexOf(a.part) - order.indexOf(b.part)) || a.id.localeCompare(b.id);
  });
  assert.deepEqual(ids(sortWardrobeItems(shuffled, "category")), ids(before));
  assert.deepEqual(ids(sortWardrobeItems(shuffled, "category")), ["a-sweater", "b-shirt", "c-coat", "d-dress", "e-jeans", "f-trousers"]);
  assert.equal(compareByCategory(ITEMS[0], ITEMS[0]), 0);
});

test("newest and oldest follow createdAt (addedAt for older records); undated pieces go last in both", () => {
  assert.deepEqual(ids(sortWardrobeItems(ITEMS, "newest")), ["f-trousers", "a-sweater", "b-shirt", "c-coat", "d-dress", "e-jeans"]);
  assert.deepEqual(ids(sortWardrobeItems(ITEMS, "oldest")), ["d-dress", "c-coat", "b-shirt", "a-sweater", "f-trousers", "e-jeans"]);
  const legacy = [item("x", "Old", "upperbody", "#000000", { addedAt: "2020-01-01T00:00:00Z" }), item("y", "New", "upperbody", "#000000", { createdAt: "2026-01-01T00:00:00Z" })];
  assert.deepEqual(ids(sortWardrobeItems(legacy, "oldest")), ["x", "y"]);
});

test("name sorts A to Z, ignoring case and accents", () => {
  const named = [item("1", "éclair top", "upperbody", "#000000"), item("2", "Blazer", "wholebody_up", "#000000"), item("3", "apron", "dress", "#000000")];
  assert.deepEqual(ids(sortWardrobeItems(named, "name")), ["3", "2", "1"]);
});

test("wear sorts use the wear stats, fall back to the category order on ties, and need the stats to exist", () => {
  const wearByItem = {
    "b-shirt": { wearCount: 5, lastWornAt: "2026-12-30" },
    "a-sweater": { wearCount: 5, lastWornAt: "2026-12-01" },
    "c-coat": { wearCount: 1, lastWornAt: "2026-11-02" },
    "d-dress": { wearCount: 0, lastWornAt: null },
    "e-jeans": { wearCount: 0, lastWornAt: null },
  };
  assert.deepEqual(ids(sortWardrobeItems(ITEMS, "most-worn", { wearByItem })), ["b-shirt", "a-sweater", "c-coat", "d-dress", "e-jeans", "f-trousers"]);
  assert.deepEqual(ids(sortWardrobeItems(ITEMS, "least-worn", { wearByItem })), ["d-dress", "e-jeans", "c-coat", "a-sweater", "b-shirt", "f-trousers"]);
  // Without stats a wear sort is not offered, and asking for one gives the default order.
  assert.deepEqual(availableWardrobeSorts().map((sort) => sort.id), ["category", "newest", "oldest", "name"]);
  assert.equal(availableWardrobeSorts({ hasWear: true }).length, WARDROBE_SORTS.length);
  assert.equal(resolveWardrobeSort("most-worn"), "category");
  assert.equal(resolveWardrobeSort("most-worn", { hasWear: true }), "most-worn");
  assert.equal(resolveWardrobeSort("nonsense", { hasWear: true }), "category");
  assert.deepEqual(ids(sortWardrobeItems(ITEMS, "most-worn")), ids(sortWardrobeItems(ITEMS, "category")));
});

test("browse: category counts follow the search and the extra filter, the list also the category", () => {
  const all = browseWardrobe(index);
  assert.deepEqual(all.counts, { all: 6, upperbody: 2, wholebody_up: 1, dress: 1, lowerbody: 2 });
  assert.equal(all.items.length, 6);

  const tops = browseWardrobe(index, { type: "upperbody" });
  assert.deepEqual(ids(tops.items), ["a-sweater", "b-shirt"]);
  assert.equal(tops.counts.all, 6, "the counts do not depend on the chosen category");

  const wool = browseWardrobe(index, { query: "wool" });
  assert.deepEqual(wool.counts, { all: 1, wholebody_up: 1 });
  assert.deepEqual(ids(wool.items), ["c-coat"]);
  assert.deepEqual(ids(browseWardrobe(index, { query: "wool", type: "upperbody" }).items), []);

  const dark = browseWardrobe(index, { extraFilter: (entry) => entry.part === "lowerbody", sort: "newest" });
  assert.deepEqual(dark.counts, { all: 2, lowerbody: 2 });
  assert.deepEqual(ids(dark.items), ["f-trousers", "e-jeans"]);
});

test("browse keeps up with a 300-piece wardrobe", () => {
  const many = Array.from({ length: 300 }, (_, i) => item(`import-${i}`, `Bench piece ${String(i).padStart(3, "0")}`, ["upperbody", "lowerbody", "dress", "shoes"][i % 4], ["#f7f5f0", "#34405a", "#b7410e"][i % 3], { tags: ["bench"], createdAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
  const big = buildWardrobeIndex(many);
  const started = performance.now();
  for (const query of ["b", "be", "ben", "benc", "bench", "bench p", "bench pi", "bench piece 1", "rust", "#34"]) browseWardrobe(big, { query, sort: "newest" });
  const perKey = (performance.now() - started) / 10;
  assert.ok(perKey < 25, `${perKey.toFixed(1)} ms per keystroke`);
  assert.equal(browseWardrobe(big, { query: "rust" }).items.length, 100);
});
