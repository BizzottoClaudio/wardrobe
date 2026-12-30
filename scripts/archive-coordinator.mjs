import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { chmod, lstat, link, mkdir, open, readFile, readdir, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fsyncDirectory, isSharingViolation, renameRetryingRaw } from "./fs-durability.mjs";

/** The private folder of the data directory that holds the gate, the leases and the maintenance record. */
export const ARCHIVE_CONTROL_DIR = ".archive-control";
// writeExclusiveJson's temporary: `<owner>.json.<uuid>.tmp`.
const LEASE_TEMPORARY = /^[a-f0-9-]{36}\.json\.[a-f0-9-]{36}\.tmp$/i;
const LEASE_FILE = /^[a-f0-9-]{36}\.json$/i;
const leasesContext = new AsyncLocalStorage();
const recoveryPending = new Map();
const writersInFlight = new Set();
// root -> { ready, lease, users, timer }: the one on-disk lease every writer
// of this process shares while at least one of them runs.
const sharedLeases = new Map();
const lingeringRoots = new Set();
/** How long a server keeps its idle lease, so a page's burst of requests takes one. */
export const LEASE_LINGER_MS = 100;
// Owner ids of every lease this process holds. On globalThis because Vite
// loads this module again when it restarts, while writers of the previous
// instance may still be running with the same PID.
const ownLeases = (globalThis[Symbol.for("wardrobe.archive-leases")] ||= new Set());

// Recovery steps run in this order, before any writer (server, `bulk-import`,
// CLI). "legacy-cloud" removes the folders of the cloud backups older versions
// had, and blocks if one of their restores was interrupted; "local-backup"
// finishes or rolls back an interrupted import of a local backup.
const RECOVERIES = Object.freeze({
  "legacy-cloud": async (root) => (await import("./legacy-cloud-cleanup.mjs")).cleanLegacyCloud({ dataDir: root }),
  "local-backup": async (root) => (await import("./local-backup-recovery.mjs")).recoverLocalBackupImport({ dataDir: root }),
});

const MAINTENANCE_MESSAGES = Object.freeze({
  archive_maintenance: "Archive maintenance is in progress",
  // Shown to the user as is: the server refuses to start with it.
  legacy_cloud_restore_pending: "C'è un ripristino cloud interrotto: completalo con la versione precedente di Wardrobe, poi aggiorna.",
});

export class ArchiveMaintenanceError extends Error {
  constructor(code = "archive_maintenance", { cause } = {}) {
    super(MAINTENANCE_MESSAGES[code] || "Archive coordination state is invalid", cause ? { cause } : undefined);
    this.name = "ArchiveMaintenanceError";
    this.code = code;
    this.status = code === "archive_maintenance" ? 503 : 500;
    this.retryable = code === "archive_maintenance";
  }
}

function controlPaths(dataDir) {
  const root = path.resolve(dataDir);
  const directory = path.join(root, ARCHIVE_CONTROL_DIR);
  return { root, directory, gate: path.join(directory, "gate.lock"), leases: path.join(directory, "leases"), maintenance: path.join(directory, "maintenance.json") };
}

async function syncDirectory(directory) {
  await fsyncDirectory(directory);
}

async function ensureControlDirectory(dataDir) {
  const paths = controlPaths(dataDir);
  const rootInfo = await lstat(paths.root).catch((error) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (rootInfo && (rootInfo.isSymbolicLink() || !rootInfo.isDirectory())) throw new ArchiveMaintenanceError("archive_control_invalid");
  if (!rootInfo) await mkdir(paths.root, { recursive: true, mode: 0o700 });
  const checkedRoot = await lstat(paths.root);
  if (checkedRoot.isSymbolicLink() || !checkedRoot.isDirectory()) throw new ArchiveMaintenanceError("archive_control_invalid");
  const ensurePrivateDir = async (directory) => {
    const info = await lstat(directory).catch((error) => error.code === "ENOENT" ? null : Promise.reject(error));
    if (info && (info.isSymbolicLink() || !info.isDirectory())) throw new ArchiveMaintenanceError("archive_control_invalid");
    if (!info) {
      try { await mkdir(directory, { mode: 0o700 }); await syncDirectory(path.dirname(directory)); }
      catch (error) { if (error.code !== "EEXIST") throw error; }
    }
    const latest = await lstat(directory);
    if (latest.isSymbolicLink() || !latest.isDirectory()) throw new ArchiveMaintenanceError("archive_control_invalid");
    await chmod(directory, 0o700);
  };
  await ensurePrivateDir(paths.directory);
  await ensurePrivateDir(paths.leases);
  return paths;
}

/** True while `pid` runs; a process of another user (`EPERM`) counts as running. */
export function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === "EPERM"; }
}

async function readRecord(file, expectedKind) {
  const info = await lstat(file).catch((error) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info) return null;
  if (info.isSymbolicLink() || !info.isFile() || info.size < 1 || info.size > 16 * 1024) throw new ArchiveMaintenanceError("archive_control_invalid");
  let bytes;
  try { bytes = await readFile(file); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
  if (bytes.length > 16 * 1024) throw new ArchiveMaintenanceError("archive_control_invalid");
  let value;
  try { value = JSON.parse(bytes.toString("utf8")); } catch (cause) { throw new ArchiveMaintenanceError("archive_control_invalid", { cause }); }
  if (!value || typeof value !== "object" || Array.isArray(value) || value.kind !== expectedKind
      || !Number.isSafeInteger(value.pid) || value.pid < 1 || typeof value.owner !== "string"
      || !/^[a-f0-9-]{36}$/i.test(value.owner) || !Number.isFinite(value.createdAt)) {
    throw new ArchiveMaintenanceError("archive_control_invalid");
  }
  return value;
}

async function acquireGate(paths, timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const lock = { pid: process.pid, owner: randomUUID(), createdAt: Date.now() };
    const candidate = `${paths.gate}.${lock.owner}.tmp`;
    let linked = false;
    try {
      const handle = await open(candidate, "wx", 0o600);
      try { await handle.writeFile(JSON.stringify(lock)); await handle.sync(); }
      finally { await handle.close(); }
      // Publish a complete gate record in one no-clobber filesystem operation.
      // Opening gate.lock and writing it in place lets another process observe
      // a transient empty/partial JSON document and mistake normal contention
      // for corrupted private control state.
      await link(candidate, paths.gate);
      linked = true;
      await unlink(candidate).catch(() => {});
      await syncDirectory(paths.directory);
      return async () => {
        let current;
        try { current = JSON.parse(await readFile(paths.gate, "utf8")); }
        catch (error) { if (error.code === "ENOENT") return; throw new ArchiveMaintenanceError("archive_control_invalid", { cause: error }); }
        if (current?.owner !== lock.owner || current.pid !== process.pid) throw new ArchiveMaintenanceError("archive_control_invalid");
        await unlink(paths.gate).catch((error) => { if (error.code !== "ENOENT") throw error; });
        await syncDirectory(paths.directory);
      };
    } catch (error) {
      await unlink(candidate).catch(() => {});
      // On Windows a gate.lock that its holder just deleted stays "delete
      // pending" for a moment, and linking onto that name fails with EPERM
      // instead of EEXIST: ordinary contention, as for the readFile below.
      // Only before the link: after it the gate is ours and must not be left.
      if (!linked && isSharingViolation(error)) { await new Promise((resolve) => setTimeout(resolve, 10)); continue; }
      if (error.code !== "EEXIST") throw error;
      // A gate is only held while one tiny control record is changed. If its
      // owner died, remove it after verifying the on-disk owner and PID.
      const info = await lstat(paths.gate).catch((e) => e.code === "ENOENT" ? null : Promise.reject(e));
      if (info?.isSymbolicLink() || (info && (!info.isFile() || info.size < 1 || info.size > 16 * 1024))) throw new ArchiveMaintenanceError("archive_control_invalid");
      if (info) {
        let bytes;
        try { bytes = await readFile(paths.gate); }
        catch (cause) {
          // The prior holder can release between our lstat and readFile. That
          // is ordinary gate contention, not malformed private control data.
          // On Windows a gate that is being deleted cannot be opened yet
          // (EPERM, delete pending) instead of being already gone.
          if (cause.code === "ENOENT") continue;
          if (isSharingViolation(cause)) { await new Promise((resolve) => setTimeout(resolve, 10)); continue; }
          throw new ArchiveMaintenanceError("archive_control_invalid", { cause });
        }
        if (!bytes.length || bytes.length > 16 * 1024) throw new ArchiveMaintenanceError("archive_control_invalid");
        let raw;
        try { raw = JSON.parse(bytes.toString("utf8")); }
        catch (cause) { throw new ArchiveMaintenanceError("archive_control_invalid", { cause }); }
        if (!raw || !Number.isSafeInteger(raw.pid) || raw.pid < 1 || typeof raw.owner !== "string" || !/^[a-f0-9-]{36}$/i.test(raw.owner)) throw new ArchiveMaintenanceError("archive_control_invalid");
        if (!processAlive(raw.pid)) {
          const latest = await readFile(paths.gate, "utf8").catch((e) => e.code === "ENOENT" ? "" : Promise.reject(e));
          if (latest === JSON.stringify(raw)) await unlink(paths.gate).catch(() => {});
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  throw new ArchiveMaintenanceError("archive_maintenance");
}

async function writeExclusiveJson(file, value) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  const handle = await open(tmp, "wx", 0o600);
  try {
    try { await handle.writeFile(`${JSON.stringify(value)}\n`); await handle.sync(); }
    finally { await handle.close(); }
    // The destination is always a fresh name; on Windows an antivirus or
    // indexer can still hold the just-written temporary for a moment.
    await renameRetryingRaw(tmp, file);
  } catch (error) {
    // A temporary left in leases/ would read as foreign control state.
    await unlink(tmp).catch(() => {});
    throw error;
  }
  await syncDirectory(path.dirname(file));
}

async function assertMaintenance(paths, { reapDead = false } = {}) {
  const record = await readRecord(paths.maintenance, "maintenance");
  if (!record) return null;
  if (!processAlive(record.pid)) {
    const latest = await readRecord(paths.maintenance, "maintenance");
    if (reapDead && latest?.owner === record.owner && !processAlive(latest.pid)) {
      await unlink(paths.maintenance).catch((error) => { if (error.code !== "ENOENT") throw error; });
      return null;
    }
  }
  return record;
}

async function acquireWriter(dataDir) {
  const paths = await ensureControlDirectory(dataDir);
  let releaseGate = await acquireGate(paths);
  try {
    // Plugins start concurrently, so the startup recovery of one can
    // hold maintenance while another plugin asks for a writer. That recovery
    // belongs to this process and finishes on its own: wait instead of failing.
    let maintenance;
    while ((maintenance = await assertMaintenance(paths))?.recovery && maintenance.pid === process.pid) {
      const release = releaseGate;
      releaseGate = null;
      await release();
      await new Promise((resolve) => setTimeout(resolve, 20));
      releaseGate = await acquireGate(paths);
    }
    if (maintenance) throw new ArchiveMaintenanceError();
    const owner = randomUUID();
    let generation = null;
    try {
      const metadata = JSON.parse(await readFile(path.join(dataDir, "archive-metadata.json"), "utf8"));
      if (Number.isSafeInteger(metadata.archiveGeneration) && metadata.archiveGeneration >= 1) generation = metadata.archiveGeneration;
    } catch (error) { if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error; }
    const record = { kind: "writer", pid: process.pid, owner, createdAt: Date.now(), generation };
    ownLeases.add(owner);
    try { await writeExclusiveJson(path.join(paths.leases, `${owner}.json`), record); }
    catch (error) { ownLeases.delete(owner); throw error; }
    return { paths, owner, generation };
  } finally { await releaseGate?.(); }
}

async function releaseWriter(lease) {
  if (!lease) return;
  try { await removeLease(lease); }
  finally { ownLeases.delete(lease.owner); }
}

/**
 * Removes the leases a killed process left behind, before this one takes its
 * first: those of a process that no longer runs, and those with this very PID
 * that no writer here holds (the PID was reused). A lease of any other live
 * process is never touched, nor is a record that cannot be read. Creates
 * nothing in a folder that has no leases.
 */
export async function clearStaleLeases(dataDir) {
  const paths = controlPaths(dataDir);
  const names = await readdir(paths.leases).catch(() => []);
  if (!names.some((name) => LEASE_FILE.test(name))) return 0;
  const release = await acquireGate(await ensureControlDirectory(dataDir));
  let removed = 0;
  try {
    for (const name of await readdir(paths.leases)) {
      if (!LEASE_FILE.test(name)) continue;
      const file = path.join(paths.leases, name);
      const lease = await readRecord(file, "writer").catch(() => null);
      if (!lease) continue;
      const stale = lease.pid === process.pid ? !ownLeases.has(lease.owner) : !processAlive(lease.pid);
      if (!stale) continue;
      await unlink(file).then(() => { removed += 1; }, () => {});
    }
    if (removed) await syncDirectory(paths.leases);
  } finally { await release(); }
  return removed;
}

async function removeLease(lease) {
  const record = await readRecord(path.join(lease.paths.leases, `${lease.owner}.json`), "writer");
  if (record?.owner === lease.owner && record.pid === process.pid) {
    await unlink(path.join(lease.paths.leases, `${lease.owner}.json`)).catch((error) => { if (error.code !== "ENOENT") throw error; });
    await syncDirectory(lease.paths.leases);
  }
}

function activeLease(dataDir) {
  const root = path.resolve(dataDir);
  const context = leasesContext.getStore();
  return context?.root === root ? context : null;
}

/** Runs `task` inside a writer lease for the archive root (an inherited lease runs it directly). */
export async function withArchiveWriteLease(dataDir, task) {
  if (typeof task !== "function") throw new TypeError("Archive writer task is required");
  const root = path.resolve(dataDir);
  const inherited = activeLease(root);
  if (inherited) return task(inherited);
  const run = runWithNewWriteLease(root, task);
  writersInFlight.add(run);
  run.finally(() => writersInFlight.delete(run)).catch(() => {});
  return run;
}

/**
 * Keeps this process's lease for LEASE_LINGER_MS after its last writer. Only
 * servers ask for it: a CLI releases at once.
 */
export function lingerArchiveLeases(dataDir) {
  lingeringRoots.add(path.resolve(dataDir));
}

function trackRelease(promise) {
  writersInFlight.add(promise);
  const done = () => writersInFlight.delete(promise);
  promise.then(done, done);
  return promise;
}

function closeSharedLease(root, entry) {
  clearTimeout(entry.timer);
  if (sharedLeases.get(root) === entry) sharedLeases.delete(root);
  return trackRelease(releaseWriter(entry.lease));
}

/** Releases a lease that only lingers: a maintenance or a shutdown must not wait for its timer. */
function closeIdleLease(root) {
  const entry = sharedLeases.get(root);
  return entry && entry.users === 0 ? closeSharedLease(root, entry) : null;
}

async function leaveSharedLease(root, entry) {
  entry.users -= 1;
  if (entry.users > 0) return;
  if (!lingeringRoots.has(root) || await assertMaintenance(controlPaths(root)).catch(() => true)) {
    if (entry.users === 0 && sharedLeases.get(root) === entry) await closeSharedLease(root, entry);
    return;
  }
  if (entry.users > 0 || sharedLeases.get(root) !== entry) return;
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => { if (entry.users === 0) closeSharedLease(root, entry).catch(() => {}); }, LEASE_LINGER_MS);
}

/**
 * Joins the lease this process already holds, or takes a new one. Joining
 * gives the same guarantee as a lease of its own: the lease file is on disk
 * before the maintenance record is looked for, and a maintenance publishes its
 * record before it looks for leases, so one of the two always sees the other.
 * Recovery ran before that lease was taken, and nothing can need it again
 * while the lease keeps every maintenance out.
 */
async function joinSharedLease(root) {
  const current = sharedLeases.get(root);
  if (current) {
    current.users += 1;
    clearTimeout(current.timer);
    let usable = false;
    try {
      await current.ready;
      usable = !await assertMaintenance(controlPaths(root));
      if (usable) return () => leaveSharedLease(root, current);
    } finally { if (!usable && current.lease) await leaveSharedLease(root, current); }
    // A maintenance is waiting: ask for a lease of its own, which is refused
    // (or waits, when the maintenance is this process's startup recovery).
    await ensureArchiveRecovered(root);
    const own = await acquireWriter(root);
    return () => releaseWriter(own);
  }
  const entry = { users: 1, lease: null, timer: null, ready: null };
  entry.ready = (async () => {
    await ensureArchiveRecovered(root);
    entry.lease = await acquireWriter(root);
  })();
  sharedLeases.set(root, entry);
  try { await entry.ready; }
  catch (error) { if (sharedLeases.get(root) === entry) sharedLeases.delete(root); throw error; }
  return () => leaveSharedLease(root, entry);
}

async function runWithNewWriteLease(root, task) {
  const leave = await joinSharedLease(root);
  const lease = Object.freeze({ root });
  const context = { root, lease, background: new Set() };
  try {
    const result = await leasesContext.run(context, () => task(lease));
    return result;
  }
  finally {
    await drainBackground(context);
    await leave();
  }
}

/**
 * Resolves once every writer lease this process opened (and the background
 * work it tracks) has been released. The standalone server awaits it on
 * shutdown so in-flight archive writes finish before the process exits.
 */
export async function drainArchiveWriters() {
  while (true) {
    for (const root of [...sharedLeases.keys()]) closeIdleLease(root)?.catch(() => {});
    if (!writersInFlight.size) return;
    await Promise.allSettled([...writersInFlight]);
  }
}

async function drainBackground(context) {
  while (context.background.size) await Promise.allSettled([...context.background]);
}

/** Keeps an HTTP-originated background continuation inside the admitted writer lifetime. */
export function trackArchivePromise(dataDir, promiseOrFactory) {
  const root = path.resolve(dataDir);
  const context = activeLease(root);
  if (!context) {
    if (typeof promiseOrFactory !== "function") throw new TypeError("Use a promise factory so archive work starts after admission");
    return withArchiveWriteLease(root, () => promiseOrFactory());
  }
  const tracked = Promise.resolve().then(() => typeof promiseOrFactory === "function" ? promiseOrFactory() : promiseOrFactory);
  context.background.add(tracked);
  tracked.finally(() => context.background.delete(tracked)).catch(() => {});
  return tracked;
}

/**
 * Wraps an API middleware in the archive writer lifetime. The HTTP response
 * can disappear while an async handler is still awaiting a provider; keeping
 * the handler promise in the lease prevents maintenance from swapping files
 * underneath that continuation.
 */
export function createArchiveRequestHandler(dataDir, handler) {
  if (typeof handler !== "function") throw new TypeError("Archive request handler is required");
  return function archiveRequestHandler(req, res, next) {
    const url = new URL(req.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return handler(req, res, next);
    // Routes admission lets through without a lease must not take one here
    // either: during maintenance the lease fails and the request would hang.
    if (isLocalBackupRoute(url.pathname) && !activeLease(dataDir)) return handler(req, res, next);
    return trackArchivePromise(dataDir, async () => {
      try { return await handler(req, res, next); }
      catch (error) { return next(error); }
    });
  };
}

/**
 * Routes of the local backup plugin run without a writer lease: a download
 * can stream for an hour, and a lease held that long would keep maintenance
 * waiting. They take a short lease (export capture) or maintenance themselves.
 */
export function isLocalBackupRoute(pathname) {
  return typeof pathname === "string" && (pathname === "/api/local-backup" || pathname.startsWith("/api/local-backup/"));
}

export function createArchiveAdmissionMiddleware(dataDir) {
  const root = path.resolve(dataDir);
  return function archiveAdmission(req, res, next) {
    const url = new URL(req.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/") || isLocalBackupRoute(url.pathname)) return next();
    void withArchiveWriteLease(root, () => new Promise((resolve) => {
      // The client can hang up while the lease is being acquired (a page
      // reload aborts its in-flight fetches). Its close event has then already
      // fired, so waiting for it would hold this lease, and block every later
      // maintenance, forever.
      if (res.closed || res.destroyed) { resolve(); return; }
      let settled = false;
      const finish = () => { if (!settled) { settled = true; resolve(); } };
      res.once?.("finish", finish);
      res.once?.("close", finish);
      try { next(); } catch (error) { finish(); throw error; }
    })).catch((error) => {
      if (res.headersSent || res.writableEnded) return;
      const status = error instanceof ArchiveMaintenanceError ? error.status : 500;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify({ error: { code: error.code || "archive_unavailable", message: status === 503 ? "L’archivio è in manutenzione. Riprova tra poco." : "L’archivio non è disponibile in modo sicuro.", retryable: status === 503 } }));
    });
  };
}

export async function withArchiveMaintenance(dataDir, task, { recovery = false, waitMs = Infinity } = {}) {
  if (typeof task !== "function") throw new TypeError("Archive maintenance task is required");
  const root = path.resolve(dataDir);
  const inherited = activeLease(root);
  if (inherited) throw new ArchiveMaintenanceError("archive_maintenance");
  if (!recovery) await ensureArchiveRecovered(root);
  const paths = await ensureControlDirectory(root);
  const releaseGate = await acquireGate(paths);
  let owner = null;
  try {
    if (await assertMaintenance(paths, { reapDead: recovery })) {
      throw new ArchiveMaintenanceError();
    }
    owner = randomUUID();
    await writeExclusiveJson(paths.maintenance, { kind: "maintenance", pid: process.pid, owner, createdAt: Date.now(), recovery });
  } finally { await releaseGate(); }
  try {
    const started = Date.now();
    // A request of this process that ends right now may still arm its linger
    // timer: the loop then waits for it, LEASE_LINGER_MS at most. Only a caller
    // with a waitMs below that can be refused for it, and may simply retry.
    await closeIdleLease(root)?.catch(() => {});
    while (true) {
      const names = await readdir(paths.leases);
      let waiting = 0;
      for (const name of names) {
        // A lease temporary that a killed writer left before its rename is
        // not a lease; anything else unexpected still means invalid state.
        if (LEASE_TEMPORARY.test(name)) continue;
        if (!LEASE_FILE.test(name)) throw new ArchiveMaintenanceError("archive_control_invalid");
        const file = path.join(paths.leases, name);
        const lease = await readRecord(file, "writer");
        if (!lease) continue;
        if (!processAlive(lease.pid)) {
          const latest = await readRecord(file, "writer");
          if (latest?.owner === lease.owner && !processAlive(latest.pid)) await unlink(file).catch(() => {});
        } else waiting += 1;
      }
      if (!waiting) break;
      if (Number.isFinite(waitMs) && Date.now() - started >= waitMs) throw new ArchiveMaintenanceError();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return await task({ owner, dataDir: root });
  } finally {
    const release = await acquireGate(paths);
    try {
      const current = await readRecord(paths.maintenance, "maintenance");
      if (current?.owner === owner && current.pid === process.pid) await unlink(paths.maintenance).catch((error) => { if (error.code !== "ENOENT") throw error; });
      await syncDirectory(paths.directory);
    } finally { await release(); }
  }
}

/**
 * Runs every recovery step for the root, in order and one at a time.
 * A failure does not skip the steps after it (each resolves its own
 * state); the first error is rethrown once all have run, so writers stay
 * blocked. Resolves to `{ [name]: result }`.
 */
export async function ensureArchiveRecovered(dataDir) {
  const root = path.resolve(dataDir);
  if (recoveryPending.has(root)) return recoveryPending.get(root);
  const task = (async () => {
    const results = {};
    let firstError = null;
    for (const [name, recovery] of Object.entries(RECOVERIES)) {
      try { results[name] = await recovery(root); }
      catch (error) { firstError ||= error; }
    }
    if (firstError) throw firstError;
    const paths = await ensureControlDirectory(root);
    const release = await acquireGate(paths);
    try {
      const stale = await readRecord(paths.maintenance, "maintenance");
      if (stale && !processAlive(stale.pid)) {
        const latest = await readRecord(paths.maintenance, "maintenance");
        if (latest?.owner === stale.owner && latest.pid === stale.pid && !processAlive(latest.pid)) {
          await unlink(paths.maintenance).catch((error) => { if (error.code !== "ENOENT") throw error; });
        }
      }
    } finally { await release(); }
    return results;
  })();
  recoveryPending.set(root, task);
  try { return await task; }
  finally { if (recoveryPending.get(root) === task) recoveryPending.delete(root); }
}

/**
 * Read-only view of who is using an archive root, for commands that run
 * without the coordinator (`import-data` on a folder a server might still
 * use): `{ maintenance, writers }` where `maintenance` is true when a
 * maintenance record of a live process exists and `writers` counts the writer
 * leases of live processes. Creates nothing; unreadable records are ignored.
 */
export async function archiveActivity(dataDir) {
  const paths = controlPaths(dataDir);
  let maintenance = false;
  try {
    const record = await readRecord(paths.maintenance, "maintenance");
    maintenance = Boolean(record && processAlive(record.pid));
  } catch { /* unreadable control state: not proof of a live owner */ }
  let names = [];
  try { names = await readdir(paths.leases); } catch { /* no lease directory */ }
  let writers = 0;
  for (const name of names) {
    if (!LEASE_FILE.test(name)) continue;
    try {
      const lease = await readRecord(path.join(paths.leases, name), "writer");
      if (lease && processAlive(lease.pid)) writers += 1;
    } catch { /* unreadable lease record */ }
  }
  return { maintenance, writers };
}

export function archiveMaintenanceStatus(dataDir) {
  const paths = controlPaths(dataDir);
  return readRecord(paths.maintenance, "maintenance").then((maintenance) => ({ active: Boolean(maintenance) }))
    .catch((error) => ({ active: true, error: error.code || "archive_control_invalid" }));
}
