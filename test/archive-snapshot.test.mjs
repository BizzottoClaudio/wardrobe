import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { buildArchiveInventory, validateArchive, validateArchiveSnapshot } from "../scripts/archive-store.mjs";
import { seedArchive, seedPopulated, tempDir } from "./helpers/archive-fixture.mjs";

test("validateArchiveSnapshot checks staged catalogs against an inventory without reading media", async (t) => {
  const root = await tempDir(t);
  await seedPopulated(root, { count: 2 });
  const inventory = await buildArchiveInventory(root);
  assert.deepEqual((await validateArchiveSnapshot({ catalogDir: root, inventory })).valid, true);

  // A catalog that references a media absent from the inventory.
  const withoutImage = { ...inventory, files: inventory.files.filter((file) => file.path !== "imported/a-0.png") };
  const missing = await validateArchiveSnapshot({ catalogDir: root, inventory: withoutImage });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some((error) => error.includes("imported/a-0.png")));

  // A staged catalog whose bytes differ from the inventory.
  const staged = await tempDir(t);
  await mkdir(staged, { recursive: true });
  for (const file of inventory.files.filter((entry) => !entry.path.includes("/"))) await writeFile(path.join(staged, file.path), await readFile(path.join(root, file.path)));
  await writeFile(path.join(staged, "outfits.json"), "[ ]\n");
  assert.equal((await validateArchiveSnapshot({ catalogDir: staged, inventory })).valid, false);

  // Disallowed and unsorted paths.
  const decoy = { ...inventory, files: [...inventory.files, { path: ".env", size: 1, sha256: "0".repeat(64) }] };
  assert.equal((await validateArchiveSnapshot({ catalogDir: root, inventory: decoy })).valid, false);
  const unsorted = { ...inventory, files: [...inventory.files].reverse() };
  assert.equal((await validateArchiveSnapshot({ catalogDir: root, inventory: unsorted })).valid, false);
});

test("validateArchiveSnapshot agrees with validateArchive on external and missing references", async (t) => {
  const cases = [
    [{ id: "external", original: "https://example.com/photo.jpg" }, true],
    [{ id: "original", sourceOriginal: { path: "originals/missing.png" } }, false],
    [{ id: "image", image: "imported/missing.png" }, false],
  ];
  for (const [item, expected] of cases) {
    const root = await tempDir(t);
    await seedArchive(root, { items: [item] });
    const inventory = await buildArchiveInventory(root);
    const full = await validateArchive(root, inventory);
    const snapshot = await validateArchiveSnapshot({ catalogDir: root, inventory });
    assert.equal(full.valid, expected, item.id);
    assert.equal(snapshot.valid, expected, item.id);
    assert.deepEqual(snapshot.historicalMissing, full.historicalMissing);
  }
});
