import assert from "node:assert/strict";
import test from "node:test";
import { lastWornLabel } from "../shared/last-worn.mjs";

// Local dates on purpose: the label counts the user's own calendar days.
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const NOW = new Date(2027, 0, 14, 8, 30);

test("nothing logged, or nothing readable, is never worn", () => {
  assert.equal(lastWornLabel(null, NOW), "Never worn");
  assert.equal(lastWornLabel(undefined, NOW), "Never worn");
  assert.equal(lastWornLabel("not a date", NOW), "Never worn");
});

test("recent wears count calendar days, not hours", () => {
  assert.equal(lastWornLabel(at(2027, 1, 14, 7), NOW), "Worn today");
  assert.equal(lastWornLabel(at(2027, 1, 13, 23), NOW), "Worn yesterday", "nine hours ago, but yesterday");
  assert.equal(lastWornLabel(at(2027, 1, 11), NOW), "Worn 3 days ago");
  assert.equal(lastWornLabel(at(2027, 1, 8), NOW), "Worn 6 days ago");
});

test("older wears show a short date, with the year only when it is another one", () => {
  assert.equal(lastWornLabel(at(2027, 1, 7), NOW), "Worn 7 Jan");
  assert.equal(lastWornLabel(at(2026, 11, 12), NOW), "Worn 12 Nov 2026");
});

test("a wear dated after now reads as today, not as the future", () => {
  assert.equal(lastWornLabel(at(2027, 1, 15), NOW), "Worn today");
});
