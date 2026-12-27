import { defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

// Le panneau est construit en un seul fichier HTML, à ouvrir d'un double-clic.
export default defineConfig({
  root: "src/admin",
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: { outDir: "../../dist", emptyOutDir: true, minify: false },
  test: { root: ".", include: ["tests/**/*.test.ts"] },
});
