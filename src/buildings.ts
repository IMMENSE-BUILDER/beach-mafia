import * as THREE from 'three';
import { Kit, signMesh } from './kit';
import type { Lamp } from './env';
import type { Mats } from './materials';
import * as P from './props';
import { jetski } from './vehicles';
import { arcade, casino, counterfeit, hotel, icecream, lookout } from './businesses';

export type BType = 'tiki' | 'cabana' | 'jetski' | 'seafood' | 'nightclub' | 'dock' | 'stash' | 'security'
  | 'icecream' | 'arcade' | 'hotel' | 'casino' | 'counterfeit' | 'lookout';
export type Zone = 'beach' | 'boardwalk' | 'pier' | 'alley';
export type SpotPose = 'sit' | 'lounge' | 'stand' | 'dance';
export interface Spot { x: number; y: number; z: number; ry: number; pose: SpotPose }
export interface Model {
  group: THREE.Group;
  lamps: Lamp[];
  spots: Spot[];
  staff: { x: number; y: number; z: number; ry: number }[];
  smoke: [number, number, number][];
  height: number;
}

export interface BDef {
  name: string; blurb: string; w: number; d: number; zones: Zone[]; legit: boolean;
  cost: number; upgrade: [number, number]; price: number; launder: number; need: string; needText: string;
  /** Half-height in metres of the build card photo. */
  view?: number;
}

/** `launder` is dollars washed per dollar of real sales on the Balanced setting. */
export const DEFS: Record<BType, BDef> = {
  icecream: { name: 'Ice Cream Parlor', blurb: 'Cheap to open. Sells most on hot afternoons and shuts at night.', w: 6, d: 6, zones: ['beach', 'boardwalk', 'pier'], legit: true, cost: 2200, upgrade: [3200, 7000], price: 30, launder: 0.7, need: 'treat', needText: 'Ice cream', view: 4.6 },
  tiki: { name: 'Tiki Cocktail Bar', blurb: 'Draws thirsty crowds all day and peaks at sunset.', w: 8, d: 8, zones: ['beach', 'boardwalk', 'pier'], legit: true, cost: 4000, upgrade: [5500, 12000], price: 54, launder: 1.0, need: 'thirst', needText: 'Drinks' },
  cabana: { name: 'VIP Beach Cabanas', blurb: 'High ticket price that attracts wealthy tourists.', w: 12, d: 8, zones: ['beach'], legit: true, cost: 5500, upgrade: [7000, 15000], price: 130, launder: 0.6, need: 'sun', needText: 'Sunbathing' },
  jetski: { name: 'Jet-Ski & Surf Shack', blurb: 'Raises beach appeal and puts rentals on the water.', w: 8, d: 8, zones: ['beach'], legit: true, cost: 4800, upgrade: [6000, 13000], price: 80, launder: 1.0, need: 'fun', needText: 'Water sports' },
  seafood: { name: 'Coastal Seafood Grill', blurb: 'Steady, high-volume clean sales.', w: 10, d: 8, zones: ['boardwalk', 'pier'], legit: true, cost: 7500, upgrade: [9000, 18000], price: 72, launder: 0.9, need: 'food', needText: 'Food' },
  arcade: { name: 'Arcade', blurb: 'Busy from noon until late, and strongest in the evening.', w: 10, d: 8, zones: ['boardwalk', 'pier'], legit: true, cost: 6500, upgrade: [8000, 17000], price: 58, launder: 1.1, need: 'fun', needText: 'Games' },
  nightclub: { name: 'Boardwalk Nightclub', blurb: 'Peaks after dark, with the highest laundering capacity.', w: 14, d: 10, zones: ['boardwalk'], legit: true, cost: 16000, upgrade: [20000, 42000], price: 95, launder: 2.0, need: 'nightlife', needText: 'Nightlife' },
  hotel: { name: 'Beachfront Hotel', blurb: 'Guests check in from 15:00, stay the night and pay every hour. The pool sells day passes.', w: 12, d: 12, zones: ['boardwalk', 'beach'], legit: true, cost: 20000, upgrade: [24000, 48000], price: 190, launder: 0.7, need: 'rest', needText: 'A room', view: 8.2 },
  casino: { name: 'Casino', blurb: 'Launders more than any other front, but adds heat while it washes. Jackpots cost you.', w: 12, d: 10, zones: ['boardwalk'], legit: true, cost: 26000, upgrade: [32000, 65000], price: 150, launder: 3.0, need: 'luck', needText: 'Gambling', view: 7 },
  dock: { name: 'Smuggling Pier Dock', blurb: 'More runners, bigger drops and a faster speedboat.', w: 10, d: 8, zones: ['pier'], legit: false, cost: 4500, upgrade: [8000, 16000], price: 0, launder: 0, need: '', needText: '' },
  stash: { name: 'Backroom Stash House', blurb: 'Turns raw crates into VIP packages and hides them from raids.', w: 10, d: 8, zones: ['alley'], legit: false, cost: 3500, upgrade: [8000, 17000], price: 0, launder: 0, need: '', needText: '' },
  security: { name: 'Security Office', blurb: 'Widens turf protection and houses more enforcers.', w: 8, d: 8, zones: ['alley', 'boardwalk'], legit: false, cost: 3500, upgrade: [6000, 14000], price: 0, launder: 0, need: '', needText: '' },
  counterfeit: { name: 'Counterfeit Workshop', blurb: 'Prints dirty cash around the clock and adds a little heat. Pause it before a raid.', w: 8, d: 8, zones: ['alley'], legit: false, cost: 5500, upgrade: [9000, 18000], price: 0, launder: 0, need: '', needText: '' },
  lookout: { name: 'Lookout Tower', blurb: 'Spots rivals and raids early and slows heat gain. Only your best tower counts.', w: 6, d: 6, zones: ['beach', 'boardwalk'], legit: false, cost: 3000, upgrade: [5000, 11000], price: 0, launder: 0, need: '', needText: '', view: 6 },
};
export const TYPES = Object.keys(DEFS) as BType[];

export class Site {
  k = new Kit();
  extra: THREE.Object3D[] = [];
  lamps: Lamp[] = [];
  spots: Spot[] = [];
  staff: Model['staff'] = [];
  smoke: [number, number, number][] = [];
  sign(text: string, w: number, h: number, color: string, x: number, y: number, z: number, ry = 0, rx = 0, o: Parameters<typeof signMesh>[4] = {}) {
    const m = signMesh(text, w, h, color, o);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0, 'YXZ');
    this.extra.push(m);
    this.k.box('plain', w + 0.12, h + 0.12, 0.09, x - Math.sin(ry) * 0.06, y, z - Math.cos(ry) * 0.06, 0x2a1c14, { ry, rx });
  }
  lamp(x: number, z: number, r: number, c: string, i = 1) { this.lamps.push({ x, z, r, c, i }); }
  spot(x: number, y: number, z: number, ry: number, pose: SpotPose) { this.spots.push({ x, y, z, ry, pose }); }
  /** Raised timber platform that hides the slope underneath. */
  platform(w: number, d: number, y: number, c = 0xffffff) {
    this.k.box('deck', w, 0.16, d, 0, y - 0.08, 0, c, { grain: 'x' });
    this.k.box('wood', w - 0.06, 1.5, d - 0.06, 0, y - 0.9, 0, 0x8a6242);
    for (const s of [-1, 1]) {
      this.k.box('wood', w + 0.08, 0.2, 0.08, 0, y - 0.11, (s * d) / 2, 0x9a6e48);
      this.k.box('wood', 0.08, 0.2, d + 0.08, (s * w) / 2, y - 0.11, 0, 0x9a6e48);
    }
  }
  neonStrip(x: number, y: number, z: number, w: number, d: number, c: number, h = 0.08) {
    this.k.box('neon', w, h, d, x, y, z, c);
  }
  done(mats: Mats, height: number): Model {
    const group = this.k.build(mats);
    for (const e of this.extra) group.add(e);
    return { group, lamps: this.lamps, spots: this.spots, staff: this.staff, smoke: this.smoke, height };
  }
}

const WARM = '#ffb460';

export function palmNeon(k: Kit, x: number, y: number, z: number, s = 1) {
  const g = 0x2cff8a;
  k.beam('neon', [x, y, z], [x + 0.12 * s, y + 1.2 * s, z], 0.05 * s, 0xffb040);
  for (let i = 0; i < 7; i++) {
    const a = -0.35 + (i / 6) * (Math.PI + 0.7), mx = x + 0.12 * s + Math.cos(a) * 0.45 * s, my = y + (1.24 + Math.sin(a) * 0.36) * s;
    k.beam('neon', [x + 0.12 * s, y + 1.2 * s, z], [mx, my, z], 0.035 * s, g);
    k.beam('neon', [mx, my, z], [x + 0.12 * s + Math.cos(a) * 0.8 * s, y + (1.12 + Math.sin(a) * 0.22) * s, z], 0.03 * s, g);
  }
}

function flamingoNeon(k: Kit, x: number, y: number, z: number, s = 1) {
  const c = 0xff3f9a, pts: [number, number][] = [[-0.6, 1.1], [-0.2, 0.9], [0.25, 1.0], [0.42, 1.3], [0.2, 1.62], [0.12, 1.95], [0.34, 2.2], [0.58, 2.1], [0.66, 1.88]];
  for (let i = 1; i < pts.length; i++) k.beam('neon', [x + pts[i - 1][0] * s, y + pts[i - 1][1] * s, z], [x + pts[i][0] * s, y + pts[i][1] * s, z], 0.05 * s, c);
  k.beam('neon', [x - 0.6 * s, y + 1.1 * s, z], [x - 0.1 * s, y + 1.36 * s, z], 0.05 * s, c);
  k.beam('neon', [x - 0.1 * s, y + 1.36 * s, z], [x + 0.42 * s, y + 1.3 * s, z], 0.05 * s, c);
  k.beam('neon', [x + 0.02 * s, y + 0.93 * s, z], [x + 0.02 * s, y, z], 0.035 * s, 0xffa0c8);
  k.beam('neon', [x + 0.02 * s, y + 0.5 * s, z], [x + 0.32 * s, y + 0.72 * s, z], 0.035 * s, 0xffa0c8);
}

function backBar(k: Kit, x: number, y: number, z: number, w: number) {
  k.box('wood', w, 1.9, 0.32, x, y + 0.95, z, 0x6a452c);
  const cs = [0xd8862a, 0x3a8a4a, 0xc23a3a, 0xe8d27a, 0x3a6ab0, 0xf0e8da];
  for (let r = 0; r < 3; r++) {
    k.box('wood', w + 0.06, 0.05, 0.26, x, y + 0.9 + r * 0.42, z + 0.26, 0xb8865a);
    for (let i = 0; i < w / 0.19 - 1; i++) k.cyl('glass', 0.032, 0.048, 0.25, x - w / 2 + 0.16 + i * 0.19, y + 1.05 + r * 0.42, z + 0.27, cs[(i * 5 + r * 2) % 6], { seg: 6 });
  }
}

function tiki(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.34;
  s.platform(7.9, 7.9, y);
  const cz = -0.7, W = 5.6, D = 3.6;
  for (const [w, d, x, z] of [[W, 0.5, 0, cz + D / 2], [0.5, D, -W / 2, cz], [0.5, D, W / 2, cz]]) {
    k.box('wood', w, 1.0, d, x, y + 0.5, z, 0xa8703f);
    k.box('wood', w + 0.22, 0.08, d + 0.28, x, y + 1.06, z, 0xd8a468);
    for (let i = 0; i < Math.max(w, d) / 0.3; i++)
      k.cyl('wood', 0.055, 0.055, 1, w > d ? x - w / 2 + 0.15 + i * 0.3 : x + Math.sign(x) * 0.27, y + 0.5, w > d ? z + 0.27 : z - d / 2 + 0.15 + i * 0.3, i % 2 ? 0xd8b070 : 0xb98a4c, { seg: 6 });
  }
  backBar(k, 0, y, cz - D / 2 + 0.2, 4.2);
  for (let i = 0; i < 7; i++) k.cyl('glass', 0.05, 0.04, 0.16, -2.2 + i * 0.7, y + 1.18, cz + D / 2 + 0.05 * (i % 3), [0xff9a3a, 0xff5a7a, 0x6ad8c0][i % 3], { seg: 7 });
  const rw = 7.6, rd = 6, ry = y + 2.75;
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    k.cyl('wood', 0.1, 0.13, 2.9, i * 3.1, y + 1.45, cz + j * 2.25, 0x8f6238);
    k.beam('wood', [i * 3.1, y + 2, cz + j * 2.25], [i * 2.3, y + 2.75, cz + j * 2.25], 0.06, 0x8f6238);
  }
  k.at(0, 0, cz, 0, () => {
    k.thatchRoof(rw, rd, ry, 2.0, 3.2);
    for (const j of [-1, 1]) k.beam('wood', [-3.5, ry + 0.12, j * 2.5], [3.5, ry + 0.12, j * 2.5], 0.08, 0x8f6238);
    if (L >= 2) k.at(0, 0.95, 0, 0, () => k.thatchRoof(4.6, 3.6, ry + 0.95, 1.35, 1.8, 1.08));
    k.bulbs([-3.6, ry - 0.02, 2.95], [3.6, ry - 0.02, 2.95], 16, 0.12);
    k.bulbs([-3.75, ry - 0.02, -2.9], [-3.75, ry - 0.02, 2.95], 13, 0.12);
    k.bulbs([3.75, ry - 0.02, -2.9], [3.75, ry - 0.02, 2.95], 13, 0.12);
  });
  s.sign('TIKI BAR', 2.7, 0.72, '#ffb23e', 0, ry + 0.62, cz + 3.08, 0, -0.18, { bg: '#4a2a16' });
  s.sign('TIKI BAR', 2.2, 0.6, '#ffb23e', -3.86, ry + 0.55, cz, -Math.PI / 2, -0.12, { bg: '#4a2a16' });
  for (let i = 0; i < 5; i++) {
    P.stool(k, -2.1 + i * 1.05, cz + D / 2 + 0.75, y);
    s.spot(-2.1 + i * 1.05, y + 0.76, cz + D / 2 + 0.75, Math.PI, 'sit');
  }
  for (let i = 0; i < 3; i++) for (const e of [-1, 1]) {
    P.stool(k, e * (W / 2 + 0.75), cz - 1 + i * 1.05, y);
    s.spot(e * (W / 2 + 0.75), y + 0.76, cz - 1 + i * 1.05, e * -Math.PI / 2, 'sit');
  }
  s.staff.push({ x: 0.9, y, z: cz + 0.7, ry: 0 }, { x: -1.4, y, z: cz + 0.6, ry: 0 }, { x: 0, y, z: cz - 0.4, ry: 0.4 }, { x: 2, y, z: cz, ry: 1.2 });
  P.torch(k, -3.7, y, 3.6);
  P.torch(k, 3.7, y, 3.6);
  P.pot(k, -3.4, y, -3.5, 1, 4);
  P.pot(k, 3.4, y, -3.5, 1.1, 5);
  P.surfboard(k, 3.62, y, 1.9, Math.PI / 2, 0xf0b030, 0xd84a3a);
  s.lamp(0, cz, 9, WARM, 1);
  s.lamp(0, 3, 7, '#ff9440', 0.8);
  if (L >= 2) {
    for (const e of [-1, 1]) {
      k.bulbs([e * 3.9, y + 3.2, 3.8], [e * 1.2, ry, cz + 2.9], 9, 0.35);
      k.cyl('wood', 0.06, 0.08, 3.2, e * 3.85, y + 1.6, 3.8, 0x7a5230);
      P.surfboard(k, e * 3.3, y, 3.2, e * 0.4, e > 0 ? 0x3aa8b8 : 0xe8e0d0, 0xe85a3a, 0.05, 1.9);
    }
    k.cyl('glow', 0.18, 0.18, 0.3, 0, ry - 0.35, cz, 0xffb050);
  }
  if (L >= 3) {
    for (const e of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        k.cyl('wood', 0.3, 0.34, 0.72, e * 2.2, y + 0.36 + i * 0.72, 3.75, [0xb0703a, 0x8a4e2a, 0xc08a4a][i], { seg: 8 });
        for (const q of [-0.12, 0.12]) k.box('glow', 0.09, 0.09, 0.05, e * 2.2 + q, y + 0.48 + i * 0.72, 4.05, 0xffc050);
        k.box('plain', 0.3, 0.09, 0.05, e * 2.2, y + 0.2 + i * 0.72, 4.05, 0xf4ead0);
      }
    }
    flamingoNeon(k, -1.7, ry + 0.75, cz + 2.55, 0.85);
    palmNeon(k, 2.1, ry + 0.75, cz + 2.55, 1.15);
    s.lamp(0, 2, 9, '#ff5aa0', 0.5);
  }
  return s.done(mats, L >= 2 ? 6.4 : 5.4);
}

function cabana(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.26, n = L >= 2 ? 3 : 2;
  s.platform(11.9, 7.9, y, 0xf4e6d2);
  const cloth = L >= 3 ? 0xf3dba6 : 0xfaf6ec;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 3.9, z = -2.1;
    k.at(x, y, z, 0, () => {
      for (const a of [-1.35, 1.35]) for (const b of [-1.25, 1.25]) {
        k.box('wood', 0.13, 2.4, 0.13, a, 1.2, b, 0xd0a878);
        k.box('cloth', 0.3, 2.2, 0.26, a * 0.98, 1.22, b * 0.98, cloth);
      }
      for (const b of [-1.25, 1.25]) k.box('wood', 2.85, 0.14, 0.13, 0, 2.4, b, 0xd0a878);
      for (const a of [-1.35, 1.35]) k.box('wood', 0.13, 0.14, 2.6, a, 2.4, 0, 0xd0a878);
      const e = 1.62, f = 1.52;
      const A: [number, number, number][] = [[-e, 2.42, f], [e, 2.42, f], [e, 2.42, -f], [-e, 2.42, -f]];
      for (let j = 0; j < 4; j++) {
        k.quad('cloth', [A[j], A[(j + 1) % 4], [0, 3.5, 0], [0, 3.5, 0]], [0, 0, 1, 0], cloth);
        const a = A[j], b = A[(j + 1) % 4];
        k.quad('cloth', [[a[0], 2.18, a[2]], [b[0], 2.18, b[2]], b, a], [0, 0, 1, 0], cloth);
      }
      k.quad('cloth', [[-1.3, 0.1, -1.24], [1.3, 0.1, -1.24], [1.3, 2.4, -1.24], [-1.3, 2.4, -1.24]], [0, 0, 1, 0], cloth);
      k.box('wood', 2.2, 0.26, 1.9, 0, 0.16, -0.1, 0xb98a5e);
      k.box('plain', 2.1, 0.22, 1.8, 0, 0.4, -0.1, 0xfdfaf2);
      for (const q of [-0.65, 0, 0.65]) k.box('plain', 0.5, 0.32, 0.16, q, 0.66, -0.85, [0x3aa0a8, 0xf0c060, 0xe8765a][Math.round(q / 0.65) + 1], { rx: -0.3 });
      k.sphere('glow', 0.13, 0, 2.2, 0, 0xffc070, 1.2, 8);
    });
    s.spot(x - 0.5, y + 0.54, z + 0.05, 0, 'lounge');
    s.spot(x + 0.5, y + 0.54, z + 0.05, 0, 'lounge');
    s.lamp(x, z, 6, WARM, 0.8);
  }
  const pool = L >= 3;
  const beds = pool ? [-5, -3.7, 3.7, 5] : [-4.8, -3.4, -1.1, 0.3, 2.9, 4.3];
  beds.forEach((x, i) => {
    P.sunbed(k, x, y, 2, 0, i % 2 ? 0xf8f2e4 : 0xe6f1ef);
    s.spot(x, y + 0.42, 2.05, 0, 'lounge');
    if (i % 2 === 0) P.umbrella(k, x + 0.68, y, 1.4, [0xf4c542, 0xe8604a, 0x3c9ab4][(i / 2) % 3], 0xfffaf0);
  });
  if (pool) {
    k.box('concrete', 5.2, 0.2, 3.2, 0, y + 0.06, 1.9, 0xf0e8d8);
    k.box('glass', 4.6, 0.06, 2.6, 0, y + 0.15, 1.9, 0x2ac4cc);
    k.box('window', 4.4, 0.02, 2.4, 0, y + 0.2, 1.9, 0x1a8a9a);
    s.lamp(0, 2, 5, '#3ad8e0', 0.8);
  }
  for (const x of [-5.6, 5.6]) { P.pot(k, x, y, -3.4, 1.2, 9 + x); P.torch(k, x, y, 3.5, 1.7); s.lamp(x, 3.5, 5, '#ff9440', 0.8); }
  s.staff.push({ x: 2, y, z: 0.1, ry: 0 }, { x: -2, y, z: 0.1, ry: 0 }, { x: 5.4, y, z: 0, ry: -0.6 }, { x: -5.4, y, z: 0, ry: 0.6 });
  s.sign('VIP', 0.9, 0.5, '#ffd36a', 0, y + 1.2, 3.8, 0, 0, { bg: '#16242c' });
  k.cyl('wood', 0.04, 0.04, 1.2, 0, y + 0.6, 3.7, 0x8a6238);
  return s.done(mats, 3.9);
}

function jetskiShack(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.3;
  s.platform(7.8, 4.4, y);
  const z = -1, cl = 0x6fc0c4;
  k.box('painted', 5.4, 2.5, 0.12, 0, y + 1.25, z - 1.1, cl);
  for (const e of [-1, 1]) k.box('painted', 0.12, 2.5, 2.4, e * 2.7, y + 1.25, z + 0.1, cl);
  k.box('painted', 5.4, 1, 0.12, 0, y + 0.5, z + 1.3, 0xf6f0e0);
  k.box('wood', 5.7, 0.08, 0.6, 0, y + 1.04, z + 1.38, 0xd8a468);
  k.box('painted', 5.5, 0.5, 0.12, 0, y + 2.4, z + 1.3, cl);
  k.at(0, 0, z + 0.1, 0, () => k.thatchRoof(6.6, 3.9, y + 2.6, 1.5, 5.4));
  P.awning(k, 5.6, 1.2, 0, y + 2.35, z + 1.38, 0x2f9fc0, 0xfaf6ee);
  s.sign('SURF & JET-SKI', 3.6, 0.6, '#6af0ff', 0, y + 3.05, z + 2.2, 0, -0.35, { bg: '#143240' });
  s.sign('RENTALS', 1.8, 0.5, '#6af0ff', -2.8, y + 1.7, z + 0.1, -Math.PI / 2, 0, { bg: '#143240' });
  const boards = [0xf2c230, 0x3aa8c8, 0xe85a4a, 0xf4f0e4, 0x54b06a];
  for (let i = 0; i < 3 + L; i++) P.surfboard(k, 3.35, y, -1.95 + i * 0.52, Math.PI / 2, boards[i % 5], boards[(i + 2) % 5], 0.14);
  for (let i = 0; i < 2; i++) P.surfboard(k, -3.4, y, -1.6 + i * 0.6, -Math.PI / 2, boards[(i + 1) % 5], 0xffffff, 0.14);
  const cs = [0x2468c8, 0xf0c020, 0x18a890, 0xd83a3a];
  for (let i = 0; i < 2 + L; i++) {
    const j = jetski(mats, cs[i % 4]);
    j.position.set(-2.9 + i * 1.5, 0.35, 2.95);
    j.rotation.y = 0.25;
    s.extra.push(j);
  }
  k.box('plain', 0.5, 0.5, 0.35, 1.8, y + 1.33, z + 1.3, 0xe8743a);
  s.staff.push({ x: 0.6, y, z: z + 0.6, ry: 0 }, { x: -1.2, y, z: z + 0.6, ry: 0 }, { x: 3.2, y: 0.1, z: 2.4, ry: -0.8 }, { x: -3.4, y: 0.1, z: 2.4, ry: 0.8 });
  P.torch(k, -3.7, y, 1.9);
  s.lamp(0, 0.6, 8, WARM, 0.9);
  if (L >= 2) {
    k.bulbs([-3.3, y + 2.6, z + 2.1], [3.3, y + 2.6, z + 2.1], 15, 0.18);
    P.umbrella(k, 3.3, 0, 2.6, 0x2f9fc0, 0xffffff);
  }
  if (L >= 3) {
    k.box('painted', 2.6, 1.7, 2.2, -1.2, y + 4.3, z + 0.1, 0xf6f0e0);
    P.windowPane(k, -1.2, y + 4.4, z + 1.24, 0, 1.5, 0.8);
    P.windowPane(k, -2.54, y + 4.4, z + 0.1, -Math.PI / 2, 1.2, 0.8);
    k.at(-1.2, 0, z + 0.1, 0, () => k.thatchRoof(3.4, 3, y + 5.1, 1.2, 1.4));
    k.cyl('wood', 0.04, 0.05, 2.2, 1.8, y + 5, z, 0xd8c8a8);
    k.quad('cloth', [[1.8, y + 5.4, z], [3.1, y + 5.4, z], [3.1, y + 6.05, z], [1.8, y + 6.05, z]], [0, 0, 1, 1], 0xe84a3a);
  }
  return s.done(mats, L >= 3 ? 6.6 : 4.6);
}

function seafood(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.14, z = -1.6;
  k.box('deck', 9.9, 0.14, 7.9, 0, y - 0.07, 0, 0xd8c8b8, { grain: 'x' });
  const blue = 0x5fa3b0;
  k.box('painted', 6.8, 2.9, 0.14, 0, y + 1.45, z - 1.9, blue);
  for (const e of [-1, 1]) {
    k.box('painted', 0.14, 2.9, 1.5, e * 3.4, y + 1.45, z - 1.15, blue);
    k.box('painted', 0.14, 1.05, 2.4, e * 3.4, y + 0.52, z + 0.7, 0xf0e8d8);
    k.box('wood', 0.5, 0.08, 2.6, e * 3.42, y + 1.09, z + 0.7, 0xd8a468);
    for (const q of [1.85]) k.box('wood', 0.16, 2.9, 0.16, e * 3.4, y + 1.45, z + q, 0x7a5434);
  }
  k.box('painted', 6.8, 1.05, 0.14, 0, y + 0.52, z + 1.9, 0xf0e8d8);
  k.box('wood', 7.1, 0.08, 0.62, 0, y + 1.09, z + 1.98, 0xd8a468);
  k.box('metal', 5.4, 0.95, 0.75, 0, y + 0.48, z - 1.2, 0xc8ccd0);
  k.box('glow', 2.2, 0.05, 0.5, -1, y + 0.98, z - 1.2, 0xd2421a);
  for (let i = 0; i < 6; i++) k.box('metal', 0.04, 0.03, 0.6, -1.9 + i * 0.36, y + 1.02, z - 1.2, 0x1c1e20);
  k.box('metal', 1.4, 0.6, 0.9, -1, y + 2.5, z - 1.25, 0x9aa0a4);
  k.cyl('metal', 0.2, 0.2, 2.4, -1, y + 4, z - 1.3, 0x8a9094);
  for (let i = 0; i < 6; i++) k.sphere('plain', 0.11, -2.6 + i * 1.05, y + 1.17, z + 1.95, [0xe06a3a, 0xf0ead8, 0xd84838][i % 3], 0.6, 7);
  const half = 2.75, rh = 1.55, sl = Math.hypot(half, rh), an = Math.atan2(rh, half);
  for (const e of [-1, 1]) k.box('metalRoof', 7.9, 0.09, sl + 0.1, 0, y + 2.95 + rh / 2, z + (e * half) / 2, 0x9fb4bc, { rx: e * an });
  for (const e of [-1, 1]) {
    k.quad('painted', e > 0
      ? [[3.4, y + 2.9, z + 2], [3.4, y + 2.9, z - 2], [3.4, y + 4.05, z], [3.4, y + 4.05, z]]
      : [[-3.4, y + 2.9, z - 2], [-3.4, y + 2.9, z + 2], [-3.4, y + 4.05, z], [-3.4, y + 4.05, z]], [0, 0, 2, 0.8], blue);
  }
  s.sign('SEAFOOD GRILL', 4.4, 0.85, '#ff5a3c', 0, y + 3.45, z + 2.62, 0, -0.1, { bg: '#1c2a30' });
  s.sign('SEAFOOD', 2.4, 0.6, '#ff5a3c', -3.5, y + 3.15, z, -Math.PI / 2, 0, { bg: '#1c2a30' });
  k.bulbs([-3.9, y + 2.95, z + 2.7], [3.9, y + 2.95, z + 2.7], 17, 0.16);
  // Barrel grills at the side.
  for (const gx of [-4.3]) for (const gz of [-0.4, 0.8]) {
    k.cyl('metal', 0.3, 0.3, 1, gx, y + 0.75, gz, 0x26282a, { rz: Math.PI / 2, seg: 12 });
    k.box('glow', 0.8, 0.03, 0.4, gx, y + 1.0, gz, 0xe04a18);
    for (const q of [-0.35, 0.35]) k.box('metal', 0.05, 0.6, 0.4, gx + q, y + 0.3, gz, 0x26282a);
    s.smoke.push([gx, y + 1.2, gz]);
  }
  s.smoke.push([-1, y + 5.2, z - 1.3]);
  for (const [tx, tz] of [[2.1, 2.7], [-1.7, 2.9]] as const) {
    P.picnic(k, tx, tz, 0, y);
    for (const e of [-1, 1]) for (const q of [-0.5, 0.5]) s.spot(tx + q, y + 0.47, tz + e * 0.72, e > 0 ? Math.PI : 0, 'sit');
  }
  for (const pz of [-0.7, 0.4]) { P.stool(k, 4.3, pz - 1.0, y); s.spot(4.3, y + 0.76, pz - 1.0, -Math.PI / 2, 'sit'); }
  s.staff.push({ x: 0.6, y, z: z + 1.2, ry: 0 }, { x: -1, y, z: z - 0.4, ry: Math.PI }, { x: -4.3, y, z: 0.2, ry: 0 }, { x: 2.2, y, z: z + 1, ry: 0 });
  P.pot(k, 4.5, y, 3.5, 1.1, 14);
  P.pot(k, -4.5, y, 3.5, 1.1, 15);
  s.lamp(0, z + 0.6, 9, WARM, 1);
  s.lamp(0, 3, 7, '#ff8a50', 0.7);
  if (L >= 2) {
    P.awning(k, 7, 1.4, 0, y + 2.75, z + 2, 0xd8462f, 0xfaf4e8, 0.4);
    for (const e of [-1, 1]) { k.cyl('wood', 0.06, 0.08, 3.4, e * 4.75, y + 1.7, 3.8, 0x7a5230); k.bulbs([e * 4.75, y + 3.4, 3.8], [e * 3.9, y + 2.95, z + 2.7], 7, 0.25); }
    k.bulbs([-4.75, y + 3.4, 3.8], [4.75, y + 3.4, 3.8], 20, 0.6);
  }
  if (L >= 3) {
    const by = y + 4.9;
    k.at(1.7, 0, z, 0, () => {
      k.box('painted', 3, 1.8, 2.6, 0, by - 0.5, 0, 0xf0e8d8);
      P.windowPane(k, 0, by - 0.4, 1.34, 0, 2, 0.8);
      P.windowPane(k, 1.54, by - 0.4, 0, Math.PI / 2, 1.6, 0.8);
      for (const e of [-1, 1]) k.box('metalRoof', 3.6, 0.08, 1.85, 0, by + 0.75, e * 0.8, 0x9fb4bc, { rx: e * 0.5 });
    });
    const cx = -1.9, cy = y + 4.75, c = 0xff4a2a, cz = z + 0.9;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283;
      k.beam('neon', [cx + Math.cos(a) * 0.8, cy + Math.sin(a) * 0.5, cz], [cx + Math.cos(b) * 0.8, cy + Math.sin(b) * 0.5, cz], 0.05, c);
    }
    for (const e of [-1, 1]) {
      k.beam('neon', [cx + e * 0.7, cy + 0.25, cz], [cx + e * 1.25, cy + 0.6, cz], 0.05, c);
      k.beam('neon', [cx + e * 1.25, cy + 0.6, cz], [cx + e * 1.0, cy + 1.05, cz], 0.07, c);
      for (let i = 0; i < 3; i++) k.beam('neon', [cx + e * 0.7, cy - 0.1 - i * 0.12, cz], [cx + e * 1.3, cy - 0.3 - i * 0.2, cz], 0.035, c);
      k.sphere('neon', 0.08, cx + e * 0.25, cy + 0.65, cz, 0xffffff, 1, 6);
    }
    s.lamp(-2, 1, 8, '#ff5030', 0.6);
  }
  return s.done(mats, L >= 3 ? 6.4 : 5);
}

function nightclub(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.12, wall = 0x5b4a78, dark = 0x2c2540, pink = 0xff2f92, cyan = 0x27e0ff;
  k.box('concrete', 13.9, 0.14, 9.9, 0, y - 0.07, 0, 0x9a92a8);
  const H = 4.4, zc = -1.1, D = 6.8, W = 12.6;
  k.box('stucco', W - 2, H, D, 0, y + H / 2, zc, wall);
  k.box('stucco', W, H, D - 2, 0, y + H / 2, zc, wall);
  for (const e of [-1, 1]) for (const j of [-1, 1]) k.cyl('stucco', 1, 1, H, e * (W / 2 - 1), y + H / 2, zc + j * (D / 2 - 1), wall, { seg: 20 });
  k.box('stucco', W - 2, 0.35, D - 0.3, 0, y + H + 0.1, zc, dark);
  k.box('concrete', W - 2.6, 0.06, D - 0.9, 0, y + H + 0.29, zc, 0x6a6474);
  const rim = (h: number, c: number, o = 0.06) => {
    for (const j of [-1, 1]) s.neonStrip(0, y + h, zc + j * (D / 2 + o), W - 2, 0.07, c);
    for (const e of [-1, 1]) s.neonStrip(e * (W / 2 + o), y + h, zc, 0.07, D - 2, c);
    for (const e of [-1, 1]) for (const j of [-1, 1]) {
      const g = new THREE.TorusGeometry(1.06, 0.045, 5, 8, Math.PI / 2);
      g.rotateX(Math.PI / 2);
      g.rotateY(e > 0 ? (j > 0 ? 0 : Math.PI / 2) : j > 0 ? -Math.PI / 2 : Math.PI);
      k.add('neon', g, e * (W / 2 - 1), y + h, zc + j * (D / 2 - 1), c);
    }
  };
  rim(H - 0.1, pink);
  rim(2.95, cyan);
  if (L >= 2) rim(0.35, 0x9a4aff);
  // Canopy, central fin and doors.
  const fz = zc + D / 2;
  k.box('stucco', 5.4, 0.3, 1.9, 0, y + 2.75, fz + 0.8, dark);
  k.box('neon', 5.5, 0.08, 0.06, 0, y + 2.75, fz + 1.78, pink);
  for (const e of [-1, 1]) { k.box('neon', 0.06, 0.08, 1.9, e * 2.74, y + 2.75, fz + 0.8, pink); k.cyl('chrome', 0.07, 0.07, 2.6, e * 2.4, y + 1.3, fz + 1.55); }
  for (let i = 0; i < 8; i++) k.sphere('glow', 0.07, -2.2 + i * 0.63, y + 2.57, fz + 1.2, 0xffd8a0, 1, 6);
  k.box('plain', 2.8, 2.4, 0.1, 0, y + 1.2, fz + 0.03, 0x120c1a);
  for (const e of [-1, 1]) { k.box('glass', 1.2, 2.2, 0.08, e * 0.66, y + 1.12, fz + 0.07, 0x3a1a4a); k.box('window', 1.1, 2.1, 0.02, e * 0.66, y + 1.12, fz + 0.12, 0xb0309a); k.cyl('chrome', 0.03, 0.03, 0.8, e * 0.16, y + 1.1, fz + 0.18); }
  for (const e of [-1, 1]) k.box('stucco', 0.5, H + 2.2, 0.6, e * 1.75, y + (H + 2.2) / 2, fz - 0.05, 0x7a5aa0);
  for (const e of [-1, 1]) k.box('neon', 0.08, 3.4, 0.08, e * 1.75, y + H + 0.45, fz + 0.3, cyan);
  k.box('stucco', 3.1, 2.7, 0.35, 0, y + H + 0.85, fz - 0.1, 0x241a34);
  s.sign('PINK\nFLAMINGO', 2.9, 1.35, '#ff5ab0', 0, y + H + 0.1, fz + 0.12, 0, 0, { bg: '#1a1026', border: false });
  flamingoNeon(k, 0, y + H + 0.85, fz + 0.18, 0.78);
  s.sign('CLUB NEON', 4.4, 0.6, '#ff8ad0', -W / 2 - 0.12, y + 3.6, zc, -Math.PI / 2, 0, { bg: '#1a1026', border: false });
  for (const e of [-1, 1]) {
    palmNeon(k, e * 3.9, y + 0.7, fz + 0.12, 1.6);
    palmNeon(k, e * 5.0, y + 0.6, fz + 0.12, 1.2);
    for (const q of [-1.6, 1.6]) P.windowPane(k, e * (W / 2 + 0.03), y + 1.6, zc + q, (e * Math.PI) / 2, 1.8, 1.1, 0xc040d0, 0x241a34);
    P.pot(k, e * 3.1, y, fz + 1.9, 1.2, 30 + e);
    s.staff.push({ x: e * 1.9, y, z: fz + 1.2, ry: 0 });
  }
  s.staff.push({ x: 3.4, y, z: fz + 0.9, ry: 0 }, { x: -3.4, y, z: fz + 0.9, ry: 0 });
  k.box('plain', 1.8, 0.02, 2.4, 0, y + 0.02, fz + 1.4, 0x9a1030);
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) {
    k.cyl('chrome', 0.03, 0.03, 0.9, e * 1.1, y + 0.45, fz + 0.5 + i * 0.95, 0xe8c060);
    k.sphere('chrome', 0.06, e * 1.1, y + 0.93, fz + 0.5 + i * 0.95, 0xe8c060, 1, 7);
    if (i) k.beam('plain', [e * 1.1, y + 0.78, fz + 0.5 + i * 0.95], [e * 1.1, y + 0.78, fz - 0.45 + i * 0.95], 0.03, 0x8a1028);
  }
  P.acUnit(k, -4.2, y + H + 0.3, zc - 1.4, 1);
  P.acUnit(k, -2.4, y + H + 0.3, zc - 1.6, 0.8);
  k.cyl('metal', 0.25, 0.25, 0.9, 4.4, y + H + 0.7, zc - 1.8, 0x8a8e92);
  for (let i = 0; i < 6; i++) s.spot(-4.6 + (i > 2 ? i + 1.4 : i) * 1.35, y, fz + 1.0, i > 2 ? -0.7 : 0.7, 'dance');
  s.lamp(0, fz + 1.4, 9, '#ff3f9c', 1);
  s.lamp(-5.5, fz + 1, 8, '#c03aff', 0.8);
  s.lamp(5.5, fz + 1, 8, '#30b8ff', 0.8);
  s.lamp(-8, zc, 7, '#ff4aa8', 0.6);
  s.lamp(8, zc, 7, '#30b8ff', 0.6);
  if (L >= 2) {
    P.railing(k, -5.2, zc + 2.6, 5.2, zc + 2.6, y + H + 0.3, 0x3a3448);
    P.railing(k, -5.6, zc - 2.4, -5.6, zc + 2.4, y + H + 0.3, 0x3a3448);
    for (const x of [2.6, 4.4]) P.roundTable(k, x, zc + 0.9, y + H + 0.3, 3, 0x7a6a8a);
    k.bulbs([-5.2, y + H + 2.6, zc - 2.5], [5.2, y + H + 2.6, zc - 2.5], 20, 0.6, 0xff9ad0);
    k.bulbs([-5.2, y + H + 2.6, zc - 2.5], [-1.8, y + H + 2, zc + 2.6], 12, 0.5, 0x9ad8ff);
    k.bulbs([5.2, y + H + 2.6, zc - 2.5], [1.8, y + H + 2, zc + 2.6], 12, 0.5, 0x9ad8ff);
    for (const e of [-1, 1]) k.cyl('metal', 0.05, 0.06, 2.4, e * 5.2, y + H + 1.4, zc - 2.5, 0x3a3448);
  }
  if (L >= 3) {
    k.box('stucco', 6.4, 2.7, 3.4, 1.6, y + H + 1.6, zc - 1.2, 0x6a5590);
    k.box('stucco', 6.8, 0.2, 3.8, 1.6, y + H + 3.05, zc - 1.2, dark);
    for (const j of [-1, 1]) s.neonStrip(1.6, y + H + 3.05, zc - 1.2 + j * 1.92, 6.8, 0.07, cyan);
    for (const e of [-1, 1]) s.neonStrip(1.6 + e * 3.42, y + H + 3.05, zc - 1.2, 0.07, 3.8, cyan);
    P.windowPane(k, 1.6, y + H + 1.7, zc + 0.55, 0, 5.4, 1.6, 0xff50b0, 0x241a34);
    P.windowPane(k, -1.65, y + H + 1.7, zc - 1.2, -Math.PI / 2, 2.6, 1.6, 0x8050ff, 0x241a34);
    for (const e of [-1, 1]) {
      const g = new THREE.CylinderGeometry(1.7, 0.16, 15, 18, 1, true);
      g.translate(0, 7.5, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: e > 0 ? 0xff60c0 : 0x60c8ff, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.position.set(1.6 + e * 2.4, y + H + 3.2, zc - 1.2);
      m.name = 'skybeam';
      m.userData.phase = e;
      s.extra.push(m);
      k.cyl('metal', 0.26, 0.2, 0.4, 1.6 + e * 2.4, y + H + 3.3, zc - 1.2, 0x202226);
    }
  }
  return s.done(mats, L >= 3 ? 8 : 7);
}

function dock(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.06;
  k.box('deck', 9.8, 0.1, 7.8, 0, y - 0.03, 0, 0xa89888, { grain: 'z' });
  const z = -1.2, W = 5.6, D = 4.6, H = 3.2, x0 = -1.8, c = 0x8a9ea0;
  k.at(x0, y, z, 0, () => {
    k.box('metalRoof', W, H, 0.1, 0, H / 2, -D / 2, c, { rz: 0 });
    for (const e of [-1, 1]) k.box('metalRoof', 0.1, H, D, (e * W) / 2, H / 2, 0, c);
    k.box('metalRoof', 1.5, H, 0.1, -W / 2 + 0.75, H / 2, D / 2, c);
    k.box('metalRoof', 1.1, H, 0.1, W / 2 - 0.55, H / 2, D / 2, c);
    k.box('metalRoof', 3.1, 0.5, 0.1, 0.2, H - 0.25, D / 2, c);
    k.box('plain', 3, 2.7, 0.05, 0.2, 1.35, D / 2 - 0.4, 0x100e0c);
    for (const e of [-1, 1]) k.box('metalRoof', W + 0.7, 0.1, 2.75, 0, H + 0.6, e * 1.24, 0xa08878, { rx: e * 0.46 });
    for (const e of [-1, 1]) k.quad('painted', e > 0 ? [[W / 2, H, D / 2], [W / 2, H, -D / 2], [W / 2, H + 1.15, 0], [W / 2, H + 1.15, 0]] : [[-W / 2, H, -D / 2], [-W / 2, H, D / 2], [-W / 2, H + 1.15, 0], [-W / 2, H + 1.15, 0]], [0, 0, 2, 0.6], 0x8aa0a4);
    k.cyl('glow', 0.16, 0.1, 0.14, 0.2, H - 0.1, D / 2 + 0.3, 0xffc070);
  });
  P.windowPane(k, x0 - W / 2 - 0.06, y + 1.9, z, -Math.PI / 2, 1.1, 0.8, 0xffb060, 0x3a3028, true);
  s.sign('BAIT & TACKLE', 2.6, 0.5, '#ffcf80', x0 + 0.2, y + 3.3, z + D / 2 + 0.16, 0, 0, { bg: '#2a2018', neon: false });
  // Derrick crane.
  const cx = 3, cz = -1.6;
  k.box('wood', 1.6, 0.4, 1.6, cx, y + 0.2, cz, 0x7a5434);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam('wood', [cx + a * 0.65, y + 0.4, cz + b * 0.65], [cx + a * 0.25, y + 3.2, cz + b * 0.25], 0.08, 0x9a6c40);
  k.box('wood', 0.9, 0.2, 0.9, cx, y + 3.25, cz, 0x7a5434);
  k.beam('metal', [cx, y + 3.3, cz], [cx + 1.2, y + 6.2, cz + 3.8], 0.09, 0xc08a2a);
  k.beam('metal', [cx, y + 4.6, cz], [cx + 1.2, y + 6.2, cz + 3.8], 0.03, 0x3a3e40);
  k.beam('metal', [cx, y + 3.3, cz], [cx, y + 4.6, cz], 0.08, 0xc08a2a);
  k.beam('plain', [cx + 1.2, y + 6.2, cz + 3.8], [cx + 1.2, y + 3.4, cz + 3.8], 0.02, 0x181a1c);
  P.crate(k, cx + 1.2, y + 2.4, cz + 3.8, 0.95);
  P.crateStack(k, -4, y, 2.3, 41, 4 + L);
  P.lampPost(k, 0.9, y, 3.4, 3.2);
  s.lamp(0.9, 3.4, 8, WARM, 0.9);
  s.lamp(x0, z + 2.6, 6, WARM, 0.8);
  if (L >= 2) {
    k.box('metalRoof', 2.2, 1.9, 3.4, 3.6, y + 0.98, 2.0, 0x4a7a5a);
    k.box('metal', 0.05, 1.7, 1.1, 2.46, y + 0.98, 2.8, 0x3a5a46);
    P.crateStack(k, 3, y + 1.95, 1.2, 43, 3);
  }
  if (L >= 3) {
    k.at(x0, y, z, 0, () => {
      k.box('metalRoof', 2.6, 2, 2.4, 0.9, H + 1.5, 0, c);
      P.windowPane(k, 0.9, H + 1.6, 1.25, 0, 1.7, 0.8);
      P.windowPane(k, -0.45, H + 1.6, 0, -Math.PI / 2, 1.4, 0.8);
      for (const e of [-1, 1]) k.box('metalRoof', 3.1, 0.09, 1.55, 0.9, H + 2.8, e * 0.68, 0xa08878, { rx: e * 0.45 });
      k.cyl('metal', 0.05, 0.06, 2.4, -1.5, H + 2.2, 0, 0x808488);
      k.box('gloss', 1.2, 0.12, 0.18, -1.5, H + 3.4, 0, 0xffffff);
    });
  }
  return s.done(mats, L >= 3 ? 7 : 6);
}

function stash(L: number, mats: Mats) {
  const s = new Site(), k = s.k, H = 3.5, W = 7.2, D = 5.6, x0 = -1.1, z = -0.9, wall = 0xcfc6b2;
  k.box('concrete', 9.9, 0.12, 7.9, 0, 0.02, 0, 0xb0aa9c);
  k.at(x0, 0, z, 0, () => {
    k.box('stucco', W, H, D, 0, H / 2, 0, wall);
    for (const e of [-1, 1]) { k.box('concrete', W + 0.2, 0.5, 0.25, 0, H + 0.15, (e * D) / 2, 0x9a9484); k.box('concrete', 0.25, 0.5, D + 0.2, (e * W) / 2, H + 0.15, 0, 0x9a9484); }
    k.box('asphalt', W - 0.3, 0.06, D - 0.3, 0, H + 0.02, 0, 0xb8b4ac);
    k.box('metalRoof', 2.7, 2.7, 0.1, 1.6, 1.4, D / 2 + 0.02, 0xa8aeb0, { rz: 0 });
    k.box('metal', 2.9, 0.3, 0.3, 1.6, 2.85, D / 2 + 0.1, 0x707678);
    k.box('metal', 1.1, 2.2, 0.1, -1.7, 1.12, D / 2 + 0.03, 0x4a5458);
    k.box('chrome', 0.06, 0.3, 0.08, -1.3, 1.1, D / 2 + 0.12);
    k.box('metal', 1.4, 0.08, 0.8, -1.7, 2.5, D / 2 + 0.4, 0x4a5458);
    k.sphere('glow', 0.1, -1.7, 2.4, D / 2 + 0.3, 0xffb050, 1, 7);
    P.windowPane(k, -W / 2 - 0.03, 2.2, -1.2, -Math.PI / 2, 1.2, 0.7, 0xc89048, 0x4a4840, true);
    P.windowPane(k, -W / 2 - 0.03, 2.2, 1.2, -Math.PI / 2, 1.2, 0.7, null, 0x4a4840, true);
    P.windowPane(k, W / 2 + 0.03, 2.2, 0, Math.PI / 2, 1.4, 0.7, 0xc89048, 0x4a4840, true);
    P.acUnit(k, -1.8, H + 0.05, -1, 1.1);
    P.acUnit(k, 0.4, H + 0.05, -1.5, 0.8);
    k.cyl('metal', 0.18, 0.18, 1, 2.6, H + 0.5, 1.4, 0x8a8e90);
    for (const e of [-1, 1]) { k.box('gloss', 0.18, 0.18, 0.42, e * (W / 2 - 0.3), 3.05, D / 2 + 0.3, 0xe8eaea, { rx: 0.35, ry: e * 0.4 }); k.box('metal', 0.06, 0.06, 0.3, e * (W / 2 - 0.3), 3.15, D / 2 + 0.1, 0x55595c); }
    s.sign('COASTAL STORAGE', 3, 0.5, '#d8d2c0', 0.2, 3.2, D / 2 + 0.12, 0, 0, { bg: '#3a4a50', neon: false });
  });
  P.crateStack(k, 3.2, 0.08, -2.6, 51, 6);
  P.crateStack(k, 3.4, 0.08, 1.9, 52, 3 + L);
  k.box('metal', 1.5, 1.1, 0.9, -4.1, 0.6, 3, 0x2f5a42);
  k.box('metal', 1.55, 0.08, 0.95, -4.1, 1.18, 3, 0x22402f, { rx: 0.08 });
  for (let i = 0; i < 2; i++) k.cyl('metal', 0.3, 0.3, 0.88, 2.9 + i * 0.66, 0.5, 0.6, i ? 0x2a5a8a : 0xa8482a, { seg: 12 });
  s.lamp(x0 - 1.7, z + 3.6, 7, WARM, 1);
  s.lamp(3, 2, 5, '#ffa850', 0.5);
  if (L >= 2) {
    k.at(3.4, 0, -0.9, 0, () => {
      k.box('metalRoof', 1.7, 2.6, 2.4, 0, 1.35, 0, 0xb08a70);
      k.box('metalRoof', 2.0, 0.08, 2.7, 0, 2.75, 0, 0x8a8078, { rz: -0.1 });
    });
    k.cyl('metal', 0.04, 0.05, 2.6, x0 + 3, H + 1.3, z - 2.2, 0x808488);
    for (let i = 0; i < 3; i++) k.box('metal', 0.9 - i * 0.2, 0.03, 0.03, x0 + 3, H + 1.7 + i * 0.35, z - 2.2, 0x808488);
  }
  if (L >= 3) {
    k.at(x0 - 0.9, H, z + 0.7, 0, () => {
      k.box('brick', 4.4, 2.6, 3.4, 0, 1.35, 0, 0xb0705a);
      k.box('concrete', 4.7, 0.2, 3.7, 0, 2.7, 0, 0x9a9484);
      P.windowPane(k, -0.9, 1.5, 1.72, 0, 1.2, 1, 0xffb860, 0x3a342c, true);
      P.windowPane(k, 1, 1.5, 1.72, 0, 1.2, 1, 0xffb860, 0x3a342c, true);
      P.windowPane(k, -2.22, 1.5, 0, -Math.PI / 2, 1.4, 1, 0xffb860, 0x3a342c, true);
      P.acUnit(k, 0.9, 2.8, -0.6, 0.9);
    });
  }
  return s.done(mats, L >= 3 ? 7 : 5);
}

function security(L: number, mats: Mats) {
  const s = new Site(), k = s.k, H = 3.1 + (L >= 2 ? 2.6 : 0), W = 6, D = 5, z = -1.1, wall = 0x4c545c;
  k.box('concrete', 7.9, 0.12, 7.9, 0, 0.04, 0, 0xb4b0a6);
  k.box('stucco', W, H, D, 0, H / 2 + 0.1, z, wall);
  k.box('metal', W + 0.4, 0.22, D + 0.4, 0, H + 0.2, z, 0x2a2e33);
  k.box('concrete', W - 0.4, 0.05, D - 0.4, 0, H + 0.33, z, 0x8a8880);
  k.box('neon', W + 0.42, 0.05, 0.05, 0, H + 0.14, z + D / 2 + 0.22, 0x3aa8ff);
  k.box('neon', 0.05, 0.05, D + 0.42, -W / 2 - 0.22, H + 0.14, z, 0x3aa8ff);
  k.box('glass', 1.3, 2.2, 0.1, 1.5, 1.2, z + D / 2 + 0.02, 0x16242e);
  k.box('window', 1.2, 2.1, 0.02, 1.5, 1.2, z + D / 2 + 0.08, 0x6090b0);
  k.box('metal', 1.9, 0.1, 1.1, 1.5, 2.55, z + D / 2 + 0.5, 0x2a2e33);
  for (let f = 0; f < (L >= 2 ? 2 : 1); f++) {
    P.windowPane(k, f ? 0 : -1.2, 1.75 + f * 2.6, z + D / 2 + 0.03, 0, f ? 4.8 : 2.6, 1.1, 0xa8d0e8, 0x22262a);
    P.windowPane(k, -W / 2 - 0.03, 1.75 + f * 2.6, z, -Math.PI / 2, 3.4, 1.1, 0xa8d0e8, 0x22262a);
    P.windowPane(k, W / 2 + 0.03, 1.75 + f * 2.6, z, Math.PI / 2, 3.4, 1.1, 0xa8d0e8, 0x22262a);
  }
  s.sign('SHORELINE SECURITY', 3.6, 0.5, '#7ac8ff', -0.8, 2.75, z + D / 2 + 0.16, 0, 0, { bg: '#101a24' });
  k.cyl('metal', 0.05, 0.07, 2.6, 2.2, H + 1.6, z - 1.6, 0x9aa0a6);
  k.cyl('gloss', 0.55, 0.1, 0.2, -1.8, H + 0.8, z - 1.4, 0xe8ecee, { rx: 0.7, seg: 14 });
  P.acUnit(k, 0.4, H + 0.34, z - 1.2, 0.9);
  for (const e of [-1, 1]) k.box('gloss', 0.2, 0.2, 0.45, e * 2.8, H - 0.2, z + D / 2 + 0.35, 0xe8eaea, { rx: 0.35, ry: e * 0.5 });
  P.pot(k, 2.9, 0.1, 2.2, 1, 61, 0x3a3e42);
  P.pot(k, -3.2, 0.1, 2.2, 1, 62, 0x3a3e42);
  k.box('plain', 1.6, 0.12, 0.5, -1.4, 0.5, 2.3, 0x24282c);
  s.lamp(1.5, 2.6, 7, '#8ac8ff', 0.9);
  s.lamp(-4, z, 6, '#5aa8ff', 0.5);
  if (L >= 3) {
    k.at(-1.6, H + 0.3, z + 0.8, 0, () => {
      for (const a of [-0.9, 0.9]) for (const b of [-0.9, 0.9]) k.box('metal', 0.14, 2.2, 0.14, a, 1.1, b, 0x3a3e42);
      k.box('metal', 2.4, 0.14, 2.4, 0, 2.2, 0, 0x2a2e33);
      k.box('stucco', 2.1, 0.8, 2.1, 0, 2.65, 0, wall);
      k.box('glass', 2.0, 0.9, 2.0, 0, 3.45, 0, 0x1a2a34);
      k.box('window', 2.02, 0.5, 2.02, 0, 3.4, 0, 0x7ab0c8);
      k.box('metal', 2.6, 0.16, 2.6, 0, 4, 0, 0x2a2e33);
      k.sphere('glow', 0.12, 0, 4.3, 0, 0xff3020, 1, 6);
    });
  }
  return s.done(mats, H + (L >= 3 ? 5 : 2));
}




export function buildModel(t: BType, level: number, mats: Mats): Model {
  return { tiki, cabana, jetski: jetskiShack, seafood, nightclub, dock, stash, security, icecream, arcade, hotel, casino, counterfeit, lookout }[t](level, mats);
}
