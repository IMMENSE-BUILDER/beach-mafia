import type { Feature } from '../feature';
import type { Game } from '../game';
import { fleet } from './fleet';
import { weather } from './weather';

import { businesses } from './businesses';

type Make = (g: Game) => Feature;

/** Every optional system in the game, in update order. */
export const FEATURES: Make[] = [
  businesses,
  weather,
  fleet,
];
