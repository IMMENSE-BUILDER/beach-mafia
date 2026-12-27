import * as THREE from 'three';
import { buildModel, DEFS, type BType, type Zone } from './buildings';
import type { Building, Game } from './game';
import { ALLEY, BEACH, BW, DECK, HEAD, ROAD_LINKS, ROAD_Y, STAIRS, walkY, type Parcel } from './layout';
import { signMesh, SIGNS } from './kit';
import { money } from './util';

/** Build mode: ghost preview, zone grids, turf signs, and selection markers. */
export class Placement {
  type: BType | null = null;
  rot = 0;
  x = 0;
  z = 0;
  why: string | null = 'x';
  private ghost: THREE.Group | null = null;
  private holo: THREE.ShaderMaterial;
  private pad: THREE.Mesh;
  private grids: { m: THREE.Mesh; zone: Zone; parcel: Parcel | null }[] = [];
  private signs: { g: THREE.Group; p: Parcel }[] = [];
  private sel: THREE.LineSegments;
  private ring: THREE.Mesh;
  private ray = new THREE.Raycaster();
  selected: Building | null = null;

  constructor(private g: Game) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = 'rgba(255,255,255,.16)';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,.95)';
    x.lineWidth = 5;
    x.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    const plate = (x0: number, z0: number, x1: number, z1: number, zone: Zone, parcel: Parcel | null) => {
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / 2), Math.round((z1 - z0) / 2));
      geo.rotateX(-Math.PI / 2);
      geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { p.setY(i, (zone === 'beach' ? walkY(p.getX(i), p.getZ(i)) : zone === 'alley' ? ROAD_Y + 0.12 : DECK) + 0.09); uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2); }
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.renderOrder = 6;
      m.visible = false;
      g.env.scene.add(m);
      this.grids.push({ m, zone, parcel });
    };
    for (const p of g.parcels) {
      plate(p.x0, ALLEY.z0, p.x1, ALLEY.z1, 'alley', p);
      const spans = (cuts: [number, number][]) => { let a = p.x0; const out: [number, number][] = []; for (const [u, v] of [...cuts.filter((q) => q[1] > p.x0 && q[0] < p.x1).sort((m, n) => m[0] - n[0]), [p.x1, p.x1]] as [number, number][]) { if (u > a) out.push([a, Math.min(u, p.x1)]); a = Math.max(a, v); } return out; };
      for (const [a, b] of spans(ROAD_LINKS.map((q) => [q - 2, q + 2]))) plate(a, BW.z0, b, BW.lotZ1, 'boardwalk', p);
      for (const [a, b] of spans([...STAIRS.map((q) => [q - 2, q + 2] as [number, number]), [12, 26]])) plate(a, BEACH.z0, b, BEACH.z1, 'beach', p);
      if (!p.owned) {
        const s = new THREE.Group(), face = signMesh(`TURF FOR SALE\n${money(p.cost)}`, 4.4, 1.7, '#ffd36a', { bg: '#19242c' });
        for (const [ry, dz] of [[0, 0.06], [-Math.PI / 2, 0]] as const) {
          const f = ry ? signMesh(`TURF FOR SALE\n${money(p.cost)}`, 4.4, 1.7, '#ffd36a', { bg: '#19242c' }) : face;
          f.rotation.y = ry;
          f.position.set(ry ? -2.3 : 0, 3.1, ry ? -2.2 : dz);
          s.add(f);
        }
        const wood = new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.8 });
        for (const [px, pz] of [[-2.25, 0], [2.1, 0], [-2.25, -4.4]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4, 0.16), wood); q.position.set(px, 2, pz - 0.05); q.castShadow = true; s.add(q); }
        s.position.set((p.x0 + p.x1) / 2, DECK, BW.lotZ1 - 0.6);
        g.env.scene.add(s);
        this.signs.push({ g: s, p });
      }
    }
    plate(HEAD.x0 + 2, HEAD.z0 + 4, 26, HEAD.z1 - 4, 'pier', null);

    this.holo = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 c; uniform float t; varying vec3 vN; varying vec3 vP; void main(){ float f = 1. - abs(vN.z); float s = .85 + .15*sin(vP.y*22. - t*5.); gl_FragColor = vec4(c*(.42 + abs(vN.x)*.35 + f*1.1)*s, .34 + f*.42); }',
    });
    const pg = new THREE.PlaneGeometry(1, 1);
    pg.rotateX(-Math.PI / 2);
    this.pad = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false, depthTest: false }));
    this.pad.renderOrder = 7;
    this.pad.visible = false;
    this.sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x9fffc8, transparent: true, opacity: 0.9 }));
    this.sel.visible = false;
    const rg = new THREE.RingGeometry(0.985, 1, 96);
    rg.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x52b4ff, transparent: true, opacity: 0.9, depthTest: false }));
    this.ring.renderOrder = 9;
    this.ring.visible = false;
    g.env.scene.add(this.pad, this.sel, this.ring);
  }

  begin(t: BType) {
    this.cancel();
    this.type = t;
    this.ghost = buildModel(t, 1, this.g.mats).group;
    this.ghost.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (o.name === 'sign') SIGNS.delete(m.material as THREE.MeshBasicMaterial);
      m.material = this.holo;
      m.castShadow = m.receiveShadow = false;
      m.renderOrder = 8;
    });
    this.g.env.scene.add(this.ghost);
    this.pad.visible = true;
    for (const q of this.grids) q.m.visible = DEFS[t].zones.includes(q.zone);
    this.hover(window.innerWidth / 2, window.innerHeight / 2);
  }
  cancel() {
    this.type = null;
    if (this.ghost) { this.g.env.scene.remove(this.ghost); this.ghost.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.ghost = null; }
    this.pad.visible = false;
    for (const q of this.grids) q.m.visible = false;
  }
  private aim(sx: number, sy: number) {
    this.ray.setFromCamera(new THREE.Vector2((sx / window.innerWidth) * 2 - 1, 1 - (sy / window.innerHeight) * 2), this.g.env.camera);
    return this.ray.ray;
  }
  ground(sx: number, sy: number) {
    const r = this.aim(sx, sy), v = new THREE.Vector3();
    let best: THREE.Vector3 | null = null;
    // Test the deck first, then road and sand, and keep the plane that matches the real height there.
    for (const y of [DECK, ROAD_Y + 0.12, 0.95, 0.5, 0]) {
      const p = r.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), v)?.clone();
      if (p && (!best || Math.abs(walkY(p.x, p.z) - y) < Math.abs(walkY(best.x, best.z) - best.y) - 0.02)) best = p;
    }
    return best ?? new THREE.Vector3();
  }
  hover(sx: number, sy: number) {
    if (!this.type) return;
    const p = this.ground(sx, sy), D = DEFS[this.type], w = this.rot % 2 ? D.d : D.w, d = this.rot % 2 ? D.w : D.d;
    const snap = (v: number, s: number) => Math.round((v - s / 2) / 2) * 2 + s / 2;
    this.x = snap(p.x, w);
    this.z = snap(p.z, d);
    // Let the ghost settle into a zone when the pointer is close to its edge.
    for (const [z0, z1, zone] of [[ALLEY.z0, ALLEY.z1, 'alley'], [BW.z0, BW.lotZ1, 'boardwalk'], [BEACH.z0, BEACH.z1, 'beach'], [HEAD.z0 + 4, HEAD.z1 - 4, 'pier']] as [number, number, Zone][])
      if (D.zones.includes(zone) && p.z > z0 - 2 && p.z < z1 + 2 && (zone !== 'pier' || (p.x > 2 && p.x < 34))) this.z = Math.min(z1 - d / 2, Math.max(z0 + d / 2, this.z));
    this.why = this.g.check(this.type, this.x, this.z, this.rot);
    const y = walkY(this.x, this.z), col = this.why ? 0xff3a30 : 0x3dff8c;
    this.ghost!.position.set(this.x, y + 0.05, this.z);
    this.ghost!.rotation.y = (this.rot * Math.PI) / 2;
    this.pad.position.set(this.x, y + 0.14, this.z);
    this.pad.scale.set(w, 1, d);
    (this.pad.material as THREE.MeshBasicMaterial).color.setHex(col);
    this.holo.uniforms.c.value.setHex(col);
  }
  rotate(sx: number, sy: number) { this.rot = (this.rot + 1) % 4; this.hover(sx, sy); }

  pickBuilding(sx: number, sy: number): Building | null {
    const r = this.aim(sx, sy), box = new THREE.Box3(), hit = new THREE.Vector3();
    let best: Building | null = null, bd = 1e9;
    for (const b of this.g.buildings) {
      box.min.set(b.x - b.w / 2, b.y, b.z - b.d / 2);
      box.max.set(b.x + b.w / 2, b.y + b.model.height * 0.8, b.z + b.d / 2);
      if (!r.intersectBox(box, hit)) continue;
      const d = hit.distanceTo(r.origin);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  pickSign(sx: number, sy: number): Parcel | null {
    this.aim(sx, sy);
    for (const s of this.signs) if (!s.p.owned && this.ray.intersectObject(s.g, true).length) return s.p;
    return null;
  }
  select(b: Building | null) {
    this.selected = b;
    this.sel.visible = !!b;
    this.ring.visible = b?.type === 'security';
    if (!b) return;
    this.sel.position.set(b.x, b.y + b.model.height / 2, b.z);
    this.sel.scale.set(b.w, b.model.height, b.d);
    if (b.type === 'security') { this.ring.position.set(b.x, 2.4, b.z); this.ring.scale.setScalar(this.g.radius(b)); }
  }
  update(t: number) {
    this.holo.uniforms.t.value = t;
    for (const s of this.signs) s.g.visible = !s.p.owned;
    if (this.type) for (const q of this.grids) {
      const m = q.m.material as THREE.MeshBasicMaterial, own = !q.parcel || q.parcel.owned;
      m.color.setHex(own ? 0x58ffa0 : 0xff5a4a);
      m.opacity = own ? 0.42 : 0.2;
    }
  }
}
