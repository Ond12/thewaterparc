import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { TestConsole } from "./console.ts";

const game = new TestConsole({
  read: (name) => readFileSync(name, "utf8"),
  write: (name, text) => writeFileSync(name, text),
});

console.log("Console de test du parc aquatique. Tapez « aide » pour la liste des commandes.");
console.log(game.run("etat"));

const input = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
input.prompt();
input.on("line", (line) => {
  if (line.trim().toLowerCase() === "quitter") return input.close();
  const answer = game.run(line);
  if (answer) console.log(answer);
  input.prompt();
});
