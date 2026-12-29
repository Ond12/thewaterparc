import type { Command, Result } from "../core/commands.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { gestureBonusOf, GESTURE_TRIES } from "../core/training.ts";
import { statNames } from "../text/fr.ts";

/** Geste d'adresse au retour d'une formation : arrêter le curseur dans la zone verte. Chaque essai est un peu plus dur. */
const ROUNDS = [
  { crossMs: 1_300, zone: 0.24 },
  { crossMs: 1_050, zone: 0.2 },
  { crossMs: 850, zone: 0.16 },
] as const;
const PAUSE_MS = 800;
/** La zone ne touche jamais les bords, où le curseur ralentit. */
const MARGIN = 0.12;

const roundOf = (round: number) => ROUNDS[Math.min(round, ROUNDS.length - 1)]!;

/** Position du curseur, de 0 à 1. Il ralentit aux bords, sans à-coup. */
export const cursorAt = (round: number, ms: number): number => (1 - Math.cos((Math.PI * ms) / roundOf(round).crossMs)) / 2;

/** Début de la zone verte, avec un tirage de 0 à 1. */
export const zoneAt = (round: number, draw: number): number => MARGIN + draw * (1 - 2 * MARGIN - roundOf(round).zone);

export const isHit = (round: number, zone: number, cursor: number): boolean => cursor >= zone && cursor <= zone + roundOf(round).zone;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Renvoie la fonction qui ouvre le jeu. */
export function prepareGesture(getState: () => DeepReadonly<GameState>, act: (command: Command) => Result): () => void {
  const dialog = el<HTMLDialogElement>("gesture");
  const stop = el<HTMLButtonElement>("gesture-stop");
  const skip = el<HTMLButtonElement>("gesture-skip");
  let round = 0;
  let hits = 0;
  let zone = 0;
  let cursor = 0;
  let startedAt = 0;
  /** Curseur arrêté : on montre le résultat de l'essai. */
  let frozen = false;
  let done = false;
  let timer = 0;

  const pips = Array.from({ length: GESTURE_TRIES }, () => document.createElement("i"));
  el("gesture-pips").append(...pips);

  function begin(): void {
    frozen = false;
    zone = zoneAt(round, Math.random());
    startedAt = performance.now();
    el("gesture-zone").style.left = `${100 * zone}%`;
    el("gesture-zone").style.width = `${100 * roundOf(round).zone}%`;
    el("gesture-text").textContent = `Essai ${round + 1} sur ${GESTURE_TRIES} : arrêtez le curseur dans le vert.`;
  }

  function draw(): void {
    if (!dialog.open) return;
    if (!frozen && !done) {
      cursor = cursorAt(round, performance.now() - startedAt);
      el("gesture-cursor").style.left = `${100 * cursor}%`;
    }
    requestAnimationFrame(draw);
  }

  function finish(): void {
    if (done) return;
    done = true;
    clearTimeout(timer);
    const returned = getState().training.returned;
    const result = act({ type: "finishGesture", hits });
    if (result.ok && returned) el("gesture-text").textContent = hits === 0 ? "Pas de bonus cette fois. Les points de la formation sont gagnés." : `Bravo, +${gestureBonusOf(returned.kind, hits)} en ${statNames[returned.stat]} !`;
    stop.textContent = "Continuer";
    skip.disabled = true;
  }

  function press(): void {
    if (done) return dialog.close();
    if (frozen) return;
    cursor = cursorAt(round, performance.now() - startedAt);
    el("gesture-cursor").style.left = `${100 * cursor}%`;
    frozen = true;
    const hit = isHit(round, zone, cursor);
    if (hit) hits += 1;
    pips[round]!.className = hit ? "won" : "lost";
    el("gesture-text").textContent = hit ? "Réussi !" : "Raté…";
    round += 1;
    timer = window.setTimeout(() => (round === GESTURE_TRIES ? finish() : begin()), PAUSE_MS);
  }

  // Au doigt ou à la souris, l'appui compte tout de suite. Au clavier, le clic n'a pas d'appui avant lui.
  let pressed = false;
  stop.addEventListener("pointerdown", () => {
    pressed = !done;
    if (!done) press();
  });
  stop.addEventListener("click", () => {
    if (!pressed) press();
    pressed = false;
  });
  skip.addEventListener("click", () => {
    finish();
    dialog.close();
  });
  el("gesture-close").addEventListener("click", () => dialog.close());
  // Fermer avant le premier essai garde le geste pour plus tard. Après, les essais joués comptent.
  dialog.addEventListener("close", () => {
    clearTimeout(timer);
    if (round > 0) finish();
  });

  return () => {
    const { returned } = getState().training;
    if (!returned || dialog.open) return;
    round = 0;
    hits = 0;
    done = false;
    for (const pip of pips) pip.className = "";
    stop.textContent = "Arrêter";
    skip.disabled = false;
    el("gesture-gain").textContent = `Jusqu'à +${gestureBonusOf(returned.kind, GESTURE_TRIES)} en ${statNames[returned.stat]}`;
    dialog.showModal();
    stop.focus();
    begin();
    requestAnimationFrame(draw);
  };
}
