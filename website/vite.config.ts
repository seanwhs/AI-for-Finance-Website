import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Base path is injected at build time by the GitHub Pages workflow:
 *   env.VITE_BASE = /<repo-name>/
 * Local dev and custom-domain builds fall back to "/".
 * Requirement: `const base = process.env.VITE_BASE ?? "/";` — keep verbatim.
 */
const base = process.env.VITE_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 1600,
  },
});
