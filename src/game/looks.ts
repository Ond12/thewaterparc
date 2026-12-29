export const LOOKS = 56;
export const POSES = ["front0", "front1", "front2", "front3", "back0", "back1", "back2", "back3", "swim", "ring", "lie", "wade"] as const;
export type Pose = (typeof POSES)[number];
/** Le bas du personnage est toujours au milieu, en bas de l'image. */
export const PERSON = { width: 18, height: 30 } as const;
export const personFrame = (look: number, pose: Pose): string => `${look}-${pose}`;
