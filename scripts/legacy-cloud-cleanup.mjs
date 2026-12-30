import { lstat, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { ArchiveMaintenanceError } from "./archive-coordinator.mjs";

/**
 * Removes what older versions left in a data folder for their Google Drive and
 * Cloudflare R2 backups: OAuth tokens, sync state, previews. It runs as the
 * coordinator's "legacy-cloud" recovery, so every writer (the server,
 * `bulk-import`, the CLI) passes through it.
 *
 * One case keeps everything: a cloud restore interrupted halfway. Its folder
 * holds the only copy of the previous archive, and only the version that
 * started it can finish it, so nothing is deleted and no writer starts.
 */
export const LEGACY_CLOUD_DIRS = Object.freeze([".google-drive", ".cloudflare-r2"]);

const missing = (error) => error.code === "ENOENT" || error.code === "ENOTDIR";

async function exists(file) {
  try { await lstat(file); return true; }
  catch (error) { if (missing(error)) return false; throw error; }
}

/** True while an interrupted cloud restore needs the version that started it. */
export async function cloudRestorePending(dataDir) {
  const root = path.resolve(dataDir);
  for (const directory of LEGACY_CLOUD_DIRS) {
    if (await exists(path.join(root, directory, "restore", "restore-journal.json"))) return true;
  }
  let text;
  try { text = await readFile(path.join(root, ".google-drive", "sync-state.json"), "utf8"); }
  catch (error) { if (missing(error)) return false; throw error; }
  try { return JSON.parse(text)?.restoreAuthorization?.active === true; }
  catch { return false; }
}

/** Deletes the two folders; resolves the names that could not be removed. */
export async function removeLegacyCloudDirs(dataDir, { remove = rm } = {}) {
  const failed = [];
  for (const name of LEGACY_CLOUD_DIRS) {
    try { await remove(path.join(path.resolve(dataDir), name), { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); }
    catch { failed.push(name); }
  }
  return failed;
}

const warned = new Set();

/**
 * The recovery: throws `legacy_cloud_restore_pending` for an interrupted
 * restore, otherwise deletes the folders. A failure to delete is logged once
 * and never blocks: the folders stay private and the next start tries again.
 */
export async function cleanLegacyCloud({ dataDir, remove, log = (line) => console.warn(line) } = {}) {
  const root = path.resolve(dataDir);
  const present = [];
  let failed;
  try {
    for (const name of LEGACY_CLOUD_DIRS) if (await exists(path.join(root, name))) present.push(name);
    if (!present.length) return { removed: [] };
    if (await cloudRestorePending(root)) throw new ArchiveMaintenanceError("legacy_cloud_restore_pending");
    failed = await removeLegacyCloudDirs(root, { remove });
  } catch (error) {
    if (error instanceof ArchiveMaintenanceError) throw error;
    failed = present;
  }
  if (failed.length && !warned.has(root)) {
    warned.add(root);
    log(`[legacy-cloud] could not remove ${failed.join(", ")}; retrying at the next start`);
  }
  return { removed: present.filter((name) => !failed.includes(name)) };
}
