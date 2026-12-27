import * as THREE from 'three';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { DECK, HEAD, shoreZ, terrainY, waveY } from '../layout';
import { U } from '../materials';
import { clamp, damp, dist, rnd, wrapAngle } from '../util';

/** Lofts a round body along Z from [z, radius, height] rings, with per-ring colour. */
function loft(rings: [number, number, number][], color: (i: number, up: number) => number, seg = 8, flat = 1) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  rings.forEach(([z, r, y], i) => {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, up = Math.cos(a);
      pos.push(Math.sin(a) * r, y + up * r * flat, z);
      c.set(color(i, up));
      col.push(c.r, c.g, c.b);
      if (i) { const p = (i - 1) * seg + j, q = (i - 1) * seg + ((j + 1) % seg); idx.push(p, q, p + seg, q, q + seg, p + seg); }
    }
  });
  return { pos, col, idx };
}
type Raw = ReturnType<typeof loft>;
function tri(r: Raw, pts: number[][], c: number, double = false) {
  const n = r.pos.length / 3, k = new THREE.Color(c);
  for (const p of pts) { r.pos.push(...p); r.col.push(k.r, k.g, k.b); }
  for (let i = 1; i < pts.length - 1; i++) { r.idx.push(n, n + i, n + i + 1); if (double) r.idx.push(n, n + i + 1, n + i); }
}
function geo(r: Raw) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(r.col, 3));
  g.setIndex(r.idx);
  g.computeVertexNormals();
  return g;
}
/** Instanced mesh with one extra vec3 per instance feeding a vertex-shader wiggle. */
function herd(g: THREE.BufferGeometry, n: number, wiggle: string, mat: THREE.MeshStandardMaterialParameters = {}) {
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('anim', anim);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, ...mat });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 anim; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${wiggle}`);
  };
  m.customProgramCacheKey = () => wiggle;
  const im = new THREE.InstancedMesh(g, m, n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  return { im, anim };
}

function gullGeo() {
  const r = loft([[0.36, 0.01, 0.03], [0.3, 0.05, 0.04], [0.2, 0.062, 0.035], [0.08, 0.09, 0], [-0.1, 0.085, 0], [-0.26, 0.045, 0.015], [-0.4, 0.02, 0.02]], (i, up) => (i === 0 ? 0xe8a020 : i > 2 && up > 0.3 ? 0xb4bcc4 : 0xf6f7f7));
  tri(r, [[-0.07, 0.03, -0.3], [0.07, 0.03, -0.3], [0.1, 0.03, -0.47], [-0.1, 0.03, -0.47]], 0xf2f3f3, true);
  tri(r, [[0, 0.045, 0.34], [0.02, 0.03, 0.33], [0, 0.02, 0.43]], 0xe8a020, true);
  for (const s of [-1, 1]) {
    // Two panels per wing so the shader can bend the outer half.
    tri(r, [[s * 0.05, 0.05, 0.13], [s * 0.38, 0.05, 0.17], [s * 0.38, 0.05, -0.05], [s * 0.05, 0.05, -0.12]], 0xaab3bb, true);
    tri(r, [[s * 0.38, 0.05, 0.17], [s * 0.62, 0.05, 0.06], [s * 0.6, 0.05, -0.07], [s * 0.38, 0.05, -0.05]], 0x98a2ab, true);
    tri(r, [[s * 0.62, 0.05, 0.06], [s * 0.8, 0.05, -0.12], [s * 0.6, 0.05, -0.07]], 0x23272b, true);
    tri(r, [[s * 0.035, -0.07, -0.02], [s * 0.05, -0.07, -0.02], [s * 0.05, -0.17, 0.02], [s * 0.035, -0.17, 0.02]], 0xe0902a, true);
  }
  const g = geo(r);
  g.scale(1.25, 1.25, 1.25);
  return g;
}
// anim = (flap amount, phase, folded 0..1)
const GULL_FX = `
  float wx = max(0.0, abs(position.x) - 0.06), sgn = sign(position.x), fold = anim.z;
  float beat = sin(uTime * 9.0 + anim.y);
  float up = (beat * 0.62 * anim.x + 0.12) * wx + sin(uTime * 9.0 + anim.y - 0.9) * 0.5 * anim.x * wx * wx;
  transformed.y += mix(up, -wx * 0.12, fold);
  transformed.x -= sgn * wx * 0.93 * fold;
  transformed.z -= wx * 0.42 * fold;
  if (position.y < -0.07) transformed.y += 0.12 * (1.0 - fold);`;

function dolphinGeo() {
  const r = loft([[1.32, 0.03, -0.05], [1.12, 0.07, -0.04], [0.98, 0.15, 0], [0.6, 0.25, 0.02], [0.1, 0.29, 0], [-0.5, 0.2, 0], [-1.0, 0.09, 0], [-1.22, 0.05, 0]], (_, up) => (up < -0.45 ? 0xc6d0d4 : up < 0.1 ? 0x7c8c96 : 0x4c5d69), 10);
  tri(r, [[0, 0.26, 0.2], [0, 0.6, -0.18], [0, 0.24, -0.26]], 0x44545f, true);
  tri(r, [[0, 0, -1.12], [-0.42, 0, -1.48], [0, 0, -1.34], [0.42, 0, -1.48]], 0x44545f, true);
  for (const s of [-1, 1]) tri(r, [[s * 0.2, -0.1, 0.5], [s * 0.55, -0.26, 0.12], [s * 0.2, -0.12, 0.2]], 0x4a5a66, true);
  return geo(r);
}
function crabGeo() {
  const r = loft([[0.09, 0.02, 0.07], [0.06, 0.1, 0.07], [0, 0.13, 0.075], [-0.07, 0.09, 0.07], [-0.1, 0.02, 0.07]], (_, up) => (up > 0 ? 0xd8532e : 0xe8a878), 8, 0.45);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const z = 0.04 - i * 0.05; tri(r, [[s * 0.1, 0.08, z], [s * 0.2, 0.1, z - 0.01], [s * 0.26, 0, z - 0.02], [s * 0.19, 0.08, z - 0.025]], 0xc04828, true); }
    tri(r, [[s * 0.08, 0.07, 0.07], [s * 0.17, 0.09, 0.13], [s * 0.13, 0.1, 0.21], [s * 0.08, 0.08, 0.17]], 0xe0603a, true);
    tri(r, [[s * 0.03, 0.12, 0.08], [s * 0.05, 0.12, 0.08], [s * 0.04, 0.17, 0.09]], 0x201814, true);
  }
  const g = geo(r);
  g.scale(1.5, 1.5, 1.5);
  return g;
}

interface Gull { x: number; y: number; z: number; ry: number; v: number; bank: number; state: 'air' | 'in' | 'down'; t: number; cx: number; cz: number; r: number; dir: number; h: number; px: number; py: number; pz: number; fold: number; flap: number; ph: number }
interface Dolphin { x: number; z: number; ry: number; t: number; out: boolean }
interface Crab { x: number; z: number; tx: number; t: number; hide: number }
const GULLS = 16, DOLPHINS = 5, CRABS = 16, FISH = 56;

export function wildlife(g: Game): Feature {
  const scene = g.env.scene, o = new THREE.Object3D(), t = () => U.uTime.value;
  o.rotation.order = 'YXZ';
  const gm = herd(gullGeo(), GULLS, GULL_FX), dm = herd(dolphinGeo(), DOLPHINS, 'transformed.y += sin(uTime * 7.0 + anim.y) * 0.1 * position.z * position.z * step(position.z, 0.0);', { roughness: 0.25 });
  const cm = herd(crabGeo(), CRABS, 'transformed.y += abs(sin(uTime * 22.0 + position.z * 40.0 + anim.y)) * 0.04 * anim.x * step(0.17, abs(position.x));');
  gm.im.castShadow = cm.im.castShadow = true;

  // Fish are soft dark shapes drawn just above the water so the surface shader stays untouched.
  const fg = new THREE.PlaneGeometry(0.62, 1.7, 1, 6);
  fg.rotateX(Math.PI / 2);
  const fAnim = new THREE.InstancedBufferAttribute(new Float32Array(FISH), 1);
  fg.setAttribute('ph', fAnim);
  const fish = new THREE.InstancedMesh(fg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNight: U.uNight, uA: { value: 1 } },
    vertexShader: 'attribute float ph; uniform float uTime; varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.x += sin(uTime * 6.0 + ph + p.z * 3.2) * 0.1 * (0.7 - p.z); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform float uNight, uA; varying vec2 vU; void main(){ float l = 1.0 - vU.y, x = abs(vU.x - 0.5) * 2.0; float w = l < 0.72 ? sqrt(max(0.0, sin(3.1416 * clamp(l / 0.8, 0.0, 1.0)))) * 0.8 : 0.12 + (l - 0.72) * 2.6; float a = smoothstep(w, w * 0.45, x) * smoothstep(0.0, 0.06, l) * smoothstep(1.0, 0.95, l); gl_FragColor = vec4(0.0, 0.05, 0.08, a * uA * 0.62 * (1.0 - uNight * 0.75)); }',
  }), FISH);
  fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fish.frustumCulled = false;
  fish.renderOrder = 6;
  scene.add(gm.im, dm.im, cm.im, fish);

  // Rail tops, buoys, pier edges and open sand.
  const perches: [number, number, number][] = [];
  for (let x = HEAD.x0 + 2; x < HEAD.x1 - 4; x += 5) perches.push([x, DECK + 1.07, HEAD.z1 - 0.15]);
  for (let z = 8; z < 38; z += 6) perches.push([16.1, DECK + 1.07, z], [21.9, DECK + 1.07, z]);
  for (let x = -90; x <= 90; x += 9) { const z = shoreZ(x) - 1.6 - (Math.abs(x * 7) % 3); perches.push([x, terrainY(x, z), z]); }

  const gulls: Gull[] = Array.from({ length: GULLS }, (_, i) => ({ x: rnd(-80, 80), y: 12, z: rnd(10, 60), ry: 0, v: 7, bank: 0, state: 'air', t: rnd(2, 30), cx: -60 + i * 8, cz: 25 + (i % 4) * 12, r: rnd(9, 20), dir: i % 2 ? 1 : -1, h: rnd(8, 15), px: 0, py: 0, pz: 0, fold: 0, flap: 1, ph: i * 1.9 }));
  const stepGull = (b: Gull, dt: number) => {
    b.t -= dt;
    const calm = !g.isNight && g.env.sky.rain < 0.3;
    if (b.state === 'down') {
      const near = g.tourists.some((p) => Math.abs(p.x - b.x) < 2.4 && Math.abs(p.z - b.z) < 2.4);
      if (near || b.t < 0) { b.state = 'air'; b.t = calm ? rnd(12, 40) : rnd(6, 12); b.h = rnd(8, 15); b.cx = clamp(b.x + rnd(-30, 30), -90, 90); b.cz = rnd(16, 66); b.v = 4; b.y += 0.25; }
      b.fold = damp(b.fold, 1, 6, dt);
      b.flap = 0;
      if (Math.sin(t() * 0.7 + b.ph * 3) > 0.985) b.ry += dt * 2;
      return;
    }
    let tx: number, ty: number, tz: number;
    if (b.state === 'air') {
      const a = Math.atan2(b.x - b.cx, b.z - b.cz) + b.dir * 0.6;
      tx = b.cx + Math.sin(a) * b.r; tz = b.cz + Math.cos(a) * b.r; ty = b.h + Math.sin(t() * 0.4 + b.ph) * 2;
      if (b.t < 0) {
        const s = perches[Math.floor(Math.random() * perches.length)];
        if (gulls.some((q) => q !== b && q.state !== 'air' && dist(q.px, q.pz, s[0], s[2]) < 1.2)) { b.t = 2; return; }
        [b.px, b.py, b.pz] = s; b.state = 'in'; b.t = 25;
      }
    } else {
      tx = b.px; tz = b.pz;
      const d = dist(b.x, b.z, tx, tz);
      ty = b.py + 0.21 + Math.min(12, d * 0.45);
      if (d < 0.45 && Math.abs(b.y - ty) < 0.8) { b.x = tx; b.z = tz; b.y = b.py + 0.21; b.state = 'down'; b.t = calm ? rnd(8, 30) : rnd(40, 90); b.bank = 0; return; }
      if (b.t < 0) { b.state = 'air'; b.t = 8; }
    }
    const d = dist(b.x, b.z, tx, tz), turn = wrapAngle(Math.atan2(tx - b.x, tz - b.z) - b.ry), slow = b.state === 'in' ? clamp(d * 0.9, 1.6, 7) : 7;
    b.ry += clamp(turn, -1, 1) * dt * (b.state === 'in' && d < 8 ? 6 : 1.7);
    b.v = damp(b.v, slow, 2.4, dt);
    b.x += Math.sin(b.ry) * b.v * dt + g.env.sky.wind * 0.8 * dt;
    b.z += Math.cos(b.ry) * b.v * dt;
    b.y = damp(b.y, ty, b.state === 'in' ? 2.2 : 0.8, dt);
    b.bank = damp(b.bank, clamp(-turn, -0.7, 0.7), 3, dt);
    b.fold = damp(b.fold, 0, 7, dt);
    const glide = b.state === 'air' && ty < b.y + 0.6 && Math.sin(t() * 0.35 + b.ph) > -0.2;
    b.flap = damp(b.flap, glide ? 0.06 : 1, 3, dt);
  };

  // A pod crosses the bay now and then, each animal arcing on its own beat.
  const pod: Dolphin[] = Array.from({ length: DOLPHINS }, () => ({ x: 0, z: 0, ry: 0, t: 0, out: false }));
  let podT = 14, podOn = false, dir = 1;
  const JUMP = 1.25;
  const stepPod = (dt: number) => {
    if (!podOn) {
      if ((podT -= dt) > 0 || g.isNight) return;
      podOn = true;
      dir = Math.random() < 0.5 ? 1 : -1;
      const x = clamp(g.env.target.x, -60, 60) - dir * 62, z = rnd(74, 90);
      pod.forEach((d, i) => { d.x = x - dir * (i * 3.1 + rnd(1)); d.z = z + (i % 2 ? 2.4 : -1.4) + rnd(1.2); d.ry = (dir * Math.PI) / 2; d.t = -i * 0.55; d.out = false; });
    }
    let live = false;
    for (const d of pod) {
      d.t += dt;
      d.x += dir * 8.5 * dt;
      if (d.t > 3.4) d.t = rnd(-0.4, 0);
      const inAir = d.t > 0 && d.t < JUMP;
      if (inAir !== d.out) { d.out = inAir; for (let i = 0; i < 6; i++) g.water.puff(d.x + dir, d.z, rnd(-1.4, 1.4), rnd(-1.4, 1.4), 0.5, 0.45, 1.7, 0.75); if (dist(d.x, d.z, g.env.target.x, g.env.target.z) < 45) g.sfx.play('splash'); }
      if (Math.abs(d.x) < 150 && dir * (d.x - g.env.target.x) < 95) live = true;
    }
    if (!live) { podOn = false; podT = rnd(35, 80); }
  };

  const crabs: Crab[] = Array.from({ length: CRABS }, (_, i) => { const x = -90 + i * 11.6 + rnd(-3, 3); return { x, z: shoreZ(x) - rnd(1.5, 4.5), tx: x, t: rnd(4), hide: 0 }; });
  const stepCrab = (c: Crab, dt: number) => {
    c.t -= dt;
    for (const p of g.tourists) if (Math.abs(p.x - c.x) < 3 && Math.abs(p.z - c.z) < 3) { c.hide = 5; break; }
    c.hide = Math.max(0, c.hide - dt);
    if (c.t < 0) { c.t = rnd(1.5, 6); c.tx = clamp(c.x + rnd(-3, 3), -104, 104); }
    const d = c.tx - c.x;
    if (Math.abs(d) > 0.05 && !c.hide) c.x += Math.sign(d) * Math.min(Math.abs(d), dt * 1.5);
  };

  const schools = Array.from({ length: 5 }, (_, i) => ({ x: -70 + i * 34, z: 38 + (i % 3) * 11, a: i * 1.3, ta: i }));
  const stepFish = (dt: number) => {
    const b = g.crime.boat;
    for (const s of schools) {
      if (Math.random() < dt * 0.3) s.ta = rnd(6.28);
      const spook = g.crime.piloting && dist(b.x, b.z, s.x, s.z) < 12;
      if (spook) s.ta = Math.atan2(s.x - b.x, s.z - b.z);
      if (s.z < shoreZ(s.x) + 9) s.ta = 0; else if (s.z > 72) s.ta = Math.PI;
      if (Math.abs(s.x) > 100) s.ta = s.x > 0 ? -1.57 : 1.57;
      s.a += clamp(wrapAngle(s.ta - s.a), -1, 1) * dt * (spook ? 5 : 1);
      const v = spook ? 6 : 1.3;
      let nx = s.x + Math.sin(s.a) * v * dt;
      const nz = s.z + Math.cos(s.a) * v * dt;
      if (nx > HEAD.x0 - 5 && nx < HEAD.x1 + 5 && nz < HEAD.z1 + 5) { s.ta = s.x < 20 ? -1.57 : 1.57; nx = s.x + Math.sign(s.x - 20) * dt * 2; }
      s.x = nx; s.z = nz;
    }
  };

  for (let i = 0; i < FISH; i++) fAnim.setX(i, i * 1.7);
  return {
    id: 'wildlife',
    update(dt) {
      for (const b of gulls) stepGull(b, dt);
      stepPod(dt);
      for (const c of crabs) stepCrab(c, dt);
      stepFish(dt);
      const time = t();
      gulls.forEach((b, i) => {
        o.position.set(b.x, b.y, b.z); o.rotation.set(b.state === 'in' ? -0.18 : 0, b.ry, b.bank); o.scale.setScalar(1); o.updateMatrix();
        gm.im.setMatrixAt(i, o.matrix); gm.anim.setXYZ(i, b.flap, b.ph, b.fold);
      });
      dm.im.visible = podOn;
      if (podOn) pod.forEach((d, i) => {
        const k = clamp(d.t / JUMP, 0, 1), up = d.t > 0 && d.t < JUMP;
        o.position.set(d.x, up ? Math.sin(k * Math.PI) * 1.9 - 0.5 : -1.4, d.z); o.rotation.set(up ? -Math.cos(k * Math.PI) * 0.85 : 0, d.ry, 0); o.updateMatrix();
        dm.im.setMatrixAt(i, o.matrix); dm.anim.setXYZ(i, 1, i * 2, 0);
      });
      crabs.forEach((c, i) => {
        o.position.set(c.x, terrainY(c.x, c.z) - Math.min(1, c.hide) * 0.3, c.z); o.rotation.set(0, i, 0); o.updateMatrix();
        cm.im.setMatrixAt(i, o.matrix); cm.anim.setXYZ(i, Math.abs(c.tx - c.x) > 0.05 && !c.hide ? 1 : 0, i, 0);
      });
      for (let i = 0; i < FISH; i++) {
        const s = schools[i % 5], u = i * 2.399, r = 0.9 + Math.sqrt(i) * 0.42, w = Math.sin(time * 0.5 + i) * 0.5;
        const x = s.x + Math.sin(u) * r + w, z = s.z + Math.cos(u) * r * 1.2;
        o.position.set(x, waveY(x, z, time) + 0.06, z); o.rotation.set(0, s.a + Math.sin(time * 0.8 + i * 2) * 0.25, 0); o.scale.setScalar(0.65 + (i % 7) * 0.1); o.updateMatrix();
        fish.setMatrixAt(i, o.matrix);
      }
      o.scale.setScalar(1);
      for (const m of [gm, dm, cm]) { m.im.instanceMatrix.needsUpdate = true; m.anim.needsUpdate = true; }
      fish.instanceMatrix.needsUpdate = true;
    },
  };
}
