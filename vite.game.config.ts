import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Le jeu, construit lui aussi en un seul fichier HTML.
export default defineConfig({
  root: "src/game",
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { outDir: "../../dist-jeu", emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 },
});
