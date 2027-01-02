import assert from "node:assert/strict";
import test from "node:test";
import {
  durationLabel,
  monthsBetween,
  outfitsFact,
  ownedFact,
  putOff,
  reviewProgress,
  reviewQueue,
  shortcutFor,
  wornFact,
} from "../src/declutter-facts.js";

// R1 · B (docs/tinder-ui/DECISIONI.md): Declutter stays one piece at a time,
// with the facts needed to decide beside the photo, and "Decide later" sends
// the piece to the end of the queue for this session.

const NOW = new Date(2026, 11, 28, 12);
const locale = "en-US";

test("since when: month and year, then how long, in calendar months", () => {
  assert.deepEqual(ownedFact(new Date(2025, 2, 10).toISOString(), { now: NOW, locale }), {
    value: "Since Mar 2025", detail: "1 year 9 months", known: true,
  });
  assert.equal(ownedFact(new Date(2024, 11, 28).toISOString(), { now: NOW, locale }).detail, "2 years");
  assert.equal(ownedFact(new Date(2026, 6, 30).toISOString(), { now: NOW, locale }).detail, "4 months",
    "the 30th to the 28th is not yet a fifth month");
  assert.equal(ownedFact(new Date(2026, 11, 20).toISOString(), { now: NOW, locale }).detail, "Under a month");
});

test("an unknown or broken added date is said, not guessed", () => {
  for (const value of [null, undefined, "", "not a date"]) {
    const fact = ownedFact(value, { now: NOW, locale });
    assert.equal(fact.value, "Added date unknown");
    assert.equal(fact.known, false);
  }
});

test("durations read naturally and never go negative", () => {
  assert.equal(durationLabel(0), "Under a month");
  assert.equal(durationLabel(1), "1 month");
  assert.equal(durationLabel(12), "1 year");
  assert.equal(durationLabel(25), "2 years 1 month");
  assert.equal(monthsBetween(new Date(2027, 0, 5), NOW), 0, "a date after today is not a negative age");
});

test("worn: 'Never worn' at zero, otherwise the count and the last day", () => {
  assert.deepEqual(wornFact(0, null, { now: NOW, locale }), { value: "Never worn", detail: "" });
  assert.deepEqual(wornFact(undefined, null, { now: NOW, locale }), { value: "Never worn", detail: "" });
  assert.deepEqual(wornFact(1, new Date(2026, 4, 3).toISOString(), { now: NOW, locale }), { value: "Worn once", detail: "Last on May 3" });
  assert.deepEqual(wornFact(4, new Date(2025, 8, 14).toISOString(), { now: NOW, locale }), { value: "Worn 4 times", detail: "Last on Sep 14, 2025" });
  assert.equal(wornFact(2, null, { now: NOW, locale }).detail, "", "a count without a date shows no invented date");
});

test("outfits: 'In no outfits', or the count and every name, an unnamed one included", () => {
  assert.deepEqual(outfitsFact([]), { value: "In no outfits", outfits: [] });
  assert.deepEqual(outfitsFact(undefined), { value: "In no outfits", outfits: [] });
  assert.deepEqual(outfitsFact([{ id: "a", name: "Rust dress, camel coat" }]), {
    value: "In 1 outfit", outfits: [{ id: "a", name: "Rust dress, camel coat" }],
  });
  const many = outfitsFact([{ id: "a", name: "Office" }, { id: "b", name: "  " }, { name: "no id" }]);
  assert.equal(many.value, "In 2 outfits");
  assert.deepEqual(many.outfits.map((outfit) => outfit.name), ["Office", "Untitled outfit"]);
});

const candidates = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));

test("Decide later sends the piece to the end, in the order pieces were put off", () => {
  let later = putOff([], "a");
  assert.deepEqual(reviewQueue(candidates, { laterIds: later }).map((c) => c.id), ["b", "c", "d", "a"]);
  later = putOff(later, "b");
  assert.deepEqual(reviewQueue(candidates, { laterIds: later }).map((c) => c.id), ["c", "d", "a", "b"]);
  // Once only put-off pieces are left, putting the first off again cycles it.
  later = putOff(putOff(later, "c"), "d");
  later = putOff(later, "a");
  assert.deepEqual(reviewQueue(candidates, { laterIds: later }).map((c) => c.id), ["b", "c", "d", "a"]);
});

test("the queue drops what was decided this session and what the server no longer lists", () => {
  const queue = reviewQueue(candidates.slice(1), { laterIds: ["a", "c"], decidedIds: new Set(["d"]) });
  assert.deepEqual(queue.map((c) => c.id), ["b", "c"], "a is gone from the server list, d was decided here");
});

test("progress counts decisions and put-off pieces, and knows the end of the queue", () => {
  assert.deepEqual(reviewProgress(candidates, {}), { total: 4, putOffCount: 0, endOfQueue: false, position: 1 });
  const later = ["a"];
  const queue = reviewQueue(candidates, { laterIds: later, decidedIds: new Set(["b"]) });
  assert.deepEqual(reviewProgress(queue, { laterIds: later, decidedCount: 1 }), { total: 4, putOffCount: 1, endOfQueue: false, position: 3 });
  const allLater = ["a", "b", "c", "d"];
  const end = reviewProgress(reviewQueue(candidates, { laterIds: allLater }), { laterIds: allLater });
  assert.equal(end.endOfQueue, true);
  assert.equal(end.position, 4);
  assert.deepEqual(reviewProgress([], { decidedCount: 3 }), { total: 3, putOffCount: 0, endOfQueue: false, position: 3 });
});

test("shortcuts: bare K, S, D, L only, never while typing or with a modifier", () => {
  const key = (k, extra = {}) => ({ key: k, target: { tagName: "BUTTON" }, ...extra });
  assert.equal(shortcutFor(key("k")), "keep");
  assert.equal(shortcutFor(key("K")), "keep", "caps lock still counts");
  assert.equal(shortcutFor(key("s")), "sell");
  assert.equal(shortcutFor(key("d")), "donate");
  assert.equal(shortcutFor(key("l")), "later");
  assert.equal(shortcutFor(key("x")), null);
  assert.equal(shortcutFor(key("k", { metaKey: true })), null);
  assert.equal(shortcutFor(key("k", { ctrlKey: true })), null);
  assert.equal(shortcutFor(key("k", { shiftKey: true })), null);
  assert.equal(shortcutFor(key("k", { repeat: true })), null);
  assert.equal(shortcutFor(key("k", { defaultPrevented: true })), null);
  assert.equal(shortcutFor(key("k", { target: { tagName: "INPUT" } })), null);
  assert.equal(shortcutFor(key("k", { target: { tagName: "DIV", isContentEditable: true } })), null);
});
