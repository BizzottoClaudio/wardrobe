import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { apiPlugins } from "./scripts/api-plugins.mjs";
import { precompress } from "./vite-precompress.mjs";
import { phosphorWeights } from "./vite-phosphor-weights.mjs";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    // `@/` points at src/ (shadcn/ui aliases in components.json; jsconfig.json
    // carries the same mapping for the editor and the shadcn CLI).
    resolve: {
      alias: { "@": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "src") },
    },
    optimizeDeps: {
      include: ["react", "react-dom/client"],
    },
    server: {
      host: "0.0.0.0",
      allowedHosts: ["terminal.local", "localhost"],
      fs: {
        // Keep Vite's built-in sensitive-file patterns and also deny the
        // private folders of the data directory, including custom nested data roots
        // and what older versions left there for their cloud backups.
        // The default data/ sits in the project root, so the previous archives
        // an import keeps next to it (<data>.before-import-*, personal photos)
        // land there too.
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.archive-control/**", "**/.local-backup/**", "**/.google-drive/**", "**/.cloudflare-r2/**", "**/*.before-import-*/**"],
      },
      // The runtime cache (WARDROBE_CACHE_DIR, default .cache/) holds the
      // ~470 MB background-removal model and the drape portrait: nothing in it
      // is source, so the watcher has no reason to follow it. desktop/ is the
      // Tauri shell (its own package, Rust target/ and sidecar resources).
      // .local-backup/ holds thousands of hard links while an export runs, and
      // a kept previous archive (<data>.before-import-*) thousands of photos.
      watch: {
        ignored: ["**/.cache/**", "**/desktop/**", "**/.archive-control/**", "**/.local-backup/**", "**/*.before-import-*/**"],
      },
      warmup: {
        clientFiles: ["./src/main.jsx"],
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
      allowedHosts: ["localhost"],
    },
    // The plugin list and its order live in scripts/api-plugins.mjs, shared
    // with the standalone server (scripts/server.mjs). Tailwind only builds
    // the CSS (dev server and vite build): it goes last, outside that list.
    plugins: [...apiPlugins({ env, react: react() }), tailwindcss(), phosphorWeights(), precompress()],
  };
});
