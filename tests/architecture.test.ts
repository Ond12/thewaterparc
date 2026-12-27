import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("le moteur n'importe que lui-même et le catalogue", () => {
  const files = readdirSync("src/core", { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".ts"));
  expect(files.length).toBeGreaterThan(5);
  for (const file of files) {
    const depth = file.split(/[\\/]/).length;
    const code = readFileSync(`src/core/${file}`, "utf8");
    for (const [, path = ""] of code.matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)) {
      const ups = path.match(/\.\.\//g)?.length ?? 0;
      const inside = path.startsWith(".") && ups < depth;
      const catalog = ups === depth && path.replaceAll("../", "").startsWith("catalog/");
      expect(inside || catalog, `${file} importe ${path}`).toBe(true);
    }
  }
});
