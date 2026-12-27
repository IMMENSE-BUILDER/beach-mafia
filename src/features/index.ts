import type { Feature } from '../feature';
import type { Game } from '../game';
import { beachEvents } from './beachEvents';
import { fleet } from './fleet';
import { harbour } from './harbour';
import { seaJobs } from './seaJobs';
import { weather } from './weather';
import { wildlife } from './wildlife';

import { businesses } from './businesses';
import { crew } from './gang/crew';
import { market } from './gang/market';
import { war } from './gang/war';
import { campaign } from './campaign';
import { jobs } from './jobs';
import { missions } from './missions';
import { skills } from './skills';
import { stats } from './stats';

type Make = (g: Game) => Feature;

/** Every optional system in the game, in update order. */
export const FEATURES: Make[] = [
  businesses,
  weather,
  beachEvents,
  fleet,
  seaJobs,
  harbour,
  wildlife,
  crew,
  market,
  war,
  campaign,
  missions,
  jobs,
  skills,
  stats,
];
