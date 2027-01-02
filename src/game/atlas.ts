/** Ce que `npm run dessins` écrit dans assets/atlas.json. */
export type BakedPiece = {
  /** Numéros d'images : une seule, ou une par temps de l'animation. */
  frames: number[];
  x: number;
  y: number;
  /** Null : le sol. */
  row: number | null;
  /** L'eau des bassins, plus lente que le reste. */
  calm?: boolean;
};
export type Atlas = {
  /** Planche, x, y, largeur, hauteur. */
  images: number[][];
  sprites: Record<string, BakedPiece[]>;
  people: Record<string, number>;
  ground: { x: number; y: number };
  sheets: number;
  /** Les premières planches : décor, visiteurs, emplacements libres. Les suivantes sont celles des bâtiments. */
  common: number;
  /** Icônes et vignettes de l'interface : x, y, largeur, hauteur. */
  ui: { width: number; height: number; images: Record<string, number[]> };
};
