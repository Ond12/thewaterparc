import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Le showroom, construit lui aussi en un seul fichier HTML.
export default defineConfig({
  root: "src/showroom",
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { outDir: "../../dist-showroom", emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 },
});
