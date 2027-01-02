import assert from "node:assert/strict";
import test from "node:test";
import {
  MIN_LOGGED_DAYS_FOR_DECLUTTER,
  UNWORN_AFTER_DAYS,
  UNWORN_OWNERSHIP_FLOOR_DAYS,
  SIGNAL_TYPES,
  deriveDeclutter,
  deriveOutfitWear,
  deriveWearStats,
} from "../scripts/preferences.mjs";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-09-02T12:00:00.000Z");
const daysAgo = (days) => new Date(NOW - days * DAY).toISOString();

// Everything is owned long enough to be questionable, so each test isolates the
// rule it is about rather than tripping the ownership floor by accident.
const wardrobe = [
  { id: "navy-tee", name: "navy tee", part: "upperbody", color: "#1f2a44", createdAt: daysAgo(400) },
  { id: "olive-pants", name: "olive trousers", part: "lowerbody", color: "#5c6b3f", createdAt: daysAgo(400) },
  { id: "red-jacket", name: "red jacket", part: "wholebody_up", color: "#b3222a", createdAt: daysAgo(400) },
  { id: "new-scarf", name: "new scarf", part: "accessories_up", color: "#333333", createdAt: daysAgo(3) },
];

const wear = (itemIds, days) => ({ type: "outfit_worn", at: daysAgo(days), itemIds });
const spreadOver = (days) => Array.from({ length: days }, (_, i) => wear(["navy-tee"], i));

test("outfit_worn is recordable and mirror_submitted still is", () => {
  assert.equal(SIGNAL_TYPES.has("outfit_worn"), true);
  assert.equal(SIGNAL_TYPES.has("mirror_submitted"), true);
});

// ---------------------------------------------------------------------------
// What a wear is
// ---------------------------------------------------------------------------

test("wearing the same combination twice in one day counts once", () => {
  const signals = [wear(["navy-tee", "olive-pants"], 5), wear(["olive-pants", "navy-tee"], 5)];
  const { byItem, loggedDays } = deriveWearStats(signals, { items: wardrobe, outfits: [] });
  assert.equal(byItem["navy-tee"].wearCount, 1, "order of itemIds must not create a second wear");
  assert.equal(loggedDays, 1);
});

test("the same pieces in a different combination are a different wear", () => {
  const signals = [wear(["navy-tee", "olive-pants"], 5), wear(["navy-tee"], 5)];
  const { byItem } = deriveWearStats(signals, { items: wardrobe, outfits: [] });
  assert.equal(byItem["navy-tee"].wearCount, 2);
});

test("a bare mirror_submitted advances progress but names no garment", () => {
  const signals = [{ type: "mirror_submitted", at: daysAgo(1) }];
  const { byItem, loggedDays } = deriveWearStats(signals, { items: wardrobe, outfits: [] });
  assert.equal(loggedDays, 1, "a mirror photo proves the user dressed that day");
  for (const item of wardrobe) {
    assert.equal(byItem[item.id].lastWornAt, null, "it cannot say WHICH garments were worn");
    assert.equal(byItem[item.id].wearCount, 0);
  }
});

test("confidence separates worn from merely styled from untouched", () => {
  const outfits = [{ id: "o1", itemIds: ["olive-pants"] }];
  const { byItem } = deriveWearStats([wear(["navy-tee"], 2)], { items: wardrobe, outfits });
  assert.equal(byItem["navy-tee"].confidence, "worn");
  assert.equal(byItem["olive-pants"].confidence, "styled");
  assert.equal(byItem["red-jacket"].confidence, "untouched");
});

test("an item both styled and worn ranks as worn", () => {
  const outfits = [{ id: "o1", itemIds: ["navy-tee"] }];
  const { byItem } = deriveWearStats([wear(["navy-tee"], 2)], { items: wardrobe, outfits });
  assert.equal(byItem["navy-tee"].confidence, "worn");
});

// ---------------------------------------------------------------------------
// The gate
// ---------------------------------------------------------------------------

test("declutter says nothing until it has been logged long enough", () => {
  const result = deriveDeclutter([wear(["navy-tee"], 1)], { items: wardrobe, outfits: [], now: NOW });
  assert.equal(result.unlocked, false);
  assert.deepEqual(result.candidates, [], "no wear-backed claim before the gate opens");
  assert.ok(result.provisional.length > 0, "the weak proxy is still offered, for a UI that labels it");
  assert.equal(result.daysNeeded, MIN_LOGGED_DAYS_FOR_DECLUTTER);
});

test("unlocking counts distinct days, not signals", () => {
  const sameDay = Array.from({ length: MIN_LOGGED_DAYS_FOR_DECLUTTER + 5 }, (_, i) =>
    ({ type: "outfit_worn", at: daysAgo(1), itemIds: [`filler-${i}`] }));
  assert.equal(deriveDeclutter(sameDay, { items: wardrobe, outfits: [], now: NOW }).unlocked, false,
    "twenty taps in one afternoon is one day of evidence");

  const spread = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), { items: wardrobe, outfits: [], now: NOW });
  assert.equal(spread.unlocked, true);
  assert.equal(spread.loggedDays, MIN_LOGGED_DAYS_FOR_DECLUTTER);
});

// ---------------------------------------------------------------------------
// What it flags once open
// ---------------------------------------------------------------------------

test("a piece worn recently is never a candidate", () => {
  const signals = [...spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), wear(["olive-pants"], 3)];
  const { candidates } = deriveDeclutter(signals, { items: wardrobe, outfits: [], now: NOW });
  assert.equal(candidates.some((c) => c.id === "olive-pants"), false);
});

test("a piece worn once, long ago, is flagged with the month it was last worn", () => {
  const signals = [...spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), wear(["olive-pants"], UNWORN_AFTER_DAYS + 30)];
  const { candidates } = deriveDeclutter(signals, { items: wardrobe, outfits: [], now: NOW });
  const flagged = candidates.find((c) => c.id === "olive-pants");
  assert.ok(flagged, "180+ days since the last wear is worth a second look");
  assert.match(flagged.reason, /^Not worn since \w+/);
  assert.equal(flagged.confidence, "worn");
});

test("the never-worn floor is the wardrobe's own 'fair chance' bar, not the staleness bar", () => {
  // A wardrobe imported last month would surface nothing for six months if a
  // never-worn piece had to clear UNWORN_AFTER_DAYS first.
  assert.ok(UNWORN_OWNERSHIP_FLOOR_DAYS < UNWORN_AFTER_DAYS);
  const items = [{ id: "midling", name: "midling", part: "upperbody", color: "#111111", createdAt: daysAgo(UNWORN_OWNERSHIP_FLOOR_DAYS + 5) }];
  const { candidates } = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), { items, outfits: [], now: NOW });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].reason, "Never worn, never styled");
});

test("a piece bought last week is never called unworn", () => {
  const { candidates, provisional } = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), {
    items: wardrobe, outfits: [], now: NOW,
  });
  assert.equal(candidates.some((c) => c.id === "new-scarf"), false,
    "three days in the wardrobe is not evidence of anything");
  // It is still honestly describable as never styled, without the age claim.
  assert.equal(provisional.find((p) => p.id === "new-scarf").reason, "Never styled");
});

test("an item with no createdAt is never flagged, and never crashes", () => {
  const items = [...wardrobe, { id: "undated", name: "mystery belt", part: "accessories_up", color: "#000000" }];
  const result = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), { items, outfits: [], now: NOW });
  assert.equal(result.candidates.some((c) => c.id === "undated"), false,
    "unknown age is the same refusal deadStock makes");
  assert.equal(result.provisional.find((p) => p.id === "undated").reason, "Never styled");
});

test("styled-but-never-worn reads differently from never-touched", () => {
  const outfits = [{ id: "o1", itemIds: ["olive-pants"] }];
  const { candidates } = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), {
    items: wardrobe, outfits, now: NOW,
  });
  assert.equal(candidates.find((c) => c.id === "olive-pants").reason, "Styled, but never worn");
  assert.equal(candidates.find((c) => c.id === "red-jacket").reason, "Never worn, never styled");
});

test("each candidate carries the facts Declutter shows beside it (R1)", () => {
  const outfits = [
    { id: "o1", name: "Rust dress, camel coat", pieces: [{ itemId: "olive-pants" }, { itemId: "navy-tee" }] },
    { id: "o2", itemIds: ["olive-pants", "olive-pants"] },
  ];
  const signals = [...spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), wear(["red-jacket"], UNWORN_AFTER_DAYS + 30), wear(["red-jacket", "navy-tee"], UNWORN_AFTER_DAYS + 40)];
  const { candidates } = deriveDeclutter(signals, { items: wardrobe, outfits, now: NOW });

  const styled = candidates.find((c) => c.id === "olive-pants");
  assert.equal(styled.addedAt, wardrobe[1].createdAt);
  assert.equal(styled.wearCount, 0);
  assert.deepEqual(styled.outfits, [{ id: "o1", name: "Rust dress, camel coat" }, { id: "o2", name: "" }],
    "every outfit once, by name, an unnamed one included");

  const worn = candidates.find((c) => c.id === "red-jacket");
  assert.equal(worn.wearCount, 2);
  assert.deepEqual(worn.outfits, []);
  // The fields the client already read are unchanged: the facts are additive.
  assert.equal(worn.confidence, "worn");
  assert.match(worn.reason, /^Not worn since/);
  assert.ok(Number.isFinite(worn.rank));
});

test("a worn candidate without a usable added date says so with null, not a guess", () => {
  const items = [{ id: "undated", name: "old belt", part: "accessories_up", color: "#000000", createdAt: "not a date" }];
  const signals = [...spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), wear(["undated"], UNWORN_AFTER_DAYS + 10)];
  const [candidate] = deriveDeclutter(signals, { items, outfits: [], now: NOW }).candidates;
  assert.equal(candidate.id, "undated");
  assert.equal(candidate.addedAt, null);
  assert.equal(candidate.wearCount, 1);
});

test("the strongest case is listed first", () => {
  const { candidates } = deriveDeclutter(spreadOver(MIN_LOGGED_DAYS_FOR_DECLUTTER), {
    items: wardrobe, outfits: [], now: NOW,
  });
  const ranks = candidates.map((c) => c.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a));
});

test("an empty log derives empty wear facts without inventing a verdict", () => {
  const result = deriveDeclutter([], { items: wardrobe, outfits: [], now: NOW });
  assert.equal(result.unlocked, false);
  assert.equal(result.loggedDays, 0);
  assert.deepEqual(result.candidates, []);
});

// ---------------------------------------------------------------------------
// When an outfit was last worn
// ---------------------------------------------------------------------------

const outfitOf = (id, itemIds) => ({ id, name: id, itemIds });

test("an outfit is last worn on the latest wear of exactly its garments", () => {
  const outfits = [outfitOf("commute", ["navy-tee", "olive-pants"])];
  const signals = [wear(["olive-pants", "navy-tee"], 9), wear(["navy-tee", "olive-pants"], 2), wear(["navy-tee", "olive-pants"], 2)];
  const { byOutfit } = deriveWearStats(signals, { items: wardrobe, outfits });
  assert.equal(byOutfit.commute.lastWornAt, daysAgo(2));
  assert.equal(byOutfit.commute.wearCount, 2, "two taps on the same day are one wearing");
});

test("wearing some of an outfit's garments, or more of them, is not wearing the outfit", () => {
  const outfits = [outfitOf("commute", ["navy-tee", "olive-pants"])];
  const signals = [wear(["navy-tee"], 1), wear(["navy-tee", "olive-pants", "red-jacket"], 3)];
  const { byOutfit, byItem } = deriveWearStats(signals, { items: wardrobe, outfits });
  assert.deepEqual(byOutfit.commute, { lastWornAt: null, wearCount: 0 });
  assert.equal(byItem["navy-tee"].wearCount, 2, "the pieces still count their own wears");
});

test("a never-worn outfit says so, and an empty log invents nothing", () => {
  const outfits = [outfitOf("commute", ["navy-tee", "olive-pants"])];
  assert.deepEqual(deriveOutfitWear([], { items: wardrobe, outfits }), { commute: { lastWornAt: null, wearCount: 0 } });
});

test("a wear logged after a piece left the wardrobe still finds its outfit", () => {
  // "Wore it" logs only the pieces still in the wardrobe (outfits.jsx wearOutfit).
  const outfits = [outfitOf("commute", ["navy-tee", "olive-pants", "sold-scarf"])];
  const signals = [wear(["navy-tee", "olive-pants", "sold-scarf"], 40), wear(["navy-tee", "olive-pants"], 4)];
  const { byOutfit } = deriveWearStats(signals, { items: wardrobe, outfits });
  assert.equal(byOutfit.commute.lastWornAt, daysAgo(4));
  assert.equal(byOutfit.commute.wearCount, 2, "the wear before the sale matches the full set");
});

test("a mirror photo, which names no garment, never dates an outfit", () => {
  const outfits = [outfitOf("commute", ["navy-tee"])];
  const { byOutfit } = deriveWearStats([{ type: "mirror_submitted", at: daysAgo(1) }], { items: wardrobe, outfits });
  assert.equal(byOutfit.commute.lastWornAt, null);
});

test("outfits with the same garments share their wears; v2 outfits answer by pieces", () => {
  const outfits = [
    outfitOf("a", ["navy-tee", "olive-pants"]),
    { id: "b", name: "b", pieces: [{ itemId: "olive-pants", variantId: "v1" }, { itemId: "navy-tee", variantId: "v2" }] },
  ];
  const { byOutfit } = deriveWearStats([wear(["navy-tee", "olive-pants"], 5)], { items: wardrobe, outfits });
  assert.equal(byOutfit.a.lastWornAt, daysAgo(5));
  assert.equal(byOutfit.b.lastWornAt, daysAgo(5), "identity is the set of garments, not an outfit id");
});

test("old logs keep working: signals without itemIds, or with pieces only, are read safely", () => {
  const outfits = [outfitOf("commute", ["navy-tee", "olive-pants"])];
  const signals = [
    { type: "outfit_worn", at: daysAgo(1) },
    { type: "outfit_worn", at: "not a date", itemIds: ["navy-tee", "olive-pants"] },
    { type: "outfit_worn", at: daysAgo(6), pieces: [{ itemId: "navy-tee" }, { itemId: "olive-pants" }] },
    { type: "outfit_saved", at: daysAgo(0), itemIds: ["navy-tee", "olive-pants"] },
  ];
  const { byOutfit } = deriveWearStats(signals, { items: wardrobe, outfits });
  assert.deepEqual(byOutfit.commute, { lastWornAt: daysAgo(6), wearCount: 1 }, "saving is an intention, not a wear");
});

// ---------------------------------------------------------------------------
// One garment's "Wear today" (item_worn, C1)
// ---------------------------------------------------------------------------

const wearItem = (itemId, days) => ({ type: "item_worn", at: daysAgo(days), itemIds: [itemId], itemId });

test("item_worn is recordable", () => {
  assert.equal(SIGNAL_TYPES.has("item_worn"), true);
});

test("a garment's own wear counts for that garment, dates it, and names nothing else", () => {
  const { byItem } = deriveWearStats([wearItem("red-jacket", 3)], { items: wardrobe, outfits: [] });
  assert.deepEqual(
    { lastWornAt: byItem["red-jacket"].lastWornAt, wearCount: byItem["red-jacket"].wearCount, confidence: byItem["red-jacket"].confidence },
    { lastWornAt: daysAgo(3), wearCount: 1, confidence: "worn" },
  );
  assert.equal(byItem["navy-tee"].wearCount, 0);
});

test("a garment counts one wear a day, however many times Wear today is tapped", () => {
  const { byItem } = deriveWearStats([wearItem("navy-tee", 2), wearItem("navy-tee", 2), wearItem("navy-tee", 9)], { items: wardrobe, outfits: [] });
  assert.equal(byItem["navy-tee"].wearCount, 2);
  assert.equal(byItem["navy-tee"].lastWornAt, daysAgo(2));
});

test("Wear today and an outfit with the piece on the same day are one wear, in either order", () => {
  const itemFirst = deriveWearStats([wearItem("navy-tee", 4), wear(["navy-tee", "olive-pants"], 4)], { items: wardrobe, outfits: [] });
  const outfitFirst = deriveWearStats([wear(["navy-tee", "olive-pants"], 4), wearItem("navy-tee", 4)], { items: wardrobe, outfits: [] });
  assert.equal(itemFirst.byItem["navy-tee"].wearCount, 1);
  assert.equal(outfitFirst.byItem["navy-tee"].wearCount, 1);
  assert.equal(itemFirst.byItem["olive-pants"].wearCount, 1, "the outfit's other pieces are untouched");
  // On different days they are two wears.
  const twoDays = deriveWearStats([wearItem("navy-tee", 5), wear(["navy-tee", "olive-pants"], 4)], { items: wardrobe, outfits: [] });
  assert.equal(twoDays.byItem["navy-tee"].wearCount, 2);
});

test("a garment's wear is a logged day for Declutter", () => {
  const signals = Array.from({ length: MIN_LOGGED_DAYS_FOR_DECLUTTER }, (_, i) => wearItem("navy-tee", i));
  const result = deriveDeclutter(signals, { items: wardrobe, outfits: [], now: NOW });
  assert.equal(result.loggedDays, MIN_LOGGED_DAYS_FOR_DECLUTTER);
  assert.equal(result.unlocked, true);
  // A day with both an outfit and a single garment logged is still one day.
  assert.equal(deriveWearStats([wearItem("red-jacket", 1), wear(["navy-tee"], 1)], { items: wardrobe, outfits: [] }).loggedDays, 1);
});

test("a garment worn alone never dates an outfit, even one made of just that garment", () => {
  const outfits = [outfitOf("tee-only", ["navy-tee"]), outfitOf("commute", ["navy-tee", "olive-pants"])];
  const { byOutfit } = deriveWearStats([wearItem("navy-tee", 1)], { items: wardrobe, outfits });
  assert.deepEqual(byOutfit["tee-only"], { lastWornAt: null, wearCount: 0 });
  assert.deepEqual(byOutfit.commute, { lastWornAt: null, wearCount: 0 });
});

test("each piece says how many saved outfits it is in", () => {
  const outfits = [outfitOf("a", ["navy-tee", "olive-pants"]), outfitOf("b", ["navy-tee"])];
  const { byItem } = deriveWearStats([], { items: wardrobe, outfits });
  assert.equal(byItem["navy-tee"].outfitCount, 2);
  assert.equal(byItem["olive-pants"].outfitCount, 1);
  assert.equal(byItem["red-jacket"].outfitCount, 0);
});

test("a garment's checkmark key is told apart from an outfit id", async () => {
  const { ITEM_WEAR_KEY_PREFIX, itemIdFromWearKey, itemWearKey } = await import("../shared/item-wear.mjs");
  assert.equal(itemWearKey("tee-1"), `${ITEM_WEAR_KEY_PREFIX}tee-1`);
  assert.equal(itemIdFromWearKey(itemWearKey("tee-1")), "tee-1");
  assert.equal(itemIdFromWearKey("00000000-0000-4000-8000-000000000011"), null, "an outfit id names no garment");
  assert.equal(itemIdFromWearKey(undefined), null);
});
