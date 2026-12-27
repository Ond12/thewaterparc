import { expect, it } from "vitest";
import { TestConsole } from "../src/cli/console.ts";
import { parseMoney } from "../src/text/fr.ts";

function openConsole() {
  const disk = new Map<string, string>();
  return new TestConsole({
    read: (name) => {
      const text = disk.get(name);
      if (text === undefined) throw new Error("absent");
      return text;
    },
    write: (name, text) => void disk.set(name, text),
  });
}

it("joue une journée, sauvegarde et reprend la partie", () => {
  const game = openConsole();
  expect(game.run("jour")).toContain("Jour 1 : le parc ouvre.");
  expect(game.run("avancer 60")).toContain("1 min 00 s");
  game.run("prix 25,50");
  const saved = game.run("etat");
  expect(game.run("sauver essai")).toContain("essai.partie.json");
  expect(game.run("fin")).toContain("Jour 1 : le parc ferme.");
  game.run("nouveau 9");
  expect(game.run("charger essai")).toBe(saved);
});

it("explique les erreurs sans s'arrêter", () => {
  const game = openConsole();
  expect(game.run("voler")).toContain("Commande inconnue");
  expect(game.run("fin")).toContain("n'est pas ouvert");
  expect(game.run("vitesse")).toContain("Vitesse inconnue");
  expect(game.run("prix gratuit")).toContain("Montant invalide");
  expect(game.run("charger absent")).toContain("Impossible de lire");
  expect(game.run("sauver ../ailleurs")).toContain("nom simple");
  expect(game.run("nouveau -1")).toContain("graine");
  expect(game.run("avancer")).toContain("durée");
  expect(game.run("")).toBe("");
});

it("lit les montants écrits à la française", () => {
  expect(parseMoney("1 000,50 €")).toBe(100_050);
  expect(parseMoney("-3")).toBe(-300);
  for (const text of ["", "abc", "1,234", "1e5"]) expect(parseMoney(text)).toBeNull();
});
