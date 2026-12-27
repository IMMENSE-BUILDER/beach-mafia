import * as THREE from 'three';
import { Kit } from './kit';
import type { Mats } from './materials';
import { hull, outboard } from './vehicles';

/** Player speedboats beyond the default runabout. All face +Z with the origin on the waterline. */
const dome = (k: Kit, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number) => {
  const g = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(sx, sy, sz);
  k.add('gloss', g, x, y, z, c);
};
const navLights = (k: Kit, y: number, z: number, w = 0.3) => {
  k.sphere('glow', 0.06, -w, y, z, 0xff4040, 1, 6);
  k.sphere('glow', 0.06, w, y, z, 0x40ff70, 1, 6);
};

/** Rigid inflatable: grey tubes round a narrow hull, centre console, radar arch. */
export function rib(mats: Mats) {
  const k = new Kit(), tube = 0x4c565c, side = [[-1.0, -3.3], [-1.05, 0.4], [-0.92, 1.7], [-0.55, 2.75], [0, 3.35]];
  hull(k, { len: 6.6, beam: 1.9, free: 0.5, draft: 0.4, side: 0xe07a24, bottom: 0x1a1d20, stripe: 0xe07a24, deck: 0x5a6166 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < side.length - 1; i++) {
      const [x0, z0] = side[i], [x1, z1] = side[i + 1], y0 = 0.62 + Math.max(0, z0) * 0.07, y1 = 0.62 + Math.max(0, z1) * 0.07;
      k.beam('plain', [s * x0, y0, z0], [s * x1, y1, z1], 0.3, tube, 12);
      k.sphere('plain', 0.3, s * x1, y1, z1, tube, 1, 12);
    }
    k.cyl('plain', 0.12, 0.3, 0.35, s * 1.0, 0.62, -3.46, 0x22262a, { rx: -Math.PI / 2, seg: 12 });
    k.beam('plain', [s * 1.05, 0.93, -2.6], [s * 1.08, 0.93, 0.6], 0.035, 0xe07a24, 5);
    k.beam('chrome', [s * 0.72, 0.7, -2.5], [s * 0.66, 2.25, -2.75], 0.035);
  }
  k.beam('chrome', [-0.66, 2.25, -2.75], [0.66, 2.25, -2.75], 0.035);
  k.cyl('gloss', 0.26, 0.26, 0.13, 0, 2.36, -2.75, 0xf0f2f2, { seg: 14 });
  k.box('gloss', 0.8, 0.85, 0.7, 0, 1.0, 0.1, 0x2c3236);
  k.box('glass', 0.8, 0.45, 0.04, 0, 1.6, 0.32, 0x1c2a34, { rx: -0.45 });
  k.box('plain', 0.72, 0.42, 0.9, 0, 0.78, -1.1, 0x1c1f22);
  k.box('plain', 0.7, 0.5, 0.12, 0, 1.15, -1.6, 0x1c1f22);
  outboard(k, -0.32, -3.55, 0.4, 0xe07a24);
  outboard(k, 0.32, -3.55, 0.4, 0xe07a24);
  navLights(k, 1.15, 2.9);
  return k.build(mats);
}

/** Offshore racer: long needle bow, twin canopies, engine hatches and a rear wing. */
export function racer(mats: Mats) {
  const k = new Kit(), c = 0xf2c230, dark = 0x16181c;
  hull(k, { len: 11.6, beam: 2.5, free: 0.78, draft: 0.5, side: c, bottom: 0x101214, stripe: dark, deck: 0xd8ac28, bluff: 1.7 });
  dome(k, 0, 0.8, 2.1, 0.86, 0.3, 3.1, c);
  k.box('gloss', 0.34, 0.03, 4.2, 0, 1.11, 1.8, dark);
  for (const s of [-1, 1]) {
    const g = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(0.36, 0.52, 0.95);
    k.add('glass', g, s * 0.45, 0.95, -0.7, 0x121a22);
    k.box('gloss', 0.72, 0.34, 1.9, s * 0.45, 0.98, -3.1, dark);
    for (let i = 0; i < 4; i++) k.box('chrome', 0.56, 0.03, 0.09, s * 0.45, 1.17, -2.5 - i * 0.36);
    k.beam('chrome', [s * 0.3, 0.72, -5.4], [s * 0.3, 0.62, -6.3], 0.08, 0xffffff, 8);
    k.beam('chrome', [s * 0.62, 0.72, -5.4], [s * 0.62, 0.62, -6.3], 0.08, 0xffffff, 8);
    k.box('gloss', 0.07, 0.95, 0.6, s * 1.02, 1.2, -4.8, dark, { rx: -0.25 });
  }
  k.box('gloss', 2.3, 0.07, 0.66, 0, 1.72, -4.92, c, { rx: 0.08 });
  k.box('plain', 1.7, 0.16, 1.2, 0, 0.8, -1.5, 0x22252a);
  navLights(k, 1.0, 4.4, 0.22);
  return k.build(mats);
}

/** Angular matt-black stealth boat: faceted deckhouse, no bright metal, dim red lights. */
export function stealth(mats: Mats) {
  const k = new Kit(), c = 0x1b1f24;
  hull(k, { len: 9.6, beam: 2.7, free: 0.72, draft: 0.45, side: c, bottom: 0x0c0d0f, stripe: 0x262b31, deck: 0x20252a, mat: 'plain', bluff: 1.9 });
  const facet = (p: [number, number, number][], tint: number, mat: 'plain' | 'glass' = 'plain') => k.quad(mat, p as never, [0, 0, 1, 1], tint);
  const zf = 2.6, za = -3.2, wb = 1.02, wt = 0.56, y0 = 0.7, y1 = 1.5, ztf = 0.5, zta = -2.4;
  facet([[-wb, y0, zf], [wb, y0, zf], [wt, y1, ztf], [-wt, y1, ztf]], 0x23282e);
  facet([[wb, y0, zf], [wb, y0, za], [wt, y1, zta], [wt, y1, ztf]], 0x1e2328);
  facet([[-wb, y0, za], [-wb, y0, zf], [-wt, y1, ztf], [-wt, y1, zta]], 0x1e2328);
  facet([[wb, y0, za], [-wb, y0, za], [-wt, y1, zta], [wt, y1, zta]], 0x191d21);
  facet([[-wt, y1, ztf], [wt, y1, ztf], [wt, y1, zta], [-wt, y1, zta]], 0x2a3036);
  facet([[-0.62, 1.12, 1.55], [0.62, 1.12, 1.55], [0.5, 1.45, 0.66], [-0.5, 1.45, 0.66]], 0x3a4a58, 'glass');
  for (const s of [-1, 1]) {
    k.box('glass', 0.03, 0.24, 1.3, s * 0.77, 1.26, -0.6, 0x3a4a58, { rz: s * 0.52 });
    k.box('plain', 0.06, 0.7, 0.8, s * 0.85, 1.05, -3.9, 0x23282e, { rx: -0.5, rz: s * -0.35 });
    k.box('plain', 0.5, 0.3, 0.8, s * 0.6, 0.82, -4.2, 0x14171a);
  }
  k.cyl('plain', 0.02, 0.03, 1.3, 0.3, 2.1, -2.1, 0x14171a, { seg: 5 });
  k.sphere('glow', 0.05, 0, 1.56, -2.2, 0xc02018, 1, 6);
  return k.build(mats);
}

/** Working launch: high wheelhouse forward, long open hold behind it. */
export function hauler(mats: Mats) {
  const k = new Kit(), c = 0x2c5a6c, white = 0xeceade;
  hull(k, { len: 11, beam: 3.5, free: 1.05, draft: 0.7, side: c, bottom: 0x6a2a20, stripe: white, deck: 0x9a8a70, bluff: 2.8 });
  k.box('gloss', 2.1, 1.75, 2, 0, 1.95, 1.9, white);
  k.box('glass', 2.14, 0.62, 1.7, 0, 2.3, 1.95, 0x1a2832);
  k.box('glass', 1.9, 0.64, 0.06, 0, 2.3, 2.92, 0x1a2832, { rx: -0.14 });
  k.box('gloss', 2.5, 0.12, 2.5, 0, 2.88, 1.9, c);
  k.cyl('metal', 0.04, 0.05, 1.5, 0.6, 3.6, 1.3, 0xc0c4c6);
  k.sphere('glow', 0.09, 0.6, 4.4, 1.3, 0xffe8b0, 1, 6);
  k.cyl('gloss', 0.24, 0.24, 0.12, -0.4, 3.0, 1.6, 0xffffff, { seg: 14 });
  k.box('deck', 2.5, 0.08, 4.9, 0, 0.98, -2.0, 0xb8a080, { grain: 'z' });
  for (const s of [-1, 1]) {
    k.box('wood', 0.1, 0.5, 5, s * 1.38, 1.3, -2.0, 0x9a7048);
    for (let i = 0; i < 4; i++) k.cyl('plain', 0.26, 0.26, 0.2, s * 1.72, 0.72, -3.8 + i * 1.7, 0x1a1a1a, { rz: Math.PI / 2, seg: 12 });
    k.beam('chrome', [s * 1.2, 1.5, 3.2], [s * 0.15, 1.95, 5.1], 0.03);
    k.beam('chrome', [s * 1.2, 1.1, 3.2], [s * 1.2, 1.5, 3.2], 0.03);
  }
  k.box('wood', 2.8, 0.5, 0.1, 0, 1.3, -4.5, 0x9a7048);
  k.beam('metal', [0, 1.0, -0.1], [0, 3.6, -0.3], 0.08, 0xd89a2c, 8);
  k.beam('metal', [0, 3.5, -0.3], [0.5, 3.0, -3.0], 0.06, 0xd89a2c, 8);
  k.beam('plain', [0.5, 3.0, -3.0], [0.5, 1.7, -3.0], 0.015, 0x1a1a1a, 4);
  for (const [x, z] of [[-0.7, -3.6], [0.35, -3.7]]) k.box('wood', 0.85, 0.75, 0.85, x, 1.4, z, 0xb88c58);
  outboard(k, -0.6, -5.7, 0.75, 0x202428);
  outboard(k, 0.6, -5.7, 0.75, 0x202428);
  navLights(k, 1.5, 4.6);
  return k.build(mats);
}
