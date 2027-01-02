import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { buildArchiveInventory, validateArchive } from "../scripts/archive-store.mjs";
import { readBrowserState } from "../scripts/browser-state-api.mjs";
import { IMPORT_DATA_EXIT, runImportDataCli } from "../scripts/data-import.mjs";
import { exportBackupToFile } from "../scripts/local-backup-export.mjs";
import { loadWearProfile } from "../scripts/preferences-api.mjs";
import { seedBackupArchive, tempDir, textSink } from "./helpers/local-backup-fixture.mjs";

// A garment's "Wear today" (C1) writes an `item_worn` signal to preferences.json
// and an `item:<id>` checkmark to browser-state.json. Both files already travel
// whole in every full export; these tests hold that for the new entries, and
// hold that an archive written before them still loads the same way.

const DAY = "2026-12-30";

async function writeCatalog(dataDir, name, value) {
  await writeFile(path.join(dataDir, name), `${JSON.stringify(value, null, 2)}\n`);
}

async function importInto(zip, target, cwd) {
  const stdout = textSink();
  const stderr = textSink();
  const code = await runImportDataCli(["--from", zip, "--to", target], { stdin: Readable.from([]), stdout, stderr, env: {}, cwd });
  return { code, stderr: stderr.text() };
}

test("an item_worn signal and its checkmark survive export and import, and still count", async (t) => {
  const base = await tempDir(t, "wardrobe-item-wear-backup-");
  const dataDir = path.join(base, "source-data");
  await seedBackupArchive(dataDir, { decoys: false });
  const signals = [
    { type: "outfit_worn", at: `${DAY}T09:00:00.000Z`, itemIds: ["item-a", "item-b"], name: "Look", source: "outfits", idempotencyKey: `worn:${DAY}:look-1` },
    { type: "item_worn", at: `${DAY}T08:00:00.000Z`, itemIds: ["item-a"], itemId: "item-a", name: "Shirt", source: "wardrobe", idempotencyKey: `worn:${DAY}:item:item-a` },
    { type: "item_worn", at: "2026-12-20T08:00:00.000Z", itemIds: ["item-b"], itemId: "item-b", name: "Trousers", source: "wardrobe", idempotencyKey: "worn:2026-12-20:item:item-b" },
  ];
  await writeCatalog(dataDir, "preferences.json", { version: 1, signals });
  const state = JSON.parse(await readFile(path.join(dataDir, "browser-state.json"), "utf8"));
  await writeCatalog(dataDir, "browser-state.json", { ...state, wornToday: { day: DAY, ids: ["look-1", "item:item-a"] } });
  assert.ok((await validateArchive(dataDir, await buildArchiveInventory(dataDir))).valid, "the source archive is valid with the new entries");

  const zip = path.join(base, "backup.zip");
  await exportBackupToFile({ dataDir, to: zip });
  const target = path.join(base, "fresh", "data");
  const { code, stderr } = await importInto(zip, target, base);
  assert.equal(code, IMPORT_DATA_EXIT.ok, stderr);

  const imported = JSON.parse(await readFile(path.join(target, "preferences.json"), "utf8"));
  assert.deepEqual(imported.signals, signals, "every signal, item_worn included, arrives unchanged");
  assert.deepEqual((await readBrowserState(target)).wornToday, { day: DAY, ids: ["look-1", "item:item-a"] });

  const profile = await loadWearProfile(target);
  assert.equal(profile.byItem["item-a"].wearCount, 1, "Wear today and the outfit with it, same day: one wear");
  assert.equal(profile.byItem["item-b"].wearCount, 2, "its own wear on another day, and the outfit");
  assert.equal(profile.loggedDays, 2);
  assert.equal(profile.byOutfit["look-1"].wearCount, 1, "a garment's own wear does not date the outfit");
});

test("an archive from before item_worn loads, exports and imports as it did", async (t) => {
  const base = await tempDir(t, "wardrobe-item-wear-legacy-");
  const dataDir = path.join(base, "source-data");
  await seedBackupArchive(dataDir, { decoys: false });
  // What 0.4.0 wrote: outfit wears only, checkmarks with bare outfit ids.
  const signals = [
    { type: "outfit_worn", at: `${DAY}T09:00:00.000Z`, itemIds: ["item-a", "item-b"], name: "Look", source: "outfits", idempotencyKey: `worn:${DAY}:look-1` },
    { type: "mirror_submitted", at: "2026-12-29T09:00:00.000Z" },
  ];
  await writeCatalog(dataDir, "preferences.json", { version: 1, signals });
  const state = JSON.parse(await readFile(path.join(dataDir, "browser-state.json"), "utf8"));
  await writeCatalog(dataDir, "browser-state.json", { ...state, wornToday: { day: DAY, ids: ["look-1"] } });

  const before = await loadWearProfile(dataDir);
  const zip = path.join(base, "backup.zip");
  await exportBackupToFile({ dataDir, to: zip });
  const target = path.join(base, "fresh", "data");
  const { code, stderr } = await importInto(zip, target, base);
  assert.equal(code, IMPORT_DATA_EXIT.ok, stderr);

  const after = await loadWearProfile(target);
  assert.deepEqual(after, before);
  assert.equal(after.byItem["item-a"].wearCount, 1);
  assert.equal(after.byItem["item-a"].outfitCount, 1);
  assert.equal(after.loggedDays, 2);
  assert.deepEqual((await readBrowserState(target)).wornToday, { day: DAY, ids: ["look-1"] });
});
