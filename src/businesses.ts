import * as THREE from 'three';
import { palmNeon, Site } from './buildings';
import type { Kit } from './kit';
import type { Mats } from './materials';
import * as P from './props';

const WARM = '#ffb460', GOLD = 0xe8b850;

/** One scoop-by-scoop roof cone; used at different sizes per level. */
function bigCone(k: Kit, x: number, y: number, z: number, scoops: number, s = 1) {
  const h = 1.7 * s, cols = [0xf7a8c0, 0xfff0d0, 0x9adcc4];
  k.add('plain', new THREE.ConeGeometry(0.62 * s, h, 18), x, y + h / 2, z, 0xd99a50, { rx: Math.PI });
  for (let i = 0; i < 9; i++) for (const d of [-1, 1]) {
    const a = (i / 9) * 6.283, b = a + d * 0.9;
    k.beam('plain', [x + Math.cos(a) * 0.63 * s, y + h, z + Math.sin(a) * 0.63 * s], [x + Math.cos(b) * 0.2 * s, y + h * 0.3, z + Math.sin(b) * 0.2 * s], 0.025 * s, 0xa86a30, 4);
  }
  const rim = new THREE.TorusGeometry(0.62 * s, 0.09 * s, 6, 18);
  rim.rotateX(Math.PI / 2);
  k.add('plain', rim, x, y + h, z, 0xe2a860);
  for (let i = 0; i < scoops; i++) k.sphere('gloss', (0.66 - i * 0.09) * s, x, y + h + (0.34 + i * 0.72) * s, z, cols[i], 0.92, 16);
  const top = y + h + (0.34 + (scoops - 1) * 0.72 + 0.62 - scoops * 0.06) * s;
  k.sphere('gloss', 0.14 * s, x, top + 0.06, z, 0xd01828, 1, 10);
  k.beam('plain', [x, top + 0.1, z], [x + 0.12 * s, top + 0.42 * s, z], 0.02 * s, 0x3a5a20, 4);
}

export function icecream(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.34, W = 4, D = 2.5, z = -1.35, H = 2.7, pink = 0xf4a6bc, mint = 0x9adcc8, cream = 0xfff6e6;
  s.platform(5.9, 5.9, y);
  k.box('painted', W, 1.05, D, 0, y + 0.52, z, pink);
  k.box('painted', W, H, 0.12, 0, y + H / 2, z - D / 2 + 0.06, cream);
  for (const e of [-1, 1]) {
    k.box('painted', 0.12, H, D * 0.5, e * (W / 2 - 0.06), y + H / 2, z - D * 0.25, cream);
    k.box('painted', 0.16, H, 0.16, e * (W / 2 - 0.08), y + H / 2, z + D / 2 - 0.08, 0xffffff);
    k.box('painted', 0.13, 0.5, D, e * (W / 2 - 0.05), y + H - 0.25, z, mint);
  }
  for (let i = 0; i < 9; i++) k.box('painted', 0.2, 1.0, 0.04, -W / 2 + 0.25 + i * 0.44, y + 0.52, z + D / 2 + 0.02, cream);
  k.box('gloss', W + 0.3, 0.09, 0.6, 0, y + 1.09, z + D / 2 - 0.05, 0xffffff);
  // Glass-topped tubs of ice cream behind the counter.
  const tubs = [0xf7a8c0, 0xfff0d0, 0x7a4a30, 0x9adcc4, 0xf2d060, 0xd06080];
  for (let i = 0; i < 6; i++) k.cyl('gloss', 0.2, 0.2, 0.1, -1.4 + i * 0.52, y + 1.18, z + D / 2 - 0.3, tubs[i], { seg: 12 });
  k.box('glass', 3.3, 0.34, 0.05, -0.1, y + 1.32, z + D / 2 + 0.02, 0xa8d0dc);
  k.box('chrome', 0.5, 0.75, 0.45, 1.5, y + 1.5, z - 0.75);
  k.box('chrome', 3, 0.05, 0.3, -0.2, y + 1.9, z - D / 2 + 0.3);
  for (let i = 0; i < 9; i++) k.cyl('plain', 0.09, 0.05, 0.26, -1.5 + i * 0.32, y + 2.06, z - D / 2 + 0.3, tubs[i % 6], { seg: 8 });
  k.box('glow', W - 0.7, 0.05, 0.14, 0, y + H - 0.14, z + 0.3, 0xffe0b0);
  k.box('painted', W + 0.5, 0.16, D + 0.5, 0, y + H + 0.08, z, cream);
  k.box('neon', W + 0.54, 0.06, 0.05, 0, y + H + 0.08, z + D / 2 + 0.27, 0xff6ea4);
  k.box('neon', 0.05, 0.06, D + 0.54, -W / 2 - 0.27, y + H + 0.08, z, 0x5cf0cc);
  P.awning(k, W + 0.3, 1.15, 0, y + H - 0.05, z + D / 2 + 0.1, 0xf08aa8, 0xfffaf2, 0.45);
  s.sign('ICE CREAM', 2.5, 0.62, '#ff7fb0', L >= 2 ? 0.7 : 0.75, y + H + 0.55, z + D / 2 + 0.1, 0, 0, { bg: '#3a1c2c' });
  s.sign('GELATO', 1.8, 0.5, '#6cf0d0', -W / 2 - 0.12, y + H + 0.5, z, -Math.PI / 2, 0, { bg: '#17332e' });
  bigCone(k, -1.25, y + H + 0.16, z + 0.2, L, 0.78 + L * 0.12);
  s.staff.push({ x: 0.6, y, z: z + 0.45, ry: 0 }, { x: -0.8, y, z: z + 0.45, ry: 0 }, { x: 1.4, y, z: z + 0.4, ry: 0 }, { x: -1.5, y, z: z - 0.3, ry: 0 });
  P.umbrella(k, -1.8, y, 1.75, 0xf08aa8, 0xfffaf2, 1.35, 2.35);
  P.roundTable(k, -1.8, 1.75, y, 3, 0xf4e6d8);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.6; s.spot(-1.8 + Math.sin(a) * 0.98, y + 0.47, 1.75 + Math.cos(a) * 0.98, a + Math.PI, 'sit'); }
  s.spot(1.4, y, 0.9, 2.6, 'stand'); s.spot(2.3, y, 0.7, -2.2, 'stand');
  P.bin(k, 2.5, y, 2.5, 0xf08aa8);
  k.box('wood', 0.7, 1.1, 0.05, 1.5, y + 0.6, 2.4, 0xf4e6d8, { rx: -0.2 });
  k.box('plain', 0.58, 0.9, 0.03, 1.5, y + 0.62, 2.44, 0x26343a, { rx: -0.2 });
  for (let i = 0; i < 3; i++) k.box('plain', 0.4, 0.05, 0.02, 1.5, y + 0.85 - i * 0.2, 2.42 + i * 0.045, tubs[i], { rx: -0.2 });
  s.lamp(0, 0.2, 7, '#ffc0d0', 1);
  s.lamp(-3, z, 5, '#80ffe0', 0.5);
  if (L >= 2) {
    P.umbrella(k, 1.95, y, 1.65, 0x7ccfb8, 0xfffaf2, 1.2, 2.35);
    P.roundTable(k, 1.95, 1.65, y, 2, 0xf4e6d8);
    for (let i = 0; i < 2; i++) { const a = i * Math.PI + 0.6; s.spot(1.95 + Math.sin(a) * 0.98, y + 0.47, 1.65 + Math.cos(a) * 0.98, a + Math.PI, 'sit'); }
    for (const e of [-1, 1]) { k.cyl('painted', 0.05, 0.06, 3.1, e * 2.8, y + 1.55, 2.8, 0xffffff); k.bulbs([e * 2.8, y + 3.05, 2.8], [e * 2.1, y + H, z + D / 2], 9, 0.3, 0xffb0d0); }
    k.bulbs([-2.8, y + 3.05, 2.8], [2.8, y + 3.05, 2.8], 14, 0.4, 0xffe0a0);
    P.pot(k, -2.6, y, 2.6, 0.8, 71, 0xf4a6bc);
  }
  if (L >= 3) {
    // Roof parlor with a round porthole and a sprinkled dome.
    const by = y + H + 0.16;
    k.cyl('painted', 1.15, 1.15, 1.7, 0.95, by + 0.85, z - 0.2, mint, { seg: 24 });
    for (let i = 0; i < 7; i++) { const a = -2 + i * 0.55; P.windowPane(k, 0.95 + Math.sin(a) * 1.15, by + 1.02, z - 0.2 + Math.cos(a) * 1.15, a, 0.42, 0.75, 0xffd0a0, 0xffffff); }
    k.sphere('gloss', 1.3, 0.95, by + 1.72, z - 0.2, 0xfbb4c8, 0.7, 22);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.35 + (i / 26) * 0.75, h = Math.sqrt(Math.max(0, 1.69 - r * r)) * 0.7; k.box('gloss', 0.16, 0.05, 0.05, 0.95 + Math.cos(a) * r, by + 1.74 + h, z - 0.2 + Math.sin(a) * r, [0xffe060, 0x60c0f0, 0xffffff, 0xe04060][i % 4], { ry: a * 3 }); }
    for (const h of [0.08, 1.66]) { const g = new THREE.TorusGeometry(1.22, 0.045, 5, 26); g.rotateX(Math.PI / 2); k.add('neon', g, 0.95, by + h, z - 0.2, h > 1 ? 0xff6ea4 : 0x5cf0cc); }
    s.lamp(1.8, 2, 6, '#ffb0d0', 0.6);
  }
  return s.done(mats, L >= 3 ? 6.3 : 5.3);
}

function cabinet(k: Kit, x: number, y: number, z: number, ry: number, c: number, screen: number) {
  k.at(x, y, z, ry, () => {
    k.box('gloss', 0.72, 1.05, 0.7, 0, 0.53, 0, c);
    k.box('gloss', 0.72, 0.85, 0.42, 0, 1.42, -0.14, c);
    k.box('gloss', 0.76, 0.22, 0.6, 0, 1.9, -0.05, 0x1c2028);
    k.box('neon', 0.62, 0.13, 0.02, 0, 1.9, 0.26, screen);
    k.box('window', 0.56, 0.44, 0.02, 0, 1.44, 0.09, screen, { rx: -0.18 });
    k.box('plain', 0.66, 0.06, 0.34, 0, 1.07, 0.2, 0x14161c, { rx: 0.15 });
    k.beam('plain', [-0.16, 1.1, 0.22], [-0.16, 1.24, 0.24], 0.018, 0x909090, 5);
    k.sphere('gloss', 0.045, -0.16, 1.26, 0.24, 0xe02030, 1, 7);
    for (let i = 0; i < 3; i++) k.cyl('glow', 0.028, 0.028, 0.03, 0.04 + i * 0.1, 1.12, 0.24, [0xffe040, 0x40c0ff, 0xff4060][i], { seg: 7 });
    k.box('metal', 0.2, 0.26, 0.02, 0, 0.55, 0.36, 0x30343a);
  });
}
const INVADER = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
function pixels(k: Kit, map: string[], x: number, y: number, z: number, s: number, c: number) {
  const w = map[0].length;
  map.forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') k.box('neon', s * 0.9, s * 0.9, s * 0.6, x + (i - (w - 1) / 2) * s, y + (map.length - j) * s, z, c); }));
}

export function arcade(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.34, W = 8.6, D = 4.8, z = -1.3, H = 3.8, fz = z + D / 2, wall = 0x2f6f86, dark = 0x1c2c40, pink = 0xff3fa0, cyan = 0x30e0ff, yel = 0xffd030;
  s.platform(9.9, 7.9, y, 0xd8c8c0);
  k.box('stucco', W, H, 0.2, 0, y + H / 2, z - D / 2 + 0.1, wall);
  for (const e of [-1, 1]) k.box('stucco', 0.2, H, D, e * (W / 2 - 0.1), y + H / 2, z, wall);
  k.box('stucco', W, 1.1, 0.25, 0, y + H - 0.55, fz - 0.1, wall);
  for (const x of [-W / 2 + 0.35, -1.5, 1.5, W / 2 - 0.35]) k.box('stucco', 0.7, H, 0.35, x, y + H / 2, fz - 0.05, x < -3 || x > 3 ? 0xe8604a : wall);
  k.box('concrete', W + 0.1, 0.2, D + 0.1, 0, y + H + 0.1, z, dark);
  k.box('gloss', W - 0.4, 0.03, D - 0.2, 0, y + 0.02, z, 0x242038);
  for (let i = 0; i < 10; i++) k.box('neon', 0.5, 0.02, 0.05, -3.6 + i * 0.8, y + 0.05, z + 0.5 + (i % 2) * 0.7, [pink, cyan, yel][i % 3], { ry: 0.7 * (i % 2 ? 1 : -1) });
  // Machines in the open front, lit screens facing the promenade.
  const cc = [0xd8384a, 0x2468c8, 0xe8a020, 0x5a3ab0, 0x208a6a, 0xd84a90], sc = [0x50e0ff, 0xffb040, 0xff60b0, 0x70ff90];
  for (let i = 0; i < 4; i++) cabinet(k, (i < 2 ? -3.4 + i * 1.05 : 2.35 + (i - 2) * 1.05), y, z + 0.75, 0, cc[i], sc[i]);
  for (let i = 0; i < 7; i++) cabinet(k, -3.6 + i * 1.2, y, z - 1.7, 0, cc[(i + 2) % 6], sc[(i + 1) % 4]);
  k.box('glow', W - 1.2, 0.04, 0.12, 0, y + H - 1.05, z, 0xff80d0);
  // Prize counter.
  k.box('painted', 1.9, 1, 0.5, 0, y + 0.5, z + 0.1, 0xe8604a);
  k.box('gloss', 2.1, 0.07, 0.7, 0, y + 1.03, z + 0.1, 0xffffff);
  for (let i = 0; i < 5; i++) { const x = -0.7 + i * 0.35; k.sphere('plain', 0.12, x, y + 1.17, z + 0.1, [0xf0a0b8, 0x80b8e0, 0xf0d070, 0x90d0a0, 0xc090d8][i], 1, 8); k.sphere('plain', 0.08, x, y + 1.34, z + 0.1, [0xf0a0b8, 0x80b8e0, 0xf0d070, 0x90d0a0, 0xc090d8][i], 1, 7); }
  // Stepped parapet and marquee.
  for (const [w, h] of [[7.2, 0.5], [5.8, 1.05], [4.6, 1.6]]) k.box('stucco', w, h, 0.3, 0, y + H + 0.2 + h / 2, fz - 0.2, w > 6 ? 0xe8604a : w > 5 ? 0xf0a838 : dark);
  s.sign('ARCADE', 4.2, 1.15, '#ffd84a', 0, y + H + 1.05, fz + 0.03, 0, 0, { bg: '#1a1230' });
  s.sign('GAMES & PRIZES', 3.4, 0.6, '#50e8ff', -W / 2 - 0.1, y + 3.1, z, -Math.PI / 2, 0, { bg: '#121c30' });
  P.windowPane(k, -W / 2 - 0.03, y + 1.5, z - 1.1, -Math.PI / 2, 1.5, 1.3, 0xff70c0, 0x182030);
  P.windowPane(k, -W / 2 - 0.03, y + 1.5, z + 1.1, -Math.PI / 2, 1.5, 1.3, 0x60d8ff, 0x182030);
  for (let i = 0; i < 12; i++) { const x = -4.2 + i * 0.7, a = i % 2; k.beam('neon', [x, y + H - 0.85 + a * 0.35, fz + 0.12], [x + 0.7, y + H - 0.5 - a * 0.35, fz + 0.12], 0.04, i % 3 ? cyan : pink); }
  s.neonStrip(0, y + H + 0.14, fz + 0.08, W + 0.1, 0.06, pink);
  s.neonStrip(-W / 2 - 0.08, y + H + 0.14, z, 0.06, D + 0.1, pink);
  k.box('metal', W, 0.12, 1.1, 0, y + H - 1.15, fz + 0.5, dark);
  for (let i = 0; i < 13; i++) k.sphere('glow', 0.07, -4.1 + i * 0.68, y + H - 1.15, fz + 1.08, 0xffd890, 1, 6);
  P.acUnit(k, -2.6, y + H + 0.2, z - 1.4, 0.9);
  for (const x of [2.35, 3.4]) s.spot(x, y, z + 1.65, Math.PI, 'stand');
  // A row on the deck, clear of the canopy.
  for (let i = 0; i < 3; i++) { cabinet(k, -3.9 + i * 1.05, y, fz + 1.05, 0, cc[(i + 3) % 6], sc[(i + 2) % 4]); s.spot(-3.9 + i * 1.05, y, fz + 1.95, Math.PI, 'stand'); }
  if (L < 2) { P.bench(k, 2.8, y, 2.9, 0); s.spot(2.4, y + 0.47, 2.95, 0, 'sit'); s.spot(3.2, y + 0.47, 2.95, 0, 'sit'); }
  P.pot(k, 4.4, y, 3.4, 0.9, 81, 0x2c5a78);
  P.bin(k, -4.6, y, 3.3, 0xe8604a);
  s.staff.push({ x: 0, y, z: z - 0.45, ry: 0 }, { x: -1.2, y, z: fz - 0.4, ry: 0 }, { x: 1.2, y, z: fz - 0.4, ry: 0 }, { x: -0.7, y, z: z - 0.45, ry: 0 });
  s.lamp(0, fz + 0.4, 9, '#ff60c0', 1);
  s.lamp(-3.5, fz, 6, '#40d0ff', 0.8);
  s.lamp(3.5, fz, 6, '#ffb040', 0.7);
  s.lamp(-W / 2 - 1.5, z, 6, '#50c0ff', 0.6);
  if (L >= 2) {
    pixels(k, HEART, -3.6, y + H + 0.3, fz - 0.3, 0.24, 0xc81834);
    pixels(k, HEART, 3.6, y + H + 0.3, fz - 0.3, 0.24, 0x189a50);
    cabinet(k, 4.45, y, 1.55, -Math.PI / 2, cc[4], sc[3]);
    // Air hockey table on the deck.
    k.box('gloss', 1.9, 0.18, 1.05, 2.7, y + 0.78, 2.75, 0x2468c8);
    k.box('plain', 1.7, 0.03, 0.85, 2.7, y + 0.88, 2.75, 0xf0f6fa);
    k.box('neon', 0.04, 0.02, 0.85, 2.7, y + 0.9, 2.75, 0xff3050);
    for (const e of [-1, 1]) { k.box('metal', 0.14, 0.7, 0.8, 2.7 + e * 0.7, y + 0.35, 2.75, 0x20242c); k.cyl('gloss', 0.09, 0.09, 0.07, 2.7 + e * 0.55, y + 0.93, 2.75 + e * 0.1, 0xe03040); s.spot(2.7 + e * 1.3, y, 2.75, (-e * Math.PI) / 2, 'stand'); }
    k.bulbs([-4.8, y + 3.3, 3.8], [4.8, y + 3.3, 3.8], 20, 0.5, 0xff9ae0);
    for (const e of [-1, 1]) { k.cyl('metal', 0.05, 0.07, 3.3, e * 4.8, y + 1.65, 3.8, dark); k.bulbs([e * 4.8, y + 3.3, 3.8], [e * 4.2, y + H, fz], 8, 0.25, 0x80e0ff); }
    s.neonStrip(0, y + 0.12, fz + 1.55, W, 0.05, 0x9a50ff, 0.05);
  }
  if (L >= 3) {
    const by = y + H + 0.2;
    k.box('stucco', 5.4, 2.7, 2.7, 0.3, by + 1.35, z - 0.8, 0x7a3a90);
    k.box('concrete', 5.7, 0.2, 3, 0.3, by + 2.8, z - 0.8, dark);
    P.windowPane(k, 0.3, by + 2.05, z + 0.58, 0, 4.4, 0.8, 0x70e0ff, 0x1c1430);
    P.windowPane(k, -2.43, by + 1.4, z - 0.8, -Math.PI / 2, 2, 1.4, 0xff70c0, 0x1c1430);
    for (const e of [-1, 1]) s.neonStrip(0.3, by + 2.8, z - 0.8 + e * 1.53, 5.7, 0.06, cyan);
    s.neonStrip(-2.58, by + 2.8, z - 0.8, 0.06, 3, cyan);
    k.box('metal', 0.1, 0.7, 0.1, -0.9, by + 3.1, z - 0.7, 0x30343c); k.box('metal', 0.1, 0.7, 0.1, 1.5, by + 3.1, z - 0.7, 0x30343c);
    pixels(k, INVADER, 0.3, by + 3.15, z - 0.7, 0.33, 0x168a30);
    s.lamp(0, 3, 9, '#70ff90', 0.6);
  }
  return s.done(mats, L >= 3 ? 9.5 : 6.4);
}

function die(k: Kit, x: number, y: number, z: number, s: number, ry: number, n: number) {
  k.at(x, y, z, ry, () => {
    k.box('gloss', s, s, s, 0, s / 2, 0, 0xc81c2c);
    const d = s * 0.27, two: [number, number][] = [[-d, -d], [d, d]], four: [number, number][] = [...two, [-d, d], [d, -d]];
    const pip = (px: number, py: number, pz: number) => k.sphere('plain', s * 0.09, px, py, pz, 0xffffff, 1, 8);
    for (const [a, b] of n > 4 ? [...four, [0, 0] as [number, number]] : four) pip(a, s / 2 + b, s / 2);
    for (const [a, b] of [...two, [0, 0] as [number, number]]) pip(-s / 2, s / 2 + b, a);
    for (const [a, b] of four) pip(a, s, b);
    for (const [a, b] of two) pip(s / 2, s / 2 + b, a);
  });
}

export function casino(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.14, W = 10.8, D = 6, z = -1.7, H = 4.6, fz = z + D / 2, wall = 0xe8dcc0, red = 0x8a1424, dark = 0x2a1820;
  k.box('concrete', 11.9, 0.16, 9.9, 0, y - 0.08, 0, 0xd8ccb8);
  k.box('stucco', W, H, D, 0, y + H / 2, z, wall);
  k.box('stucco', W + 0.3, 0.7, D + 0.3, 0, y + 0.35, z, 0x8a6a58);
  k.box('stucco', W + 0.5, 0.35, D + 0.5, 0, y + H, z, 0xfaf0dc);
  k.box('chrome', W + 0.56, 0.1, D + 0.56, 0, y + H - 0.2, z, GOLD);
  k.box('concrete', W - 0.4, 0.05, D - 0.4, 0, y + H + 0.2, z, 0xa09484);
  s.neonStrip(0, y + H + 0.22, fz + 0.27, W + 0.5, 0.05, 0xffb830);
  s.neonStrip(-W / 2 - 0.27, y + H + 0.22, z, 0.05, D + 0.5, 0xffb830);
  s.neonStrip(W / 2 + 0.27, y + H + 0.22, z, 0.05, D + 0.5, 0xffb830);
  for (const x of [-5, -3.35, 3.35, 5]) { k.cyl('chrome', 0.17, 0.2, H - 1, x, y + H / 2 + 0.2, fz + 0.2, GOLD, { seg: 14 }); k.box('stucco', 0.6, 0.25, 0.5, x, y + 0.82, fz + 0.18, 0xfaf0dc); k.box('stucco', 0.6, 0.25, 0.5, x, y + H - 0.32, fz + 0.18, 0xfaf0dc); }
  for (const x of [-4.2, 4.2]) { P.windowPane(k, x, y + 2.35, fz + 0.03, 0, 1.0, 2.5, 0xffb050, 0x6a4a20); k.box('cloth', 1.4, 0.45, 0.12, x, y + 3.65, fz + 0.12, red); }
  for (const e of [-1, 1]) for (const q of [-1.9, 0, 1.9]) { P.windowPane(k, e * (W / 2 + 0.03), y + 2.35, z + q, (e * Math.PI) / 2, 1.1, 2.3, 0xffb050, 0x6a4a20); k.box('cloth', 0.12, 0.4, 1.4, e * (W / 2 + 0.12), y + 3.6, z + q, red); }
  // Porte-cochere, doors and red carpet.
  k.box('stucco', 5.6, 0.7, 2.5, 0, y + 3.35, fz + 1.2, dark);
  k.box('chrome', 5.7, 0.09, 2.6, 0, y + 3.02, fz + 1.2, GOLD);
  k.box('chrome', 5.7, 0.09, 2.6, 0, y + 3.7, fz + 1.2, GOLD);
  k.box('stucco', 5.3, 0.1, 2.2, 0, y + 3.76, fz + 1.2, 0x7a1626);
  for (let i = 0; i < 14; i++) k.sphere('glow', 0.075, -2.7 + i * 0.415, y + 3.02, fz + 2.52, 0xffd070, 1, 6);
  for (let i = 0; i < 6; i++) k.sphere('glow', 0.075, -2.87, y + 3.02, fz + 0.2 + i * 0.44, 0xffd070, 1, 6);
  for (let i = 0; i < 4; i++) for (const q of [0.7, 1.6]) k.cyl('glow', 0.13, 0.13, 0.03, -1.95 + i * 1.3, y + 2.96, fz + q, 0xffe0b0, { seg: 10 });
  s.sign('LUCKY SEVENS', 5.2, 0.52, '#ffd060', 0, y + 3.36, fz + 2.48, 0, 0, { bg: '#3a0a14', border: false });
  for (const e of [-1, 1]) k.cyl('chrome', 0.12, 0.14, 2.9, e * 2.5, y + 1.5, fz + 2.2, GOLD, { seg: 12 });
  k.box('plain', 3.2, 2.5, 0.08, 0, y + 1.25, fz + 0.02, 0x1a0c10);
  for (const e of [-1, 1]) { k.box('glass', 1.4, 2.3, 0.06, e * 0.75, y + 1.18, fz + 0.08, 0x4a2a18); k.box('window', 1.28, 2.18, 0.02, e * 0.75, y + 1.18, fz + 0.12, 0xffa040); k.cyl('chrome', 0.03, 0.03, 1, e * 0.16, y + 1.2, fz + 0.2, GOLD); }
  k.box('plain', 2, 0.02, 3.4, 0, y + 0.02, fz + 1.75, 0xa01028);
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const pz = fz + 0.4 + i * 0.95; k.cyl('chrome', 0.03, 0.03, 0.9, e * 1.2, y + 0.45, pz, GOLD); k.cyl('chrome', 0.13, 0.15, 0.04, e * 1.2, y + 0.03, pz, GOLD); k.sphere('chrome', 0.06, e * 1.2, y + 0.93, pz, GOLD, 1, 7); if (i) k.beam('plain', [e * 1.2, y + 0.76, pz], [e * 1.2, y + 0.76, pz - 0.95], 0.03, 0x8a1028); }
  // Roof sign with bulbs.
  const sy = y + H + 0.2;
  k.box('metal', 6.6, 1.75, 0.3, 0, sy + 1.05, fz - 0.4, 0x4a1420);
  s.sign('CASINO', 6.1, 1.4, '#ffcf50', 0, sy + 1.08, fz - 0.2, 0, 0, { bg: '#5a0c1a', border: false });
  for (let i = 0; i < 17; i++) for (const h of [0.24, 1.88]) k.sphere('glow', 0.075, -3.2 + i * 0.4, sy + h, fz - 0.2, i % 2 ? 0xffe8a0 : 0xff9040, 1, 6);
  s.sign('CASINO', 3.2, 0.8, '#ffcf50', -W / 2 - 0.3, sy + 0.55, z, -Math.PI / 2, 0, { bg: '#5a0c1a' });
  die(k, 4, sy, z + 1.4, 1.25, 0.5, 5);
  die(k, 3.9, sy, z - 0.7, 0.95, 1.1, 4);
  for (const e of [-1, 1]) { P.pot(k, e * 5.2, y, 3.6, 1.35, 90 + e, 0x7a1a28); P.pot(k, e * 3.4, y, 2.2, 1, 93 + e, 0x7a1a28); }
  for (let i = 0; i < 3; i++) { s.spot(-4.7 + i * 0.9, y, 3.1 + (i % 2) * 0.7, i ? -0.9 : 0.9, 'stand'); s.spot(3.1 + i * 0.8, y, 3.3 + (i % 2) * 0.6, i ? -0.9 : 0.9, 'stand'); }
  s.staff.push({ x: -1.85, y, z: fz + 0.9, ry: 0 }, { x: 1.85, y, z: fz + 0.9, ry: 0 }, { x: -3.4, y, z: fz + 1.6, ry: 0.3 }, { x: 3.6, y, z: fz + 1.5, ry: -0.3 });
  s.lamp(0, fz + 1.6, 10, '#ffbe50', 1);
  s.lamp(-4.6, fz + 1, 7, '#ff8a40', 0.8); s.lamp(4.6, fz + 1, 7, '#ff8a40', 0.8);
  s.lamp(-7, z, 7, '#ffb050', 0.8); s.lamp(7, z, 7, '#ffb050', 0.8);
  if (L >= 2) {
    k.at(-1.8, 0, 0, 0, () => {
      k.box('stucco', 6, 2.6, 3.4, 0, sy + 1.3, z - 1, wall);
      k.box('stucco', 6.4, 0.3, 3.8, 0, sy + 2.7, z - 1, 0xfaf0dc);
      k.box('chrome', 6.45, 0.09, 3.85, 0, sy + 2.5, z - 1, GOLD);
      for (let i = 0; i < 4; i++) P.windowPane(k, -3.03, sy + 1.6, z - 2.2 + i * 0.8, -Math.PI / 2, 0.55, 1.4, 0xff9040, 0x6a4a20);
      k.cyl('stucco', 1.5, 1.6, 0.7, 0, sy + 3.15, z - 1, wall, { seg: 24 });
      const g = new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      k.add('chrome', g, 0, sy + 3.5, z - 1, GOLD);
      k.cyl('chrome', 0.03, 0.12, 0.9, 0, sy + 5.4, z - 1, GOLD);
      const t = new THREE.TorusGeometry(1.62, 0.05, 5, 26); t.rotateX(Math.PI / 2);
      k.add('neon', t, 0, sy + 3.5, z - 1, 0xffb030);
    });
    for (const e of [-1, 1]) palmNeon(k, e * 3.75, y + 0.9, fz + 0.35, 1.3);
  }
  if (L >= 3) {
    // Tower with a lit roulette wheel facing the sea and the west approach.
    const tx = 3.2, tz = z - 1.1, th = 7.2, m = sy + 5.2;
    k.box('stucco', 3.6, th, 3.2, tx, sy + th / 2, tz, 0x9a1c2e);
    k.box('stucco', 4, 0.3, 3.6, tx, sy + th + 0.1, tz, 0xfaf0dc);
    k.box('chrome', 4.05, 0.1, 3.65, tx, sy + th - 0.1, tz, GOLD);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('neon', 0.08, th, 0.08, tx + a * 1.82, sy + th / 2, tz + b * 1.62, 0xffb030);
    for (const ry of [0, -Math.PI / 2]) k.at(ry ? tx - 1.86 : tx, m, ry ? tz : tz + 1.66, ry, () => {
      const r = ry ? 1.35 : 1.55;
      k.cyl('chrome', r, r, 0.1, 0, 0, 0, GOLD, { rx: Math.PI / 2, seg: 32 });
      for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; k.box('neon', r * 0.24, r * 0.34, 0.05, Math.sin(a) * r * 0.76, Math.cos(a) * r * 0.76, 0.07, i === 0 ? 0x20d060 : i % 2 ? 0xff2030 : 0x301018, { rz: -a }); }
      k.cyl('gloss', r * 0.52, r * 0.52, 0.08, 0, 0, 0.06, 0x5a2a14, { rx: Math.PI / 2, seg: 24 });
      for (let i = 0; i < 4; i++) k.box('chrome', r * 0.8, 0.07, 0.07, 0, 0, 0.14, GOLD, { rz: (i * Math.PI) / 4 });
      k.sphere('chrome', 0.16, 0, 0, 0.18, GOLD, 1, 10);
    });
    for (let f = 0; f < 3; f++) for (const x of [-0.95, 0, 0.95]) P.windowPane(k, tx + x, sy + 2.95 - f * 0.05 - (2 - f) * 0.0 + f * 0 - 0.4, tz + 1.63, 0, 0.6, 1.2, 0xffa848, 0x5a1420);
    k.box('metal', 0.2, 1.1, 0.2, tx, sy + th + 0.6, tz, 0x4a3a20);
    die(k, tx, sy + th + 0.3, tz, 1.5, 0.6, 5);
    for (const e of [-1, 1]) {
      const g = new THREE.CylinderGeometry(1.6, 0.15, 16, 18, 1, true);
      g.translate(0, 8, 0);
      const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      b.position.set(-1.8 + e * 2.7, sy + 2.9, z - 2.2);
      b.name = 'skybeam';
      b.userData.phase = e;
      s.extra.push(b);
      k.cyl('metal', 0.26, 0.2, 0.4, -1.8 + e * 2.7, sy + 2.95, z - 2.2, 0x202226);
    }
    s.lamp(0, 5.5, 9, '#ffa040', 0.7);
  }
  return s.done(mats, L >= 3 ? 14 : L >= 2 ? 10.4 : 7.2);
}

export const HOTEL_FLOORS = [3, 4, 6];
export function hotel(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.34, W = 10.6, D = 5, z = -3, F = 2.5, n = HOTEL_FLOORS[L - 1], H = n * F + 0.6, fz = z + D / 2, wall = 0xfaf0e2, coral = 0xf08a70, aqua = 0x6cc4c0;
  s.platform(11.9, 11.9, y, 0xf0e4d4);
  k.box('stucco', W, H, D, 0, y + H / 2, z, wall);
  // Rounded corner stair tower carries the vertical sign.
  const tx = -3.6, tw = 2.6, TH = H + 1.7;
  k.box('stucco', tw, TH, 1.2, tx, y + TH / 2, fz + 0.2, coral);
  for (const e of [-1, 1]) k.cyl('stucco', 0.22, 0.22, TH, tx + e * (tw / 2), y + TH / 2, fz + 0.72, 0xfff8ee, { seg: 12 });
  k.box('stucco', tw + 0.6, 0.22, 1.7, tx, y + TH + 0.1, fz + 0.2, 0xfff8ee);
  s.sign('H\nO\nT\nE\nL', 1.2, Math.min(5.6, TH - 4.2), '#ff7a5c', tx, y + TH - Math.min(5.6, TH - 4.2) / 2 - 0.45, fz + 0.86, 0, 0, { bg: '#2a1a24' });
  for (const e of [-1, 1]) k.box('neon', 0.07, TH - 3.8, 0.07, tx + e * 0.85, y + TH / 2 + 1.6, fz + 0.86, 0x40e8e0);
  s.sign('OCEAN HOTEL', 4, 0.75, '#58ece4', -W / 2 - 0.12, y + H - 0.05, z, -Math.PI / 2, 0, { bg: '#16303a' });
  // Ground floor lobby.
  k.box('stucco', W + 0.12, 0.3, D + 0.12, 0, y + 0.15, z, aqua);
  P.windowPane(k, 3.7, y + 1.5, fz + 0.03, 0, 2.6, 1.9, 0xffc070, 0x3a6a6c);
  k.box('plain', 2.4, 2.4, 0.08, 0.3, y + 1.2, fz + 0.02, 0x2a3a3c);
  for (const e of [-1, 1]) { k.box('glass', 1.05, 2.2, 0.06, 0.3 + e * 0.57, y + 1.14, fz + 0.08, 0x50707a); k.box('window', 0.95, 2.1, 0.02, 0.3 + e * 0.57, y + 1.14, fz + 0.12, 0xffc880); }
  k.box('stucco', 4.4, 0.26, 2.2, 0.3, y + 2.75, fz + 1.1, aqua);
  k.box('neon', 4.5, 0.07, 0.05, 0.3, y + 2.75, fz + 2.23, 0xff7a5c);
  for (const e of [-1, 1]) { k.cyl('stucco', 0.13, 0.13, 2.65, 0.3 + e * 1.95, y + 1.3, fz + 1.9, 0xffffff, { seg: 12 }); k.box('neon', 0.05, 0.07, 2.2, 0.3 + e * 2.23, y + 2.75, fz + 1.1, 0xff7a5c); }
  for (let i = 0; i < 4; i++) k.cyl('glow', 0.12, 0.12, 0.03, -1.1 + i * 0.95, y + 2.6, fz + 1.3, 0xffd8a0, { seg: 9 });
  // Guest floors: slabs, balconies and windows. Some rooms stay dark.
  for (let f = 1; f < n; f++) {
    const by = y + 0.45 + f * F;
    k.box('stucco', W + 0.24, 0.14, D + 0.24, 0, by - 0.05, z, f % 2 ? aqua : coral);
    for (let i = 0; i < 3; i++) {
      const x = -1.05 + i * 2.35, lit = (f * 5 + i * 3) % 7 < 5 ? [0xffc070, 0xffdca0, 0xffb060][(f + i) % 3] : null;
      P.windowPane(k, x, by + 1.1, fz + 0.03, 0, 1.5, 1.7, lit, 0x5a7a7c);
      k.box('stucco', 2.1, 0.12, 1, x, by + 0.06, fz + 0.5, 0xffffff);
      k.box('glass', 2.05, 0.75, 0.05, x, by + 0.52, fz + 0.97, 0x8ac8d0);
      k.box('chrome', 2.1, 0.05, 0.07, x, by + 0.93, fz + 0.97);
      for (const e of [-1, 1]) { k.box('glass', 0.05, 0.75, 0.95, x + e * 1.03, by + 0.52, fz + 0.48, 0x8ac8d0); k.box('chrome', 0.06, 0.05, 1, x + e * 1.03, by + 0.93, fz + 0.48); }
    }
    for (const e of [-1, 1]) for (const q of [-1.6, 0, 1.6]) P.windowPane(k, e * (W / 2 + 0.03), by + 1.15, z + q, (e * Math.PI) / 2, 1, 1.3, (f * 3 + q * 5 + e) % 4 > 1.5 ? null : 0xffc478, 0x5a7a7c);
    for (let i = 0; i < 4; i++) P.windowPane(k, -3.9 + i * 2.6, by + 1.15, z - D / 2 - 0.03, Math.PI, 1, 1.3, (f + i) % 3 ? 0xffc478 : null, 0x5a7a7c);
  }
  const top = y + H;
  for (const j of [-1, 1]) k.box('stucco', W + 0.2, 0.45, 0.2, 0, top + 0.2, z + (j * D) / 2, 0xffffff);
  for (const e of [-1, 1]) k.box('stucco', 0.2, 0.45, D + 0.2, (e * W) / 2, top + 0.2, z, 0xffffff);
  k.box('concrete', W - 0.2, 0.06, D - 0.2, 0, top + 0.02, z, 0xc8c0b4);
  s.neonStrip(0, top + 0.46, fz + 0.1, W + 0.2, 0.06, 0x40e8e0);
  s.neonStrip(-W / 2 - 0.1, top + 0.46, z, 0.06, D + 0.2, 0x40e8e0);
  P.acUnit(k, 3.6, top + 0.04, z - 1.4, 1);
  P.acUnit(k, 2, top + 0.04, z - 1.5, 0.8);
  // Pool terrace.
  const px = -3.1, pz = 3.4;
  k.box('painted', 4.8, 0.14, 3.1, px, y + 0.05, pz, 0xffffff);
  k.box('gloss', 4.2, 0.1, 2.5, px, y + 0.09, pz, 0x1fb4cc);
  for (const e of [-1, 1]) { k.box('window', 4.1, 0.02, 0.1, px, y + 0.15, pz + e * 1.18, 0x40d8f0); k.box('window', 0.1, 0.02, 2.4, px + e * 2.03, y + 0.15, pz, 0x40d8f0); }
  for (let i = 0; i < 3; i++) k.box('gloss', 4, 0.02, 0.05, px, y + 0.145, pz - 0.65 + i * 0.65, 0x128aa4);
  for (const e of [-1, 1]) { k.beam('chrome', [px + 2.3, y, pz + e * 0.25], [px + 2.3, y + 0.8, pz + e * 0.25], 0.03); k.beam('chrome', [px + 2.3, y + 0.8, pz + e * 0.25], [px + 1.8, y + 0.15, pz + e * 0.25], 0.03); }
  const beds: [number, number, number][] = [[-5.0, 1.15, 0], [-3.9, 1.15, 0], [-2.8, 1.15, 0]];
  if (L >= 2) beds.push([3, 4.2, Math.PI / 2 + Math.PI], [3, 3, Math.PI / 2 + Math.PI]);
  for (const [x, zz, ry] of beds) { P.sunbed(k, x, y, zz, ry, 0xfff4e4); s.spot(x, y + 0.42, zz, ry, 'lounge'); }
  P.umbrella(k, 4.9, y, 2.2, 0xf08a70, 0xfff8ee, 1.25, 2.4);
  P.roundTable(k, 4.6, 1.1, y, 2, 0xf4e6d8);
  for (let i = 0; i < 2; i++) { const a = i * Math.PI + 0.6; s.spot(4.6 + Math.sin(a) * 0.98, y + 0.47, 1.1 + Math.cos(a) * 0.98, a + Math.PI, 'sit'); }
  for (const [x, zz, q] of [[-5.5, 5.4, 1.5], [5.4, 5.4, 1.4], [2.6, 0.2, 1]] as const) P.pot(k, x, y, zz, q, 100 + x, 0x4aa09c);
  k.box('plain', 1.5, 0.02, 5, 0.3, y + 0.015, fz + 2.6, 0xd86a54);
  s.staff.push({ x: -1, y, z: fz + 1, ry: 0 }, { x: 1.6, y, z: fz + 1, ry: 0 }, { x: 2.4, y, z: fz + 2.3, ry: -0.3 }, { x: -0.5, y, z: 5.2, ry: 0.5 });
  s.lamp(0.3, fz + 1.8, 9, WARM, 1); s.lamp(px, pz, 6, '#40d8e8', 1.1); s.lamp(4, 1.6, 7, WARM, 0.8);
  s.lamp(-7, z, 7, '#60e8e0', 0.6); s.lamp(7, z, 7, WARM, 0.6);
  if (L >= 2) {
    P.railing(k, -1.6, z + 2.1, 5, z + 2.1, top + 0.04, 0xffffff);
    for (const x of [0, 2.4]) { P.umbrella(k, x, top + 0.04, z + 0.6, 0x5cb8b4, 0xfff8ee, 1.1, 2.2); P.roundTable(k, x, z + 0.6, top + 0.04, 3, 0xf4e6d8); }
    k.bulbs([-1.8, top + 2.5, z + 2.1], [5, top + 2.5, z + 2.1], 16, 0.45);
    for (const x of [-1.8, 5]) k.cyl('metal', 0.04, 0.05, 2.5, x, top + 1.25, z + 2.1, 0xf0f0f0);
    k.bulbs([-5.6, y + 2.8, 5.6], [1.6, y + 2.8, 5.6], 16, 0.4); for (const x of [-5.6, 1.6]) k.cyl('painted', 0.05, 0.06, 2.8, x, y + 1.4, 5.6, 0xffffff);
  }
  if (L >= 3) {
    k.box('stucco', 5, 2.4, 2.6, 2.4, top + 1.2, z - 1.05, coral);
    k.box('stucco', 5.6, 0.2, 3.3, 2.4, top + 2.5, z - 0.95, 0xffffff);
    P.windowPane(k, 2.4, top + 1.2, z + 0.28, 0, 4.4, 1.7, 0xffc878, 0x5a7a7c);
    P.windowPane(k, 4.93, top + 1.2, z - 1.05, Math.PI / 2, 1.8, 1.5, 0xffc878, 0x5a7a7c);
    s.neonStrip(2.4, top + 2.5, z + 0.72, 5.6, 0.06, 0xff7a5c);
    k.cyl('concrete', 1.5, 1.5, 0.2, -3.6, top + 1.95 + 0.0, z - 0.6, 0xe0dcd4, { seg: 28 });
    k.cyl('concrete', 1.1, 1.3, 1.8, -3.6, top + 0.95, z - 0.6, 0xe0dcd4, { seg: 20 });
    const g = new THREE.TorusGeometry(1.45, 0.05, 5, 28); g.rotateX(Math.PI / 2);
    k.add('neon', g, -3.6, top + 2.1, z - 0.6, 0xffd060);
    s.lamp(0, 6.5, 8, '#ff9a70', 0.6);
  }
  return s.done(mats, H + (L >= 3 ? 3.4 : 2.6));
}

export function counterfeit(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.1, W = 6, D = 4.6, x0 = -0.8, z = -1.4, H = 3.3, fz = z + D / 2;
  k.box('concrete', 7.9, 0.14, 7.9, 0, 0.03, 0, 0xa8a298);
  k.box('brick', W, H, D, x0, y + H / 2, z, 0xb87860);
  k.box('concrete', W + 0.15, 0.4, D + 0.15, x0, y + 0.2, z, 0x8a857a);
  k.box('concrete', W + 0.2, 0.2, D + 0.2, x0, y + H, z, 0x9a9484);
  // Saw-tooth roof with north lights.
  for (let i = 0; i < 3; i++) {
    const x = x0 - 2 + i * 2, by = y + H + 0.1;
    k.at(x, by, z, 0, () => {
      k.box('metalRoof', 2.15, 0.08, D, 0.05, 0.5, 0, 0x90989a, { rz: -0.48 });
      k.box('metal', 0.08, 1, D, -0.96, 0.5, 0, 0x5a6264);
      k.box('window', 0.03, 0.7, D - 0.5, -1.02, 0.52, 0, 0x3f7a4c);
      for (let q = 0; q < 6; q++) k.box('metal', 0.05, 0.75, 0.05, -1.04, 0.52, -D / 2 + 0.3 + q * 0.8, 0x3a4042);
      for (const e of [-1, 1]) k.quad('metalRoof', e > 0 ? [[-0.95, 0, D / 2], [1, 0, D / 2], [-0.95, 1, D / 2], [-0.95, 1, D / 2]] : [[1, 0, -D / 2], [-0.95, 0, -D / 2], [-0.95, 1, -D / 2], [-0.95, 1, -D / 2]], [0, 0, 1, 0.5], 0x90989a);
    });
  }
  k.box('metal', 1.2, 2.2, 0.1, x0 - 1.9, y + 1.1, fz + 0.03, 0x3a5a4a);
  k.box('chrome', 0.06, 0.3, 0.08, x0 - 1.5, y + 1.1, fz + 0.12);
  k.sphere('glow', 0.11, x0 - 1.9, y + 2.5, fz + 0.25, 0xffb050, 1, 7);
  k.box('metal', 1.4, 0.08, 0.7, x0 - 1.9, y + 2.65, fz + 0.35, 0x30383a);
  // Open bay showing the press.
  k.box('plain', 2.9, 2.5, 0.06, x0 + 1.2, y + 1.25, fz + 0.01, 0x14181a);
  k.box('window', 2.7, 0.3, 0.03, x0 + 1.2, y + 2.3, fz + 0.05, 0x90ffa8);
  k.at(x0 + 1.2, y, fz + 0.75, 0, () => {
    k.box('metal', 1.9, 0.7, 0.9, 0, 0.35, 0, 0x2e5a4c);
    for (const q of [-0.5, 0, 0.5]) k.cyl('chrome', 0.17, 0.17, 0.84, q, 0.86, 0, 0xffffff, { rx: Math.PI / 2, seg: 12 });
    for (const e of [-1, 1]) k.box('metal', 1.7, 0.6, 0.07, 0, 0.9, e * 0.45, 0x2e5a4c);
    k.box('plain', 0.75, 0.02, 0.62, 1.15, 0.72, 0, 0x7ab088, { rz: -0.2 });
    k.box('glow', 0.12, 0.12, 0.04, -0.7, 1.05, 0.5, 0x40ff70);
  });
  k.box('metal', 3.2, 0.1, 1.5, x0 + 1.2, y + 2.75, fz + 0.7, 0x4a5254);
  for (const e of [-1, 1]) k.cyl('metal', 0.05, 0.05, 2.7, x0 + 1.2 + e * 1.45, y + 1.35, fz + 1.35, 0x4a5254);
  // Notes pegged on drying lines.
  for (let l = 0; l < 1 + L; l++) {
    const lz = 2.2 + l * 0.5 - (l > 2 ? 0 : 0);
    k.beam('plain', [-3.6, y + 1.95, lz], [-0.7, y + 1.95, lz], 0.012, 0xe0e0d8, 4);
    for (let i = 0; i < 8; i++) k.box('cloth', 0.26, 0.42, 0.015, -3.4 + i * 0.35, y + 1.73, lz, i % 3 ? 0x86b890 : 0xa8ccaa, { rx: 0.1 * ((i % 3) - 1) });
  }
  for (const x of [-3.6, -0.7]) { k.box('wood', 0.08, 2.05, 0.08, x, y + 1.02, 2.2, 0x7a5a3a); k.box('wood', 0.08, 2.05, 0.08, x, y + 1.02, 2.2 + L * 0.5, 0x7a5a3a); k.box('wood', 0.08, 0.08, L * 0.5 + 0.1, x, y + 1.98, 2.2 + L * 0.25, 0x7a5a3a); }
  // Paper rolls and ink drums.
  for (let i = 0; i < 3; i++) k.cyl('plain', 0.33, 0.33, 0.9, 2.85, y + 0.34 + (i > 1 ? 0.57 : 0), -2.4 + (i > 1 ? 0.35 : i * 0.7), 0xf0ead8, { rz: Math.PI / 2, seg: 14 });
  for (let i = 0; i < 3; i++) k.cyl('metal', 0.28, 0.28, 0.82, 3.2, y + 0.42, -0.4 + i * 0.62, [0x2a7a4a, 0x26282a, 0x2a5a8a][i], { seg: 12 });
  s.sign('QUICK PRINT', 2.7, 0.55, '#8affa0', x0 + 1.2, y + 3.05, fz + 0.16, 0, 0, { bg: '#16241c' });
  s.sign('COPIES', 1.8, 0.5, '#8affa0', x0 - W / 2 - 0.1, y + 2.7, z, -Math.PI / 2, 0, { bg: '#16241c' });
  P.windowPane(k, x0 - W / 2 - 0.03, y + 1.5, z - 1.2, -Math.PI / 2, 1, 0.9, 0x90e8a0, 0x30383a, true);
  P.windowPane(k, x0 - W / 2 - 0.03, y + 1.5, z + 1.2, -Math.PI / 2, 1, 0.9, null, 0x30383a, true);
  k.cyl('brick', 0.32, 0.4, 2.8, x0 + 2.5, y + H + 1.3, z - 1.7, 0xa86a54, { seg: 12 });
  s.smoke.push([x0 + 2.5, y + H + 2.8, z - 1.7]);
  s.staff.push({ x: x0 + 1.2, y, z: fz + 1.65, ry: Math.PI }, { x: -2.2, y, z: 1.75, ry: 0 }, { x: 2.4, y, z: 0.6, ry: 1.2 });
  s.lamp(x0 + 1.2, fz + 1.2, 7, '#90ffa8', 1); s.lamp(-2.7, 2, 6, WARM, 0.8);
  if (L >= 2) {
    k.box('metalRoof', 1.6, 2.5, 3, 3.05, y + 1.25, -2.4 + 0.3, 0x7a8a80);
    k.box('metalRoof', 1.9, 0.08, 3.3, 3.05, y + 2.6, -2.1, 0x90989a, { rz: -0.12 });
    k.beam('metal', [2.6, y + 2.6, -2.8], [2.6, y + 4.4, -2.8], 0.18, 0xa0a8a8, 10);
    k.beam('metal', [2.6, y + 4.3, -2.8], [1.2, y + 4.3, -2.8], 0.18, 0xa0a8a8, 10);
    for (let i = 0; i < 2; i++) k.at(1.6 + i * 1.3, y, 3, 0.05, () => {
      k.box('wood', 1.05, 0.12, 0.9, 0, 0.06, 0, 0xb08a5c);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2 + ((a + i) % 2); c++) k.box('plain', 0.29, 0.16, 0.38, -0.33 + a * 0.33, 0.2 + c * 0.17, -0.2 + b * 0.42, c % 2 ? 0x7fb08a : 0x94c49c);
    });
  }
  if (L >= 3) {
    k.at(x0 - 1.2, y + H + 0.1, z, 0, () => {
      k.box('brick', 3.4, 2.7, D - 0.4, 0, 1.35, 0, 0xa86a54);
      k.box('concrete', 3.7, 0.2, D - 0.1, 0, 2.75, 0, 0x9a9484);
      P.windowPane(k, 0, 1.5, D / 2 - 0.17, 0, 2.4, 1.3, 0xa8ffb8, 0x2a3234, true);
      P.windowPane(k, -1.73, 1.5, 0, -Math.PI / 2, 2.6, 1.3, 0xa8ffb8, 0x2a3234, true);
      P.acUnit(k, 0.7, 2.85, -1, 0.9);
      k.cyl('gloss', 0.5, 0.1, 0.2, -0.8, 3.4, 0.8, 0xe8ecee, { rx: 0.7, seg: 14 });
      k.cyl('metal', 0.04, 0.05, 0.6, -0.8, 3.1, 0.8, 0x707678);
    });
    s.lamp(-4, z, 6, '#90ffa8', 0.7);
  }
  return s.done(mats, L >= 3 ? 7 : 6);
}

export function lookout(L: number, mats: Mats) {
  const s = new Site(), k = s.k, y = 0.34, h = [3.3, 4.8, 7][L - 1], r = 1.65, top = y + h, steel = L >= 3, leg = steel ? 0x8a98a0 : 0xf2ece0, red = 0xd8402e;
  s.platform(5.9, 5.9, y, 0xe8dccc);
  const m = steel ? 'metal' : 'painted';
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam(m, [a * (r + 0.55), y, b * (r + 0.55)], [a * (r - 0.15), top, b * (r - 0.15)], 0.12, leg, 8);
  const at = (t: number) => r + 0.55 - 0.7 * t, levels = L + 1;
  for (let i = 0; i < levels; i++) {
    const t0 = i / levels, t1 = (i + 1) / levels, w0 = at(t0), w1 = at(t1), y0 = y + h * t0, y1 = y + h * t1;
    for (const e of [-1, 1]) {
      k.beam(m, [-w0, y0 + 0.1, e * w0], [w1, y1, e * w1], 0.055, leg); k.beam(m, [w0, y0 + 0.1, e * w0], [-w1, y1, e * w1], 0.055, leg);
      k.beam(m, [e * w0, y0 + 0.1, -w0], [e * w1, y1, w1], 0.055, leg); k.beam(m, [e * w0, y0 + 0.1, w0], [e * w1, y1, -w1], 0.055, leg);
      if (i) { k.beam(m, [-w0, y0, e * w0], [w0, y0, e * w0], 0.07, leg); k.beam(m, [e * w0, y0, -w0], [e * w0, y0, w0], 0.07, leg); }
    }
  }
  // Ladder.
  for (const e of [-1, 1]) k.beam('metal', [e * 0.25 + 1, y, 2.7], [e * 0.25 + 1, top, 2.05], 0.035, 0x50585c);
  for (let i = 1; i < h / 0.35; i++) { const t = (i * 0.35) / h; k.beam('metal', [0.75, y + i * 0.35, 2.7 - 0.65 * t], [1.25, y + i * 0.35, 2.7 - 0.65 * t], 0.025, 0x50585c, 5); }
  k.box('deck', 4.4, 0.16, 4.4, 0, top, 0, 0xd8b088);
  for (const e of [-1, 1]) {
    P.railing(k, -2.1, e * 2.1, 2.1, e * 2.1, top + 0.08, steel ? 0xc8d0d4 : 0xffffff);
    P.railing(k, e * 2.1, -2.1, e * 2.1, 2.1, top + 0.08, steel ? 0xc8d0d4 : 0xffffff);
  }
  // Cabin.
  const cw = 2.5, ch = 2.3, cz = -0.35, cy = top + 0.08;
  k.box('painted', cw, 1, cw, 0, cy + 0.5, cz, steel ? 0x3a5a68 : red);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('painted', 0.14, ch, 0.14, a * (cw / 2 - 0.07), cy + ch / 2, cz + b * (cw / 2 - 0.07), 0xffffff);
  k.box('glass', cw - 0.1, 0.95, cw - 0.1, 0, cy + 1.5, cz, 0x6a98a8);
  for (const e of [-1, 1]) { k.box('window', cw - 0.35, 0.7, 0.02, 0, cy + 1.5, cz + e * (cw / 2 - 0.03), 0xffc070); k.box('window', 0.02, 0.7, cw - 0.35, e * (cw / 2 - 0.03), cy + 1.5, cz, 0xffc070); }
  if (steel) { k.box('metal', 3.3, 0.16, 3.3, 0, cy + ch + 0.05, cz, 0x2a3a42); k.box('neon', 3.34, 0.05, 3.34, 0, cy + ch + 0.05, cz, 0x40b8ff); }
  else k.add('metalRoof', new THREE.ConeGeometry(2.5, 1, 4).rotateY(Math.PI / 4), 0, cy + ch + 0.5, cz, 0xb8503c);
  const roof = cy + ch + (steel ? 0.15 : 0.9);
  k.cyl('metal', 0.03, 0.04, 1.6, 0, roof + 0.8, cz, 0xd0d4d6);
  k.quad('cloth', [[0.03, roof + 1.05, cz], [0.95, roof + 0.95, cz], [0.95, roof + 1.5, cz], [0.03, roof + 1.55, cz]], [0, 0, 1, 1], red);
  s.sign('LOOKOUT', 2.3, 0.5, '#ffd070', 0, top - 0.42, 2.26, 0, 0, { bg: '#20303a' });
  s.sign('LOOKOUT', 2.3, 0.5, '#ffd070', -2.26, top - 0.42, 0, -Math.PI / 2, 0, { bg: '#20303a' });
  k.sphere('glow', 0.13, -1.95, top + 1.3, 1.95, 0xffb050, 1, 8);
  // Telescope on the rail.
  k.beam('metal', [-1.2, top, 1.75], [-1.2, top + 1.15, 1.75], 0.05, 0x40484c); k.beam('chrome', [-1.2, top + 1.1, 1.45], [-1.2, top + 1.35, 2.35], 0.09, GOLD, 10);
  P.crate(k, -2.2, y, -2.1, 0.7, 0.2); P.pot(k, 2.4, y, -2.3, 0.8, 111); P.bin(k, 2.4, y, 2.4, red);
  k.add('plain', new THREE.TorusGeometry(0.34, 0.09, 8, 18), -2.45, y + 0.9, 2.05, 0xf4f0e8, { ry: -Math.PI / 4 });
  s.staff.push({ x: -1.2, y: top + 0.08, z: 1.25, ry: 0 }, { x: 1.55, y: top + 0.08, z: 1.5, ry: 0.8 }, { x: -1.7, y: top + 0.08, z: -0.6, ry: -1.6 });
  s.lamp(0, 0.6, 7, WARM, 0.9);
  if (L >= 2) {
    // Searchlight: the feature turns every group named watchbeam.
    const g = new THREE.Group();
    g.name = 'watchbeam';
    g.position.set(1.4, top + 1.55, 1.45);
    const c = new THREE.CylinderGeometry(2.6, 0.2, 26, 20, 1, true);
    c.translate(0, 13, 0); c.rotateX(Math.PI / 2 + 0.22);
    const beam = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.075, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const head = new THREE.CylinderGeometry(0.28, 0.22, 0.45, 12); head.rotateX(Math.PI / 2 + 0.22);
    head.setAttribute('color', new THREE.BufferAttribute(new Float32Array(head.attributes.position.count * 3).fill(0.25), 3));
    g.add(beam, new THREE.Mesh(head, mats.metal));
    s.extra.push(g);
    k.cyl('metal', 0.06, 0.09, 1.4, 1.4, top + 0.75, 1.45, 0x40484c);
    P.stool(k, 0.4, 1.6, top + 0.08);
    k.bulbs([-2.1, top + 1.2, 2.15], [2.1, top + 1.2, 2.15], 10, 0.15);
  }
  if (steel) {
    k.cyl('metal', 0.05, 0.05, 2.6, 0.9, roof + 1.3, cz - 0.9, 0xd0d4d6);
    for (let i = 0; i < 4; i++) k.box('metal', 1 - i * 0.18, 0.03, 0.03, 0.9, roof + 1.4 + i * 0.32, cz - 0.9, 0xd0d4d6);
    k.cyl('gloss', 0.65, 0.12, 0.24, -0.9, roof + 0.7, cz + 0.4, 0xf0f2f4, { rx: 0.9, seg: 16 }); k.cyl('metal', 0.05, 0.05, 0.6, -0.9, roof + 0.3, cz + 0.4, 0x707678);
    k.sphere('glow', 0.14, 0.9, roof + 2.7, cz - 0.9, 0xff3020, 1, 7);
    k.box('metalRoof', 1.7, 1.5, 1.4, 0, y + 0.75, -1.1, 0x4a6a78);
  }
  return s.done(mats, h + (steel ? 5.4 : 4.6));
}
