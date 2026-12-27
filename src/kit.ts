import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE, type MatKey, type Mats } from './materials';

type V3 = [number, number, number];
interface Opt { ry?: number; rx?: number; rz?: number; seg?: number; grain?: 'x' | 'z' }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3();
const col = new THREE.Color();

/** Collects primitives and merges them into one mesh per material. */
export class Kit {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private n = 0;

  at(x: number, y: number, z: number, ry: number, fn: () => void, s = 1) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    if (s !== 1) m.scale(new THREE.Vector3(s, s, s));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
  }

  add(mat: MatKey, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, color: THREE.ColorRepresentation = 0xffffff, o: Opt = {}) {
    if (!g.index) {
      const c = g.attributes.position.count;
      g.setIndex(Array.from({ length: c }, (_, i) => i));
    }
    m4.compose(p3.set(x, y, z), q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), one);
    g.applyMatrix4(m4);
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    if (!g.attributes.color) {
      const c = g.attributes.position.count, a = new Float32Array(c * 3);
      col.set(color);
      for (let i = 0; i < c; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const l = this.parts.get(mat);
    if (l) l.push(g); else this.parts.set(mat, [g]);
  }

  /** Box whose UVs are in metres, with wood grain following the longest edge of each face. */
  box(mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation = 0xffffff, o: Opt = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const t = TILE[mat] ?? 1, uv = g.attributes.uv as THREE.BufferAttribute;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const off = (this.n++ * 0.37) % 1;
    for (let f = 0; f < 6; f++) {
      const [a, b] = dims[f];
      const swap = o.grain ? (f === 2 || f === 3) && o.grain === 'z' : b > a;
      for (let i = f * 4; i < f * 4 + 4; i++) {
        const u = (uv.getX(i) * a) / t, v = (uv.getY(i) * b) / t;
        uv.setXY(i, (swap ? v : u) + off, (swap ? u : v) + (Math.min(a, b) < t ? off : 0));
      }
    }
    this.add(mat, g, x, y, z, color, o);
  }

  cyl(mat: MatKey, rt: number, rb: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation = 0xffffff, o: Opt = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 10);
    const t = TILE[mat] ?? 1, uv = g.attributes.uv as THREE.BufferAttribute;
    if (TILE[mat]) for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getY(i) * h) / t, (uv.getX(i) * rb * 6.28) / t);
    this.add(mat, g, x, y, z, color, o);
  }

  sphere(mat: MatKey, r: number, x: number, y: number, z: number, color: THREE.ColorRepresentation = 0xffffff, sy = 1, seg = 10) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3));
    g.scale(1, sy, 1);
    this.add(mat, g, x, y, z, color);
  }

  /** Beam between two points. */
  beam(mat: MatKey, a: V3, b: V3, r: number, color: THREE.ColorRepresentation = 0xffffff, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const g = new THREE.CylinderGeometry(r, r, l, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    A.add(B).multiplyScalar(0.5);
    this.add(mat, g, A.x, A.y, A.z, color);
  }

  /** Quad from bottom-left, bottom-right, top-right, top-left. */
  quad(mat: MatKey, p: [V3, V3, V3, V3], uv: [number, number, number, number], color: THREE.ColorRepresentation = 0xffffff) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    this.add(mat, g, 0, 0, 0, color);
  }

  /** Sloped roof plane laid as overlapping ragged straw courses. */
  thatchPlane(a: V3, b: V3, c: V3, d: V3, rows: number, tint = 1) {
    const P = (u: number, v: number, lift: number): V3 => {
      const l = (i: number) => (a[i] + (b[i] - a[i]) * u) * (1 - v) + (d[i] + (c[i] - d[i]) * u) * v;
      return [l(0) + nrm.x * lift, l(1) + nrm.y * lift, l(2) + nrm.z * lift];
    };
    const A = new THREE.Vector3(...a);
    const nrm = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...d).sub(A)).normalize();
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.quad('thatch', [a, b, c, d], [0, 0, len / 2, 2], new THREE.Color(tint * 0.8, tint * 0.8, tint * 0.8));
    for (let i = 0; i < rows; i++) {
      const v0 = i / rows - 0.75 / rows, v1 = (i + 1) / rows;
      const k = tint * (0.86 + ((i * 7) % 5) * 0.05), o = i * 0.37;
      this.quad('fringe', [P(0, v0, 0.17), P(1, v0, 0.17), P(1, v1, 0.03), P(0, v1, 0.03)], [o, 0, o + len / 1.7, 1], new THREE.Color(k, k, k));
    }
  }

  /** Hipped or gabled thatch roof centred on the origin; ridge runs along X. */
  thatchRoof(w: number, d: number, y: number, h: number, ridge: number, tint = 1) {
    const x = w / 2, z = d / 2, r = ridge / 2, rows = Math.max(4, Math.round(Math.hypot(z, h) / 0.55));
    this.thatchPlane([-x, y, z], [x, y, z], [r, y + h, 0], [-r, y + h, 0], rows, tint);
    this.thatchPlane([x, y, -z], [-x, y, -z], [-r, y + h, 0], [r, y + h, 0], rows, tint);
    if (ridge < w - 0.6) {
      this.thatchPlane([x, y, z], [x, y, -z], [r, y + h, 0], [r, y + h, 0], rows, tint);
      this.thatchPlane([-x, y, -z], [-x, y, z], [-r, y + h, 0], [-r, y + h, 0], rows, tint);
    }
    this.cyl('thatch', 0.17, 0.17, ridge + 0.5, 0, y + h + 0.05, 0, new THREE.Color(tint * 0.75, tint * 0.75, tint * 0.75), { rz: Math.PI / 2, seg: 8 });
  }

  /** Sagging string of warm bulbs. */
  bulbs(a: V3, b: V3, count: number, sag = 0.5, c = 0xffc46b) {
    let prev = a;
    for (let i = 1; i <= count; i++) {
      const t = i / count, s = Math.sin(t * Math.PI) * sag;
      const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s, a[2] + (b[2] - a[2]) * t];
      this.beam('plain', prev, p, 0.014, 0x1a1512, 3);
      if (i < count) this.sphere('glow', 0.075, p[0], p[1] - 0.08, p[2], c, 1.2, 6);
      prev = p;
    }
  }

  build(mats: Mats): THREE.Group {
    const g = new THREE.Group();
    for (const [k, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, mats[k]);
      const lit = k === 'glow' || k === 'window' || k === 'neon';
      mesh.castShadow = !lit;
      mesh.receiveShadow = !lit;
      mesh.name = k;
      g.add(mesh);
      for (const x of list) x.dispose();
    }
    this.parts.clear();
    return g;
  }
}

/** Sign materials whose brightness follows the time of day. */
export const SIGNS = new Set<THREE.MeshBasicMaterial>();

/** Lit sign panel with canvas lettering. */
export function signMesh(text: string, w: number, h: number, color: string, o: { bg?: string; font?: string; border?: boolean; neon?: boolean } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = o.bg ?? '#15110f';
  g.fillRect(0, 0, c.width, c.height);
  const lines = text.split('\n');
  let fs = (c.height * 0.72) / lines.length;
  const face = o.font ?? '"Roboto Condensed", "Arial Narrow", sans-serif';
  g.font = `700 ${fs}px ${face}`;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  fs *= Math.min(1, (c.width * 0.86) / widest);
  g.font = `700 ${fs}px ${face}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const neon = o.neon !== false;
  if (neon) { g.shadowColor = color; g.shadowBlur = fs * 0.28; }
  if (o.border !== false) {
    g.strokeStyle = color;
    g.lineWidth = 7;
    g.strokeRect(12, 12, c.width - 24, c.height - 24);
  }
  lines.forEach((l, i) => {
    const y = c.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.08 + fs * 0.05;
    g.fillStyle = color;
    g.fillText(l, c.width / 2, y);
    if (neon) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(l, c.width / 2, y); }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: t });
  mat.userData.neon = neon;
  SIGNS.add(mat);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.name = 'sign';
  return m;
}
