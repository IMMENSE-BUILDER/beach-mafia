import * as THREE from 'three';
import { Agent } from './agents';
import { buildModel, DEFS, TYPES, type BType, type Model, type Spot, type Zone } from './buildings';
import type { Env } from './env';
import { ALLEY, BEACH, BOATHOUSE, BW, HEAD, PILE, ROAD_LINKS, STAIRS, VAN, makeParcels, shoreZ, walkY, waveY, type Parcel } from './layout';
import { U, type Mats } from './materials';
import { Nav } from './nav';
import { enforcerLook, People, runnerLook, staffLook, touristLook } from './people';
import { clamp, damp, dist, money, pick, rnd } from './util';
import type { Water } from './water';
import type { World } from './world';
import type { Sfx } from './audio';
import { Crime } from './crime';
import { Events } from './events';
import type { Feature, GameEvents, ModKey } from './feature';
import { FEATURES } from './features';
import { jetski } from './vehicles';

export interface Building {
  id: number; type: BType; level: number; x: number; z: number; y: number; rot: number; w: number; d: number;
  model: Model; node: THREE.Group;
  queue: Tourist[]; taken: (Tourist | null)[]; staff: Agent[];
  serve: number; health: number; closed: number; closedWhy: string;
  agg: number; sales: number; wash: number; washing: number; earned: number; excess: number; pop: number;
}
export type Tone = 'good' | 'bad' | 'warn' | 'info';
export interface Hooks {
  toast(msg: string, tone?: Tone): void;
  float(x: number, y: number, z: number, text: string, tone: 'clean' | 'dirty' | 'bad'): void;
  changed(): void;
}

type Need = 'thirst' | 'food' | 'sun' | 'fun' | 'nightlife' | 'treat' | 'rest' | 'luck';
const NEEDS: Need[] = ['thirst', 'food', 'sun', 'fun', 'nightlife', 'treat', 'rest', 'luck'];
type TState = 'stroll' | 'pause' | 'queue' | 'toSpot' | 'atSpot' | 'inside' | 'ride' | 'flee' | 'leave';

export class Tourist extends Agent {
  need: Record<Need, number> = { thirst: rnd(0.2, 0.8), food: rnd(0.1, 0.7), sun: rnd(0.2, 0.8), fun: rnd(0.1, 0.7), nightlife: rnd(0.3, 0.9), treat: rnd(0.3, 0.9), rest: rnd(0.1, 0.7), luck: rnd(0.2, 0.9) };
  state: TState = 'stroll';
  at: Building | null = null;
  spot = -1;
  free = -1;
  budget = rnd(150, 520);
  visits = 0;
  slot = -1;
  /** True once they are physically in line, so distant walkers never hold up service. */
  inLine = false;
  fear = 0;
  ride: { m: THREE.Group; t: number; cx: number; cz: number; ph: number } | null = null;
}

export type RunnerState = 'idle' | 'toPile' | 'haul' | 'toStash' | 'deliver' | 'toBoat' | 'aboard';
export class Runner extends Agent { state: RunnerState = 'idle'; buyer: Agent | null = null; }
export class Enforcer extends Agent { hp = 100; foe: Agent | null = null; rally = 0; down = 0; seat = Math.random(); name = ''; dmg = 1; tough = 1; hurt = 0; job = false; post = -1; }
/** Decides which package a runner carries and what it sells for. */
export interface Dealer { ready(): number; take(r: Runner): void; sell(r: Runner): number; back(r: Runner): void }

const LAUNDER_CAP: Partial<Record<BType, number>> = { tiki: 900, cabana: 750, jetski: 850, seafood: 1250, nightclub: 3600, icecream: 500, arcade: 1500, hotel: 2200, casino: 6500 };
/** Share of customers who go inside instead of taking a seat, and how many seconds they stay. */
const INDOORS: Partial<Record<BType, [number, number, number]>> = { nightclub: [0.75, 16, 32], arcade: [0.55, 14, 28], casino: [0.8, 20, 40] };
export const LEVEL_MULT = [1, 1.35, 1.8];
export const WAGE = { clerk: 120, runner: 180, enforcer: 220 };
export const HIRE = { clerk: 400, runner: 500, enforcer: 800 };
export const FEE = 0.12;
const NAMES = ['Bruno', 'Jack', 'Marcus', 'Ray', 'Sal', 'Vince', 'Dante', 'Leo', 'Nico', 'Tommy', 'Gus', 'Frank'];

export class Game {
  clean = 12000;
  dirty = 1500;
  heat = 0;
  hour = 8;
  day = 1;
  speed = 1;
  time = 0;
  parcels: Parcel[] = makeParcels();
  buildings: Building[] = [];
  tourists: Tourist[] = [];
  runners: Runner[] = [];
  enforcers: Enforcer[] = [];
  buyers: Agent[] = [];
  leaving: Agent[] = [];
  nav = new Nav();
  people: People;
  crime: Crime;
  events: Events;
  /** Crates waiting on the pier, and what the stash houses hold. */
  pile = 0;
  raw = 0;
  packs = 0;
  dealer: Dealer | null = null;
  private process = 0;
  laundered = 0;
  washRate = 0;
  rating = 1.5;
  scandal = 0;
  /** Dirty cash the fronts leave alone so it can be spent on syndicate buildings. */
  reserve = 0;
  sold = 0;
  collected = 0;
  private nextId = 1;
  private spawnT = 0;
  private buyerT = 0;
  private freeTaken: boolean[];
  private pileMeshes: THREE.Mesh[] = [];
  private hash = new Map<number, Agent[]>();
  private smoke: { m: THREE.Sprite; t: number; b: Building; i: number }[] = [];
  private smokeTex: THREE.Texture;
  features: Feature[] = [];
  private bus: { [K in keyof GameEvents]?: ((e: GameEvents[K]) => void)[] } = {};

  constructor(public env: Env, public mats: Mats, public world: World, public water: Water, public hooks: Hooks, public sfx: Sfx) {
    this.people = new People(env.scene, mats);
    this.freeTaken = world.spots.map(() => false);
    const g = new THREE.BoxGeometry(0.86, 0.8, 0.86);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.85), 3));
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(g, mats.wood);
      m.castShadow = m.receiveShadow = true;
      m.position.set(PILE.x - 1.5 + (i % 4) * 0.98, 2.4 + Math.floor(i / 8) * 0.82, PILE.z - 0.5 + (Math.floor(i / 4) % 2) * 0.98);
      m.rotation.y = Math.sin(i * 9) * 0.1;
      m.visible = false;
      env.scene.add(m);
      this.pileMeshes.push(m);
    }
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    this.smokeTex = new THREE.CanvasTexture(c);
    this.crime = new Crime(this);
    this.events = new Events(this);
    this.features = FEATURES.map((make) => make(this));
    for (let i = 0; i < 26; i++) this.spawnTourist(true);
  }

  // ---------- features ----------
  on<K extends keyof GameEvents>(k: K, fn: (e: GameEvents[K]) => void) { ((this.bus[k] ??= []) as ((e: GameEvents[K]) => void)[]).push(fn); }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { for (const fn of (this.bus[k] ?? []) as ((e: GameEvents[K]) => void)[]) fn(e); }
  mod(k: ModKey) { return this.features.reduce((v, f) => v * (f.mods?.()[k] ?? 1), 1); }
  buildCost(t: BType) { return Math.round((DEFS[t].cost * this.mod('buildCost')) / 50) * 50; }

  // ---------- helpers ----------
  get isNight() { return this.hour >= 20 || this.hour < 6; }
  legit() { return this.buildings.filter((b) => DEFS[b.type].legit); }
  of(t: BType) { return this.buildings.filter((b) => b.type === t); }
  isOpen(b: Building) { return b.closed <= 0; }
  add(a: Agent) { this.people.bodies.add(a.body); }
  remove(a: Agent) { a.gone = true; this.people.bodies.delete(a.body); }
  local(b: Building, x: number, z: number): [number, number] {
    const a = (b.rot * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    return [b.x + x * c + z * s, b.z - x * s + z * c];
  }
  addHeat(v: number, why?: string) {
    const o = this.heat;
    v *= v > 0 ? this.mod('heat') : 1;
    this.heat = clamp(this.heat + v, 0, 100);
    if (why && v >= 3) this.hooks.toast(`${why}: heat +${Math.round(v)}%`, 'bad');
    if (o < 40 && this.heat >= 40) this.hooks.toast('Heat is above 40%. Auditors may visit.', 'warn');
    if (o < 75 && this.heat >= 75) this.hooks.toast('Heat is above 75%. A raid is coming.', 'bad');
  }
  spend(clean: number, dirty: number) {
    if (this.clean < clean || this.dirty < dirty) {
      this.hooks.toast(this.clean < clean ? `You need ${money(clean)} clean cash.` : `You need ${money(dirty)} dirty cash.`, 'bad');
      this.sfx.play('deny');
      return false;
    }
    this.clean -= clean;
    this.dirty -= dirty;
    return true;
  }
  get forSale() { return Math.min(this.packs, this.dealer?.ready() ?? this.packs); }
  get runnerCap() { return 2 + this.of('dock').reduce((s, b) => s + 1 + b.level, 0); }
  get enforcerCap() { return 2 + this.of('security').reduce((s, b) => s + 1 + b.level * 2, 0); }
  get rawCap() { return this.of('stash').reduce((s, b) => s + 4 + b.level * 6, 0); }
  get pileCap() { return Math.min(24, 12 + this.of('dock').reduce((s, b) => s + b.level * 4, 0)); }
  staffCap(b: Building) { return DEFS[b.type].legit ? 1 + b.level : 0; }
  protects(x: number, z: number) {
    if (dist(x, z, BOATHOUSE.x, BOATHOUSE.z - 30) < 34) return true;
    return this.of('security').some((b) => dist(x, z, b.x, b.z) < this.radius(b));
  }
  radius(b: Building) { return 32 + b.level * 14; }

  // ---------- building ----------
  zoneAt(x0: number, z0: number, x1: number, z1: number): Zone | null {
    if (x0 >= HEAD.x0 + 2 && x1 <= 26 && z0 >= HEAD.z0 + 4 && z1 <= HEAD.z1 - 4) return 'pier';
    if (z0 >= BW.z0 && z1 <= BW.lotZ1) return 'boardwalk';
    if (z0 >= BEACH.z0 && z1 <= BEACH.z1) return 'beach';
    if (z0 >= ALLEY.z0 && z1 <= ALLEY.z1) return 'alley';
    return null;
  }
  check(t: BType, x: number, z: number, rot: number): string | null {
    const D = DEFS[t], w = rot % 2 ? D.d : D.w, d = rot % 2 ? D.w : D.d;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, zone = this.zoneAt(x0, z0, x1, z1);
    if (!zone || !D.zones.includes(zone)) return `Build this on the ${D.zones.map((q) => (q === 'alley' ? 'back alley' : q)).join(' or ')}`;
    if (zone !== 'pier' && !this.parcels.some((p) => p.owned && x0 >= p.x0 && x1 <= p.x1) && !(this.parcels.some((p) => p.owned && x0 >= p.x0 && x0 < p.x1) && this.parcels.some((p) => p.owned && x1 > p.x0 && x1 <= p.x1))) return 'You do not own this turf';
    if (zone === 'boardwalk' && ROAD_LINKS.some((c) => x1 > c - 2 && x0 < c + 2)) return 'Keep the road entrance clear';
    if (zone === 'beach' && (STAIRS.some((c) => x1 > c - 2 && x0 < c + 2) || (x1 > 12 && x0 < 26))) return 'Keep the stairs clear';
    for (const b of this.buildings) if (x1 > b.x - b.w / 2 && x0 < b.x + b.w / 2 && z1 > b.z - b.d / 2 && z0 < b.z + b.d / 2) return 'Another building is in the way';
    const a = (rot * Math.PI) / 2, fx = x + Math.sin(a) * (D.d / 2 + 1), fz = z + Math.cos(a) * (D.d / 2 + 1);
    if (D.legit && !this.nav.ok(fx, fz)) return 'The front entrance is blocked. Press R to rotate';
    return null;
  }
  place(t: BType, x: number, z: number, rot: number) {
    const D = DEFS[t], why = this.check(t, x, z, rot);
    if (why) { this.hooks.toast(why + '.', 'bad'); this.sfx.play('deny'); return null; }
    const cost = this.buildCost(t);
    if (!this.spend(D.legit ? cost : 0, D.legit ? 0 : cost)) return null;
    const b = this.raise(t, x, z, rot);
    this.sfx.play('build');
    for (let i = 0; i < 14; i++) this.puffDust(x + rnd(-b.w / 2, b.w / 2), b.y + 0.3, z + rnd(-b.d / 2, b.d / 2));
    this.hooks.toast(`${D.name} is open.`, 'good');
    this.emit('place', { type: t });
    this.hooks.changed();
    return b;
  }
  /** Puts a building up with no checks, cost or fanfare. Also used when loading a save. */
  raise(t: BType, x: number, z: number, rot: number) {
    const D = DEFS[t];
    const w = rot % 2 ? D.d : D.w, d = rot % 2 ? D.w : D.d;
    const b: Building = {
      id: this.nextId++, type: t, level: 1, x, z, y: walkY(x, z), rot, w, d, model: null as never, node: new THREE.Group(),
      queue: [], taken: [], staff: [], serve: 0, health: 100, closed: 0, closedWhy: '', agg: 50, sales: 0, wash: 0, washing: 0, earned: 0, excess: 0, pop: 0,
    };
    b.node.position.set(x, b.y, z);
    b.node.rotation.y = (rot * Math.PI) / 2;
    this.env.scene.add(b.node);
    this.nav.setRect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1);
    this.buildings.push(b);
    this.dress(b);
    for (const a of [...this.tourists, ...this.runners, ...this.enforcers]) {
      if (Math.abs(a.x - x) < w / 2 && Math.abs(a.z - z) < d / 2 && !a.fixedY) { const p = this.nav.nearest(a.x, a.z); if (p) { a.body.x = p[0]; a.body.z = p[1]; } }
      if (a.path.length > 1) { const e = a.path[a.path.length - 1]; a.goTo(e[0], e[1]); }
    }
    return b;
  }
  private dress(b: Building) {
    if (b.model) { b.node.remove(b.model.group); b.model.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
    b.model = buildModel(b.type, b.level, this.mats);
    b.node.add(b.model.group);
    b.pop = 1;
    for (const t of b.taken) if (t) this.release(t);
    b.taken = b.model.spots.map(() => null);
    this.env.setLamps('b' + b.id, b.model.lamps.map((l) => { const [x, z] = this.local(b, l.x, l.z); return { ...l, x, z }; }));
    b.staff.forEach((s, i) => { if (!s.moving) this.station(b, s, i); });
  }
  upgrade(b: Building) {
    if (b.level >= 3) return;
    const D = DEFS[b.type], c = D.upgrade[b.level - 1];
    if (!this.spend(D.legit ? c : 0, D.legit ? 0 : c)) return;
    b.level++;
    this.dress(b);
    this.sfx.play('build');
    this.hooks.toast(`${D.name} is now level ${b.level}.`, 'good');
    this.emit('upgrade', { type: b.type, level: b.level });
    this.hooks.changed();
  }
  demolish(b: Building) {
    const D = DEFS[b.type], back = Math.round(D.cost * 0.4);
    if (D.legit) this.clean += back; else this.dirty += back;
    for (const t of [...b.queue]) this.release(t);
    for (const t of b.taken) if (t) this.release(t);
    for (const s of b.staff) this.dismiss(s);
    this.env.scene.remove(b.node);
    b.model.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.smoke = this.smoke.filter((s) => { if (s.b !== b) return true; this.env.scene.remove(s.m); return false; });
    this.env.setLamps('b' + b.id, null);
    this.nav.setRect(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, 0);
    this.buildings = this.buildings.filter((q) => q !== b);
    this.hooks.toast(`${D.name} sold for ${money(back)}.`, 'info');
    this.hooks.changed();
  }
  repair(b: Building) {
    const c = this.repairCost(b);
    if (!this.spend(c, 0)) return;
    b.health = 100;
    if (b.closedWhy === 'Vandalised') b.closed = 0;
    this.sfx.play('build');
    this.hooks.changed();
  }
  repairCost(b: Building) { return Math.round((100 - b.health) * 12); }
  buyParcel(p: Parcel) {
    if (p.owned || !this.spend(p.cost, 0)) return false;
    p.owned = true;
    this.sfx.play('fanfare');
    this.hooks.toast('Turf expanded. New lots are open for building.', 'good');
    this.emit('turf', { id: p.id });
    this.hooks.changed();
    return true;
  }

  // ---------- hiring ----------
  private dismiss(a: Agent) { a.fixedY = null; a.body.hidden = false; a.goTo(pick(ROAD_LINKS), -29.5); this.leaving.push(a); }
  private entry(): [number, number] { return [pick([-32, 0, 32]), -29.4]; }
  private station(b: Building, a: Agent, i: number) {
    const s = b.model.staff[i % b.model.staff.length], [x, z] = this.local(b, s.x, s.z);
    a.path = [];
    a.body.x = x; a.body.z = z;
    a.fixedY = b.y + s.y;
    a.body.y = a.fixedY;
    a.body.ry = s.ry + (b.rot * Math.PI) / 2;
    a.body.pose = 'work';
  }
  hireClerk(b: Building) {
    if (b.staff.length >= this.staffCap(b)) return void this.hooks.toast('Staff slots are full. Upgrade the building for more.', 'warn');
    if (!this.spend(HIRE.clerk, 0)) return;
    const a = new Agent(staffLook(b.type === 'seafood' || b.type === 'icecream'), ...this.entry(), this.nav), [x, z] = this.local(b, 0, DEFS[b.type].d / 2 + 0.8);
    if (b.type === 'nightclub' || b.type === 'casino') a.body.look = enforcerLook();
    this.add(a);
    b.staff.push(a);
    a.goTo(x, z);
    this.sfx.play('hire');
    this.hooks.changed();
  }
  hireRunner() {
    if (this.runners.length >= this.runnerCap) return void this.hooks.toast('No room for more runners. Build or upgrade a Smuggling Pier Dock.', 'warn');
    if (!this.spend(0, HIRE.runner)) return;
    const r = new Runner(runnerLook(), ...this.entry(), this.nav);
    r.gait = 2.7 * this.mod('runnerSpeed');
    this.add(r);
    this.runners.push(r);
    r.goTo(24 + rnd(-2, 2), 54);
    this.sfx.play('hire');
    this.hooks.toast('Dock runner hired. They haul crates and deliver packages on their own.', 'good');
    this.hooks.changed();
  }
  hireEnforcer() {
    if (this.enforcers.length >= this.enforcerCap) return void this.hooks.toast('No room for more enforcers. Build or upgrade a Security Office.', 'warn');
    if (!this.spend(0, HIRE.enforcer)) return;
    const e = new Enforcer(enforcerLook(), ...this.entry(), this.nav);
    e.gait = 1.6;
    e.name = NAMES[this.enforcers.length % NAMES.length];
    this.add(e);
    this.enforcers.push(e);
    this.sfx.play('hire');
    this.hooks.toast(`${e.name} joined your enforcers.`, 'good');
    this.hooks.changed();
  }
  fire(kind: 'runner' | 'enforcer') {
    const l: Agent[] = kind === 'runner' ? this.runners.filter((r) => r.state !== 'aboard') : this.enforcers;
    const a = l[l.length - 1];
    if (!a) return;
    if (a instanceof Runner) { if (a.body.carry === 'crate') this.pile++; if (a.body.carry === 'parcel') this.packs++; a.body.carry = 'none'; this.runners = this.runners.filter((r) => r !== a); if (a.buyer) a.buyer.wait = 0; }
    else this.enforcers = this.enforcers.filter((r) => r !== a);
    this.dismiss(a);
    this.hooks.changed();
  }

  // ---------- tourists ----------
  private timeFactor(t: BType) {
    const h = this.hour, day = h > 8 && h < 17.5;
    switch (t) {
      case 'tiki': return h >= 16.5 && h < 22 ? 1.35 : day ? 0.95 : 0.55;
      case 'cabana': return day ? 1.35 : h >= 17.5 && h < 19.5 ? 0.7 : 0;
      case 'jetski': return day ? 1.25 : h < 19 && h > 7 ? 0.6 : 0;
      case 'seafood': return (h > 11.5 && h < 14.5) || (h > 17.5 && h < 21.5) ? 1.35 : h > 1 && h < 7 ? 0.35 : 0.9;
      case 'nightclub': return h >= 20 || h < 4 ? 1.7 : h >= 18 ? 0.7 : 0.05;
      case 'icecream': return h >= 12.5 && h < 17.5 ? 1.6 : h >= 9 && h < 20 ? 0.8 : 0;
      case 'arcade': return h >= 17 && h < 23.5 ? 1.35 : h >= 11 && h < 17 ? 0.9 : h >= 9 && h < 11 ? 0.45 : 0.05;
      case 'hotel': return this.checkIn ? (h >= 18 || h < 1 ? 1.6 : 1.1) : h >= 9.5 ? 0.8 : 0;
      case 'casino': return h >= 19 || h < 4 ? 1.6 : h >= 12 ? 0.85 : 0.3;
      default: return 0;
    }
  }
  /** Hotels let rooms from mid-afternoon until late; by day they sell pool passes. */
  get checkIn() { return this.hour >= 15 || this.hour < 3; }
  rooms(b: Building) { return [6, 12, 20][b.level - 1]; }
  guests(b: Building) { let n = 0; for (const t of this.tourists) if (t.at === b && t.state === 'inside') n++; return n; }
  full(b: Building) { return b.type === 'hotel' && this.checkIn && this.guests(b) >= this.rooms(b); }
  /** Tourists out on the coast. Hotel guests asleep in their rooms do not hold back new arrivals. */
  private roaming() { let n = 0; for (const t of this.tourists) if (t.state !== 'inside' || t.at?.type !== 'hotel') n++; return n; }
  targetCrowd() {
    const h = this.hour, f = h >= 9 && h < 21 ? 1 : h >= 7 && h < 9 ? 0.75 : h >= 21 || h < 2 ? (this.of('nightclub').length || this.of('casino').length ? 0.9 : 0.62) : 0.3;
    return Math.min(125, (26 + this.rating * 9 + this.legit().length * 6) * f * this.mod('crowd') * (this.events.raid ? 0.4 : 1));
  }
  private spawnTourist(spread = false) {
    let x: number, z: number;
    if (spread) { x = rnd(-70, 70); z = rnd(-13, -8); }
    else if (Math.random() < 0.55) { x = pick([-107, 107]); z = rnd(-14, -8); }
    else { x = pick(ROAD_LINKS); z = -29.4; }
    const vip = Math.random() < 0.06 * this.of('cabana').length + 0.03;
    const t = new Tourist(touristLook(vip), x, z, this.nav);
    if (vip) t.budget *= 3;
    this.tourists.push(t);
    this.add(t);
    this.decide(t);
  }
  private release(t: Tourist) {
    if (t.at) {
      const q = t.at.queue.indexOf(t);
      if (q >= 0) t.at.queue.splice(q, 1);
      if (t.spot >= 0 && t.at.taken[t.spot] === t) t.at.taken[t.spot] = null;
      if (t.fixedY !== null) this.stepOff(t, t.at);
    }
    if (t.free >= 0) { this.freeTaken[t.free] = false; t.fixedY = null; }
    if (t.ride) { this.env.scene.remove(t.ride.m); t.ride = null; const x = clamp(t.x, -100, 100); t.body.x = x; t.body.z = shoreZ(x) - 3; }
    t.body.hidden = false;
    t.at = null; t.spot = -1; t.free = -1; t.slot = -1;
    t.fixedY = null;
    t.path = [];
    t.state = 'pause';
    t.body.pose = 'idle';
    t.wait = 0.1;
  }
  private stepOff(t: Tourist, b: Building) {
    const [x, z] = this.local(b, rnd(-1.5, 1.5), DEFS[b.type].d / 2 + 1), p = this.nav.nearest(x, z);
    if (p) t.slide(p[0], p[1]);
  }
  private decide(t: Tourist) {
    t.body.pose = 'idle';
    if (t.budget < 40 || t.visits > 6) return this.leave(t);
    let best: Building | null = null, bs = 0.5;
    for (const b of this.legit()) {
      if (!this.isOpen(b) || b.queue.length > 8 || this.full(b)) continue;
      const n = t.need[DEFS[b.type].need as Need];
      const s = n * this.timeFactor(b.type) * 1.5 + b.level * 0.09 - dist(t.x, t.z, b.x, b.z) / 170 - b.queue.length * 0.08 + rnd(-0.12, 0.12) - (this.events.danger(b.x, b.z) ? 1 : 0);
      if (s > bs) { bs = s; best = b; }
    }
    if (best && Math.random() < 0.88) {
      t.at = best;
      t.slot = -1;
      t.inLine = false;
      best.queue.push(t);
      t.state = 'queue';
      return;
    }
    const day = this.hour > 7.5 && this.hour < 18.5;
    if (day && Math.random() < 0.34) {
      const i = Math.floor(Math.random() * this.freeTaken.length), s = this.world.spots[i];
      if (!this.freeTaken[i] && this.nav.ok(s.x, s.z) && dist(t.x, t.z, s.x, s.z) < 80 && t.goTo(s.x, s.z)) { this.freeTaken[i] = true; t.free = i; t.state = 'toSpot'; return; }
    }
    t.state = 'stroll';
    for (let k = 0; k < 4; k++) {
      const r = Math.random(), x = clamp(t.x + rnd(-38, 38), -100, 100);
      const [gx, gz] = r < 0.62 || !day ? [x, rnd(-14.5, -7.6)] : r < 0.9 ? [x, rnd(13, 18.5)] : [rnd(17, 21), rnd(0, 38)];
      if (this.nav.ok(gx, gz) && t.goTo(gx, gz)) return;
    }
    t.state = 'pause';
    t.wait = 2;
  }
  private leave(t: Tourist) {
    t.state = 'leave';
    if (!t.goTo(Math.random() < 0.5 ? (t.x > 0 ? 107 : -107) : pick(ROAD_LINKS), Math.random() < 0.5 ? -11 : -29.4)) t.gone = true;
  }
  /** Scares people near a point; they drop what they are doing and run. */
  scare(x: number, z: number, r: number) {
    for (const t of this.tourists) {
      if (t.state === 'flee' || t.state === 'ride' || t.state === 'inside' || dist(t.x, t.z, x, z) > r) continue;
      this.release(t);
      const a = Math.atan2(t.x - x, t.z - z) + rnd(-0.6, 0.6), p = this.nav.nearest(t.x + Math.sin(a) * 26, clamp(t.z + Math.cos(a) * 16, -14, 18));
      t.run = true;
      t.body.pose = Math.random() < 0.5 ? 'panic' : 'run';
      if (!p || !t.goTo(p[0], p[1])) t.goTo(clamp(t.x + 20, -100, 100), -11);
      t.state = 'flee';
      t.fear = 8;
    }
  }
  private queueSlot(b: Building, i: number): [number, number] {
    const D = DEFS[b.type], row = Math.floor(i / 6), k = i % 6;
    return this.local(b, row * 0.95 + (b.type === 'nightclub' ? 0 : 0.2), D.d / 2 + 0.45 + k * 0.82);
  }
  private updateTourist(t: Tourist, dt: number) {
    const gh = dt / 15;
    t.need.thirst = Math.min(1, t.need.thirst + gh * 0.17);
    t.need.food = Math.min(1, t.need.food + gh * 0.12);
    t.need.sun = Math.min(1, t.need.sun + gh * 0.14);
    t.need.fun = Math.min(1, t.need.fun + gh * 0.12);
    t.need.nightlife = Math.min(1, t.need.nightlife + gh * (this.isNight ? 0.26 : 0.03));
    t.need.treat = Math.min(1, t.need.treat + gh * (this.hour > 11 && this.hour < 18 ? 0.24 : 0.06));
    t.need.rest = Math.min(1, t.need.rest + gh * (this.hour > 15 || this.hour < 3 ? 0.16 : 0.05));
    t.need.luck = Math.min(1, t.need.luck + gh * 0.13);
    if (t.fear > 0) t.fear -= dt;
    switch (t.state) {
      case 'stroll':
        if (t.step(dt)) { t.state = 'pause'; t.wait = rnd(0.6, 4); t.body.pose = Math.random() < 0.4 ? 'talk' : 'idle'; if (Math.random() < 0.5) t.body.ry += rnd(-1.5, 1.5); }
        break;
      case 'pause': t.step(dt); if (!t.moving) { if (t.body.pose === 'walk') t.body.pose = 'idle'; if ((t.wait -= dt) <= 0) this.decide(t); } break;
      case 'queue': {
        const b = t.at!, i = b.queue.indexOf(t);
        if (!this.isOpen(b) || i < 0) { this.release(t); break; }
        if (!t.inLine) {
          const [x, z] = this.queueSlot(b, Math.min(i, b.queue.filter((q) => q.inLine).length));
          if (dist(t.x, t.z, x, z) < 3.5) {
            t.inLine = true;
            b.queue.splice(i, 1);
            b.queue.splice(b.queue.filter((q) => q.inLine).length, 0, t);
            t.slot = -1;
            break;
          }
        }
        if (i !== t.slot && (t.inLine || t.slot < 0)) {
          t.slot = i;
          const [x, z] = this.queueSlot(b, i), far = dist(t.x, t.z, x, z) > 5;
          if (far) { if (!t.goTo(x, z)) { this.release(t); break; } }
          else t.slide(x, z);
        }
        if (t.step(dt)) { const [fx, fz] = this.local(b, 0, 0); t.face(fx, fz); if (t.body.pose === 'walk') t.body.pose = 'idle'; }
        break;
      }
      case 'toSpot':
        if (t.step(dt)) {
          if (t.free >= 0) {
            const s = this.world.spots[t.free];
            t.body.x = s.x; t.body.z = s.z; t.body.ry = s.ry; t.body.pose = 'lounge'; t.fixedY = s.y + 0.1;
          } else if (t.at) {
            const s = t.at.model.spots[t.spot];
            if (!s) { this.release(t); break; }
            t.body.ry = s.ry + (t.at.rot * Math.PI) / 2;
            t.body.pose = s.pose === 'stand' ? 'idle' : s.pose;
          }
          t.state = 'atSpot';
          t.wait = rnd(9, 24);
        }
        break;
      case 'atSpot':
        t.step(dt);
        if (t.free >= 0) t.need.sun = Math.max(0, t.need.sun - dt * 0.02);
        if ((t.wait -= dt) <= 0) { const b = t.at; this.release(t); if (b) { this.stepOff(t, b); t.wait = rnd(0.5, 2); } }
        break;
      case 'inside':
        if ((t.wait -= dt) <= 0) this.release(t);
        break;
      case 'ride': {
        const r = t.ride!;
        r.t += dt;
        const w = 0.34, a = r.ph + r.t * w, ease = Math.min(1, r.t / 5) * Math.min(1, Math.max(0, (24 - r.t) / 5));
        const x = r.cx + Math.sin(a) * 24 * ease, z = shoreZ(r.cx) + 5 + (r.cz + Math.cos(a * 2) * 9) * ease;
        const dx = x - r.m.position.x, dz = z - r.m.position.z, v = Math.hypot(dx, dz) / Math.max(dt, 0.001);
        if (v > 0.6) r.m.rotation.y = Math.atan2(dx, dz);
        r.m.position.set(x, waveY(x, z, U.uTime.value) + 0.05, z);
        r.m.rotation.z = Math.cos(a) * 0.22 * ease;
        r.m.rotation.x = -Math.min(0.14, v * 0.012);
        t.body.x = x; t.body.z = z; t.body.y = r.m.position.y + 0.72; t.body.ry = r.m.rotation.y; t.body.pose = 'sit';
        if (v > 3 && Math.random() < dt * 16) this.water.puff(x - Math.sin(t.body.ry) * 1.5, z - Math.cos(t.body.ry) * 1.5, rnd(-0.4, 0.4), rnd(-0.4, 0.4), 0.55, 0.4, 3.2, 0.62);
        if (r.t > 24) this.release(t);
        break;
      }
      case 'flee':
        if (t.step(dt)) { t.run = false; t.state = 'pause'; t.wait = rnd(1, 3); if (Math.random() < 0.35) this.leave(t); }
        break;
      case 'leave': if (t.step(dt)) t.gone = true; break;
    }
  }
  private serveBuilding(b: Building, dt: number) {
    const D = DEFS[b.type], ready = b.staff.filter((s) => !s.moving && s.fixedY !== null).length;
    b.sales *= Math.exp(-dt / 40);
    if (b.closed > 0) { b.closed -= dt; if (b.closed <= 0) { if (b.closedWhy === 'Vandalised') b.health = 60; this.hooks.toast(`${D.name} has reopened.`, 'info'); this.hooks.changed(); } return; }
    const t = b.queue[0];
    if (!t || t.moving || !t.inLine || t.slot !== 0) return;
    if (this.full(b)) { for (const q of [...b.queue]) this.release(q); return; }
    b.serve += dt * (1 + ready * 0.6 + (b.level - 1) * 0.25) * this.mod('service');
    if (b.serve < (b.type === 'nightclub' ? 3.6 : 4.6)) return;
    b.serve = 0;
    const pay = Math.round(D.price * (b.type === 'hotel' && !this.checkIn ? 0.3 : 1) * LEVEL_MULT[b.level - 1] * (t.budget > 700 ? 2 : 1) * rnd(0.85, 1.2) * this.mod('income'));
    this.clean += pay;
    b.earned += pay;
    this.emit('sale', { type: b.type, amount: pay });
    b.sales += (pay * 60) / 40;
    t.budget -= pay * 0.7;
    t.visits++;
    t.need[D.need as Need] = 0;
    const [fx, fz] = this.local(b, 0, D.d / 2);
    this.hooks.float(fx, b.y + 2.6, fz, '+' + money(pay), 'clean');
    if (dist(b.x, b.z, this.env.target.x, this.env.target.z) < this.env.view) this.sfx.play('coin');
    b.queue.shift();
    t.slot = -1;
    if (b.type === 'hotel' && this.checkIn) {
      // Overnight guests wake between 07:30 and 10:00, rested and ready to spend again.
      t.state = 'inside'; t.body.hidden = true; t.wait = ((rnd(7.5, 10) - this.hour + 24) % 24) * 15;
      t.visits = 0; t.budget = rnd(220, 560) * (t.budget > 700 ? 2.5 : 1);
      return;
    }
    const indoors = INDOORS[b.type];
    if (indoors && Math.random() < indoors[0]) { t.state = 'inside'; t.body.hidden = true; t.wait = rnd(indoors[1], indoors[2]); return; }
    if (b.type === 'jetski' && Math.random() < 0.8 && this.tourists.filter((q) => q.ride).length < 5) {
      const m = jetski(this.mats, pick([0x2468c8, 0xf0c020, 0x18a890, 0xd83a3a]));
      this.env.scene.add(m);
      m.position.set(b.x, 0, shoreZ(b.x) + 5);
      const cx = b.x > 0 ? Math.max(b.x, 72) : Math.min(b.x, -34);
      t.ride = { m, t: 0, cx, cz: rnd(15, 24), ph: 0 };
      t.state = 'ride';
      return;
    }
    const free = b.taken.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) { t.at = null; t.state = 'pause'; t.wait = 0.5; return; }
    t.spot = pick(free);
    b.taken[t.spot] = t;
    const s: Spot = b.model.spots[t.spot], [x, z] = this.local(b, s.x, s.z);
    t.fixedY = b.y + s.y + (s.pose === 'lounge' ? 0.1 : 0);
    t.slide(x, z);
    t.state = 'toSpot';
  }

  // ---------- runners and buyers ----------
  private stashDoor(b: Building) { return this.local(b, -2.8, DEFS.stash.d / 2 + 0.6); }
  private updateRunner(r: Runner, dt: number) {
    if (r.state === 'aboard') return;
    const done = r.step(dt);
    if (!done) return;
    if (r.body.pose === 'walk') r.body.pose = 'idle';
    const stash = this.of('stash').sort((a, b) => dist(a.x, a.z, r.x, r.z) - dist(b.x, b.z, r.x, r.z))[0];
    switch (r.state) {
      case 'idle': {
        const buyer = this.buyers.find((b) => !this.runners.some((q) => q.buyer === b) && !b.moving);
        if (this.forSale > 0 && buyer && stash) { r.buyer = buyer; r.state = 'toStash'; const [x, z] = this.stashDoor(stash); r.goTo(x, z); }
        else if (this.pile > this.runners.filter((q) => q.state === 'toPile').length && !this.events.raid) { r.state = 'toPile'; r.goTo(PILE.x + rnd(-1.4, 1.4), PILE.z - 1.6); }
        else if ((r.wait -= dt) <= 0) { r.wait = rnd(4, 10); if (dist(r.x, r.z, 24, 54) > 8 || Math.random() < 0.3) r.goTo(rnd(20, 26), rnd(53.5, 56)); }
        break;
      }
      case 'toPile':
        if (this.pile <= 0) { r.state = 'idle'; break; }
        this.pile--;
        r.body.carry = 'crate';
        r.state = 'haul';
        if (stash && this.raw < this.rawCap) { const [x, z] = this.stashDoor(stash); r.goTo(x, z); } else r.goTo(VAN.x + 1, VAN.z - 2.6);
        break;
      case 'haul':
        r.body.carry = 'none';
        r.state = 'idle';
        if (stash && this.raw < this.rawCap && dist(r.x, r.z, stash.x, stash.z) < 9) { this.raw++; this.hooks.float(r.x, r.body.y + 2.4, r.z, 'Crate stored', 'dirty'); }
        else { this.gainDirty(700, r.x, r.body.y + 2.4, r.z); this.addHeat(0.5); }
        break;
      case 'toStash':
        if (this.forSale <= 0 || !r.buyer || r.buyer.gone) { r.buyer = null; r.state = 'idle'; break; }
        this.packs--;
        this.dealer?.take(r);
        r.body.carry = 'parcel';
        r.state = 'deliver';
        r.goTo(r.buyer.x + 0.9, r.buyer.z);
        break;
      case 'deliver':
        r.body.carry = 'none';
        r.state = 'idle';
        if (r.buyer && !r.buyer.gone) {
          const price = this.dealer?.sell(r) ?? 900;
          this.gainDirty(price, r.x, r.body.y + 2.4, r.z);
          this.sold++;
          this.emit('delivery', { amount: price });
          this.addHeat(0.35);
          r.buyer.wait = 0;
        } else { this.packs++; this.dealer?.back(r); }
        r.buyer = null;
        break;
      case 'toBoat': this.crime.board(r); break;
    }
  }
  gainDirty(v: number, x: number, y: number, z: number) {
    v = Math.round(v * this.mod('dirtyIncome'));
    this.dirty += v;
    this.hooks.float(x, y, z, '+' + money(v), 'dirty');
    this.sfx.play('dirty');
  }
  private updateBuyers(dt: number) {
    if ((this.buyerT -= dt) <= 0) {
      this.buyerT = rnd(5, 9);
      if (this.forSale > 0 && this.buyers.length < Math.min(4, this.forSale + 1)) {
        const l = touristLook(true);
        l.torso = l.upperArm = l.foreArm = 0x2a4a5e; l.hatColor = 0xf4ecd8;
        const a = new Agent(l, pick([-107, 107, -32, 0, 32]), 0, this.nav);
        a.body.z = Math.abs(a.x) > 100 ? -11 : -29.4;
        a.goTo(rnd(-34, 34), rnd(-14.5, -12.5));
        a.wait = 90;
        this.add(a);
        this.buyers.push(a);
      }
    }
    for (const b of this.buyers) {
      if (!b.step(dt)) continue;
      if (b.body.pose === 'walk') b.body.pose = 'talk';
      if (b.wait <= -1) { b.gone = true; this.remove(b); }
      else if ((b.wait -= dt) <= 0) { b.wait = -2; if (!b.goTo(pick([-107, 107]), -11)) b.gone = true; }
    }
    this.buyers = this.buyers.filter((b) => !b.gone);
  }

  // ---------- money ----------
  balanced(b: Building) { return Math.max(70 * b.level, b.sales) * DEFS[b.type].launder * (1 + b.staff.length * 0.1) * this.mod('launder'); }
  aggFactor(a: number) { return a <= 50 ? a / 50 : 1 + ((a - 50) / 50) * 1.6; }
  washPlan(b: Building) {
    const j = this.balanced(b), rate = Math.min((LAUNDER_CAP[b.type] ?? 0) * [1, 1.7, 2.6][b.level - 1], j * this.aggFactor(b.agg));
    return { rate, excess: Math.max(0, rate / j - 1) };
  }
  private launder(dt: number) {
    let total = 0;
    const spare = () => Math.max(0, this.dirty - this.reserve);
    for (const b of this.legit()) {
      const { rate, excess } = this.washPlan(b);
      b.washing = damp(b.washing, this.isOpen(b) && spare() > 0.5 ? rate : 0, 3, dt);
      const amt = Math.min(spare(), this.isOpen(b) ? (rate * dt) / 60 : 0);
      this.dirty -= amt;
      this.clean += amt * (1 - FEE);
      this.laundered += amt;
      b.excess = amt > 0 ? excess : 0;
      if (amt > 0) this.heat = clamp(this.heat + ((excess * 6.5 * clamp(rate / 700, 0.6, 2.2)) / 60) * dt, 0, 100);
      total += b.washing;
    }
    this.washRate = total;
    const cool = this.buildings.length ? 1.6 + this.rating * 0.35 : 1.6;
    if (!this.events.raid) this.heat = Math.max(0, this.heat - (cool / 60) * dt);
  }
  private payday() {
    const clerks = this.buildings.reduce((s, b) => s + b.staff.length, 0);
    let bill = clerks * WAGE.clerk + this.runners.length * WAGE.runner + this.enforcers.length * WAGE.enforcer;
    bill = Math.round(bill * this.mod('wage'));
    if (!bill) return;
    if (this.clean >= bill) { this.clean -= bill; this.hooks.toast(`Wages paid: ${money(bill)}.`, 'info'); }
    else {
      this.clean = 0;
      this.hooks.toast('You could not cover wages. An employee quit.', 'bad');
      if (this.enforcers.length) this.fire('enforcer'); else if (this.runners.length) this.fire('runner');
      else { const b = this.buildings.find((q) => q.staff.length); if (b) this.dismiss(b.staff.pop()!); }
    }
  }

  // ---------- loop ----------
  puffDust(x: number, y: number, z: number) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: 0xd8c4a0, transparent: true, opacity: 0.5, depthWrite: false }));
    m.position.set(x, y, z);
    this.env.scene.add(m);
    this.smoke.push({ m, t: 0, b: null as never, i: -1 });
  }
  private updateSmoke(dt: number) {
    for (const b of this.buildings) if (b.model.smoke.length && this.isOpen(b) && Math.random() < dt * 3) {
      const i = Math.floor(Math.random() * b.model.smoke.length), s = b.model.smoke[i], [x, z] = this.local(b, s[0], s[2]);
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: 0xe4e2de, transparent: true, opacity: 0, depthWrite: false }));
      m.position.set(x, b.y + s[1], z);
      this.env.scene.add(m);
      this.smoke.push({ m, t: 0, b, i });
    }
    const dim = 1 - this.env.night * 0.75;
    this.smoke = this.smoke.filter((s) => {
      s.t += dt;
      const life = s.i < 0 ? 1.1 : 4;
      if (s.t > life) { this.env.scene.remove(s.m); s.m.material.dispose(); return false; }
      const k = s.t / life;
      s.m.position.y += dt * (s.i < 0 ? 0.8 : 1.25);
      s.m.position.x += dt * 0.35;
      s.m.scale.setScalar(s.i < 0 ? 1 + k * 2.5 : 0.5 + k * 2.4);
      s.m.material.opacity = Math.sin(k * Math.PI) * (s.i < 0 ? 0.5 : 0.24) * dim;
      return true;
    });
  }
  /** Keeps people from walking through each other and through posts. */
  private separate(dt: number, all: Agent[]) {
    this.hash.clear();
    for (const a of all) {
      if (a.fixedY !== null || a.body.hidden) continue;
      const k = Math.floor(a.x / 1.5) * 1000 + Math.floor(a.z / 1.5), l = this.hash.get(k);
      if (l) l.push(a); else this.hash.set(k, [a]);
    }
    for (const a of all) {
      if (a.fixedY !== null || a.body.hidden || !a.moving || a.stuck > 1.2) continue;
      const cx = Math.floor(a.x / 1.5), cz = Math.floor(a.z / 1.5);
      let px = 0, pz = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.hash.get((cx + i) * 1000 + cz + j) ?? []) {
        if (o === a) continue;
        const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz);
        if (d < 0.8 && d > 0.001) { const f = (0.8 - d) / d; px += dx * f - dz * f * 0.5; pz += dz * f + dx * f * 0.5; }
      }
      for (const [x, z, r] of this.world.solids) {
        const dx = a.x - x, dz = a.z - z;
        if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
        const d = Math.hypot(dx, dz), m = r + 0.32;
        if (d < m && d > 0.001) { const f = ((m - d) / d) * 5; px += dx * f - dz * f * 0.7; pz += dz * f + dx * f * 0.7; }
      }
      const nx = a.x + clamp(px, -1, 1) * dt * 0.95, nz = a.z + clamp(pz, -1, 1) * dt * 0.95;
      if (this.nav.ok(nx, nz) && Math.abs(walkY(nx, nz) - walkY(a.x, a.z)) < 0.3) { a.body.x = nx; a.body.z = nz; }
    }
  }

  update(real: number) {
    const dt = real * this.speed;
    this.time += dt;
    if (dt > 0) {
      const was = this.hour;
      this.hour += dt / 15;
      if (this.hour >= 24) { this.hour -= 24; this.day++; this.emit('day', { day: this.day }); }
      if (was < 6 && this.hour >= 6) this.payday();
      this.scandal = Math.max(0, this.scandal - dt / 90);
      const L = this.legit(), kinds = new Set(L.map((b) => b.type)).size;
      const avg = L.length ? L.reduce((s, b) => s + b.level, 0) / L.length : 0;
      this.rating = damp(this.rating, clamp(1.3 + kinds * 0.42 + avg * 0.38 + Math.min(0.6, L.length * 0.07) - this.scandal - (this.heat > 60 ? 0.5 : 0), 1, 5), 0.2, dt);

      if ((this.spawnT -= dt) <= 0) { this.spawnT = 0.55; if (this.roaming() < this.targetCrowd()) this.spawnTourist(); }
      for (const t of this.tourists) this.updateTourist(t, dt);
      if (this.roaming() > this.targetCrowd() + 6 && Math.random() < dt * 0.8) { const t = pick(this.tourists); if (t.state === 'stroll' || t.state === 'pause') this.leave(t); }
      this.tourists = this.tourists.filter((t) => { if (t.gone) { this.release(t); this.remove(t); } return !t.gone; });
      for (const b of this.buildings) {
        if (DEFS[b.type].legit) this.serveBuilding(b, dt);
        b.staff.forEach((s, i) => { if (s.fixedY === null && s.step(dt)) this.station(b, s, i); });
      }
      for (const r of this.runners) this.updateRunner(r, dt);
      this.updateBuyers(dt);
      if (this.raw > 0 && this.rawCap) {
        this.process += dt * this.of('stash').reduce((s, b) => s + b.level, 0);
        if (this.process > 13) { this.process = 0; this.raw--; this.packs += 2; }
      }
      for (const a of this.leaving) if (a.step(dt)) this.remove(a);
      this.leaving = this.leaving.filter((a) => !a.gone);
      this.launder(dt);
      this.crime.update(dt);
      this.events.update(dt);
      for (const f of this.features) f.update?.(dt);
      this.separate(dt, [...this.tourists, ...this.runners, ...this.enforcers, ...this.buyers, ...this.events.actors()]);
      this.updateSmoke(dt);
      this.world.update(dt);
      this.people.update(dt);
    }
    for (const f of this.features) f.frame?.(real);
    this.pileMeshes.forEach((m, i) => (m.visible = i < this.pile));
    for (const b of this.buildings) {
      if (b.pop > 0) { b.pop = Math.max(0, b.pop - real * 2.2); const s = 1 + Math.sin(b.pop * Math.PI * 2) * 0.05 * b.pop; b.node.scale.set(1 / s, s * (1 - b.pop * b.pop * 0.35), 1 / s); }
      b.model.group.traverse((o) => { if (o.name === 'skybeam') { o.visible = this.env.night > 0.4; o.rotation.set(Math.sin(this.time * 0.6 + o.userData.phase) * 0.45, 0, Math.cos(this.time * 0.47) * 0.45 * o.userData.phase); } });
    }
  }
}
export { TYPES, DEFS };
