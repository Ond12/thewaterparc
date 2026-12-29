import { TIER_LEVELS, tierOf } from "../game/tiers.ts";

/** Niveau affiché. FREE : l'emplacement avant l'achat. */
export const FREE = -1;
/** Les niveaux où le dessin change : avant l'achat, à l'achat, puis chaque décoration. */
export const STAGES: readonly number[] = [FREE, 0, ...TIER_LEVELS];

/** Ce que chaque étape ajoute au dessin, dans l'ordre de STAGES. Voir game/art/levels.ts. */
export const LOOKS_ADDED = [
  "Terrain vide, entouré de rubans.",
  "Le bâtiment seul, sans décoration.",
  "Deux drapeaux à l'avant.",
  "Un drapeau et des fleurs à chaque coin.",
  "Des guirlandes de fanions tout autour.",
  "Des mâts dorés, plus hauts.",
  "Des lampions qui clignotent.",
] as const;

export const stageOf = (level: number): number => (level === FREE ? 0 : 1 + tierOf(level));
export const shortStage = (from: number): string => (from === FREE ? "Libre" : `Niv. ${from}`);
export const nameLevel = (level: number): string => (level === FREE ? "Avant l'achat" : level === 0 ? "Niveau 0, à l'achat" : `Niveau ${level}`);
