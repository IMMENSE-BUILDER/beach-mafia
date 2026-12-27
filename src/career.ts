import type { Game } from './game';

export type DifficultyId = 'relaxed' | 'standard' | 'kingpin';
export interface Difficulty { name: string; text: string; clean: number; dirty: number; mods: Partial<Record<'income' | 'heat' | 'wage' | 'buildCost' | 'dirtyIncome', number>> }
export const DIFFICULTY: Record<DifficultyId, Difficulty> = {
  relaxed: { name: 'Relaxed', text: '$20,000 to start. Better sales, lower wages and slower heat.', clean: 20000, dirty: 3000, mods: { income: 1.2, heat: 0.7, wage: 0.8, buildCost: 0.9 } },
  standard: { name: 'Standard', text: '$12,000 to start. The game as designed.', clean: 12000, dirty: 1500, mods: {} },
  kingpin: { name: 'Kingpin', text: '$8,000 to start. Weaker sales, higher costs and faster heat.', clean: 8000, dirty: 1000, mods: { income: 0.85, heat: 1.35, wage: 1.25, buildCost: 1.15 } },
};

export type EndingId = 'crown' | 'partner' | 'bankrupt';

/** Campaign state shared by the career, mission, skill and menu code. One page load runs one game. */
export const career = {
  difficulty: 'standard' as DifficultyId,
  /** Reputation available to spend, and the total ever earned. */
  rep: 0,
  earned: 0,
  ending: null as EndingId | null,
  won: null as EndingId | null,
  /** Mission summary shown under the objective card. */
  tracker: null as (() => string) | null,
  /** Set by the UI, which knows the objective index. */
  autosave: null as (() => void) | null,
  finish: null as ((e: EndingId) => void) | null,
};

export function addRep(n: number) {
  career.rep += n;
  career.earned += n;
}

/** Hours since the game began. */
export const clock = (g: Game) => (g.day - 1) * 24 + g.hour;
export const RANKS: [number, string][] = [[0, 'Newcomer'], [60, 'Hustler'], [160, 'Operator'], [320, 'Captain'], [560, 'Underboss'], [900, 'Don']];
export const rank = () => RANKS.filter(([n]) => career.earned >= n).pop()![1];
