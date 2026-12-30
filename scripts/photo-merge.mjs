/**
 * The import of a photo-only backup (manifest version 2, `content` other
 * than `all`), photo by photo: the ones the archive cites and lacks are added,
 * the different ones replaced (the previous copy kept), nothing else changes.
 *
 * It does not use the archive swap: no catalog changes, so every photo is
 * independent of the others and one atomic rename each is enough. A run cut
 * short leaves whole photos only; the same import again finishes the work.
 */
import { copyFile, lstat, mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { withArchiveMaintenance } from "./archive-coordinator.mjs";
import { buildArchiveInventory, citedMedia, CONTROL_CATALOGS, hashArchiveFile, inspectArchiveCatalogs } from "./archive-store.mjs";
import { catalogGeneration, inventoryFingerprint, newBrowserState, renameWithHook, saveJson, syncTree } from "./archive-transaction.mjs";
import { renameRetryingRaw } from "./fs-durability.mjs";
import { toLocalBackupError } from "./local-backup-export.mjs";
import { LocalBackupError } from "./local-backup-format.mjs";
import { assertImportSpace } from "./local-backup-import.mjs";
import { importTimestamp } from "./local-backup-recovery.mjs";

/** `expectedLocalFingerprint` of a caller that showed no preview (the command line). */
export const NO_PREVIEW = Symbol("no preview to compare with");

const ORIGINAL = /^originals\/([a-f0-9]{64})\.[a-z0-9]+$/;
const REFERENCE = /^(model-reference(?:-face)?)\.[a-z]+$/i;

async function lstatOrNull(file) {
  try { return await lstat(file); }
  catch (error) { if (error.code === "ENOENT" || error.code === "ENOTDIR") return null; throw error; }
}

/** How many garment imports are still in review (`<dataDir>/jobs/<id>/`). */
export async function pendingImportJobs(dataDir) {
  let entries;
  try { entries = await readdir(path.join(dataDir, "jobs"), { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT" || error.code === "ENOTDIR") return 0; throw error; }
  return entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).length;
}

/**
 * What to do with each photo (`{ path, size, sha256 }`), pure:
 * `{ add, replace, same, unlinked }`, each a list of photos. `local` and
 * `cited` are the archive's files and the paths its records cite. A reference
 * photo needs no citation, unless the archive already has the same one with
 * another extension: it is a single slot, and the old file would still win.
 * An original is named after its hash: one that does not match is damaged and
 * never goes in (it counts as `unlinked`).
 */
export function planPhotoMerge({ photos, local, cited }) {
  const localFiles = new Map(local.map((file) => [file.path, file]));
  const slots = new Set(local.map((file) => REFERENCE.exec(file.path)?.[1]).filter(Boolean));
  const plan = { add: [], replace: [], same: [], unlinked: [] };
  for (const photo of photos) {
    const current = localFiles.get(photo.path);
    const slot = REFERENCE.exec(photo.path)?.[1];
    const damaged = (ORIGINAL.exec(photo.path)?.[1] ?? photo.sha256) !== photo.sha256;
    const linked = damaged ? false : slot ? Boolean(current) || !slots.has(slot) : cited.has(photo.path);
    if (current && current.size === photo.size && current.sha256 === photo.sha256) plan.same.push(photo);
    else if (!linked) plan.unlinked.push(photo);
    else plan[current ? "replace" : "add"].push(photo);
  }
  return plan;
}

/**
 * The plan for `photos` against the archive as it is now:
 * `{ plan, inventory, fingerprint, empty }`. `empty`: there is no garment to
 * give photos to, and everything not already there is `unlinked`. An archive that cannot be read
 * is `archive_invalid`, never "nothing cites these photos".
 */
export async function readPhotoMerge({ dataDir, photos }) {
  const root = path.resolve(dataDir);
  const catalogs = await inspectArchiveCatalogs(root);
  if (catalogs.invalidCatalogs.length) throw new LocalBackupError("archive_invalid", { errors: catalogs.invalidCatalogs.map((name) => `Unreadable catalog: ${name}`) });
  if (catalogs.busyCatalogs.length) throw new LocalBackupError("archive_changed");
  let inventory;
  try { inventory = await buildArchiveInventory(root); }
  catch (error) {
    if (typeof error?.code === "string") throw error;
    throw new LocalBackupError("archive_invalid", { errors: [String(error?.message || error).slice(0, 300)] });
  }
  const library = await readFile(path.join(root, "library.json"), "utf8").then(JSON.parse, (error) => { if (error.code === "ENOENT") return []; throw error; });
  const empty = !library.length;
  const cited = empty ? new Set() : await citedMedia(root);
  const plan = planPhotoMerge({ photos, local: inventory.files, cited });
  if (empty) {
    plan.unlinked = photos.filter((photo) => !plan.same.includes(photo));
    plan.add = [];
    plan.replace = [];
  }
  return { plan, inventory, fingerprint: inventoryFingerprint(inventory), empty };
}

/**
 * Raises `archiveGeneration` (and nothing else) in the control catalogs, so
 * open tabs load the new photos. The browser reads it from `browser-state.json`,
 * absent until a preference is saved: then it is created, standing for 1.
 */
async function bumpGeneration(root) {
  const generations = await Promise.all(CONTROL_CATALOGS.map((name) => catalogGeneration(root, name)));
  const archiveGeneration = Math.max(1, ...generations) + 1;
  for (const name of CONTROL_CATALOGS) {
    const file = path.join(root, name);
    const present = Boolean(await lstatOrNull(file));
    if (!present && name !== "browser-state.json") continue;
    await saveJson(file, { ...(present ? JSON.parse(await readFile(file, "utf8")) : newBrowserState()), archiveGeneration });
  }
  return archiveGeneration;
}

/**
 * Copies the photos about to be replaced to `.local-backup/replaced-photos-<ts>/<path>`;
 * resolves the folder. The copy is made in `staging`, which every caller
 * cleans up, and gets its name once complete.
 */
async function keepReplaced({ root, control, staging, replace, inventory, now }) {
  const base = path.join(control, `replaced-photos-${importTimestamp(now())}`);
  const directory = path.join(staging, "replaced");
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { mode: 0o700 });
  try {
    const current = new Map(inventory.files.map((file) => [file.path, file]));
    for (const photo of replace) {
      const segments = photo.path.split("/");
      const copy = path.join(directory, ...segments);
      await mkdir(path.dirname(copy), { recursive: true, mode: 0o700 });
      await copyFile(path.join(root, ...segments), copy);
      if ((await hashArchiveFile(copy)).sha256 !== current.get(photo.path).sha256) throw new LocalBackupError("archive_changed");
    }
    await syncTree(directory);
    let kept = base;
    for (let attempt = 1; await lstatOrNull(kept); attempt += 1) kept = `${base}-${attempt}`;
    await renameRetryingRaw(directory, kept);
    return kept;
  } catch (error) {
    await rm(directory, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

/**
 * Puts the verified photos of `incomingDir` (in a staging folder of its own,
 * on the archive's volume) in place, under maintenance. `expectedLocalFingerprint` is the one of the
 * preview the user confirmed (`readPhotoMerge`), or `NO_PREVIEW`; anything
 * else, a missing one included, refuses with `local_changed_after_preview`.
 *
 * Errors before the first photo change nothing: `import_jobs_pending` (an
 * import in review remembers its generation, which step 4 raises, so it could
 * no longer be approved), `archive_invalid`, `photos_nothing`, and so on. A
 * failure later is `photos_partial` with the counts in `details.photos`; what is in stays in.
 *
 * `beforeFirstPhoto()` runs last before the first rename; `onRename` is the
 * crash-test hook. Resolves `{ archiveGeneration, files, bytes, photos: {
 * added, replaced, same, unlinked }, replacedDir }`.
 */
export async function applyPhotoMerge({
  dataDir, incomingDir, expectedLocalFingerprint, waitMs = 60_000, now = () => new Date(), statfs, beforeFirstPhoto, onRename, onProgress,
}) {
  const root = path.resolve(dataDir);
  const control = path.join(root, ".local-backup");
  try {
    const incoming = await buildArchiveInventory(incomingDir);
    return await withArchiveMaintenance(root, async () => {
      if (await pendingImportJobs(root)) throw new LocalBackupError("import_jobs_pending");
      const { plan, inventory, fingerprint } = await readPhotoMerge({ dataDir: root, photos: incoming.files });
      if (expectedLocalFingerprint !== NO_PREVIEW && expectedLocalFingerprint !== fingerprint) throw new LocalBackupError("local_changed_after_preview");
      const work = [...plan.add, ...plan.replace];
      if (!work.length) throw new LocalBackupError("photos_nothing");
      // A file system that shows another file under this name (letter case): never written over unseen.
      for (const photo of plan.add) {
        if (await lstatOrNull(path.join(root, ...photo.path.split("/")))) throw new LocalBackupError("archive_invalid", { errors: [`Another file has this name: ${photo.path}`] });
      }
      if (plan.replace.length) {
        const sizes = new Map(inventory.files.map((file) => [file.path, file.size]));
        await assertImportSpace({ directory: control, bytes: plan.replace.reduce((total, photo) => total + sizes.get(photo.path), 0), statfs });
      }

      const archiveGeneration = await bumpGeneration(root);
      await mkdir(control, { recursive: true, mode: 0o700 });
      const replacedDir = plan.replace.length ? await keepReplaced({ root, control, staging: path.dirname(incomingDir), replace: plan.replace, inventory, now }) : null;
      const done = { added: 0, replaced: 0 };
      const bytes = work.reduce((total, photo) => total + photo.size, 0);
      let doneBytes = 0;
      let replacing = false;
      try {
        await syncTree(incomingDir);
        await beforeFirstPhoto?.();
        for (const photo of work) {
          const added = plan.add.includes(photo);
          replacing ||= !added;
          const segments = photo.path.split("/");
          const target = path.join(root, ...segments);
          await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
          await renameWithHook(path.join(incomingDir, ...segments), target, onRename, `photo:${photo.path}`, undefined, root);
          done[added ? "added" : "replaced"] += 1;
          doneBytes += photo.size;
          onProgress?.({ phase: "placing", files: work.length, doneFiles: done.added + done.replaced, bytes, doneBytes });
        }
      } catch (cause) {
        if (replacedDir && !replacing) await rm(replacedDir, { recursive: true, force: true }).catch(() => {});
        throw new LocalBackupError("photos_partial", { photos: { ...done, total: work.length } }, { cause });
      }
      return { archiveGeneration, files: work.length, bytes, photos: { ...done, same: plan.same.length, unlinked: plan.unlinked.length }, replacedDir };
    }, { waitMs });
  } catch (error) { throw toLocalBackupError(error); }
}
