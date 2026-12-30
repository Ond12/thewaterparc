/** Niveaux où le dessin d'un emplacement change. */
export const TIER_LEVELS = [1, 3, 5, 6, 8, 10, 12, 14, 16, 18, 20] as const;
export const tierOf = (level: number): number => TIER_LEVELS.filter((from) => level >= from).length;
/** Premier niveau de l'étape de dessin où se trouve ce niveau : 0, puis ceux de TIER_LEVELS. */
export const stageLevelOf = (level: number): number => TIER_LEVELS.findLast((from) => level >= from) ?? 0;
/** Nombre de paliers atteints parmi ceux donnés. */
export const reached = (level: number, ...steps: number[]): number => steps.filter((from) => level >= from).length;
