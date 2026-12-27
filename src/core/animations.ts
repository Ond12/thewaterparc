import settings from "../catalog/animations.json" with { type: "json" };
import { parkEffectOf } from "./effects.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "./state.ts";

/** Une animation que le joueur lance lui-même, une fois la jauge pleine. */
export type AnimationId = keyof typeof settings.kinds;
export const ANIMATIONS = Object.keys(settings.kinds) as AnimationId[];

export type Animation = {
  /** Zéro : effet immédiat. */
  days: number;
  /** Visiteurs attirés en plus tant qu'elle dure. */
  visitorsPercent: number;
  /** Satisfaction donnée une fois à chaque visiteur, présent ou à son arrivée. */
  satisfaction: number;
  /** Répare et nettoie tout le parc. */
  cleans: boolean;
};

export const animationOf = (id: AnimationId): Animation => settings.kinds[id];
export const isAnimationId = (value: unknown): value is AnimationId => typeof value === "string" && Object.hasOwn(settings.kinds, value);

/** Temps d'ouverture pour remplir la jauge. */
export const CHARGE_TICKS = settings.chargeDays * TICKS_PER_DAY;

type ReadState = DeepReadonly<GameState>;

export const isAnimationReady = ({ animations }: ReadState): boolean => animations.chargeTicks >= CHARGE_TICKS;

/** L'animation avec sa force dans ce parc : certaines attractions la renforcent. */
export function animationIn(state: ReadState, id: AnimationId): Animation {
  const animation = animationOf(id);
  const force = parkEffectOf(state, "animationPercent") / 100;
  return { ...animation, visitorsPercent: animation.visitorsPercent * force, satisfaction: animation.satisfaction * force };
}

/** L'animation en cours, ou null. */
export const runningAnimationOf = (state: ReadState): Animation | null =>
  state.animations.running ? animationIn(state, state.animations.running.kind) : null;

/** Le même parc sans animation, le même jour. */
export const withoutAnimation = (state: ReadState): ReadState => ({ ...state, animations: { ...state.animations, running: null } });

/** Le même parc sans animation ni météo, pour prévoir une journée ordinaire. */
export const onOrdinaryDay = (state: ReadState): ReadState => ({
  ...withoutAnimation(state),
  variables: { ...state.variables, weather: false },
});
