import path from "node:path";
import { ARCHIVE_CONTROL_DIR, clearStaleLeases, createArchiveAdmissionMiddleware, ensureArchiveRecovered, lingerArchiveLeases } from "./archive-coordinator.mjs";
import { auditPublicSymlinks, createPrivateFileGuard, privatePathUnderStaticRoot } from "./private-file-guard.mjs";

/**
 * Always the first plugin: it hides the private folders of the data directory
 * from every static route, resolves an interrupted archive operation before
 * any other plugin starts, and admits API requests as archive writers. During
 * `vite build` it only refuses private data that would end up in the output.
 */
export function archiveGuardApi({ env } = {}) {
  let guard;
  let admission;

  function install(server) {
    server.middlewares.use(guard);
    server.middlewares.use(admission);
  }

  return {
    name: "wardrobe-archive-guard",
    enforce: "pre",
    async configResolved(config) {
      const root = path.resolve(config.root);
      const publicDir = path.resolve(config.publicDir || path.join(root, "public"));
      const buildDir = path.resolve(root, config.build?.outDir || "dist");
      const dataDir = path.resolve(root, env?.WARDROBE_DATA_DIR || process.env.WARDROBE_DATA_DIR || "data");
      const privateDir = path.join(dataDir, ARCHIVE_CONTROL_DIR);
      if (config.command === "build") {
        if (await privatePathUnderStaticRoot(privateDir, publicDir, buildDir).catch(() => true)) {
          throw new Error("The private state cannot be stored under Vite publicDir or build.outDir");
        }
        await auditPublicSymlinks(publicDir, privateDir);
        return;
      }
      guard = createPrivateFileGuard({ root, privateDir, publicDir, buildDir });
      admission = createArchiveAdmissionMiddleware(dataDir);
      // First: the recovery may need a maintenance, which waits for every lease.
      await clearStaleLeases(dataDir);
      await ensureArchiveRecovered(dataDir);
      lingerArchiveLeases(dataDir);
    },
    configureServer: install,
    configurePreviewServer: install,
  };
}
