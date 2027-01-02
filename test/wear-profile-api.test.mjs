import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadWearProfile } from "../scripts/preferences-api.mjs";

// What GET /api/preferences/wear answers: the outfits page reads byOutfit from it.
test("the wear profile carries each saved outfit's last wear, from an existing log", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "wardrobe-wear-profile-"));
  try {
    const at = "2026-12-30T09:00:00.000Z";
    await writeFile(path.join(dir, "library.json"), JSON.stringify([
      { id: "tee", name: "tee", part: "upperbody" },
      { id: "jeans", name: "jeans", part: "lowerbody" },
      { id: "scarf", name: "scarf", part: "accessories_up", status: "sell" },
    ]));
    await writeFile(path.join(dir, "outfits.json"), JSON.stringify([
      { id: "o-worn", name: "Worn", itemIds: ["tee", "jeans", "scarf"] },
      { id: "o-new", name: "New", itemIds: ["tee"] },
    ]));
    // A log written before this field existed: nothing new is stored for it.
    await writeFile(path.join(dir, "preferences.json"), JSON.stringify({
      version: 1,
      signals: [{ type: "outfit_worn", at, itemIds: ["jeans", "tee"], name: "Worn", source: "outfits", idempotencyKey: "worn:2026-12-30:o-worn" }],
    }));
    const profile = await loadWearProfile(dir);
    assert.deepEqual(profile.byOutfit, {
      "o-worn": { lastWornAt: at, wearCount: 1 },
      "o-new": { lastWornAt: null, wearCount: 0 },
    });
    assert.equal(profile.byItem.tee.wearCount, 1, "the per-piece facts are unchanged");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a garment worn on its own counts in the wear profile, not in its outfits", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "wardrobe-wear-profile-item-"));
  try {
    const day = "2026-12-30";
    await writeFile(path.join(dir, "library.json"), JSON.stringify([
      { id: "tee", name: "tee", part: "upperbody", createdAt: "2026-01-01T00:00:00.000Z" },
      { id: "jeans", name: "jeans", part: "lowerbody" },
    ]));
    await writeFile(path.join(dir, "outfits.json"), JSON.stringify([
      { id: "o-tee", name: "Tee", itemIds: ["tee"] },
      { id: "o-both", name: "Both", itemIds: ["tee", "jeans"] },
    ]));
    await writeFile(path.join(dir, "preferences.json"), JSON.stringify({
      version: 1,
      signals: [
        { type: "item_worn", at: `${day}T08:00:00.000Z`, itemIds: ["tee"], itemId: "tee", source: "wardrobe", idempotencyKey: `worn:${day}:item:tee` },
        { type: "outfit_worn", at: `${day}T09:00:00.000Z`, itemIds: ["tee", "jeans"], source: "outfits", idempotencyKey: `worn:${day}:o-both` },
        { type: "item_worn", at: "2026-12-20T08:00:00.000Z", itemIds: ["tee"], itemId: "tee", source: "wardrobe", idempotencyKey: "worn:2026-12-20:item:tee" },
      ],
    }));
    const profile = await loadWearProfile(dir);
    assert.equal(profile.byItem.tee.wearCount, 2, "the same day as an outfit with it is one wear");
    assert.equal(profile.byItem.tee.lastWornAt, `${day}T09:00:00.000Z`);
    assert.equal(profile.byItem.tee.outfitCount, 2);
    assert.equal(profile.loggedDays, 2);
    assert.deepEqual(profile.byOutfit["o-tee"], { lastWornAt: null, wearCount: 0 }, "wearing the tee alone is not wearing the outfit");
    assert.equal(profile.byOutfit["o-both"].wearCount, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
