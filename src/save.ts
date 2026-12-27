import type { BType } from './buildings';
import { DEFS } from './buildings';
import { Agent } from './agents';
import { career, DIFFICULTY, type DifficultyId } from './career';
import { Enforcer, Runner, type Game } from './game';
import { enforcerLook, runnerLook, staffLook } from './people';
import { clamp, rnd } from './util';

export const VERSION = 1;
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type SlotId = (typeof SLOTS)[number];
const KEY = 'beach-mafia.save.', BOOT = 'beach-mafia.boot';

interface SavedBuilding { type: string; level: number; x: number; z: number; rot: number; health: number; agg: number; staff: number; earned: number; closed: number; why: string }
export interface SaveData {
  version: number; at: number; difficulty: DifficultyId; goal: number;
  clean: number; dirty: number; heat: number; hour: number; day: number; time: number;
  parcels: number[]; buildings: SavedBuilding[]; runners: number; enforcers: { name: string; hp: number }[];
  stock: { pile: number; raw: number; packs: number; process: number };
  totals: { laundered: number; sold: number; collected: number };
  town: { rating: number; scandal: number; reserve: number };
  sea: { crates: [number, number][]; cargo: number; bribed: number; big: boolean; dropped: boolean };
  prices: { chief: number; harbor: number };
  features: Record<string, unknown>;
}
export type Slot = { id: SlotId; state: 'empty' } | { id: SlotId; state: 'bad'; why: string } | { id: SlotId; state: 'ok'; data: SaveData };

const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v : []);

export function snapshot(g: Game, goal: number): SaveData {
  const c = g.crime, carried = g.runners.filter((r) => r.body.carry === 'crate').length, parcels = g.runners.filter((r) => r.body.carry === 'parcel').length;
  return {
    version: VERSION, at: Date.now(), difficulty: career.difficulty, goal,
    clean: g.clean, dirty: g.dirty, heat: g.heat, hour: g.hour, day: g.day, time: g.time,
    parcels: g.parcels.filter((p) => p.owned).map((p) => p.id),
    buildings: g.buildings.map((b) => ({ type: b.type, level: b.level, x: b.x, z: b.z, rot: b.rot, health: b.health, agg: b.agg, staff: b.staff.length, earned: b.earned, closed: b.closed, why: b.closedWhy })),
    runners: g.runners.length, enforcers: g.enforcers.map((e) => ({ name: e.name, hp: e.hp })),
    stock: { pile: g.pile + carried, raw: g.raw, packs: g.packs + parcels, process: g['process'] },
    totals: { laundered: g.laundered, sold: g.sold, collected: g.collected },
    town: { rating: g.rating, scandal: g.scandal, reserve: g.reserve },
    sea: {
      crates: [...c.crates.map((q): [number, number] => [q.x, q.z]), ...c['pending'].map((x): [number, number] => [x, 116])],
      cargo: c.boat.cargo + c.skiff.cargo, bribed: c.bribed, big: c.bigOrder, dropped: c.dropsTonight,
    },
    prices: { chief: g.events.chiefPrice, harbor: g.events.harborPrice },
    features: Object.fromEntries(g.features.filter((f) => f.save).map((f) => [f.id, f.save!()])),
  };
}

/** Applies a save to a freshly created game and returns the objective index. */
export function restore(g: Game, s: SaveData): number {
  career.difficulty = s.difficulty in DIFFICULTY ? s.difficulty : 'standard';
  g.clean = num(s.clean, 0, 0); g.dirty = num(s.dirty, 0, 0); g.heat = num(s.heat, 0, 0, 100);
  g.hour = num(s.hour, 8, 0, 23.999); g.day = num(s.day, 1, 1); g.time = num(s.time, 0, 0);
  for (const p of g.parcels) p.owned ||= list<number>(s.parcels).includes(p.id);
  for (const q of list<SavedBuilding>(s.buildings)) {
    if (!q || !(q.type in DEFS) || !Number.isFinite(q.x) || !Number.isFinite(q.z)) continue;
    const b = g.raise(q.type as BType, q.x, q.z, num(q.rot, 0, 0, 3));
    b.level = Math.round(num(q.level, 1, 1, 3));
    if (b.level > 1) g['dress'](b);
    b.pop = 0;
    b.health = num(q.health, 100, 0, 100); b.agg = num(q.agg, 50, 0, 100); b.earned = num(q.earned, 0, 0);
    b.closed = num(q.closed, 0, 0); b.closedWhy = typeof q.why === 'string' ? q.why : '';
    for (let i = 0; i < Math.min(num(q.staff, 0, 0), g.staffCap(b)); i++) {
      const a = new Agent(staffLook(b.type === 'seafood'), b.x, b.z, g.nav);
      if (b.type === 'nightclub') a.body.look = enforcerLook();
      g.add(a);
      b.staff.push(a);
      g['station'](b, a, i);
    }
  }
  const k = s.stock ?? {}, t = s.totals ?? {}, w = s.town ?? {}, e = s.prices ?? {}, sea = s.sea ?? {};
  g.pile = Math.round(num(k.pile, 0, 0, 24)); g.raw = Math.round(num(k.raw, 0, 0)); g.packs = Math.round(num(k.packs, 0, 0)); g['process'] = num(k.process, 0, 0);
  g.laundered = num(t.laundered, 0, 0); g.sold = num(t.sold, 0, 0); g.collected = num(t.collected, 0, 0);
  g.rating = num(w.rating, 1.5, 1, 5); g.scandal = num(w.scandal, 0, 0, 1.5); g.reserve = num(w.reserve, 0, 0);
  g.events.chiefPrice = num(e.chief, 4000, 0); g.events.harborPrice = num(e.harbor, 2500, 0);
  const c = g.crime;
  c.bribed = num(sea.bribed, 0, 0); c.bigOrder = !!sea.big; c.dropsTonight = !!sea.dropped; c.boat.cargo = Math.round(num(sea.cargo, 0, 0, 40));
  for (const [x, z] of list<[number, number]>(sea.crates).slice(0, 60)) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const m = c['proto'].clone();
    g.env.scene.add(m);
    c.crates.push({ m, x, z, ph: rnd(6), claimed: false });
  }
  for (let i = 0; i < num(s.runners, 0, 0, 60); i++) {
    const r = new Runner(runnerLook(), 24 + rnd(-2, 2), 54 + rnd(-1, 1), g.nav);
    g.add(r);
    g.runners.push(r);
  }
  for (const q of list<{ name: string; hp: number }>(s.enforcers).slice(0, 60)) {
    const n = new Enforcer(enforcerLook(), rnd(-28, 28), rnd(-14, -8), g.nav);
    n.gait = 1.6; n.name = String(q?.name ?? 'Bruno'); n.hp = num(q?.hp, 100, 1, 100);
    g.add(n);
    g.enforcers.push(n);
  }
  for (const f of g.features) {
    const d = s.features?.[f.id];
    if (d === undefined || !f.load) continue;
    try { f.load(d); } catch (err) { console.warn(`Could not restore ${f.id}`, err); }
  }
  for (const r of g.runners) r.gait = 2.7 * g.mod('runnerSpeed');
  g.env.setTime(g.hour);
  return num(s.goal, 0, 0);
}

export function begin(g: Game, d: DifficultyId) {
  career.difficulty = d;
  g.clean = DIFFICULTY[d].clean;
  g.dirty = DIFFICULTY[d].dirty;
}

// ---------- storage ----------
export function readSlot(id: SlotId): Slot {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY + id); } catch { return { id, state: 'empty' }; }
  if (!raw) return { id, state: 'empty' };
  try {
    const d = JSON.parse(raw) as SaveData;
    if (typeof d?.version !== 'number') throw 0;
    if (d.version > VERSION) return { id, state: 'bad', why: 'Made by a newer version' };
    if (![d.clean, d.dirty, d.day, d.hour, d.at].every(Number.isFinite) || !Array.isArray(d.buildings) || !Array.isArray(d.parcels)) throw 0;
    return { id, state: 'ok', data: d };
  } catch { return { id, state: 'bad', why: 'This save is damaged' }; }
}
export const slots = () => SLOTS.map(readSlot);
export function latest() {
  let best: Extract<Slot, { state: 'ok' }> | null = null;
  for (const s of slots()) if (s.state === 'ok' && (!best || s.data.at > best.data.at)) best = s;
  return best;
}
export function writeSlot(id: SlotId, d: SaveData) {
  try { localStorage.setItem(KEY + id, JSON.stringify(d)); return true; } catch { return false; }
}
export function eraseSlot(id: SlotId) { try { localStorage.removeItem(KEY + id); } catch { /* storage is blocked */ } }

// ---------- restarting ----------
export type Boot = { load: SlotId } | { fresh: DifficultyId } | { error: string } | { title: true };
/** Reloads the page and tells the next run what to open, so every game starts from a clean world. */
export function reboot(b: Boot) {
  try { sessionStorage.setItem(BOOT, JSON.stringify(b)); } catch { /* falls back to the title screen */ }
  location.reload();
}
export function takeBoot(): Boot | null {
  try { const v = sessionStorage.getItem(BOOT); sessionStorage.removeItem(BOOT); return v ? JSON.parse(v) : null; } catch { return null; }
}
