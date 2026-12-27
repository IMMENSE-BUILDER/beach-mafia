import type { Feature } from '../feature';
import type { Game } from '../game';

type Make = (g: Game) => Feature;

/** Every optional system in the game, in update order. */
export const FEATURES: Make[] = [
];
