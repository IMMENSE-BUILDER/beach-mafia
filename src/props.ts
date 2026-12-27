import * as THREE from 'three';
import { Kit } from './kit';
import { seeded } from './util';

const WOOD = 0xb98a5e, DARK = 0x6e4a30;

export function crate(k: Kit, x: number, y: number, z: number, s = 0.8, ry = 0, c: THREE.ColorRepresentation = 0xd6a56c) {
  k.at(x, y, z, ry, () => {
    k.box('wood', s * 0.94, s * 0.94, s * 0.94, 0, s / 2, 0, c);
    const t = s * 0.1, e = s / 2 - t / 2;
    const f = new THREE.Color(c).multiplyScalar(0.72);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        k.box('wood', s, t, t, 0, i > 0 ? s - t / 2 : t / 2, j * e, f);
        k.box('wood', t, t, s, j * e, i > 0 ? s - t / 2 : t / 2, 0, f);
        k.box('wood', t, s, t, i * e, s / 2, j * e, f);
      }
      k.box('wood', t * 0.9, s * 1.18, t * 0.4, 0, s / 2, i * (s / 2 - 0.01), f, { rz: 0.72 });
    }
  });
}

export function crateStack(k: Kit, x: number, y: number, z: number, seed: number, n = 5) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) {
    const lvl = i >= Math.ceil(n * 0.65) ? 1 : 0, j = lvl ? i - Math.ceil(n * 0.65) : i;
    crate(k, x + (j % 3) * 0.95 + (r() - 0.5) * 0.12, y + lvl * 0.82, z + Math.floor(j / 3) * 0.95, 0.82, (r() - 0.5) * 0.24, r() > 0.5 ? 0xd6a56c : 0xb98c5c);
  }
}

export function stool(k: Kit, x: number, z: number, y = 0, c = 0x7a5032) {
  k.cyl('wood', 0.21, 0.19, 0.07, x, y + 0.76, z, c);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.78;
    k.beam('wood', [x + Math.cos(a) * 0.12, y + 0.74, z + Math.sin(a) * 0.12], [x + Math.cos(a) * 0.21, y, z + Math.sin(a) * 0.21], 0.022, DARK, 4);
  }
  k.cyl('chrome', 0.18, 0.18, 0.02, x, y + 0.28, z, 0x9a8a70, { seg: 8 });
}

export function chair(k: Kit, x: number, z: number, ry: number, y = 0, c = WOOD) {
  k.at(x, y, z, ry, () => {
    k.box('wood', 0.46, 0.05, 0.46, 0, 0.46, 0, c);
    for (const i of [-1, 1]) {
      k.box('wood', 0.05, 0.46, 0.05, i * 0.2, 0.23, 0.2, c);
      k.box('wood', 0.05, 1, 0.05, i * 0.2, 0.5, -0.2, c);
    }
    k.box('wood', 0.4, 0.3, 0.04, 0, 0.8, -0.2, c);
  });
}

export function roundTable(k: Kit, x: number, z: number, y = 0, chairs = 4, c = WOOD) {
  k.cyl('wood', 0.62, 0.62, 0.06, x, y + 0.75, z, c, { seg: 16 });
  k.cyl('wood', 0.06, 0.1, 0.74, x, y + 0.37, z, DARK);
  k.cyl('wood', 0.3, 0.34, 0.05, x, y + 0.03, z, DARK);
  k.cyl('glass', 0.045, 0.04, 0.16, x + 0.2, y + 0.86, z + 0.1, 0xe0a040, { seg: 7 });
  k.cyl('glass', 0.045, 0.04, 0.16, x - 0.22, y + 0.86, z - 0.12, 0xd0506a, { seg: 7 });
  k.cyl('plain', 0.14, 0.12, 0.02, x + 0.02, y + 0.79, z - 0.26, 0xf4f0e6);
  for (let i = 0; i < chairs; i++) {
    const a = (i / chairs) * Math.PI * 2 + 0.6;
    chair(k, x + Math.sin(a) * 0.98, z + Math.cos(a) * 0.98, a + Math.PI, y, c);
  }
}

export function picnic(k: Kit, x: number, z: number, ry: number, y = 0) {
  k.at(x, y, z, ry, () => {
    k.box('wood', 1.9, 0.06, 0.8, 0, 0.76, 0, 0xc89868);
    for (const s of [-1, 1]) {
      k.box('wood', 1.9, 0.05, 0.3, 0, 0.45, s * 0.72, 0xc08e5e);
      k.box('wood', 0.09, 0.05, 1.7, s * 0.7, 0.38, 0, DARK);
      k.box('wood', 0.09, 0.86, 0.09, s * 0.7, 0.38, 0.28, DARK, { rx: 0.5 });
      k.box('wood', 0.09, 0.86, 0.09, s * 0.7, 0.38, -0.28, DARK, { rx: -0.5 });
    }
    for (const [px, pz, c] of [[-0.5, 0.18, 0xd96a3a], [0.4, -0.2, 0xe6b050], [0.1, 0.2, 0xc24030]] as const) {
      k.cyl('plain', 0.15, 0.12, 0.025, px, 0.805, pz, 0xf6f2ea, { seg: 12 });
      k.sphere('plain', 0.08, px, 0.83, pz, c, 0.5, 7);
    }
  });
}

export function umbrella(k: Kit, x: number, y: number, z: number, a: number, b: number, r = 1.5, h = 2.4) {
  k.cyl('wood', 0.035, 0.035, h, x, y + h / 2, z, 0xe8d8b8, { seg: 6 });
  const seg = 16, pos: number[] = [], uv: number[] = [], cols: number[] = [];
  const ca = new THREE.Color(a), cb = new THREE.Color(b);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, c = Math.floor(i / 2) % 2 ? ca : cb;
    const P = (an: number, rr: number, yy: number) => [Math.sin(an) * rr, yy, Math.cos(an) * rr];
    const ring = [[0, 0.62], [r * 0.55, 0.42], [r, 0.04], [r * 1.01, -0.13]];
    for (let j = 0; j < 3; j++) {
      const [r0, y0] = ring[j], [r1, y1] = ring[j + 1];
      for (const v of [P(a0, r0, y0), P(a0, r1, y1), P(a1, r1, y1), P(a0, r0, y0), P(a1, r1, y1), P(a1, r0, y0)]) pos.push(...v);
      for (let q = 0; q < 6; q++) { uv.push(0, j / 3); cols.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  k.add('cloth', g, x, y + h - 0.35, z);
  k.sphere('plain', 0.06, x, y + h + 0.3, z, 0xffffff, 1, 6);
}

export function sunbed(k: Kit, x: number, y: number, z: number, ry: number, c = 0xf6f0e2) {
  k.at(x, y, z, ry, () => {
    k.box('wood', 0.72, 0.06, 1.3, 0, 0.3, 0.3, 0xcaa070);
    k.box('wood', 0.72, 0.06, 0.8, 0, 0.5, -0.66, 0xcaa070, { rx: 0.55 });
    k.box('plain', 0.64, 0.09, 1.26, 0, 0.37, 0.3, c);
    k.box('plain', 0.64, 0.09, 0.76, 0, 0.575, -0.64, c, { rx: 0.55 });
    for (const i of [-1, 1]) for (const j of [-0.35, 0.85]) k.box('wood', 0.06, 0.3, 0.06, i * 0.31, 0.15, j, DARK);
  });
}

export function towel(k: Kit, x: number, y: number, z: number, ry: number, c: number) {
  k.at(x, y, z, ry, () => {
    k.box('plain', 0.95, 0.03, 1.9, 0, 0.03, 0, c);
    for (const i of [-0.75, 0.75]) k.box('plain', 0.96, 0.034, 0.16, 0, 0.03, i, 0xfaf6ee);
  });
}

export function surfboard(k: Kit, x: number, y: number, z: number, ry: number, c: number, c2: number, lean = 0.12, h = 2.2) {
  const g = new THREE.SphereGeometry(1, 14, 12);
  g.scale(0.27, h / 2, 0.045);
  k.at(x, y, z, ry, () => {
    k.add('gloss', g, 0, h / 2, 0, c, { rx: -lean });
    const s = new THREE.SphereGeometry(1, 10, 10);
    s.scale(0.07, h / 2.1, 0.056);
    k.add('gloss', s, 0, h / 2, 0, c2, { rx: -lean });
  });
}

export function lampPost(k: Kit, x: number, y: number, z: number, h = 3.9) {
  k.cyl('metal', 0.05, 0.08, h, x, y + h / 2, z, 0x2a2d30, { seg: 8 });
  k.cyl('metal', 0.14, 0.18, 0.3, x, y + 0.15, z, 0x2a2d30, { seg: 8 });
  k.cyl('metal', 0.04, 0.22, 0.16, x, y + h + 0.5, z, 0x2a2d30, { seg: 8 });
  k.cyl('glow', 0.17, 0.12, 0.38, x, y + h + 0.22, z, 0xffc476, { seg: 8 });
  k.cyl('metal', 0.14, 0.05, 0.08, x, y + h, z, 0x2a2d30, { seg: 8 });
}

export function torch(k: Kit, x: number, y: number, z: number, h = 1.9) {
  k.cyl('wood', 0.045, 0.055, h, x, y + h / 2, z, 0x8a6238, { seg: 6 });
  k.cyl('wood', 0.13, 0.06, 0.26, x, y + h + 0.05, z, 0x5e3f24, { seg: 8 });
  const g = new THREE.ConeGeometry(0.11, 0.42, 7);
  k.add('glow', g, x, y + h + 0.36, z, 0xff8a30);
  k.sphere('glow', 0.1, x, y + h + 0.2, z, 0xffd070, 1, 7);
}

export function bench(k: Kit, x: number, y: number, z: number, ry: number) {
  k.at(x, y, z, ry, () => {
    for (let i = 0; i < 3; i++) k.box('wood', 1.8, 0.05, 0.14, 0, 0.45, 0.17 - i * 0.17, 0xb07c4c);
    for (let i = 0; i < 2; i++) k.box('wood', 1.8, 0.14, 0.05, 0, 0.66 + i * 0.2, -0.27, 0xb07c4c, { rx: -0.14 });
    for (const s of [-0.75, 0.75]) {
      k.box('metal', 0.06, 0.44, 0.5, s, 0.22, -0.02, 0x26282a);
      k.box('metal', 0.06, 0.55, 0.06, s, 0.7, -0.29, 0x26282a, { rx: -0.14 });
    }
  });
}

export function bin(k: Kit, x: number, y: number, z: number, c = 0x2e5e8a) {
  k.cyl('metal', 0.26, 0.23, 0.82, x, y + 0.41, z, c, { seg: 12 });
  k.cyl('metal', 0.28, 0.28, 0.08, x, y + 0.86, z, 0x22262a, { seg: 12 });
}

export function acUnit(k: Kit, x: number, y: number, z: number, s = 1) {
  k.box('metal', 1.3 * s, 0.85 * s, 1.1 * s, x, y + 0.43 * s, z, 0xaeb2b2);
  k.cyl('plain', 0.4 * s, 0.4 * s, 0.05, x, y + 0.88 * s, z, 0x24282a, { seg: 14 });
  for (let i = 0; i < 4; i++) k.box('metal', 1.0 * s, 0.05, 0.02, x, y + (0.2 + i * 0.15) * s, z + 0.56 * s, 0x606668);
}

export function pot(k: Kit, x: number, y: number, z: number, s = 1, seed = 1, c = 0xa85a34) {
  k.cyl('plain', 0.3 * s, 0.2 * s, 0.5 * s, x, y + 0.25 * s, z, c, { seg: 12 });
  k.cyl('plain', 0.27 * s, 0.27 * s, 0.04, x, y + 0.5 * s, z, 0x3a2a1c, { seg: 10 });
  k.add('leaf', frondBush(9, 1.0 * s, seed), x, y + 0.45 * s, z);
}

/** Arching fronds radiating from the origin, used for palms, ferns and pot plants. */
export function frondBush(n: number, len: number, seed: number, droop = 1, lift = 0.75, leaflets = 13, width = 1) {
  const r = seeded(seed), pos: number[] = [], uv: number[] = [], cols: number[] = [], nor: number[] = [];
  const c = new THREE.Color(), a = new THREE.Color(0x3f7a2c), b = new THREE.Color(0x8fae3e), d = new THREE.Color(0xb08a44);
  const N = new THREE.Vector3();
  const tri = (p: THREE.Vector3[], tip: number[], col: THREE.Color, nn: THREE.Vector3) => {
    p.forEach((v, i) => { pos.push(v.x, v.y, v.z); uv.push(tip[i], 0); cols.push(col.r, col.g, col.b); nor.push(nn.x, nn.y, nn.z); });
  };
  for (let f = 0; f < n; f++) {
    const an = (f / n) * Math.PI * 2 + (r() - 0.5) * 0.5, up = lift * (0.45 + r() * 0.95), L = len * (0.82 + r() * 0.3);
    const old = f % 5 === 4 && droop >= 1.2;
    const dirx = Math.sin(an), dirz = Math.cos(an);
    const at = (t: number) => {
      const out = Math.sin(Math.min(1, t) * 1.45) * L * (old ? 0.6 : 0.86);
      const y = (old ? 0.1 : up) * L * t * 0.95 - t * t * L * (0.62 * droop + (old ? 0.55 : 0));
      return new THREE.Vector3(dirx * out, y, dirz * out);
    };
    const side = new THREE.Vector3(dirz, 0, -dirx);
    c.copy(a).lerp(b, r() * 0.8);
    if (old) c.lerp(d, 0.7);
    for (let i = 0; i < leaflets; i++) {
      const t = 0.1 + (i / leaflets) * 0.88, p = at(t), q = at(t + 0.92 / leaflets);
      const w = L * 0.3 * width * Math.sin(Math.min(1, t * 0.88 + 0.12) * Math.PI * 0.94) + 0.05;
      for (const s of [-1, 1]) {
        const tip = q.clone().addScaledVector(side, s * w).add(new THREE.Vector3(dirx * w * 0.35, -w * (0.32 + r() * 0.3), dirz * w * 0.35));
        N.copy(side).multiplyScalar(s * 0.5).add(new THREE.Vector3(dirx * 0.2, 0.85, dirz * 0.2)).normalize();
        const k = 0.8 + r() * 0.4, cc = c.clone().multiplyScalar(k);
        const mid = p.clone().lerp(q, 0.72);
        tri(s > 0 ? [p, mid, tip] : [p, tip, mid], [t, t, 1], cc, N);
      }
    }
    for (let i = 0; i < 5; i++) {
      const p = at(i / 5), q = at((i + 1) / 5), w = 0.028 * len * (1 - i / 6) * 0.6;
      N.set(0, 1, 0);
      const s = side.clone().multiplyScalar(w);
      const col = new THREE.Color(0x8a9a4a);
      tri([p.clone().add(s), q.clone().add(s), q.clone().sub(s)], [i / 5, i / 5, i / 5], col, N);
      tri([p.clone().add(s), q.clone().sub(s), p.clone().sub(s)], [i / 5, i / 5, i / 5], col, N);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

/** Full palm: curved ringed trunk, coconuts and a crown. Returned as one leaf-material geometry set. */
export function palmParts(seed: number, h: number) {
  const r = seeded(seed), k = new Kit(), lean = 0.5 + r() * 1.3;
  const at = (t: number): [number, number, number] => [lean * t * t, h * t, 0.2 * Math.sin(t * 3)];
  const segs = 11;
  for (let i = 0; i < segs; i++) {
    const a = at(i / segs), b = at((i + 1) / segs), w = 0.2 - (i / segs) * 0.09 + (i === 0 ? 0.1 : 0);
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length() + 0.03;
    const g = new THREE.CylinderGeometry(w * 1.02, w * 0.84, l, 8, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    A.add(B).multiplyScalar(0.5);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, 0, 0);
    k.add('leaf', g, A.x, A.y, A.z, i % 2 ? 0x9c8266 : 0x84694e);
  }
  const top = at(1);
  k.add('leaf', frondBush(17, 3.3, seed + 7, 1.25, 0.95, 20, 0.92), top[0], top[1], top[2]);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.SphereGeometry(0.15, 7, 6), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, 0, 0);
    k.add('leaf', g, top[0] + Math.sin(i * 1.7) * 0.24, top[1] - 0.18, top[2] + Math.cos(i * 1.7) * 0.24, 0x6a4a26);
  }
  return k;
}

export function railing(k: Kit, x0: number, z0: number, x1: number, z1: number, y: number, c = 0xa87a50) {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2)), ry = Math.atan2(-(z1 - z0), x1 - x0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    k.box('wood', 0.13, 1.08, 0.13, x0 + (x1 - x0) * t, y + 0.54, z0 + (z1 - z0) * t, c);
  }
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  k.box('wood', l + 0.12, 0.07, 0.2, mx, y + 1.09, mz, c, { ry });
  for (const h of [0.38, 0.72]) k.box('wood', l, 0.09, 0.05, mx, y + h, mz, c, { ry });
}

export function awning(k: Kit, w: number, d: number, x: number, y: number, z: number, a: number, b: number, drop = 0.6) {
  const n = Math.max(2, Math.round(w / 0.42));
  for (let i = 0; i < n; i++) {
    const x0 = x - w / 2 + (i / n) * w, x1 = x0 + w / n, c = i % 2 ? a : b;
    k.quad('cloth', [[x0, y - drop, z + d], [x1, y - drop, z + d], [x1, y, z], [x0, y, z]], [0, 1, 1, 0], c);
    k.quad('cloth', [[x0, y - drop - 0.24, z + d], [x1, y - drop - 0.24, z + d], [x1, y - drop, z + d], [x0, y - drop, z + d]], [0, 1, 1, 1], c);
  }
}

/** Framed window, lit at night. */
export function windowPane(k: Kit, x: number, y: number, z: number, ry: number, w: number, h: number, lit: number | null = 0xffc478, frame = 0x4a4038, bars = false) {
  k.at(x, y, z, ry, () => {
    k.box('plain', w + 0.18, h + 0.18, 0.08, 0, 0, 0, frame);
    k.box('glass', w, h, 0.06, 0, 0, 0.03, 0x2a3a44);
    if (lit !== null) k.box('window', w * 0.96, h * 0.96, 0.02, 0, 0, 0.065, lit);
    k.box('plain', 0.05, h, 0.03, 0, 0, 0.08, frame);
    k.box('plain', w, 0.05, 0.03, 0, h * 0.1, 0.08, frame);
    if (bars) for (let i = 0; i < 5; i++) k.box('metal', 0.03, h, 0.03, -w / 2 + ((i + 0.5) * w) / 5, 0, 0.13, 0x24282a);
  });
}
