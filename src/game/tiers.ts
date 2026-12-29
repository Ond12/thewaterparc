/** Niveaux où un emplacement gagne une décoration. */
export const TIER_LEVELS = [1, 3, 6, 10, 20] as const;
export const tierOf = (level: number): number => TIER_LEVELS.filter((from) => level >= from).length;
