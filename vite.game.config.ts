import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Le jeu, construit lui aussi en un seul fichier HTML.
export default defineConfig(({ command, mode }) => ({
  root: "src/game",
  // Le panneau admin du jeu : dans `npm run jeu` et `npm run build:jeu:triche`, jamais dans `npm run build:jeu`.
  define: { __ADMIN__: JSON.stringify(command === "serve" || mode === "triche") },
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { outDir: mode === "triche" ? "../../dist-triche" : "../../dist-jeu", emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 },
}));
