import * as THREE from 'three';
import type { Mats } from './materials';
import { damp, pick, rnd } from './util';

export type Pose = 'walk' | 'run' | 'idle' | 'sit' | 'lounge' | 'dance' | 'fight' | 'work' | 'panic' | 'talk' | 'pilot' | 'down' | 'swim';
export type Hat = 'none' | 'straw' | 'cap' | 'bandana' | 'police' | 'chef';

export interface Look {
  skin: number; hair: number; longHair: boolean; torso: number; upperArm: number; foreArm: number; hips: number; thigh: number; shin: number; shoe: number;
  female: boolean; band: number | null; suit: boolean; glasses: boolean; hat: Hat; hatColor: number; scale: number;
}
/** Visual state of one person. Position is the point under their feet. */
export interface Body { x: number; y: number; z: number; ry: number; pose: Pose; phase: number; j: Float32Array; look: Look; carry: 'none' | 'crate' | 'parcel'; bat: boolean; hidden: boolean; speed: number }

const SKIN = [0xf1c7a3, 0xe3ad83, 0xc98d62, 0xa56b45, 0x7d4c30, 0x5b3622, 0xf0bd94];
const HAIR = [0x201712, 0x3a2618, 0x6a4426, 0xb98a4a, 0xe0bd74, 0x141414, 0x8a3e22];
const BRIGHT = [0xe8503f, 0xf2b632, 0x2f9fb8, 0x3f9a62, 0xe8e2d4, 0xdc6a9c, 0x3c5fa8, 0xf08648, 0x7ac0d0, 0x222a34, 0xf6f1e6];

export function touristLook(vip = false): Look {
  const skin = pick(SKIN), female = Math.random() < 0.5, a = pick(BRIGHT), b = pick(BRIGHT), style = Math.random();
  const base: Look = {
    skin, hair: pick(HAIR), longHair: female && Math.random() < 0.8, torso: skin, upperArm: skin, foreArm: skin, hips: a, thigh: a, shin: skin, shoe: pick([skin, 0xc89a6a, 0xf4f0e8]),
    female, band: null, suit: false, glasses: Math.random() < 0.3, hat: Math.random() < 0.16 ? 'straw' : Math.random() < 0.12 ? 'cap' : 'none', hatColor: pick(BRIGHT), scale: female ? rnd(0.93, 1) : rnd(0.98, 1.06),
  };
  if (vip) return { ...base, torso: 0xf4ecd8, upperArm: 0xf4ecd8, foreArm: 0xf4ecd8, hips: 0xe6dcc4, thigh: 0xe6dcc4, shin: 0xe6dcc4, shoe: 0x6a3a20, glasses: true, hat: 'straw', hatColor: 0xf4ecd8, longHair: false, female: false };
  if (female) {
    if (style < 0.5) { base.band = a; base.thigh = skin; }
    else if (style < 0.75) { base.torso = b; base.thigh = a; }
    else { base.torso = a; base.hips = a; base.thigh = a; base.upperArm = skin; }
  } else if (style > 0.42) { base.torso = b; base.upperArm = b; }
  return base;
}
const uniform = (o: Partial<Look>): Look => ({
  skin: pick(SKIN), hair: pick(HAIR.slice(0, 3)), longHair: false, torso: 0xffffff, upperArm: 0xffffff, foreArm: 0xffffff, hips: 0x222222, thigh: 0x222222, shin: 0x222222, shoe: 0x141414,
  female: false, band: null, suit: false, glasses: false, hat: 'none', hatColor: 0xffffff, scale: rnd(0.98, 1.05), ...o,
});
export const staffLook = (chef: boolean) => { const l = uniform({ torso: chef ? 0xf4f2ec : 0x16756e, upperArm: chef ? 0xf4f2ec : 0x16756e, hips: 0x2a2420, thigh: 0x2a2420, shin: 0x2a2420, hat: chef ? 'chef' : 'none', female: Math.random() < 0.5 }); l.foreArm = l.skin; l.longHair = l.female && !chef; return l; };
export const runnerLook = () => { const l = uniform({ torso: 0x3c4a3c, upperArm: 0x3c4a3c, hips: 0x4a4234, thigh: 0x4a4234, shin: 0x4a4234, hat: 'cap', hatColor: 0x22282a, shoe: 0x2a1f16 }); l.foreArm = l.skin; return l; };
export const enforcerLook = () => uniform({ torso: 0x2b303a, upperArm: 0x2b303a, foreArm: 0x2b303a, hips: 0x232730, thigh: 0x232730, shin: 0x232730, suit: true, glasses: true, scale: rnd(1.08, 1.14) });
export const rivalLook = () => { const l = uniform({ torso: 0xb01c22, hips: 0x16161a, thigh: 0x16161a, hat: 'bandana', hatColor: 0xc01a20, scale: rnd(1.04, 1.1) }); l.upperArm = l.foreArm = l.skin; l.shin = Math.random() < 0.5 ? l.skin : 0x16161a; return l; };
export const inspectorLook = () => uniform({ torso: 0xe8e6e0, upperArm: 0xe8e6e0, foreArm: 0xe8e6e0, hips: 0x4a4e5a, thigh: 0x4a4e5a, shin: 0x4a4e5a, suit: true, hat: 'cap', hatColor: 0x2c4a7a });
export const policeLook = () => uniform({ torso: 0x1c2a4a, upperArm: 0x1c2a4a, foreArm: 0x1c2a4a, hips: 0x141c30, thigh: 0x141c30, shin: 0x141c30, hat: 'police', hatColor: 0x141c30 });

// Joint slots: root pitch, root lift, spine pitch, spine twist, head pitch, L shoulder x/z, L elbow, R shoulder x/z, R elbow, L hip, L knee, R hip, R knee, roll
const J = 16;
export const makeBody = (look: Look, x = 0, z = 0): Body => ({ x, y: 0, z, ry: 0, pose: 'idle', phase: Math.random() * 6, j: new Float32Array(J), look, carry: 'none', bat: false, hidden: false, speed: 0 });

const tgt = new Float32Array(J);
function pose(b: Body) {
  const t = tgt, p = b.phase, s = Math.sin(p), c = Math.cos(p);
  t.fill(0);
  t[6] = 0.1; t[9] = -0.1; t[7] = -0.18; t[10] = -0.18;
  switch (b.pose) {
    case 'walk':
      t[1] = Math.abs(c) * 0.025; t[2] = 0.04; t[3] = s * 0.09;
      t[11] = -s * 0.55; t[13] = s * 0.55;
      t[12] = Math.max(0, c) * 0.85 + 0.06; t[14] = Math.max(0, -c) * 0.85 + 0.06;
      t[5] = s * 0.5; t[8] = -s * 0.5; t[7] = t[10] = -0.35;
      break;
    case 'panic':
    case 'run':
      t[1] = Math.abs(c) * 0.07; t[2] = 0.2; t[3] = s * 0.2;
      t[11] = -s * 0.95 - 0.15; t[13] = s * 0.95 - 0.15;
      t[12] = Math.max(0, c) * 1.5 + 0.2; t[14] = Math.max(0, -c) * 1.5 + 0.2;
      if (b.pose === 'panic') { t[5] = -2.5 + s * 0.2; t[8] = -2.5 - s * 0.2; t[6] = 0.4; t[9] = -0.4; t[7] = t[10] = -0.4; }
      else { t[5] = s; t[8] = -s; t[7] = t[10] = -1.4; }
      break;
    case 'idle': t[1] = 0; t[2] = s * 0.015; t[3] = Math.sin(p * 0.31) * 0.12; t[4] = Math.sin(p * 0.23) * 0.1; t[13] = -0.06; t[14] = 0.1; break;
    case 'talk': t[8] = -0.9 + s * 0.3; t[10] = -1.0 + c * 0.25; t[3] = Math.sin(p * 0.4) * 0.15; t[4] = s * 0.06; break;
    case 'sit': t[1] = -0.86; t[11] = t[13] = -1.5; t[12] = t[14] = 1.35; t[5] = -0.85 + Math.sin(p * 0.5) * 0.12; t[8] = -0.75; t[7] = -0.75; t[10] = -0.9; t[2] = 0.06; t[4] = Math.sin(p * 0.27) * 0.12; break;
    case 'lounge': t[0] = -1.36; t[1] = -0.78; t[2] = 0.42; t[4] = 0.2; t[11] = 0.02; t[13] = -0.55; t[14] = 0.95; t[5] = -2.5; t[6] = 0.5; t[7] = -1.6; t[8] = 0.15; break;
    case 'dance': t[1] = Math.abs(s) * 0.06 - 0.03; t[3] = s * 0.35; t[15] = c * 0.08; t[5] = -2.3 + s * 0.5; t[8] = -2.3 - s * 0.5; t[6] = 0.35; t[9] = -0.35; t[7] = t[10] = -0.8; t[11] = -Math.max(0, s) * 0.4; t[12] = Math.max(0, s) * 0.6; t[13] = -Math.max(0, -s) * 0.4; t[14] = Math.max(0, -s) * 0.6; break;
    case 'fight': { const k = Math.max(0, Math.sin(p * 1.6)), q = Math.max(0, -Math.sin(p * 1.6)); t[2] = 0.18; t[3] = (k - q) * 0.5; t[5] = -1.0 - k * 0.6; t[8] = -1.0 - q * 0.6; t[7] = -1.9 + k * 1.7; t[10] = -1.9 + q * 1.7; t[11] = -0.45 + q * 0.3; t[13] = 0.35 - k * 0.3; t[12] = 0.4; t[14] = 0.35; t[1] = -0.05 + Math.abs(s) * 0.04; break; }
    case 'work': t[2] = 0.12; t[5] = -0.8 + s * 0.18; t[8] = -0.8 - c * 0.22; t[7] = -0.9 + c * 0.2; t[10] = -0.9 + s * 0.2; t[3] = Math.sin(p * 0.35) * 0.3; t[4] = 0.15; break;
    case 'pilot': t[1] = -0.1; t[2] = 0.14; t[5] = t[8] = -1.05; t[7] = t[10] = -0.45; t[11] = t[13] = -0.3; t[12] = t[14] = 0.45; break;
    case 'down': t[0] = -1.52; t[1] = -0.82; t[5] = -1.4; t[8] = 0.4; t[6] = 0.7; t[9] = -0.7; t[11] = -0.35; t[12] = 0.6; break;
    case 'swim': t[0] = 1.25; t[1] = -0.75; t[5] = -2.6 + s; t[8] = -2.6 - s; t[11] = s * 0.4; t[13] = -s * 0.4; break;
  }
  if (b.carry === 'crate') { t[5] = t[8] = -1.05; t[7] = t[10] = -0.75; t[6] = 0.12; t[9] = -0.12; t[2] = -0.06; }
  return t;
}

const M = () => new THREE.Matrix4();
class Part {
  n = 0;
  mesh: THREE.InstancedMesh;
  private c = new THREE.Color();
  constructor(g: THREE.BufferGeometry, m: THREE.Material, cap: number, parent: THREE.Object3D) {
    const cnt = g.attributes.position.count;
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cnt * 3).fill(1), 3));
    this.mesh = new THREE.InstancedMesh(g, m, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.c);
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  put(m: THREE.Matrix4, color: number) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n++, this.c.setHex(color));
  }
  flush() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.n = 0;
  }
}

/** Squashed capsule hanging down from the origin, tapering toward the lower end. */
function limb(r: number, len: number, taper: number, extra?: (g: THREE.BufferGeometry) => void) {
  const g = new THREE.CapsuleGeometry(r, len - r * 0.7, 3, 8);
  const p = g.attributes.position as THREE.BufferAttribute, h = len / 2;
  for (let i = 0; i < p.count; i++) { const t = (h - p.getY(i)) / len, k = 1 + (taper - 1) * Math.min(1, Math.max(0, t)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.translate(0, -h, 0);
  extra?.(g);
  g.computeVertexNormals();
  return g;
}
function torso(f: boolean) {
  const g = new THREE.CylinderGeometry(1, 1, 0.5, 12, 7), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.25, t = y / 0.5;
    const w = f ? 0.135 + Math.pow(Math.abs(t - 0.32), 1.4) * 0.11 : 0.142 + t * 0.055, d = (f ? 0.095 : 0.105) + Math.exp(-Math.pow((t - 0.68) * 4, 2)) * (f ? 0.032 : 0.02);
    const cap = t > 0.92 ? 0.62 : 1;
    const l = Math.hypot(p.getX(i), p.getZ(i));
    const s = l < 0.01 ? 0 : 1 / Math.max(l, 0.001);
    p.setXYZ(i, p.getX(i) * s * Math.min(1, l) * w * cap, y, p.getZ(i) * s * Math.min(1, l) * d * cap);
  }
  g.computeVertexNormals();
  return g;
}

const SCALE = 1.14;

/** Draws every person with one instanced mesh per body part. */
export class People {
  bodies = new Set<Body>();
  private P: Record<string, Part> = {};
  private root = M(); private sp = M(); private a = M(); private b = M(); private t = M(); private e = new THREE.Euler(); private q = new THREE.Quaternion();
  private v = new THREE.Vector3(); private s1 = new THREE.Vector3(1, 1, 1);

  constructor(scene: THREE.Object3D, mats: Mats, cap = 260) {
    const mk = (k: string, g: THREE.BufferGeometry, n = cap, m = mats.skin) => { this.P[k] = new Part(g, m, n, scene); };
    mk('torsoM', torso(false));
    mk('torsoF', torso(true));
    const hip = new THREE.SphereGeometry(0.155, 10, 8);
    hip.scale(1, 0.78, 0.78);
    mk('hips', hip);
    const head = new THREE.SphereGeometry(0.108, 12, 10);
    head.scale(0.9, 1.16, 1);
    const hp = head.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) if (hp.getY(i) < -0.03 && hp.getZ(i) > 0) hp.setX(i, hp.getX(i) * 0.84);
    mk('head', head);
    const nk = new THREE.CylinderGeometry(0.048, 0.055, 0.12, 7);
    mk('neck', nk);
    const hs = new THREE.SphereGeometry(0.119, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hs.scale(0.94, 1.12, 1.04);
    hs.rotateX(-0.32);
    mk('hair', hs);
    const hl = new THREE.CapsuleGeometry(0.085, 0.17, 3, 8);
    hl.scale(1.12, 1, 0.62);
    mk('hairLong', hl);
    mk('uarm', limb(0.047, 0.29, 0.82), cap * 2);
    mk('farm', limb(0.039, 0.3, 0.8), cap * 2);
    mk('hand', new THREE.SphereGeometry(0.043, 6, 5), cap * 2);
    mk('thigh', limb(0.079, 0.44, 0.72), cap * 2);
    mk('shin', limb(0.057, 0.43, 0.66), cap * 2);
    const shoe = new THREE.BoxGeometry(0.095, 0.07, 0.25, 1, 1, 2);
    shoe.translate(0, 0, 0.055);
    mk('shoe', shoe, cap * 2);
    const band = new THREE.CylinderGeometry(1, 1, 0.105, 12, 1, true);
    band.scale(0.166, 1, 0.142);
    mk('band', band);
    const sh = new THREE.PlaneGeometry(0.1, 0.22);
    mk('shirt', sh, 60);
    const tie = new THREE.PlaneGeometry(0.032, 0.21);
    mk('tie', tie, 60);
    mk('glasses', new THREE.BoxGeometry(0.17, 0.042, 0.03));
    const straw = new THREE.CylinderGeometry(0.1, 0.12, 0.11, 12), br = new THREE.CylinderGeometry(0.23, 0.24, 0.015, 16);
    mk('hatTop', straw);
    mk('hatBrim', br);
    const cp = new THREE.SphereGeometry(0.123, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    mk('cap', cp);
    const pk = new THREE.BoxGeometry(0.15, 0.018, 0.13);
    mk('peak', pk);
    mk('chef', new THREE.CylinderGeometry(0.13, 0.1, 0.17, 10), 60);
    mk('crate', new THREE.BoxGeometry(0.52, 0.42, 0.46), 60, mats.wood as never);
    mk('parcel', new THREE.BoxGeometry(0.24, 0.16, 0.32), 60);
    mk('bat', new THREE.CylinderGeometry(0.035, 0.02, 0.8, 7), 60);
  }

  private j(parent: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, out: THREE.Matrix4, sx = 1) {
    this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.s1.set(sx, 1, sx));
    return out.multiplyMatrices(parent, this.t);
  }

  update(dt: number) {
    const P = this.P;
    for (const b of this.bodies) {
      const rate = b.pose === 'walk' ? b.speed * 4.4 : b.pose === 'run' || b.pose === 'panic' ? Math.max(8, b.speed * 3.2) : b.pose === 'fight' ? 6 : b.pose === 'dance' ? 7 : 2.4;
      b.phase += rate * dt;
      if (b.hidden) continue;
      const t = pose(b), j = b.j, L = b.look, fem = L.female;
      const k = b.pose === 'walk' || b.pose === 'run' || b.pose === 'panic' ? 16 : 7;
      for (let i = 0; i < J; i++) j[i] = damp(j[i], t[i], k, dt);
      const S = SCALE * L.scale;
      this.e.set(j[0], b.ry, j[15], 'YXZ');
      this.root.compose(this.v.set(b.x, b.y, b.z), this.q.setFromEuler(this.e), this.s1.set(S, S, S));
      this.e.order = 'XYZ';
      const hip = this.j(this.root, 0, 0.9 + j[1], 0, 0, 0, 0, this.a);
      P.hips.put(hip, L.hips);
      // Legs hang from the hips.
      for (const s of [0, 1]) {
        const x = s ? -0.082 : 0.082, h = this.j(this.a, x, -0.02, 0, j[11 + s * 2], 0, 0, this.sp, L.thigh === L.shin && L.thigh !== L.skin ? 1.08 : 1);
        P.thigh.put(h, L.thigh);
        const kn = this.j(this.sp, 0, -0.42, 0, j[12 + s * 2], 0, 0, this.b);
        P.shin.put(kn, L.shin);
        const f = this.j(this.b, 0, -0.42, 0, 0, 0, 0, this.sp);
        P.shoe.put(f, L.shoe);
      }
      const spine = this.j(this.a, 0, 0.04, 0, j[2], j[3], 0, this.sp.clone());
      (fem ? P.torsoF : P.torsoM).put(spine, L.torso);
      if (L.band !== null) P.band.put(this.j(spine, 0, 0.345, 0.004, 0, 0, 0, this.b), L.band);
      if (L.suit) { P.shirt.put(this.j(spine, 0, 0.37, 0.136, -0.12, 0, 0, this.b), 0xf4f4f4); P.tie.put(this.j(spine, 0, 0.36, 0.142, -0.12, 0, 0, this.b), 0x7a1018); }
      P.neck.put(this.j(spine, 0, 0.53, 0, 0, 0, 0, this.b), L.skin);
      const head = this.j(spine, 0, 0.68, 0.012, j[4], 0, 0, this.a);
      P.head.put(head, L.skin);
      if (L.hat !== 'bandana') P.hair.put(this.j(head, 0, 0.012, -0.006, 0, 0, 0, this.b), L.hair);
      if (L.longHair) P.hairLong.put(this.j(head, 0, -0.085, -0.075, 0.1, 0, 0, this.b), L.hair);
      if (L.glasses) P.glasses.put(this.j(head, 0, 0.018, 0.098, 0, 0, 0, this.b), 0x0c0d10);
      if (L.hat === 'straw') { P.hatTop.put(this.j(head, 0, 0.125, -0.01, -0.08, 0, 0, this.b), 0xe6cc92); P.hatBrim.put(this.j(head, 0, 0.078, -0.01, -0.08, 0, 0, this.b), 0xe6cc92); }
      else if (L.hat === 'cap' || L.hat === 'police' || L.hat === 'bandana') { P.cap.put(this.j(head, 0, 0.025, -0.004, -0.1, 0, 0, this.b), L.hatColor); if (L.hat !== 'bandana') P.peak.put(this.j(head, 0, 0.045, 0.145, 0.12, 0, 0, this.b), L.hatColor); }
      else if (L.hat === 'chef') P.chef.put(this.j(head, 0, 0.17, 0, 0, 0, 0, this.b), 0xffffff);
      for (const s of [0, 1]) {
        const i = 5 + s * 3, w = (fem ? 0.172 : 0.2) * (s ? -1 : 1);
        const sh = this.j(spine, w, 0.445, 0, j[i], 0, j[i + 1], this.a, L.suit ? 1.18 : 1);
        P.uarm.put(sh, L.upperArm);
        const el = this.j(this.a, 0, -0.275, 0, j[i + 2], 0, 0, this.b);
        P.farm.put(el, L.foreArm);
        const hd = this.j(this.b, 0, -0.3, 0, 0, 0, 0, this.a);
        P.hand.put(hd, L.skin);
        if (s && b.bat) P.bat.put(this.j(this.a, 0, -0.04, 0.3, 1.45, 0, 0, this.b), 0xb98a52);
        if (s && b.carry === 'parcel') P.parcel.put(this.j(this.a, 0, -0.12, 0.02, 0, 0, 0, this.b), 0x6a4a2e);
      }
      if (b.carry === 'crate') P.crate.put(this.j(spine, 0, 0.2, 0.38, 0, 0, 0, this.b), 0xe0b070);
    }
    for (const p of Object.values(P)) p.flush();
  }
}
