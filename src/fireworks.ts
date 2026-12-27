import * as THREE from 'three';
import { U } from './materials';
import { rnd } from './util';

const MAX = 16000, RISE = 1.25;
const HUES = [0xff4a3c, 0xffb63a, 0x58d0ff, 0xc56bff, 0x5dff8e, 0xff6fb0, 0xfff0c0];

/** Shells simulated entirely in the vertex shader: one draw call, and data is only uploaded when a shell is fired. */
export class Fireworks {
  points: THREE.Points;
  private at = 0;
  private g = new THREE.BufferGeometry();
  private o = new Float32Array(MAX * 3); private v = new Float32Array(MAX * 3); private i = new Float32Array(MAX * 4); private c = new Float32Array(MAX * 3);
  private px = { value: 10 };
  private col = new THREE.Color();
  /** Bursts still waiting to light the bay and be heard. */
  pending: { t: number; x: number; y: number; z: number; c: THREE.Color }[] = [];

  constructor(scene: THREE.Scene) {
    this.i.fill(-99);
    const set = (k: string, a: Float32Array, n: number) => this.g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    set('position', this.o, 3); set('vel', this.v, 3); set('info', this.i, 4); set('tint', this.c, 3);
    this.points = new THREE.Points(this.g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPx: this.px },
      vertexShader: `attribute vec3 vel, tint; attribute vec4 info; uniform float uTime, uPx; varying vec3 vC;
        void main(){ float t = uTime - info.x, k = t / info.y;
          if (t < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float drag = 1.5; vec3 p = position + vel * (1.0 - exp(-drag * t)) / drag; p.y -= info.w * t * t;
          float tw = k > 0.55 ? 0.55 + 0.45 * sin(uTime * 34.0 + info.x * 900.0 + vel.x * 71.0) : 1.0;
          vC = mix(tint, vec3(1.0, 0.95, 0.85), 0.55 * exp(-t * 7.0)) * (1.0 - k * k) * tw * 2.4;
          gl_PointSize = max(1.5, info.z * uPx * (1.0 - k * 0.55));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.6); gl_FragColor = vec4(vC * a, 1.0); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 22;
    this.points.visible = false;
    scene.add(this.points);
  }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, birth: number, life: number, size: number, fall: number, c: THREE.Color) {
    const n = this.at;
    this.at = (this.at + 1) % MAX;
    this.o.set([x, y, z], n * 3); this.v.set([vx, vy, vz], n * 3); this.i.set([birth, life, size, fall], n * 4); this.c.set([c.r, c.g, c.b], n * 3);
  }

  fire(x: number, z: number, big = false) {
    const now = U.uTime.value, h = rnd(15, 25) + (big ? 4 : 0), bx = x + rnd(-5, 5), bz = z + rnd(-4, 4), c = this.col, kind = Math.floor(rnd(5));
    c.set(0xffc880);
    for (let i = 0; i < 60; i++) { const k = i / 60, e = 1 - (1 - k) * (1 - k); this.add(x + (bx - x) * e, 1.5 + (h - 1.5) * e, z + (bz - z) * e, rnd(-0.4, 0.4), rnd(-1, 0), rnd(-0.4, 0.4), now + k * RISE, 0.45, 0.4, 0.6, c); }
    const hue = HUES[Math.floor(rnd(HUES.length))], alt = HUES[Math.floor(rnd(HUES.length))], n = big ? 280 : 200, sp = big ? 24 : 18, tilt = rnd(-0.6, 0.6);
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      let vx = Math.cos(a) * r, vy = y, vz = Math.sin(a) * r, s = sp * rnd(0.9, 1.06), life = rnd(1.3, 1.9), fall = 1.1, size = 0.85;
      c.set(hue);
      if (kind === 1) { if (i % 3 === 0) { s *= 0.5; c.set(alt); } }
      else if (kind === 2) { c.set(0xffb84a); life = rnd(2.2, 3.1); fall = 1.9; s *= rnd(0.5, 1); size = 0.6; }
      else if (kind === 3) { if (i % 2) { const q = i * 0.0698; vx = Math.cos(q); vz = Math.sin(q); vy = Math.sin(q) * tilt; s = sp * 1.25; c.set(alt); } else s *= 0.55; }
      else if (kind === 4 && i % 2) { c.set(0xfff4dc); life *= 1.3; size = 0.5; }
      // Dimmer copies a few hundredths behind draw the streak.
      for (let q = 0; q < 4; q++) { this.add(bx, h, bz, vx * s, vy * s, vz * s, now + RISE + q * 0.045, life, size * (1 - q * 0.17), fall, c); c.multiplyScalar(0.62); }
    }
    for (const k of ['position', 'vel', 'info', 'tint']) this.g.attributes[k].needsUpdate = true;
    this.pending.push({ t: RISE, x: bx, y: h, z: bz, c: new THREE.Color(hue) });
  }
  scale(viewHeightPx: number, view: number) { this.px.value = viewHeightPx / view; }
}
