// The import of a photo-only backup, photo by photo (scripts/photo-merge.mjs):
// from the command line, from the web import manager, and across a crash.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { defaultBrowserState, readBrowserState } from "../scripts/browser-state-api.mjs";
import { ensureArchiveRecovered } from "../scripts/archive-coordinator.mjs";
import { buildArchiveInventory, validateArchive } from "../scripts/archive-store.mjs";
import { cleanStaleImportStagings, importDataFolder, runImportDataCli } from "../scripts/data-import.mjs";
import { exportBackupToFile } from "../scripts/local-backup-export.mjs";
import { LocalBackupError } from "../scripts/local-backup-format.mjs";
import { inspectBackup } from "../scripts/local-backup-import.mjs";
import { readLastImportResult } from "../scripts/local-backup-recovery.mjs";
import { applyPhotoMerge, planPhotoMerge } from "../scripts/photo-merge.mjs";
import { seedBackupArchive, sha256, tempDir, textSink } from "./helpers/local-backup-fixture.mjs";
import { importFolder, makeManager, uploadReady, waitStage } from "./helpers/local-backup-import-fixture.mjs";

const CHILD = fileURLToPath(new URL("./helpers/local-backup-restore-child.mjs", import.meta.url));
const CONTROL = ["archive-metadata.json", "browser-state.json"];

const read = (dataDir, relative) => readFile(path.join(dataDir, ...relative.split("/")));
const write = (dataDir, relative, bytes) => writeFile(path.join(dataDir, ...relative.split("/")), bytes);
const drop = (dataDir, relative) => rm(path.join(dataDir, ...relative.split("/")));
const exists = (file) => stat(file).then(() => true, () => false);
const isCode = (code) => (error) => error instanceof LocalBackupError && error.code === code;

/** A source archive, its two photo zips, and `dataDir`: a copy of the archive to import into. */
async function setup(t) {
  const root = await tempDir(t, "wardrobe-photos-");
  const source = path.join(root, "source");
  const { media, originalPath } = await seedBackupArchive(source, { decoys: false });
  const zips = {};
  for (const content of ["originals", "generated"]) {
    const zip = path.join(root, `${content}.zip`);
    await exportBackupToFile({ dataDir: source, to: zip, content });
    zips[content] = { zip, size: (await stat(zip)).size };
  }
  const dataDir = path.join(root, "data");
  await cp(source, dataDir, { recursive: true });
  return { root, dataDir, media, originalPath, zips };
}

async function catalogs(dataDir) {
  const names = (await readdir(dataDir)).filter((name) => name.endsWith(".json")).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(path.join(dataDir, name), "utf8")])));
}

/** Every catalog is byte for byte the same, but for the generation number of the control catalogs. */
function assertOnlyGenerationMoved(before, after, generation) {
  assert.deepEqual(Object.keys(after), Object.keys(before));
  for (const name of Object.keys(before)) {
    const expected = CONTROL.includes(name) ? before[name].replace(/"archiveGeneration": \d+/, `"archiveGeneration": ${generation}`) : before[name];
    assert.equal(after[name], expected, name);
  }
}

async function addReview(dataDir) {
  const file = path.join(dataDir, "jobs", "job-1", "job.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ id: "job-1", status: "complete", provenanceGeneration: 3 })}\n`);
  return file;
}

test("planPhotoMerge: identical, unlinked, missing and different photos, and one slot per reference photo", () => {
  const photo = (relative, digest) => ({ path: relative, size: 1, sha256: digest });
  const plan = planPhotoMerge({
    photos: ["same", "uncited-same", "uncited", "new", "changed"].map((name) => photo(`imported/${name}.png`, name === "changed" ? "2" : "1"))
      .concat(photo("model-reference.png", "2"), photo("model-reference-face.jpg", "1")),
    local: ["same", "uncited-same", "changed"].map((name) => photo(`imported/${name}.png`, "1")).concat(photo("model-reference.png", "1"), photo("model-reference-face.png", "1")),
    cited: new Set(["imported/same.png", "imported/new.png", "imported/changed.png"]),
  });
  const names = (list) => list.map((entry) => path.basename(entry.path));
  assert.deepEqual(names(plan.same), ["same.png", "uncited-same.png"]);
  assert.deepEqual(names(plan.unlinked), ["uncited.png", "model-reference-face.jpg"]);
  assert.deepEqual(names(plan.add), ["new.png"]);
  assert.deepEqual(names(plan.replace), ["changed.png", "model-reference.png"]);
  const good = "a".repeat(64);
  const damaged = planPhotoMerge({ photos: [photo(`originals/${good}.jpg`, "b".repeat(64))], local: [photo(`originals/${good}.jpg`, good)], cited: new Set([`originals/${good}.jpg`]) });
  assert.deepEqual([damaged.replace.length, damaged.unlinked.length], [0, 1], "a damaged original never replaces a good one");
  const missingReference = planPhotoMerge({ photos: [photo("model-reference.png", "1")], local: [], cited: new Set() });
  assert.equal(missingReference.add.length, 1);
});

test("import-data with a photo-only file adds, replaces (keeping the previous copy), skips, and leaves the catalogs alone", async (t) => {
  const { dataDir, media, zips } = await setup(t);
  await drop(dataDir, "imported/a.png");
  await write(dataDir, "imported/sub/b.jpg", "edited here");
  await drop(dataDir, "imported/unreferenced.webp");
  const before = await catalogs(dataDir);

  const stdout = textSink();
  const stderr = textSink();
  const code = await runImportDataCli(["--from", zips.generated.zip, "--to", dataDir], { stdout, stderr, env: {} });
  assert.equal(code, 0, stderr.text());
  const summary = JSON.parse(stdout.text());
  const { replacedCopies, ...counts } = summary.photos;
  assert.deepEqual(counts, { added: 1, replaced: 1, same: 3, unlinked: 1 });
  assert.equal(summary.backup, null);
  assert.equal(summary.files, 2);
  assert.equal(summary.archiveGeneration, 4);
  assert.equal(summary.source.kind, "backup");
  assert.equal(summary.settings, null);
  assert.match(path.basename(replacedCopies), /^replaced-photos-\d{8}T\d{6}Z$/);
  assert.equal(await readFile(path.join(replacedCopies, "imported", "sub", "b.jpg"), "utf8"), "edited here");
  for (const relative of ["imported/a.png", "imported/sub/b.jpg"]) assert.deepEqual(await read(dataDir, relative), media[relative]);
  assert.equal(await exists(path.join(dataDir, "imported", "unreferenced.webp")), false);
  assertOnlyGenerationMoved(before, await catalogs(dataDir), 4);
  assert.deepEqual((await readdir(path.join(dataDir, ".local-backup"))).filter((name) => name !== "export"), [path.basename(replacedCopies)], "no staging left");

  // Nothing left to do.
  const settled = await catalogs(dataDir);
  await assert.rejects(importDataFolder({ from: zips.generated.zip, to: dataDir }), isCode("photos_nothing"));
  assert.deepEqual(await catalogs(dataDir), settled);
});

test("a wardrobe that never saved a preference still gets a new generation, or the browser would keep the old photos", async (t) => {
  const { dataDir, zips } = await setup(t);
  for (const name of CONTROL) await rm(path.join(dataDir, name), { force: true });
  await write(dataDir, "imported/a.png", "edited here");
  const result = await importDataFolder({ from: zips.generated.zip, to: dataDir });
  assert.equal(result.photos.replaced, 1);
  assert.deepEqual(await readBrowserState(dataDir), { ...defaultBrowserState(), archiveGeneration: 2 });
});

test("the two photo files repair an archive in either order", async (t) => {
  const { root, dataDir, originalPath, zips } = await setup(t);
  await drop(dataDir, originalPath);
  await drop(dataDir, "outfit-images/look-1.png");
  assert.equal((await validateArchive(dataDir, await buildArchiveInventory(dataDir))).valid, false);
  for (const [index, order] of [["originals", "generated"], ["generated", "originals"]].entries()) {
    const target = path.join(root, `target-${index}`);
    await cp(dataDir, target, { recursive: true });
    for (const content of order) assert.equal((await importDataFolder({ from: zips[content].zip, to: target })).photos.added, 1);
    assert.equal((await validateArchive(target, await buildArchiveInventory(target))).valid, true);
  }
});

test("a photo-only file does nothing to a missing, empty or unreadable wardrobe, nor to one with imports in review", async (t) => {
  const { root, dataDir, zips } = await setup(t);
  const from = zips.generated.zip;
  const missing = path.join(root, "missing");
  await assert.rejects(importDataFolder({ from, to: missing }), isCode("photos_nothing"));
  assert.equal(await exists(missing), false);

  await drop(dataDir, "imported/a.png");
  const before = await buildArchiveInventory(dataDir);
  const review = await addReview(dataDir);
  const reviewBefore = await readFile(review, "utf8");
  await assert.rejects(importDataFolder({ from, to: dataDir }), isCode("import_jobs_pending"));
  assert.deepEqual(await buildArchiveInventory(dataDir), before, "the generation too: the review can still be approved");
  assert.equal(await readFile(review, "utf8"), reviewBefore);
  await rm(path.join(dataDir, "jobs"), { recursive: true });

  await write(dataDir, "outfits.json", "{ broken");
  await assert.rejects(importDataFolder({ from, to: dataDir }), { code: "archive_invalid", exitCode: 2, details: { errors: ["Unreadable catalog: outfits.json"] } });
  await write(dataDir, "outfits.json", "[]\n");
  await write(dataDir, "library.json", "[]\n");
  await assert.rejects(importDataFolder({ from, to: dataDir }), isCode("photos_nothing"));
  await assert.rejects(applyPhotoMerge({ dataDir, incomingDir: dataDir }), isCode("local_changed_after_preview"), "a missing fingerprint is a different one");
});

test("not enough space for the replaced copies stops before anything changes; a failure midway keeps what is in", async (t) => {
  const { root, dataDir, media, zips } = await setup(t);
  const incomingDir = path.join(root, "incoming");
  const fill = async () => {
    await rm(incomingDir, { recursive: true, force: true });
    await mkdir(path.join(incomingDir, "imported", "sub"), { recursive: true });
    for (const relative of ["imported/a.png", "imported/sub/b.jpg"]) await write(incomingDir, relative, media[relative]);
  };
  await drop(dataDir, "imported/a.png");
  await write(dataDir, "imported/sub/b.jpg", "edited here");
  const before = await buildArchiveInventory(dataDir);
  await fill();
  await assert.rejects(importDataFolder({ from: zips.generated.zip, to: dataDir, statfs: async () => ({ bavail: 1, bsize: 1 }) }), isCode("insufficient_space"));
  assert.deepEqual(await buildArchiveInventory(dataDir), before);

  const { NO_PREVIEW } = await import("../scripts/photo-merge.mjs");
  await assert.rejects(applyPhotoMerge({
    dataDir, incomingDir, expectedLocalFingerprint: NO_PREVIEW,
    onRename: (label) => { if (label === "photo:imported/sub/b.jpg:before") throw Object.assign(new Error("held"), { code: "EBUSY" }); },
  }), (error) => {
    assert.ok(isCode("photos_partial")(error), error.code);
    assert.deepEqual(error.details.photos, { added: 1, replaced: 0, total: 2 });
    return true;
  });
  assert.deepEqual(await read(dataDir, "imported/a.png"), media["imported/a.png"]);
  assert.equal((await read(dataDir, "imported/sub/b.jpg")).toString(), "edited here");
  const again = await importDataFolder({ from: zips.generated.zip, to: dataDir });
  assert.deepEqual([again.photos.added, again.photos.replaced], [0, 1]);
});

test("the web import previews the photos, asks for no replacement and records the counts", async (t) => {
  const { dataDir, media, zips } = await setup(t);
  await drop(dataDir, "imported/a.png");
  await write(dataDir, "imported/sub/b.jpg", "edited here");
  await drop(dataDir, "imported/unreferenced.webp");
  const before = await catalogs(dataDir);
  assert.equal((await inspectBackup({ from: zips.generated.zip })).backup.content, "generated");

  const manager = makeManager(t, dataDir);
  const ready = await uploadReady(manager, zips.generated);
  assert.equal(ready.stage, "ready", JSON.stringify(ready.error));
  assert.equal(ready.preview.decision, "photos");
  assert.equal(ready.preview.backup.content, "generated");
  assert.equal(ready.preview.settings, null);
  assert.deepEqual(ready.preview.photos, { add: 1, replace: 1, same: 3, unlinked: 1 });
  await manager.confirm({ importId: ready.importId, actionToken: ready.preview.actionToken });
  const done = await waitStage(manager, ["complete", "failed", "ready"]);
  assert.equal(done.stage, "complete", JSON.stringify(done.error));
  const { replacedCopies, ...counts } = done.result.photos;
  assert.deepEqual(counts, { added: 1, replaced: 1, same: 3, unlinked: 1 });
  assert.equal(await readFile(path.join(dataDir, ".local-backup", replacedCopies, "imported", "sub", "b.jpg"), "utf8"), "edited here");
  assert.deepEqual(await readLastImportResult(dataDir), done.result);
  assert.deepEqual(await importFolder(dataDir), ["last-result.json"]);
  assert.deepEqual(await read(dataDir, "imported/a.png"), media["imported/a.png"]);
  assertOnlyGenerationMoved(before, await catalogs(dataDir), 4);

  // The same file again: nothing to do, and the confirmation is refused.
  await manager.cancel({});
  const idle = await uploadReady(manager, zips.generated);
  assert.equal(idle.preview.decision, "photos_nothing");
  await assert.rejects(manager.confirm({ importId: idle.importId, actionToken: idle.preview.actionToken }), isCode("photos_nothing"));
  await manager.cancel({});
});

test("a photo regenerated after the preview is never replaced: the import goes back to a new preview", async (t) => {
  const { dataDir, zips } = await setup(t);
  await drop(dataDir, "imported/a.png");
  const manager = makeManager(t, dataDir);
  const ready = await uploadReady(manager, zips.generated);
  assert.deepEqual(ready.preview.photos, { add: 1, replace: 0, same: 5, unlinked: 0 });
  await write(dataDir, "imported/sub/b.jpg", "regenerated meanwhile");
  await manager.confirm({ importId: ready.importId, actionToken: ready.preview.actionToken });
  const again = await waitStage(manager, ["complete", "failed", "ready"]);
  assert.equal(again.stage, "ready");
  assert.equal(again.error.code, "local_changed_after_preview");
  assert.deepEqual(again.preview.photos, { add: 1, replace: 1, same: 4, unlinked: 0 });
  assert.equal((await read(dataDir, "imported/sub/b.jpg")).toString(), "regenerated meanwhile");
  await addReview(dataDir);
  assert.deepEqual((await manager.status()).preview.blockers, ["import_jobs_pending"]);
  await assert.rejects(manager.confirm({ importId: again.importId, actionToken: again.preview.actionToken }), isCode("import_jobs_pending"));
});

test("a crash between two photos leaves every photo whole, and the same import again finishes", async (t) => {
  const { root, dataDir, media, zips } = await setup(t);
  await drop(dataDir, "imported/a.png");
  await write(dataDir, "imported/sub/b.jpg", "edited here");
  await write(dataDir, "outfit-images/look-1.png", "edited look");
  const old = { "imported/sub/b.jpg": "edited here", "outfit-images/look-1.png": "edited look" };
  // Two boundaries (before and after the rename) for each of the three photos.
  for (let crashAt = 1; crashAt <= 6; crashAt += 1) {
    const caseRoot = path.join(root, `crash-${crashAt}`);
    const target = path.join(caseRoot, "data");
    await cp(dataDir, target, { recursive: true });
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [CHILD], { env: { ...process.env, DATA_DIR: target, ROOT: caseRoot, ZIP: zips.generated.zip, CRASH_AT: String(crashAt) }, stdio: "ignore" });
      child.on("error", reject);
      child.on("close", resolve);
    });
    assert.equal(code, 42, `crash ${crashAt}`);
    await ensureArchiveRecovered(target);
    for (const [relative, text] of Object.entries(old)) {
      const now = sha256(await read(target, relative));
      assert.ok([sha256(text), sha256(media[relative])].includes(now), `crash ${crashAt}: ${relative} is the old or the new photo`);
      if (now !== sha256(text)) {
        const [kept] = (await readdir(path.join(target, ".local-backup"))).filter((name) => name.startsWith("replaced-photos-"));
        assert.equal(await readFile(path.join(target, ".local-backup", kept, ...relative.split("/")), "utf8"), text);
      }
    }
    // The next start drops the interrupted preview instead of offering it again.
    const manager = makeManager(t, target);
    await manager.init();
    assert.deepEqual(await importFolder(target), []);
    if (crashAt < 6) await importDataFolder({ from: zips.generated.zip, to: target });
    for (const relative of ["imported/a.png", ...Object.keys(old)]) assert.deepEqual(await read(target, relative), media[relative]);
    assert.equal((await validateArchive(target, await buildArchiveInventory(target))).valid, true);
  }
});

test("a staging folder left inside .local-backup by a killed photo import is swept", async (t) => {
  const { dataDir } = await setup(t);
  const left = path.join(dataDir, ".local-backup", ".photos.import-20261201T101500Z");
  await mkdir(left, { recursive: true });
  await writeFile(path.join(left, "owner.json"), JSON.stringify({ pid: 2 ** 22 + 12345, token: "x", createdAt: Date.now() }));
  assert.deepEqual(await cleanStaleImportStagings(dataDir), [path.basename(left)]);
  assert.equal(await exists(left), false);
});
