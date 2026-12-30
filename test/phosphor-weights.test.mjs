import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ICON_WEIGHTS, phosphorWeights } from "../vite-phosphor-weights.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const icons = path.join(root, "node_modules", "@phosphor-icons", "react", "dist");

test("every icon weight written in src/ is in the production build", async () => {
  const files = (await readdir(path.join(root, "src"), { recursive: true })).filter((file) => /\.jsx?$/.test(file) && !file.startsWith("prototypes"));
  for (const file of files) {
    const code = await readFile(path.join(root, "src", file), "utf8");
    for (const [, value] of code.matchAll(/\bweight=(?:"([^"]*)"|\{[^}]*\})/g)) if (value) assert.ok(ICON_WEIGHTS.includes(value), `${file}: weight "${value}"`);
    for (const [expression] of code.matchAll(/\bweight=\{[^}]*\}/g)) for (const [, value] of expression.matchAll(/["'](thin|light|regular|bold|fill|duotone)["']/g)) assert.ok(ICON_WEIGHTS.includes(value), `${file}: ${expression}`);
  }
});

test("the build keeps the drawings of those weights as they are, and only those", async () => {
  const { transform } = phosphorWeights();
  const file = path.join(icons, "defs", "Heart.es.js");
  const { code } = transform(await readFile(file, "utf8"), file);
  const load = async (source) => (await import(`data:text/javascript,${encodeURIComponent(source.replace(/import \* as (\w+) from "react";/, "const $1 = { createElement: (...parts) => parts, Fragment: 'fragment' };"))}`)).default;
  const original = await load(await readFile(file, "utf8"));
  const kept = await load(code);
  assert.deepEqual([...kept.keys()].sort(), ICON_WEIGHTS);
  for (const weight of ICON_WEIGHTS) assert.deepEqual(kept.get(weight), original.get(weight));
});

test("each icon is imported from its own file", async () => {
  const { transform } = phosphorWeights();
  const { code } = transform('import { Heart, X as Close } from "@phosphor-icons/react";', path.join(root, "src", "a.jsx"));
  assert.equal(code, 'import { Heart } from "@phosphor-icons/react/dist/csr/Heart"; import { X as Close } from "@phosphor-icons/react/dist/csr/X";');
  assert.equal(transform('import { useState } from "react";', path.join(root, "src", "b.jsx")), null);
});
