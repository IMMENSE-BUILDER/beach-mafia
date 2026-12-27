import * as THREE from 'three';
import { Kit, signMesh } from './kit';
import { palmDepth, type Mats } from './materials';
import type { Env, Lamp } from './env';
import * as P from './props';
import * as V from './vehicles';
import { ALLEY, BOATHOUSE, BUOY_Z, BW, DECK, HEAD, PIER, PIER_STEPS, ROAD, ROAD_LINKS, ROAD_Y, STAIRS, VAN, shoreZ, terrainY, walkY } from './layout';
import { pick, seeded } from './util';

export interface BeachSpot { x: number; y: number; z: number; ry: number; pose: 'lounge'; by: number }

/** Static scenery: terrain, promenade, pier, road, back-alley district and planting. */
export class World {
  group = new THREE.Group();
  buoys: { m: THREE.Group; x: number; z: number; ph: number }[] = [];
  spots: BeachSpot[] = [];
  cars: { m: THREE.Group; x: number; dir: number; v: number }[] = [];
  playerBoat: THREE.Group;
  /** Solid props that walkers must go around. */
  solids: [number, number, number][] = [];
  private palms: { x: number; z: number; s: number; r: number; v: number }[] = [];
  private bushes: { x: number; y: number; z: number; s: number; r: number }[] = [];

  constructor(private mats: Mats, env: Env) {
    this.terrain();
    const lamps: Lamp[] = [];
    this.boardwalk(lamps);
    this.pier(lamps);
    this.road(lamps);
    this.district(lamps);
    this.beach(lamps);
    this.plant();
    env.setLamps('world', lamps);
    for (let i = 0; i < 7; i++) {
      const m = V.buoy(mats, i % 2 === 0), x = -78 + i * 26;
      this.group.add(m);
      this.buoys.push({ m, x, z: BUOY_Z + (i % 2) * 5, ph: i * 1.7 });
    }
    this.playerBoat = V.speedboat(mats);
    this.group.add(this.playerBoat);
    env.scene.add(this.group);
    this.group.traverse((o) => {
      if (o.name && !o.userData.dynamic) { o.updateMatrixWorld(); }
    });
  }

  private terrain() {
    const g = new THREE.PlaneGeometry(640, 124, 320, 82);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 32);
    const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), s = shoreZ(x) - z;
      let y = terrainY(x, z);
      if (s > 3) y += (Math.sin(x * 0.7 + z * 0.4) * Math.sin(z * 0.9 - x * 0.3)) * 0.05 * Math.min(1, (s - 3) / 5);
      p.setY(i, y);
      uv.setXY(i, x / 9, z / 9);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    const m = new THREE.Mesh(g, this.mats.sand);
    m.receiveShadow = true;
    this.group.add(m);

    const k = new Kit();
    k.box('concrete', 640, 0.5, 6, 0, ROAD_Y - 0.13, -27.5, 0xc8bca4);
    k.box('asphalt', 640, 0.4, ROAD.z1 - ROAD.z0, 0, ROAD_Y - 0.2, (ROAD.z0 + ROAD.z1) / 2, 0xd0d0d4);
    k.box('concrete', 640, 0.5, 2, 0, ROAD_Y - 0.13, -43, 0xd8d0c0);
    k.box('concrete', 640, 0.5, 14.4, 0, ROAD_Y - 0.25, -51, 0xb8b2a4);
    k.box('sand', 640, 0.5, 130, 0, ROAD_Y - 0.28, -123, 0x8a9468);
    this.group.add(k.build(this.mats));
  }

  private boardwalk(lamps: Lamp[]) {
    const k = new Kit(), w = BW.x1 - BW.x0, cz = (BW.z0 + BW.z1) / 2, d = BW.z1 - BW.z0;
    k.box('deck', w, 0.2, d, 0, DECK - 0.1, cz, 0xffffff, { grain: 'z' });
    k.box('deck', w, 0.03, 0.5, 0, DECK + 0.005, BW.lotZ1, 0xb09070, { grain: 'x' });
    k.box('wood', w, 0.32, 0.16, 0, DECK - 0.2, BW.z1 + 0.05, 0x8e6440);
    k.box('wood', w, 0.32, 0.16, 0, DECK - 0.2, BW.z0 - 0.05, 0x8e6440);
    for (let x = BW.x0 + 1; x <= BW.x1; x += 3) k.box('wood', 0.3, 1.6, 0.3, x, DECK - 1.1, BW.z1 - 0.2, 0x7c5638);
    k.box('plain', w, 1.2, 0.1, 0, DECK - 0.9, BW.z1 - 0.7, 0x2c1f15);
    // Sea-side railing broken at the stairs and the pier.
    const gaps = [...STAIRS.map((x) => [x - 2, x + 2]), [PIER.x0, PIER.x1]].sort((a, b) => a[0] - b[0]);
    let x0 = BW.x0;
    for (const [a, b] of [...gaps, [BW.x1, BW.x1]]) { if (a > x0) P.railing(k, x0, BW.z1 - 0.15, a, BW.z1 - 0.15, DECK); x0 = b; }
    x0 = BW.x0;
    for (const c of [...ROAD_LINKS, 999]) {
      const a = Math.min(BW.x1, c - 2);
      if (a > x0) P.railing(k, x0, BW.z0 + 0.12, a, BW.z0 + 0.12, DECK, 0x96704c);
      x0 = c + 2;
    }
    for (const c of ROAD_LINKS) for (let i = 0; i < 3; i++) k.box('deck', 4, 0.2, 0.55, c, ROAD_Y + 0.12 + i * 0.16, BW.z0 - 1.3 + i * 0.5, 0xd8c8b0, { grain: 'x' });
    for (const c of STAIRS) {
      for (let i = 0; i < 6; i++) k.box('deck', 3.9, 0.12, 0.46, c, DECK - 0.14 - i * 0.16, BW.z1 + 0.3 + i * 0.42, 0xe0c8a8, { grain: 'x' });
      for (const e of [-1, 1]) {
        k.box('wood', 0.12, 0.3, 2.9, c + e * 2, DECK - 0.55, BW.z1 + 1.35, 0x8e6440, { rx: 0.36 });
        k.box('wood', 0.09, 0.09, 2.8, c + e * 2, DECK + 0.5, BW.z1 + 1.35, 0xa87a50, { rx: 0.36 });
        k.box('wood', 0.12, 1.5, 0.12, c + e * 2, DECK - 0.3, BW.z1 + 2.6, 0xa87a50);
      }
    }
    const r = seeded(5);
    for (let x = -105; x <= 105; x += 10) {
      if (Math.abs(x - 19) < 4) continue;
      P.lampPost(k, x, DECK, BW.z1 - 0.7);
      lamps.push({ x, z: BW.z1 - 1, r: 8.5, c: '#ffb765', i: 0.85 });
      this.solids.push([x, BW.z1 - 0.7, 0.4]);
      if (r() > 0.25) { P.bench(k, x + 4, DECK, BW.z1 - 0.85, 0); this.solids.push([x + 4, BW.z1 - 0.8, 0.95]); }
      if (r() > 0.45) { P.bin(k, x + 2, DECK, BW.z1 - 0.8, pick([0x2e5e8a, 0x2f6e4e], r)); this.solids.push([x + 2, BW.z1 - 0.8, 0.4]); }
      if (r() > 0.5) { P.pot(k, x - 2.4, DECK, BW.z1 - 0.8, 1.25, 80 + x); this.solids.push([x - 2.4, BW.z1 - 0.8, 0.5]); }
    }
    // Snack carts.
    for (const [x, a, b] of [[-40, 0xe8604a, 0xfffaf0], [44, 0xf0a830, 0xfffaf0]] as const) {
      k.at(x, DECK, -14.8, 0.1, () => {
        k.box('gloss', 1.7, 0.8, 0.9, 0, 0.75, 0, 0xf4efe2);
        k.box('gloss', 1.72, 0.2, 0.92, 0, 0.5, 0, a);
        k.box('chrome', 1.8, 0.05, 1, 0, 1.18, 0);
        for (const e of [-1, 1]) k.cyl('plain', 0.32, 0.32, 0.08, e * 0.6, 0.32, 0.5, 0x2a2624, { rx: Math.PI / 2, seg: 14 });
        P.umbrella(k, 0, 1.1, 0, a, b, 1.25, 1.5);
      });
      this.solids.push([x, -14.8, 1.2]);
    }
    this.group.add(k.build(this.mats));
  }

  private pier(lamps: Lamp[]) {
    const k = new Kit(), cx = (PIER.x0 + PIER.x1) / 2, w = PIER.x1 - PIER.x0;
    const l = PIER.z1 - PIER.z0 + 0.4;
    k.box('deck', w, 0.2, l, cx, DECK - 0.12, (PIER.z0 + PIER.z1) / 2, 0xe8dcc8, { grain: 'x' });
    const hw = HEAD.x1 - HEAD.x0, hd = HEAD.z1 - HEAD.z0, hx = (HEAD.x0 + HEAD.x1) / 2, hz = (HEAD.z0 + HEAD.z1) / 2;
    k.box('deck', hw, 0.2, hd, hx, DECK - 0.12, hz, 0xe0d4c0, { grain: 'x' });
    const pile = (x: number, z: number, top = DECK - 0.1) => {
      const b = terrainY(x, z) - 0.6;
      k.cyl('concrete', 0.24, 0.27, top - b, x, (top + b) / 2, z, 0xa89a84, { seg: 9 });
      k.cyl('plain', 0.29, 0.3, 0.75, x, 0.1, z, 0x3c4434, { seg: 9 });
    };
    for (let z = PIER.z0 + 5; z < PIER.z1; z += 5) {
      pile(PIER.x0 + 0.4, z);
      pile(PIER.x1 - 0.4, z);
      k.box('wood', w, 0.3, 0.22, cx, DECK - 0.35, z, 0x7a5638);
    }
    for (let z = HEAD.z0 + 0.6; z <= HEAD.z1; z += 4.7) {
      for (let x = HEAD.x0 + 0.6; x <= HEAD.x1; x += 5.13) pile(x, z);
      k.box('wood', hw, 0.3, 0.22, hx, DECK - 0.35, z, 0x7a5638);
    }
    for (const x of [PIER.x0, PIER.x1]) {
      const e = x === PIER.x0 ? 0.12 : -0.12;
      P.railing(k, x + e, PIER.z0, x + e, PIER_STEPS.z0, DECK);
      P.railing(k, x + e, PIER_STEPS.z1, x + e, PIER.z1, DECK);
      const o = x === PIER.x0 ? -1 : 1;
      for (let i = 0; i < 5; i++) k.box('deck', 0.45, 0.12, 3.9, x + o * (0.25 + i * 0.4), DECK - 0.16 - i * 0.2, 6, 0xe0c8a8, { grain: 'z' });
    }
    const H = HEAD, e = 0.12;
    P.railing(k, H.x0, H.z0 + e, PIER.x0, H.z0 + e, DECK);
    P.railing(k, PIER.x1, H.z0 + e, H.x1, H.z0 + e, DECK);
    P.railing(k, H.x0 + e, H.z0, H.x0 + e, H.z1, DECK);
    P.railing(k, H.x0, H.z1 - e, 17, H.z1 - e, DECK);
    P.railing(k, 27, H.z1 - e, H.x1, H.z1 - e, DECK);
    P.railing(k, H.x1 - e, 52.4, H.x1 - e, H.z1, DECK);
    P.railing(k, H.x1 - e, H.z0, H.x1 - e, 44.6, DECK);
    for (const [x, z] of [[PIER.x0 + 0.5, 14], [PIER.x1 - 0.5, 24], [PIER.x0 + 0.5, 34], [H.x0 + 0.7, 41], [H.x1 - 0.7, 58.6], [H.x0 + 0.7, 59], [17, 59.2], [27, 59.2]]) {
      P.lampPost(k, x, DECK, z, 3.4);
      lamps.push({ x, z, r: 8.5, c: '#ffb765', i: 0.9 });
      this.solids.push([x, z, 0.4]);
    }
    // The old boathouse that hides the starting operation.
    const b = BOATHOUSE;
    k.at(b.x, DECK, b.z, 0, () => {
      const W = 7, D = 6.6, h = 2.9, c = 0xa8b0a4;
      k.box('painted', W, h, 0.12, 0, h / 2, -D / 2, c);
      k.box('painted', 0.12, h, D, -W / 2, h / 2, 0, c);
      for (const q of [-1, 1]) k.box('painted', 0.12, h, 1.7, W / 2, h / 2, q * 2.45, c);
      k.box('painted', 0.12, 0.6, 3.4, W / 2, h - 0.3, 0, c);
      for (const q of [-1, 1]) k.box('painted', 2, h, 0.12, q * 2.5, h / 2, D / 2, c);
      k.box('painted', 3.2, 0.5, 0.12, 0, h - 0.25, D / 2, c);
      k.box('plain', 3, 2.4, 0.06, 0, 1.2, D / 2 - 0.5, 0x120f0c);
      k.box('plain', 0.06, 2.3, 3.2, W / 2 - 0.5, 1.15, 0, 0x120f0c);
      for (const q of [-1, 1]) k.box('metalRoof', W + 0.8, 0.1, D / 2 + 0.75, 0, h + 0.72, q * (D / 4 + 0.05), 0xb08c78, { rx: q * 0.42 });
      for (const q of [-1, 1]) k.quad('painted', q > 0 ? [[W / 2, h, D / 2], [W / 2, h, -D / 2], [W / 2, h + 1.45, 0], [W / 2, h + 1.45, 0]] : [[-W / 2, h, -D / 2], [-W / 2, h, D / 2], [-W / 2, h + 1.45, 0], [-W / 2, h + 1.45, 0]], [0, 0, 2, 0.8], c);
      P.windowPane(k, -W / 2 - 0.06, 1.7, 0, -Math.PI / 2, 1.3, 0.9);
      k.sphere('glow', 0.12, 0, 2.7, D / 2 + 0.25, 0xffb860, 1, 7);
      k.sphere('glow', 0.12, W / 2 + 0.25, 2.7, 0, 0xffb860, 1, 7);
    });
    lamps.push({ x: b.x, z: b.z + 4.4, r: 7, c: '#ffb060', i: 0.9 }, { x: b.x + 6, z: b.z, r: 9, c: '#ffb060', i: 0.8 });
    k.box('deck', 2.4, 0.16, 7, H.x1 + 1.1, 0.62, 48.5, 0xc8b8a0, { grain: 'x' });
    for (const z of [45.4, 51.6]) pile(H.x1 + 2.1, z, 1.7);
    for (let i = 0; i < 5; i++) k.box('deck', 0.42, 0.1, 1.6, H.x1 + 0.1 + i * 0.3, DECK - 0.2 - i * 0.24, 46, 0xc8b8a0, { grain: 'z' });
    P.crateStack(k, 32.5, DECK, 55.8, 71, 3);
    for (let i = 0; i < 3; i++) k.cyl('metal', 0.3, 0.3, 0.86, 28.2 + i * 0.68, DECK + 0.43, 53.2, [0x2a6a8a, 0xa8482a, 0x4a6a3a][i], { seg: 12 });
    for (const [x, z] of [[18, 59.6], [26, 59.6], [35.6, 46], [35.6, 51]]) k.cyl('metal', 0.13, 0.17, 0.42, x, DECK + 0.2, z, 0x22262a, { seg: 9 });
    this.group.add(k.build(this.mats));
    const s = signMesh('PIER 9', 2.2, 0.6, '#ffcf80', { bg: '#2a2018', neon: false });
    s.position.set(cx, DECK + 3.1, PIER.z0 + 0.6);
    this.group.add(s);
    const g = new Kit();
    for (const q of [-1, 1]) g.box('wood', 0.2, 3.5, 0.2, cx + q * (w / 2 - 0.15), DECK + 1.75, PIER.z0 + 0.5, 0x8a6040);
    g.box('wood', w, 0.22, 0.24, cx, DECK + 3.5, PIER.z0 + 0.5, 0x8a6040);
    g.box('wood', 2.35, 0.72, 0.08, cx, DECK + 3.1, PIER.z0 + 0.52, 0x5a3c26);
    this.group.add(g.build(this.mats));
    for (const [x, z, ry, c] of [[11.5, 63, 1.5, 0x6a7a80], [1.4, 50, 0.1, 0x8a5a34]] as const) {
      const m = V.skiff(this.mats, c, c !== 0x8a5a34);
      m.position.set(x, 0, z);
      m.rotation.y = ry;
      m.userData.moored = true;
      this.moored.push(m);
      this.group.add(m);
    }
  }
  moored: THREE.Group[] = [];

  private road(lamps: Lamp[]) {
    const k = new Kit(), zc = (ROAD.z0 + ROAD.z1) / 2;
    for (let x = -300; x < 300; x += 6) k.box('plain', 3, 0.012, 0.16, x, ROAD_Y + 0.006, zc, 0xd8c890);
    for (const z of [ROAD.z0 + 0.4, ROAD.z1 - 0.4]) k.box('plain', 600, 0.012, 0.12, 0, ROAD_Y + 0.006, z, 0xc8c8c4);
    for (const c of ROAD_LINKS) for (let i = 0; i < 7; i++) k.box('plain', 3.6, 0.014, 0.8, c, ROAD_Y + 0.008, ROAD.z0 + 1.6 + i * 1.5, 0xc4c4c0);
    const r = seeded(9);
    for (let x = -152; x <= 152; x += 16) {
      k.cyl('metal', 0.07, 0.11, 6.4, x, ROAD_Y + 3.2, -43.3, 0x484c50);
      k.beam('metal', [x, ROAD_Y + 6.3, -43.3], [x, ROAD_Y + 6.8, -41.2], 0.05, 0x484c50);
      k.box('metal', 0.3, 0.12, 0.8, x, ROAD_Y + 6.8, -40.9, 0x484c50);
      k.box('glow', 0.22, 0.04, 0.62, x, ROAD_Y + 6.72, -40.9, 0xffd49a);
      lamps.push({ x, z: -39.6, r: 10, c: '#ffc07a', i: 0.8 });
      this.solids.push([x, -43.3, 0.3]);
    }
    for (let i = 0; i < 12; i++) k.cyl('metal', 0.36, 0.36, 0.02, -110 + i * 20 + r() * 6, ROAD_Y + 0.01, zc + (r() - 0.5) * 6, 0x4a4c4e, { seg: 14 });
    this.group.add(k.build(this.mats));
    const cols = [0x8a2a2a, 0xc8c4b8, 0x2a4a5a, 0x2c2e32, 0x5a7a88, 0xd8b050];
    const parked: [V.CarKind, number, number][] = [['convertible', 0x1c1e22, -20], ['sedan', 0xb8b4a8, -12.5], ['sedan', 0x4a6a74, 24], ['convertible', 0x9a3a2c, 41], ['suv', 0x1a1c20, 53], ['sedan', 0xc8b890, -52], ['van', 0xe4e2dc, -74], ['sedan', 0x2a4a5a, 76]];
    for (const [t, c, x] of parked) {
      const m = V.car(this.mats, t, c);
      m.position.set(x, ROAD_Y, ROAD.z1 - 1.4);
      m.rotation.y = Math.PI / 2;
      this.group.add(m);
    }
    const van = V.car(this.mats, 'van', 0x3a4448);
    van.position.set(VAN.x, ROAD_Y, ROAD.z0 + 1.4);
    van.rotation.y = -Math.PI / 2;
    this.group.add(van);
    for (let i = 0; i < 7; i++) {
      const dir = i % 2 ? 1 : -1, m = V.car(this.mats, pick(['sedan', 'convertible', 'suv', 'van', 'truck'] as const, r), pick(cols, r));
      m.rotation.y = (dir * Math.PI) / 2;
      this.group.add(m);
      this.cars.push({ m, x: -170 + i * 50, dir, v: 8 + r() * 4 });
    }
  }

  /** Warehouses and flat-roofed blocks behind the service lots. */
  private district(lamps: Lamp[]) {
    const k = new Kit(), r = seeded(23), y = ROAD_Y;
    k.box('metal', 236, 0.05, 0.05, 0, y + 2.1, ALLEY.z0 - 1.6, 0x8a8e90);
    for (let x = -118; x <= 118; x += 4) k.cyl('metal', 0.04, 0.04, 2.1, x, y + 1.05, ALLEY.z0 - 1.6, 0x8a8e90, { seg: 5 });
    for (let i = 1; i < 6; i++) k.box('metal', 236, 0.018, 0.018, 0, y + i * 0.36, ALLEY.z0 - 1.6, 0x7a7e80);
    let x = -122;
    while (x < 118) {
      const w = 11 + r() * 9, d = 11 + r() * 5, h = 4 + r() * 5.5, cx = x + w / 2, z = ALLEY.z0 - 3.4 - d / 2, kind = r();
      const c = pick([0xd8c8ac, 0xc0b8a8, 0xcf9f84, 0xa8b4b0, 0xe0d4bc, 0xb8a890], r);
      const front = z + d / 2 + 0.03;
      if (kind < 0.4) {
        k.box('stucco', w, h, d, cx, y + h / 2, z, c);
        const rise = 1.7, half = d / 2 + 0.3, an = Math.atan2(rise, half), sl = Math.hypot(half, rise) + 0.15;
        for (const e of [-1, 1]) k.box('metalRoof', w + 0.7, 0.12, sl, cx, y + h + rise / 2, z + (e * half) / 2, pick([0xa8b0b4, 0xb09080, 0x98a49c], r), { rx: e * an });
        for (const e of [-1, 1]) k.quad('stucco', e > 0 ? [[cx + w / 2, y + h, z + d / 2], [cx + w / 2, y + h, z - d / 2], [cx + w / 2, y + h + rise, z], [cx + w / 2, y + h + rise, z]] : [[cx - w / 2, y + h, z - d / 2], [cx - w / 2, y + h, z + d / 2], [cx - w / 2, y + h + rise, z], [cx - w / 2, y + h + rise, z]], [0, 0, 2, 0.5], c);
        for (let i = 0; i < Math.floor(w / 5); i++) k.box('metalRoof', 3.3, 3, 0.1, x + 2.8 + i * 5, y + 1.5, front, 0x8a9498);
      } else {
        const brick = kind > 0.75;
        k.box(brick ? 'brick' : 'stucco', w, h, d, cx, y + h / 2, z, brick ? 0xb87a62 : c);
        for (const e of [-1, 1]) { k.box('concrete', w + 0.3, 0.6, 0.3, cx, y + h + 0.2, z + (e * d) / 2, 0xb0a898); k.box('concrete', 0.3, 0.6, d + 0.3, cx + (e * w) / 2, y + h + 0.2, z, 0xb0a898); }
        k.box('asphalt', w - 0.3, 0.05, d - 0.3, cx, y + h + 0.02, z, 0xc0bcb4);
        for (let i = 0; i < 2 + r() * 2; i++) P.acUnit(k, cx + (r() - 0.5) * (w - 4), y + h, z + (r() - 0.5) * (d - 4), 0.9 + r() * 0.5);
        for (let f = 0; f < Math.floor(h / 3); f++) for (let i = 0; i < Math.floor(w / 2.8); i++) {
          const wy = y + 1.8 + f * 3, lit = r() > 0.45 ? pick([0xffc478, 0xffd9a0, 0xc8dcf0], r) : null;
          P.windowPane(k, x + 1.7 + i * 2.8, wy, front, 0, 1.3, 1.2, lit);
          if (i * 2.8 < d - 3) P.windowPane(k, x - 0.03, wy, z + d / 2 - 1.8 - i * 2.8, -Math.PI / 2, 1.3, 1.2, r() > 0.5 ? 0xffc478 : null);
        }
      }
      P.crateStack(k, x + 2 + r() * (w - 5), y, ALLEY.z0 - 3, 100 + Math.floor(x), 2 + Math.floor(r() * 4));
      if (r() > 0.5) lamps.push({ x: cx, z: ALLEY.z0 - 2, r: 8, c: '#ffb468', i: 0.5 });
      x += w + 1.5 + r() * 4;
    }
    this.group.add(k.build(this.mats));
  }

  private beach(lamps: Lamp[]) {
    const k = new Kit(), r = seeded(77);
    const G = (x: number, z: number) => terrainY(x, z);
    // Lifeguard tower.
    const lx = 57, lz = 15;
    k.at(lx, G(lx, lz), lz, 0, () => {
      for (const a of [-1.1, 1.1]) for (const b of [-1.1, 1.1]) k.beam('wood', [a * 1.2, -0.3, b * 1.2], [a, 2.2, b], 0.09, 0xf0e8d8);
      k.box('deck', 3.4, 0.14, 3.4, 0, 2.2, 0, 0xf4ead8);
      k.box('painted', 2.1, 2, 1.9, 0, 3.25, -0.4, 0xe8503a);
      k.box('painted', 2.14, 0.4, 1.94, 0, 3.4, -0.4, 0xfaf6ee);
      P.windowPane(k, 0, 3.35, 0.58, 0, 1.4, 0.8, null, 0xfaf6ee);
      P.windowPane(k, -1.08, 3.35, -0.4, -Math.PI / 2, 1.1, 0.8, null, 0xfaf6ee);
      for (const e of [-1, 1]) k.box('painted', 2.9, 0.09, 1.5, 0, 4.5, -0.4 + e * 0.66, 0xfaf6ee, { rx: e * 0.4 });
      for (let i = 0; i < 7; i++) k.box('deck', 0.9, 0.07, 0.3, 0, 2.05 - i * 0.3, 1.85 + i * 0.3, 0xf4ead8);
      P.railing(k, -1.65, 1.65, -0.5, 1.65, 2.2, 0xf4ead8);
      P.railing(k, -1.65, -1.6, -1.65, 1.65, 2.2, 0xf4ead8);
      P.railing(k, 1.65, -1.6, 1.65, 1.65, 2.2, 0xf4ead8);
      k.cyl('wood', 0.04, 0.04, 2.4, 1.3, 5.3, -0.4, 0xfaf6ee);
      k.quad('cloth', [[1.3, 5.7, -0.4], [2.5, 5.7, -0.4], [2.5, 6.4, -0.4], [1.3, 6.4, -0.4]], [0, 0, 1, 1], 0xf4c020);
    });
    this.solids.push([lx, lz, 2]);
    // Volleyball courts on open sand.
    for (const cx of [-58, 72]) {
      const cz = 15.6;
      for (const e of [-1, 1]) k.cyl('wood', 0.06, 0.07, 2.7, cx, G(cx, cz) + 1.2, cz + e * 3.1, 0xd8b070);
      k.box('cloth', 0.02, 0.06, 6.2, cx, G(cx, cz) + 2.4, cz, 0xf4c430);
      for (let i = 0; i < 5; i++) k.box('cloth', 0.015, 0.02, 6.2, cx, G(cx, cz) + 1.6 + i * 0.17, cz, 0xf0ead8);
      for (let i = 0; i < 25; i++) k.box('cloth', 0.015, 0.78, 0.02, cx, G(cx, cz) + 1.96, cz - 3.05 + i * 0.254, 0xf0ead8);
    }
    const cols = [0xf2c23a, 0xe8604a, 0x3c9ab4, 0xf08a4a, 0x54a88a, 0xe887a8];
    // Free-to-use beach pitches along the waterline, outside the buildable rows.
    for (let x = -104; x <= 104; x += 7.4) {
      if (Math.abs(x - 19) < 7 || Math.abs(x - lx) < 5 || Math.abs(x + 58) < 6 || Math.abs(x - 72) < 6) continue;
      const px = x + (r() - 0.5) * 2, pz = 14.6 + r() * 2.2, y = G(px, pz), c = pick(cols, r);
      if (r() > 0.45) {
        P.umbrella(k, px, y - 0.2, pz - 0.5, c, 0xfffaf0, 1.4, 2.3);
        for (const e of [-1, 1]) {
          P.sunbed(k, px + e * 0.95, y - 0.04, pz, e * 0.12, 0xf4efe0);
          this.spots.push({ x: px + e * 0.95, y: y + 0.38, z: pz + 0.05, ry: e * 0.12, pose: 'lounge', by: -1 });
        }
      } else {
        for (const e of [-1, 1]) {
          const a = e * 0.3 + (r() - 0.5) * 0.3;
          P.towel(k, px + e * 0.9, y, pz, a, pick(cols, r));
          this.spots.push({ x: px + e * 0.9, y: y + 0.12, z: pz, ry: a, pose: 'lounge', by: -1 });
        }
        k.box('gloss', 0.55, 0.34, 0.36, px + 1.9, y + 0.2, pz + 0.3, pick([0x3a78b8, 0xc83a34], r));
        k.box('gloss', 0.57, 0.08, 0.38, px + 1.9, y + 0.4, pz + 0.3, 0xf6f4ee);
      }
    }
    for (let x = -100; x <= 100; x += 12.5) {
      if (Math.abs(x - 19) < 5) continue;
      P.torch(k, x, G(x, 13.2), 13.2);
      lamps.push({ x, z: 13.2, r: 6.5, c: '#ff9038', i: 1 });
      this.solids.push([x, 13.2, 0.25]);
    }
    // Rocks at the headlands.
    for (let i = 0; i < 70; i++) {
      const e = i % 2 ? 1 : -1, x = e * (124 + r() * 90), z = shoreZ(x) + (r() - 0.6) * 12, s = 0.7 + r() * 2.4;
      const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < p.count; j++) {
        const n = 1 + Math.sin(p.getX(j) * 3.1 + i) * Math.cos(p.getZ(j) * 2.7 + i) * 0.22;
        p.setXYZ(j, p.getX(j) * n, p.getY(j) * n * 0.7, p.getZ(j) * n);
      }
      g.computeVertexNormals();
      k.add('concrete', g, x, G(x, z) + s * 0.2, z, 0x8a8478, { ry: r() * 6 });
    }
    this.group.add(k.build(this.mats));
  }

  private plant() {
    const r = seeded(314);
    const palm = (x: number, z: number, s = 0.85 + r() * 0.4) => this.palms.push({ x, z, s, r: r() * 6.28, v: Math.floor(r() * 3) });
    const bush = (x: number, z: number, s: number) => this.bushes.push({ x, y: walkY(x, z), z, s, r: r() * 6.28 });
    // Beside the stairs and in the strips kept clear of building plots.
    for (const c of [...STAIRS, 19]) for (const e of [-1, 1]) {
      const x = c + e * (c === 19 ? 4.2 : 1.85), z = BW.z1 + (c === 19 ? 1 : 3.4);
      if (c === 19 || r() > 0.4) { palm(x, z, 0.95 + r() * 0.25); this.solids.push([x, z, 0.35]); }
      bush(x + 0.5, BW.z1 + 1, 0.7);
    }
    for (let x = -106; x <= 106; x += 4.2 + r() * 4) {
      if (STAIRS.some((s) => Math.abs(s - x) < 3) || Math.abs(x - 19) < 4) continue;
      bush(x, BW.z1 + 0.75, 0.55 + r() * 0.5);
    }
    for (const c of ROAD_LINKS) for (const e of [-1, 1]) {
      palm(c + e * 1.75, BW.z0 - 0.9 - r() * 0.3, 0.9 + r() * 0.3);
      this.solids.push([c + e * 1.75, BW.z0 - 1, 0.3]);
    }
    for (let x = -96; x <= 96; x += 16) { const px = x + 3 + r() * 6, pz = 18 + r() * 1.5; if (Math.abs(px - 19) > 6 && Math.abs(px - 57) > 4) { palm(px, pz, 0.8 + r() * 0.35); this.solids.push([px, pz, 0.35]); } }
    for (let i = 0; i < 95; i++) { const e = i % 2 ? 1 : -1, x = e * (113 + r() * 130); palm(x, -26 + r() * 40, 0.8 + r() * 0.6); }
    for (let i = 0; i < 230; i++) palm((r() - 0.5) * 460, -80 - Math.pow(r(), 1.3) * 90, 0.9 + r() * 0.8);
    for (let i = 0; i < 40; i++) { const e = i % 2 ? 1 : -1; palm(e * (126 + r() * 110), -46 - r() * 34, 0.9 + r() * 0.7); }
    for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 460; bush(x, -78 - r() * 60, 1.2 + r() * 1.6); }
    for (let i = 0; i < 130; i++) { const e = i % 2 ? 1 : -1, x = e * (112 + r() * 120); bush(x, -27 + r() * 36, 0.9 + r() * 1.2); }

    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), c = new THREE.Color();
    const depth = palmDepth();
    // Split by region so off-screen planting is culled from both the view and the shadow pass.
    const regions: ((p: { x: number; z: number }) => boolean)[] = [(p) => p.z < -60, (p) => p.z >= -60 && p.x < -112, (p) => p.z >= -60 && p.x > 112, (p) => p.z >= -60 && Math.abs(p.x) <= 112];
    for (let v = 0; v < 3; v++) {
      const g = (P.palmParts(200 + v * 17, 6.6 + v * 0.9).build(this.mats).children[0] as THREE.Mesh).geometry;
      for (const inside of regions) {
      const list = this.palms.filter((p) => p.v === v && inside(p));
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(g, this.mats.leaf, list.length);
      list.forEach((p, i) => {
        m.compose(new THREE.Vector3(p.x, walkY(p.x, p.z) - 0.15, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(p.s, p.s, p.s));
        im.setMatrixAt(i, m);
        im.setColorAt(i, c.setHSL(0.13, 0.25, 0.84 + ((i * 37) % 10) * 0.016));
      });
      im.castShadow = im.receiveShadow = true;
      im.customDepthMaterial = depth;
      im.computeBoundingSphere();
      this.group.add(im);
      }
    }
    const bg = P.frondBush(15, 1.35, 55, 0.95, 1.2, 9, 1.25);
    for (const inside of regions) {
    const list = this.bushes.filter(inside), bm = new THREE.InstancedMesh(bg, this.mats.leaf, Math.max(1, list.length));
    bm.count = list.length;
    list.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(p.s, p.s, p.s));
      bm.setMatrixAt(i, m);
      bm.setColorAt(i, c.setHSL(0.22, 0.3, 0.7 + ((i * 31) % 10) * 0.03));
    });
    bm.castShadow = bm.receiveShadow = true;
    bm.customDepthMaterial = depth;
    bm.computeBoundingSphere();
    this.group.add(bm);
    }
  }

  update(dt: number) {
    for (const c of this.cars) {
      c.x += c.dir * c.v * dt;
      if (Math.abs(c.x) > 210) c.x = -c.dir * 210;
      c.m.position.set(c.x, ROAD_Y, c.dir > 0 ? -34.6 : -37.2);
    }
  }
}
