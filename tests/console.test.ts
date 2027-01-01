import { expect, it } from "vitest";
import { TestConsole } from "../src/cli/console.ts";
import { GameSession } from "../src/core/session.ts";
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
  expect(game.run("jour")).toContain("vestiaires");
  game.run("acheter vestiaires");
  expect(game.run("jour")).toContain("Jour 1 : le parc ouvre.");
  expect(game.run("avancer 200")).toContain("12 h 20");
  expect(game.run("vitesse 1/8")).toContain("vitesse x1/8");
  const saved = game.run("etat");
  expect(game.run("sauver essai")).toContain("essai.partie.json");
  expect(game.run("fin")).toContain("Jour 1 : le parc ferme · 0 visiteurs · recettes");
  game.run("nouveau 9");
  expect(game.run("charger essai")).toBe(saved);
});

it("explique les erreurs sans s'arrêter", () => {
  const game = openConsole();
  expect(game.run("voler")).toContain("Commande inconnue");
  expect(game.run("fin")).toContain("n'est pas ouvert");
  expect(game.run("vitesse")).toContain("Vitesse inconnue");
  expect(game.run("argent beaucoup")).toContain("Montant invalide");
  expect(game.run("avancer 9999")).toContain("durée");
  expect(game.run("prix 30")).toContain("Commande inconnue");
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

it("achète, améliore et vend par les noms français", () => {
  const game = openConsole();
  expect(game.run("parc")).toContain("vide");
  expect(game.run("catalogue").split("\n")).toHaveLength(17);
  game.run("argent 9000");
  expect(game.run("acheter TOBOGGAN A BOUEES")).toContain("Toboggan à bouées");
  expect(game.run("ameliorer 1")).toContain("niveau 1");
  expect(game.run("parc")).toContain("niveau 1 ·");
  expect(game.run("vendre 1")).toContain("Vente");
  expect(game.run("vendre 1")).toContain("n'est pas dans le parc");
  expect(game.run("acheter fusée")).toContain("n'existe pas");
});

it("montre les visiteurs", () => {
  const game = openConsole();
  for (const line of ["acheter vestiaires", "acheter pataugeoire", "jour", "avancer 200"]) game.run(line);
  expect(game.run("visiteurs")).toMatch(/présents : .* en file/);
  expect(game.run("parc")).toContain("dedans");
  expect(game.run("etat")).toContain("snack 0,10");
  expect(game.run("snack 7")).toContain("Commande inconnue");
  expect(game.run("fin")).toMatch(/\d+ visiteurs · note/);
});

it("coupe et remet une variable des visiteurs", () => {
  const game = openConsole();
  expect(game.run("désactiver files d'attente")).toContain("Files d'attente : désactivé");
  expect(game.run("activer FILES D'ATTENTE")).toContain("Files d'attente : activé");
  expect(game.run("desactiver gravité")).toContain("Variable inconnue");
});

it("embauche, renvoie, et montre l'état de chaque élément", () => {
  const game = openConsole();
  game.run("argent 5000");
  for (const name of ["vestiaires", "pataugeoire"]) game.run(`acheter ${name}`);
  expect(game.run("personnel")).toContain("Maîtres-nageurs : 0 · 2,00");
  expect(game.run("embaucher maitre-nageur")).toContain("Maîtres-nageurs : 1");
  expect(game.run("embaucher agents d'entretien")).toContain("Agents d'entretien : 1");
  expect(game.run("renvoyer technicien")).toContain("personne à renvoyer");
  expect(game.run("embaucher clown")).toContain("Ce métier n'existe pas");
  game.run("jour");
  expect(game.run("panne 2")).toContain("Fermé : Pataugeoire, en panne.");
  expect(game.run("parc")).toContain("En panne : fermé");
  expect(game.run("salir 1")).toContain("Fermé : Vestiaires, trop sale.");
});

it("lance une animation, attrape un pourboire et donne un coup de main", () => {
  const game = openConsole();
  game.run("argent 5000");
  for (const name of ["vestiaires", "pataugeoire"]) game.run(`acheter ${name}`);
  expect(game.run("animations")).toContain("Animation prête");
  expect(game.run("animer clown")).toContain("n'existe pas");
  expect(game.run("animer publicité")).toContain("en cours : Publicité");
  expect(game.run("animer spectacle")).toContain("pas encore pleine");
  game.run("recharger");
  expect(game.run("animations")).toContain("Animation prête");
  expect(game.run("attraper")).toContain("pas de pourboire");
  game.run("pourboire");
  expect(game.run("attraper")).toContain("Pourboire attrapé");
  game.run("jour");
  game.run("salir 2");
  expect(game.run("aider 2")).not.toContain("Reprenez");
  expect(game.run("aider 2")).toContain("Reprenez votre souffle");
});

it("montre les objectifs, le prochain achat, et simule une absence", () => {
  const game = openConsole();
  expect(game.run("objectifs")).toContain("Acheter : Vestiaires · +15,00");
  expect(game.run("etat")).toContain("Prochain achat conseillé : Vestiaires");
  expect(game.run("absence 8")).toContain("rien rapporté");
  expect(game.run("acheter vestiaires")).toContain("Objectif atteint : Acheter : Vestiaires");
  game.run("acheter pataugeoire");
  expect(game.run("absence 8")).toContain("Pendant votre absence de 8 h, le parc a tourné 96 jours");
  for (const wrong of ["absence", "absence -1", "absence demain", "absence 99999"]) expect(game.run(wrong)).toContain("Indiquez une durée");
});

it("se branche sur une partie ouverte, sans noter ce qui s'y passe entre deux commandes", () => {
  const session = GameSession.create(1);
  const game = TestConsole.attach(session);
  expect(game.run("argent +50,50")).toContain("350,50");
  expect(session.state.finance.cashCents).toBe(35_050);
  expect(game.run("argent +rien")).toBe("Montant invalide.");
  session.dispatch({ type: "build", model: "changingRooms" });
  expect(game.run("parc")).not.toContain("Achat");
  expect(game.run("acheter toilettes")).toContain("Achat : Toilettes");
});
