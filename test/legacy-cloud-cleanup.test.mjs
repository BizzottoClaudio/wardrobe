import assert from "node:assert/strict";
import { lstat, mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { archiveGuardApi } from "../scripts/archive-guard-api.mjs";
import { withArchiveWriteLease } from "../scripts/archive-coordinator.mjs";
import { importDataFolder } from "../scripts/data-import.mjs";
import { cleanLegacyCloud, cloudRestorePending } from "../scripts/legacy-cloud-cleanup.mjs";
import { captureExport } from "../scripts/local-backup-export.mjs";
import { seedPopulated, tempDir } from "./helpers/archive-fixture.mjs";

const exists = (file) => lstat(file).then(() => true, () => false);

async function put(root, relative, content = "{}") {
  const file = path.join(root, ...relative.split("/"));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

/** What a data folder of an older version holds after a normal shutdown. */
async function seedCloudState(root) {
  await put(root, ".google-drive/connection.json", "{\"refreshToken\":\"legacy-token\"}");
  await put(root, ".google-drive/sync-state.json", JSON.stringify({ enabled: true, restoreAuthorization: { active: false } }));
  await put(root, ".google-drive/archive-coordination/maintenance.json");
  await put(root, ".cloudflare-r2/sync-state.json");
}

const PENDING = {
  "a Drive restore journal": [".google-drive/restore/restore-journal.json", "{}"],
  "an R2 restore journal": [".cloudflare-r2/restore/restore-journal.json", "not even json"],
  "an authorized Drive restore": [".google-drive/sync-state.json", JSON.stringify({ restoreAuthorization: { active: true } })],
};

test("the first writer removes the folders of the old cloud backups and leaves the archive alone", async (t) => {
  const root = await tempDir(t);
  await seedPopulated(root);
  await seedCloudState(root);
  const before = (await readdir(root)).filter((name) => !name.startsWith("."));
  await withArchiveWriteLease(root, async () => {});
  assert.equal(await exists(path.join(root, ".google-drive")), false);
  assert.equal(await exists(path.join(root, ".cloudflare-r2")), false);
  assert.deepEqual((await readdir(root)).filter((name) => !name.startsWith(".")), before);
});

for (const [label, [file, content]] of Object.entries(PENDING)) {
  test(`${label} still open blocks writers and the server start, and nothing is deleted`, async (t) => {
    const root = await tempDir(t);
    const dataDir = path.join(root, "data");
    await seedPopulated(dataDir);
    await seedCloudState(dataDir);
    await put(dataDir, file, content);
    assert.equal(await cloudRestorePending(dataDir), true);

    let ran = false;
    await assert.rejects(withArchiveWriteLease(dataDir, async () => { ran = true; }), { code: "legacy_cloud_restore_pending" });
    assert.equal(ran, false);
    const plugin = archiveGuardApi({ env: { WARDROBE_DATA_DIR: dataDir } });
    await assert.rejects(plugin.configResolved({ root, command: "serve" }), /ripristino cloud interrotto: completalo con la versione precedente/);
    await assert.rejects(captureExport({ dataDir, source: "cli", appVersion: "0.0.0", dryRun: true }), { code: "legacy_cloud_restore_pending" });
    assert.equal(await exists(path.join(dataDir, file)), true);
    assert.equal(await exists(path.join(dataDir, ".google-drive", "connection.json")), true);
  });
}

test("a folder that cannot be removed is logged once and never blocks", async (t) => {
  const root = await tempDir(t);
  await seedCloudState(root);
  const lines = [];
  const options = {
    dataDir: root,
    log: (line) => lines.push(line),
    remove: async (directory, rmOptions) => {
      if (directory.endsWith(".google-drive")) throw Object.assign(new Error("busy"), { code: "EBUSY" });
      return rm(directory, rmOptions);
    },
  };
  assert.deepEqual(await cleanLegacyCloud(options), { removed: [".cloudflare-r2"] });
  await cleanLegacyCloud(options);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /\.google-drive/);
  assert.equal(await exists(path.join(root, ".google-drive", "connection.json")), true, "still there for the next start");
  assert.deepEqual(await cleanLegacyCloud({ dataDir: root }), { removed: [".google-drive"] });
});

test("a symlinked cloud folder is unlinked, its target is not touched", { skip: process.platform === "win32" }, async (t) => {
  const base = await tempDir(t);
  const root = path.join(base, "data");
  await mkdir(root);
  await put(base, "elsewhere/keep.txt", "mine");
  await symlink(path.join(base, "elsewhere"), path.join(root, ".google-drive"));
  await cleanLegacyCloud({ dataDir: root });
  assert.equal(await exists(path.join(root, ".google-drive")), false);
  assert.equal(await exists(path.join(base, "elsewhere", "keep.txt")), true);
});

test("import-data drops the old tokens from the folder it moves aside, unless a cloud restore is open", async (t) => {
  const base = await tempDir(t);
  const source = path.join(base, "source");
  await seedPopulated(source, { tag: "new" });
  const clean = path.join(base, "clean");
  await seedPopulated(clean);
  await seedCloudState(clean);
  const imported = await importDataFolder({ from: source, to: clean, replace: true });
  assert.equal(await exists(path.join(imported.backup, "library.json")), true);
  assert.equal(await exists(path.join(imported.backup, ".google-drive")), false);
  assert.equal(await exists(path.join(imported.backup, ".cloudflare-r2")), false);
  assert.deepEqual(imported.warnings, []);

  const open = path.join(base, "open");
  await seedPopulated(open);
  await put(open, ".cloudflare-r2/restore/restore-journal.json");
  const kept = await importDataFolder({ from: source, to: open, replace: true });
  assert.equal(await exists(path.join(kept.backup, ".cloudflare-r2", "restore", "restore-journal.json")), true);
  assert.match(kept.warnings.join("\n"), /interrupted cloud restore/);
});
