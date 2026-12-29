// Wraps the repo's vite.config.mjs with a private Vite cache, so several agents
// can run the dev server side by side on a shared (linked) node_modules.
//
// Run it from the root of the checkout to serve (the repo config, `.env` and
// the WARDROBE_* settings are all resolved from process.cwd(), like `npm run dev`):
//
//   WARDROBE_DATA_DIR=<demo> WARDROBE_CACHE_DIR=<cache> \
//     node node_modules/vite/bin/vite.js --config <this file> --host 127.0.0.1 --port 5504 --strictPort
//
// Env:
//   WARDROBE_VITE_ROOT   checkout to serve (default: process.cwd()). This file can
//                        live in another checkout: it always loads the vite.config.mjs
//                        of the served one, so a base commit without this folder works.
//   WARDROBE_VITE_CACHE  Vite cacheDir (default: <tmp>/wardrobe-vite-<port>)
//   WARDROBE_DATA_DIR    required: refuses the repo's real data/ folder.
//   WARDROBE_CACHE_DIR   runtime cache of the app (models, drapes); keep it private too.
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

const root = path.resolve(process.env.WARDROBE_VITE_ROOT || process.cwd());
const portArg = process.argv.findIndex((arg) => arg === "--port" || arg.startsWith("--port="));
const port = portArg < 0 ? "default" : (process.argv[portArg].split("=")[1] || process.argv[portArg + 1]);

const dataDir = process.env.WARDROBE_DATA_DIR;
if (!dataDir) throw new Error("vite.skin.config: set WARDROBE_DATA_DIR to a demo or empty archive (never the real data/)");
if (path.resolve(root, dataDir) === path.resolve(root, "data")) throw new Error("vite.skin.config: refusing the repo's real data/ folder");

const { default: base } = await import(pathToFileURL(path.join(root, "vite.config.mjs")).href);

export default async (env) => {
  const config = typeof base === "function" ? await base(env) : base;
  return {
    ...config,
    root,
    // node_modules is often a junction/symlink to the main clone. Resolved to
    // its real path, it falls outside the root and Vite answers the font files
    // with index.html: the app shows system fonts and the cheat sheet preview
    // fails on document.fonts.load. Keeping the link path avoids both.
    resolve: { ...config.resolve, preserveSymlinks: true },
    cacheDir: path.resolve(process.env.WARDROBE_VITE_CACHE || path.join(tmpdir(), `wardrobe-vite-${port}`)),
    server: {
      ...config.server,
      // The bench drives it from 127.0.0.1 only.
      host: "127.0.0.1",
      allowedHosts: [...(config.server?.allowedHosts || []), "127.0.0.1"],
      // Nothing to warm up in other checkouts' caches.
      watch: { ...config.server?.watch, ignored: [...(config.server?.watch?.ignored || []), "**/docs/**", "**/node_modules/**"] },
    },
  };
};
