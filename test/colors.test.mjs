import assert from "node:assert/strict";
import test from "node:test";
import { COLOR_NAMES, classifyColor, colorName, normalizeHex } from "../shared/colors.mjs";
import * as styleRules from "../scripts/style-rules.mjs";

test("style-rules keeps exporting the same vocabulary it judges with", () => {
  assert.equal(styleRules.classifyColor, classifyColor);
  assert.equal(styleRules.COLOR_NAMES, COLOR_NAMES);
});

test("normalizeHex: short, upper-case, bare and padded hex become #rrggbb", () => {
  assert.equal(normalizeHex("#ABC"), "#aabbcc");
  assert.equal(normalizeHex("abc"), "#aabbcc");
  assert.equal(normalizeHex("  #1F2A44 "), "#1f2a44");
  assert.equal(normalizeHex("1f2a44"), "#1f2a44");
});

test("normalizeHex: anything that is not a hex colour is null", () => {
  for (const value of [undefined, null, "", "#", "#12", "#1234", "#12345g", "navy", "rgb(0,0,0)", 123456, {}]) {
    assert.equal(normalizeHex(value), null, String(value));
  }
});

test("colorName: an empty or unreadable colour has no name", () => {
  for (const value of [undefined, null, "", "   ", "#zzzzzz", "not a colour", [], [null, ""]]) {
    assert.equal(colorName(value), null, JSON.stringify(value));
  }
});

test("colorName: black, white and greys", () => {
  assert.equal(colorName("#000000"), "black");
  assert.equal(colorName("#111"), "black");
  assert.equal(colorName("#ffffff"), "white");
  assert.equal(colorName("#f2f4f7"), "white");
  assert.equal(colorName("#808080"), "grey");
  assert.equal(colorName("#5f6368"), "grey");
});

test("colorName: a short hex names the same colour as its long form", () => {
  assert.equal(colorName("#f00"), colorName("#ff0000"));
  assert.equal(colorName("#f00"), "red");
  assert.equal(colorName("#FFF"), "white");
});

test("colorName: the names agree with classifyColor, the one the style engine uses", () => {
  for (const hex of ["#1f2a44", "#6e715e", "#a89377", "#e8dcc4", "#d68d1f", "#3b2314", "#7fb2e5", "#b03060"]) {
    assert.equal(colorName(hex), classifyColor(hex).name.replace("-", " "), hex);
  }
  assert.equal(colorName("#1f2a44"), "navy");
  assert.equal(colorName("#e8dcc4"), "beige");
});

test("colorName: words for people, not vocabulary ids", () => {
  const skyBlue = colorName("#7fc4ef");
  assert.equal(skyBlue, "sky blue");
  assert.equal(colorName("#7fc4ef", { capitalize: true }), "Sky blue");
});

test("colorName: a secondary colour joins the primary, once", () => {
  assert.equal(colorName(["#e8dcc4", "#1f2a44"]), "beige and navy");
  assert.equal(colorName(["#e8dcc4", "#1f2a44"], { capitalize: true }), "Beige and navy");
  // Two navies are one colour to a reader.
  assert.equal(colorName(["#1f2a44", "#1b2540"]), "navy");
  // No secondary, or an unreadable one, leaves the primary alone.
  assert.equal(colorName(["#1f2a44", null]), "navy");
  assert.equal(colorName(["#1f2a44", "oops"]), "navy");
  assert.equal(colorName([null, "#1f2a44"]), "navy");
  assert.equal(colorName(["#000", "#fff", "#f00"]), "black, white and red");
});

test("classifyColor reads a short hex instead of giving up on it", () => {
  assert.deepEqual(classifyColor("#fff"), classifyColor("#ffffff"));
  assert.deepEqual(classifyColor("#00f"), classifyColor("#0000ff"));
});
