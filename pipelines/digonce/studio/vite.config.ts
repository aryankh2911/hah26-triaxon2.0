import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// MapLibre's worker must be served untouched: Vite's dev transform injects its browser client, which can't run in a worker.
const WORKER = fileURLToPath(new URL("./node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url));
function maplibreWorker(): Plugin {
  return {
    name: "maplibre-worker",
    configureServer(server) {
      server.middlewares.use("/maplibre-gl-worker.mjs", (_req, res) => {
        res.setHeader("Content-Type", "text/javascript");
        res.end(readFileSync(WORKER));
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "maplibre-gl-worker.mjs", source: readFileSync(WORKER) });
    },
  };
}

// The studio reads the pipeline's contract files straight from data/out (served at the site root).
export default defineConfig({
  base: "./",
  plugins: [react(), maplibreWorker()],
  publicDir: fileURLToPath(new URL("../../../data/out", import.meta.url)),
  build: { chunkSizeWarningLimit: 4000 },
});
