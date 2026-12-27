import type { IconNode } from 'lucide';

/** Multipliers any feature may contribute; the game multiplies every active value for a key. */
export type ModKey = 'income' | 'launder' | 'heat' | 'crowd' | 'service' | 'boatSpeed' | 'buildCost' | 'wage' | 'dropSize' | 'dirtyIncome' | 'runnerSpeed' | 'enforcerDamage';

export interface GameEvents {
  sale: { type: string; amount: number };
  place: { type: string };
  upgrade: { type: string; level: number };
  collect: { crates: number };
  delivery: { amount: number };
  rivalDown: Record<string, never>;
  raidEnd: { seized: number };
  spotted: Record<string, never>;
  turf: { id: number };
  day: { day: number };
}

/** A self-contained system. Register it in src/features/index.ts. */
export interface Feature {
  id: string;
  /** Simulation step in game seconds; not called while paused. */
  update?(dt: number): void;
  /** Runs every rendered frame, including while paused. */
  frame?(real: number): void;
  mods?(): Partial<Record<ModKey, number>>;
  /** Plain JSON state for the save file. load() receives what save() returned. */
  save?(): unknown;
  load?(data: any): void;
  /** Handles "f:<id>:<arg>" buttons for a feature with no panel. */
  act?(arg: string): void;
  /** Adds a button to the right-hand strip that opens this panel. */
  panel?: {
    title: string;
    icon: IconNode;
    /** Inner HTML. Buttons use data-act="f:<id>:<arg>"; data-c / data-d hold clean / dirty prices for dimming. */
    html(): string;
    act?(arg: string): void;
    badge?(): string | number | null;
  };
}
