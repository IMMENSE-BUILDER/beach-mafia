import * as THREE from 'three';
import { Kit } from './kit';
import type { MatKey, Mats } from './materials';
import { lerp } from './util';

/** All vehicles face +Z with their origin on the waterline or road. */
export function hull(k: Kit, o: { len: number; beam: number; free: number; draft: number; side: number; bottom: number; stripe?: number; deck: number; mat?: MatKey; bluff?: number }) {
  const N = 16, pos: number[] = [], cols: number[] = [], idx: number[] = [];
  const cs = new THREE.Color(o.side), cb = new THREE.Color(o.bottom), ct = new THREE.Color(o.stripe ?? o.side);
  const ring = 7;
  const w = (t: number) => (o.beam / 2) * (t < 0.45 ? lerp(0.86, 1, t / 0.45) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, o.bluff ?? 2.2)), 0.72));
  const top = (t: number) => o.free * (1 + 0.42 * t * t);
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = (t - 0.5) * o.len, W = w(t), T = top(t), keel = -o.draft * (1 - Math.pow(t, 5));
    const flare = 1 - 0.3 * t;
    const pts: [number, number, THREE.Color][] = [
      [-W, T, cs], [-W * lerp(1, flare, 0.4), T * 0.68, ct], [-W * flare * 0.93, T * 0.3, cs], [0, keel, cb], [W * flare * 0.93, T * 0.3, cs], [W * lerp(1, flare, 0.4), T * 0.68, ct], [W, T, cs],
    ];
    for (const [x, y, c] of pts) { pos.push(x, y, z + (y > 0 ? t * t * T * 0.25 : 0)); cols.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < ring - 1; j++) {
    const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  for (let j = 1; j < ring - 1; j++) idx.push(0, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add(o.mat ?? 'gloss', g);
  const dp: number[] = [], di: number[] = [], dy = 0.07;
  for (let i = 0; i <= N; i++) {
    const t = i / N, W = w(t) * 0.96, T = top(t) - dy, z = (t - 0.5) * o.len + t * t * T * 0.25;
    dp.push(-W, T, z, W, T, z);
    if (i < N) { const a = i * 2; di.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  d.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((dp.length / 3) * 2).fill(0), 2));
  d.setIndex(di);
  d.computeVertexNormals();
  k.add('plain', d, 0, 0, 0, o.deck);
  return { w, top };
}

export const outboard = (k: Kit, x: number, z: number, y: number, c = 0x16181b) => {
  k.box('gloss', 0.34, 0.5, 0.5, x, y + 0.35, z, c);
  k.box('gloss', 0.3, 0.14, 0.4, x, y + 0.67, z, 0x2a2d31);
  k.box('metal', 0.13, 0.95, 0.2, x, y - 0.3, z + 0.02, 0x3a3e42);
};

const screen = (k: Kit, w: number, h: number, y: number, z: number, tilt = -0.65) =>
  k.box('glass', w, h, 0.04, 0, y, z, 0x1c2a34, { rx: tilt });

export function speedboat(mats: Mats, body = 0x23272d, stripe = 0xb01f2c) {
  const k = new Kit();
  hull(k, { len: 8.2, beam: 2.35, free: 0.78, draft: 0.5, side: body, bottom: 0x101214, stripe, deck: 0x383d44 });
  k.box('plain', 1.72, 0.3, 3.1, 0, 0.72, -1.35, 0x14161a);
  k.box('plain', 1.6, 0.1, 2.9, 0, 0.84, -1.35, 0x7a5a3c);
  const g = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(0.78, 0.34, 1.75);
  k.add('gloss', g, 0, 0.82, 1.5, body);
  k.box('gloss', 0.18, 0.03, 2.6, 0, 1.13, 1.4, stripe);
  screen(k, 1.55, 0.6, 1.32, 0.18);
  for (const s of [-1, 1]) {
    k.box('glass', 0.04, 0.4, 0.8, s * 0.79, 1.2, -0.3, 0x1c2a34, { rz: s * 0.15 });
    k.box('plain', 0.56, 0.24, 0.55, s * 0.4, 1.0, -0.7, 0xe8e2d6);
    k.box('plain', 0.56, 0.55, 0.14, s * 0.4, 1.25, -1.0, 0xe8e2d6, { rx: -0.12 });
    k.beam('chrome', [s * 0.98, 1.0, -2.6], [s * 0.95, 1.1, -0.6], 0.025);
    k.beam('chrome', [s * 0.75, 1.0, 2.1], [s * 0.2, 1.24, 3.7], 0.025);
  }
  k.box('plain', 1.5, 0.3, 0.5, 0, 1.0, -2.5, 0xe8e2d6);
  outboard(k, -0.4, -4.3, 0.42);
  outboard(k, 0.4, -4.3, 0.42);
  k.sphere('glow', 0.06, -0.3, 1.2, 3.4, 0xff4040, 1, 6);
  k.sphere('glow', 0.06, 0.3, 1.2, 3.4, 0x40ff70, 1, 6);
  k.cyl('chrome', 0.13, 0.13, 0.1, 0, 1.16, 2.7, 0xffffff, { rx: Math.PI / 2 });
  k.sphere('glow', 0.1, 0, 1.17, 2.76, 0xfff2cc, 1, 7);
  return k.build(mats);
}

export function skiff(mats: Mats, body = 0x8a5a34, motor = true) {
  const k = new Kit();
  hull(k, { len: 5.6, beam: 1.8, free: 0.55, draft: 0.3, side: body, bottom: 0x4a3424, stripe: 0xe8dcc4, deck: 0x9a744c, mat: motor ? 'gloss' : 'plain' });
  k.box('plain', 1.25, 0.12, 3.4, 0, 0.52, -0.2, 0x4e3a28);
  for (const z of [-1.4, 0, 1.2]) k.box('wood', 1.5, 0.07, 0.34, 0, 0.66, z, 0xc09464);
  if (motor) outboard(k, 0, -2.95, 0.3, 0x30363c);
  return k.build(mats);
}

export function patrolBoat(mats: Mats) {
  const k = new Kit();
  hull(k, { len: 12.5, beam: 3.7, free: 1.35, draft: 0.8, side: 0xf0f2f2, bottom: 0x1a2a44, stripe: 0xd23a22, deck: 0x8c959b, bluff: 2.7 });
  k.box('gloss', 2.5, 1.55, 3.6, 0, 2.1, -0.5, 0xf4f5f4);
  k.box('glass', 2.54, 0.6, 3.1, 0, 2.38, -0.4, 0x16222c);
  k.box('glass', 2.2, 0.62, 0.1, 0, 2.4, 1.34, 0x16222c, { rx: -0.3 });
  k.box('gloss', 2.8, 0.14, 4.1, 0, 2.94, -0.45, 0xf4f5f4);
  k.box('gloss', 1.6, 0.6, 1.3, 0, 3.25, -0.9, 0xe6e9ea);
  k.cyl('metal', 0.05, 0.07, 2.0, 0, 4.4, -1.1, 0xb8bcc0);
  k.box('gloss', 1.1, 0.12, 0.18, 0, 4.6, -1.1, 0xffffff);
  k.sphere('gloss', 0.28, 0, 5.4, -1.1, 0xffffff);
  k.box('gloss', 0.62, 0.28, 0.62, 0, 3.66, -0.2, 0x2a2e33);
  for (const s of [-1, 1]) {
    k.beam('chrome', [s * 1.6, 1.95, -5.2], [s * 1.6, 2.05, 1.5], 0.035);
    k.beam('chrome', [s * 1.6, 2.05, 1.5], [0, 2.55, 6.1], 0.035);
    for (let i = 0; i < 7; i++) k.cyl('chrome', 0.025, 0.025, 0.7, s * 1.6, 1.65, -5 + i * 1.05);
    k.box('gloss', 0.05, 0.42, 1.2, s * 1.84, 0.95, 1.4, 0xd23a22, { rx: 0.35 });
  }
  k.box('metal', 1.8, 0.7, 1.1, 0, 1.6, -4, 0x565e64);
  outboard(k, -0.8, -6.5, 0.8, 0x202428);
  outboard(k, 0, -6.5, 0.8, 0x202428);
  outboard(k, 0.8, -6.5, 0.8, 0x202428);
  const grp = k.build(mats);
  const bar = lightBar(1.5);
  bar.position.set(0, 3.1, 0.9);
  grp.add(bar);
  grp.userData.bar = bar;
  return grp;
}

export function trawler(mats: Mats) {
  const k = new Kit();
  hull(k, { len: 17, beam: 5, free: 1.9, draft: 1, side: 0x1f2a2c, bottom: 0x501f18, stripe: 0x3c2a22, deck: 0x4e463a, mat: 'plain', bluff: 3 });
  k.box('painted', 3.2, 2.7, 3.4, 0, 3.3, -4.4, 0x5a625e);
  k.box('glass', 3.24, 0.7, 2.6, 0, 3.8, -4.2, 0x1a2226);
  k.box('window', 2.6, 0.5, 0.05, 0, 3.8, -2.68, 0xffa850);
  k.box('metalRoof', 3.7, 0.16, 4, 0, 4.72, -4.4, 0x77706a);
  k.cyl('metal', 0.1, 0.14, 6, 0, 4.6, 1.2, 0x5a4a3a);
  k.beam('metal', [0, 6.8, 1.2], [0, 4.6, 5.2], 0.07, 0x5a4a3a);
  for (let i = 0; i < 6; i++) k.box('wood', 1.0, 0.9, 1.0, -1 + (i % 3), 2.4 + Math.floor(i / 3) * 0.9, -0.6 + (i % 2) * 0.3, 0xb08858);
  k.sphere('glow', 0.14, 0, 7.6, 1.2, 0xff3a2a, 1, 6);
  return k.build(mats);
}

export function jetski(mats: Mats, c: number, c2 = 0xf4f4f0) {
  const k = new Kit();
  hull(k, { len: 2.9, beam: 1.05, free: 0.42, draft: 0.22, side: c, bottom: 0x15181b, stripe: c2, deck: 0x20242a });
  const g = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(0.36, 0.42, 0.95);
  k.add('gloss', g, 0, 0.42, 0.55, c);
  k.box('plain', 0.38, 0.3, 1.25, 0, 0.6, -0.55, 0x1a1c20);
  k.beam('metal', [-0.36, 0.98, 0.22], [0.36, 0.98, 0.22], 0.03, 0x22262a);
  k.box('gloss', 0.2, 0.3, 0.2, 0, 0.84, 0.34, c2, { rx: 0.4 });
  k.box('glass', 0.42, 0.24, 0.03, 0, 1.02, 0.42, 0x223038, { rx: -0.5 });
  return k.build(mats);
}

/** Alternating red and blue emergency lamps. */
export function lightBar(w = 1.2) {
  const g = new THREE.Group();
  const mk = (x: number, c: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.16, 0.26), new THREE.MeshBasicMaterial({ color: c }));
    m.position.x = x;
    m.userData.base = new THREE.Color(c);
    g.add(m);
  };
  mk(-w * 0.26, 0xff1a1a);
  mk(w * 0.26, 0x1a50ff);
  return g;
}
export function flashBar(bar: THREE.Object3D, t: number, on: boolean) {
  bar.children.forEach((c, i) => {
    const m = c as THREE.Mesh, lit = on && Math.sin(t * 13 + i * Math.PI) > 0;
    (m.material as THREE.MeshBasicMaterial).color.copy(m.userData.base as THREE.Color).multiplyScalar(lit ? 6 : 0.35);
  });
}

export type CarKind = 'sedan' | 'convertible' | 'van' | 'police' | 'suv' | 'truck';
function profile(p: [number, number][], w: number, bevel: number) {
  const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

export function car(mats: Mats, kind: CarKind, color: number) {
  const k = new Kit();
  const wheel = (z: number, r = 0.34, w = 0.86) => {
    for (const s of [-1, 1]) {
      k.cyl('plain', r, r, 0.24, s * w, r, z, 0x15161a, { rz: Math.PI / 2, seg: 16 });
      k.cyl('chrome', r * 0.6, r * 0.6, 0.26, s * w, r, z, 0xb8bcc2, { rz: Math.PI / 2, seg: 10 });
    }
  };
  const lamps = (zf: number, zb: number, y: number, x = 0.62) => {
    for (const s of [-1, 1]) {
      k.box('glow', 0.3, 0.14, 0.05, s * x, y, zf, 0xfff0c8);
      k.box('glow', 0.32, 0.12, 0.05, s * x, y + 0.04, zb, 0xc01410);
    }
  };
  if (kind === 'van' || kind === 'truck') {
    if (kind === 'van') {
      k.add('gloss', profile([[-2.4, 0.42], [2.35, 0.42], [2.4, 0.95], [1.75, 1.2], [1.25, 1.95], [0.9, 2.1], [-2.35, 2.1], [-2.42, 1.9]], 1.9, 0.07), 0, 0, 0, color);
      k.box('glass', 1.6, 0.66, 0.05, 0, 1.6, 1.56, 0x141c22, { rx: -0.62 });
      for (const s of [-1, 1]) k.box('glass', 0.03, 0.5, 0.85, s * 0.955, 1.6, 0.85, 0x141c22);
      k.box('plain', 1.75, 0.06, 0.05, 0, 1.0, -2.47, 0x55595c);
    } else {
      k.add('gloss', profile([[0.9, 0.5], [2.6, 0.5], [2.65, 1.1], [2.2, 1.35], [1.8, 2.05], [0.95, 2.1]], 1.95, 0.07), 0, 0, 0, color);
      k.box('glass', 1.65, 0.62, 0.05, 0, 1.7, 2.05, 0x141c22, { rx: -0.55 });
      k.box('metal', 2.1, 0.14, 3.7, 0, 0.78, -1.05, 0x3a3e40);
      k.box('metalRoof', 2.15, 1.9, 3.5, 0, 1.82, -1.05, 0xdedcd4);
    }
    wheel(1.6, 0.38, 0.9);
    wheel(-1.6, 0.38, 0.9);
    lamps(kind === 'van' ? 2.47 : 2.72, kind === 'van' ? -2.49 : -2.8, 0.8, 0.7);
    return k.build(mats);
  }
  const body = kind === 'police' ? 0x16191e : color, tall = kind === 'suv' ? 0.22 : 0;
  k.add('gloss', profile([[-2.25, 0.36], [2.2, 0.36], [2.28, 0.62 + tall * 0.5], [2.1, 0.84 + tall], [0.9, 0.96 + tall], [-1.5, 0.98 + tall], [-2.25, 0.92 + tall], [-2.32, 0.66]], 1.82, 0.08), 0, 0, 0, body);
  if (kind === 'convertible') {
    k.box('plain', 1.42, 0.12, 1.9, 0, 0.99, -0.45, 0x24180f);
    k.box('glass', 1.5, 0.42, 0.04, 0, 1.24, 0.58, 0x2a3a44, { rx: -0.6 });
    for (const z of [-0.2, -1.1]) {
      k.box('plain', 1.35, 0.2, 0.5, 0, 1.06, z, 0x8a2c22);
      k.box('plain', 1.35, 0.42, 0.13, 0, 1.24, z - 0.28, 0x8a2c22, { rx: -0.15 });
    }
  } else {
    const back = kind === 'suv' ? -2.1 : -1.5;
    const top = 1.45 + tall * 1.6;
    k.add('glass', profile([[0.86, 0.94 + tall], [0.22, top - 0.02], [back + 0.55, top], [back, 0.96 + tall]], 1.56, 0.06), 0, 0, 0, 0x121a20);
    k.box('gloss', 1.4, 0.06, 0.22 - back - 0.6, 0, top + 0.045, (0.22 + back + 0.55) / 2, kind === 'police' ? 0xeef0f2 : body);
    if (kind === 'police') {
      for (const s of [-1, 1]) k.box('gloss', 0.03, 0.42, 1.7, s * 0.92, 0.74, -0.25, 0xeef0f2);
      k.box('gloss', 1.5, 0.03, 0.9, 0, 0.93, 1.5, 0x16191e);
    }
  }
  k.box('chrome', 1.7, 0.12, 0.08, 0, 0.5, 2.3, 0xd0d4d8);
  k.box('chrome', 1.7, 0.12, 0.08, 0, 0.5, -2.34, 0xd0d4d8);
  k.box('plain', 0.9, 0.16, 0.05, 0, 0.68, 2.3, 0x14161a);
  wheel(1.4);
  wheel(-1.38);
  lamps(2.33, -2.36, 0.72 + tall * 0.4);
  const g = k.build(mats);
  if (kind === 'police') {
    const b = lightBar(1.2);
    b.position.set(0, 1.62, -0.5);
    g.add(b);
    g.userData.bar = b;
  }
  return g;
}

export function buoy(mats: Mats, green: boolean) {
  const k = new Kit(), c = green ? 0x1f8a4a : 0xc22a22;
  k.cyl('gloss', 0.85, 0.72, 0.6, 0, 0.18, 0, c, { seg: 16 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571;
    k.beam('metal', [Math.sin(a) * 0.55, 0.45, Math.cos(a) * 0.55], [Math.sin(a) * 0.18, 2.4, Math.cos(a) * 0.18], 0.05, c);
  }
  k.cyl('gloss', 0.34, 0.42, 0.5, 0, 1.6, 0, c, { seg: 10 });
  k.cyl('metal', 0.24, 0.24, 0.1, 0, 2.42, 0, 0x2a2e30);
  k.sphere('glow', 0.17, 0, 2.62, 0, green ? 0x30ff70 : 0xff3020, 1.2, 8);
  return k.build(mats);
}
