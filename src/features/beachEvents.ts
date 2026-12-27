import { CalendarDays, createElement, Music4, Sailboat, Sparkles, type IconNode } from 'lucide';
import * as THREE from 'three';
import './sea.css';
import { Agent } from '../agents';
import { Fireworks } from '../fireworks';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { Kit } from '../kit';
import { shoreZ, waveY } from '../layout';
import { U, type Mats } from '../materials';
import { makeBody, touristLook, type Body } from '../people';
import { money, pick, rnd } from '../util';
import { hull } from '../vehicles';

type Id = 'festival' | 'fireworks' | 'regatta';
interface Show { name: string; icon: IconNode; cost: number; from: number; to: number; crowd: number; take: number; note: string }
const SHOWS: Record<Id, Show> = {
  festival: { name: 'Music festival', icon: Music4, cost: 5500, from: 17, to: 23.9, crowd: 1.6, take: 520, note: 'A floating stage off the west beach with a live band. Crowds rise 60%.' },
  fireworks: { name: 'Fireworks night', icon: Sparkles, cost: 4000, from: 20.5, to: 23.5, crowd: 1.5, take: 380, note: 'Shells over the bay after dark. Crowds rise 50%.' },
  regatta: { name: 'Bay regatta', icon: Sailboat, cost: 2800, from: 10, to: 16, crowd: 1.35, take: 300, note: 'Six yachts race round the buoys. Crowds rise 35%.' },
};
const ORDER: Id[] = ['festival', 'fireworks', 'regatta'];
const showOn = (day: number): Id => ORDER[(day - 1) % 3];
const STAGE = { x: -22, z: 28 }, LAUNCH = { x: -18, z: 84 };
const ic = (n: IconNode) => { const e = createElement(n); e.setAttribute('class', 'ic'); return e.outerHTML; };
const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
const free = (o: THREE.Object3D) => { o.removeFromParent(); o.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); };

function barge(k: Kit, w: number, d: number) {
  k.box('metal', w, 0.9, d, 0, 0.35, 0, 0x3c4a50);
  k.box('plain', w + 0.06, 0.16, d + 0.06, 0, 0.12, 0, 0x8a3226);
  k.box('deck', w - 0.1, 0.1, d - 0.1, 0, 0.84, 0, 0xc8b496, { grain: 'x' });
  for (const s of [-1, 1]) for (let i = 0; i < Math.floor(d / 2); i++) k.cyl('plain', 0.24, 0.24, 0.2, s * (w / 2 + 0.1), 0.45, -d / 2 + 1 + i * 2, 0x17181a, { rz: Math.PI / 2, seg: 12 });
}
/** Square lattice truss between two points on one axis. */
function truss(k: Kit, a: [number, number, number], b: [number, number, number], s = 0.17) {
  const up = Math.abs(a[1] - b[1]) > 0.1, L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), n = Math.round(L / 0.8), x = Math.abs(a[0] - b[0]) > 0.1;
  const off = (e: number, f: number): [number, number, number] => (up ? [e, 0, f] : x ? [0, e, f] : [e, f, 0]);
  const mid = (t: number, o: [number, number, number]): [number, number, number] => [a[0] + (b[0] - a[0]) * t + o[0], a[1] + (b[1] - a[1]) * t + o[1], a[2] + (b[2] - a[2]) * t + o[2]];
  for (const e of [-s, s]) for (const f of [-s, s]) k.beam('metal', mid(0, off(e, f)), mid(1, off(e, f)), 0.032, 0xc2c8cc, 5);
  for (let i = 0; i < n; i++) for (const e of [-s, s]) k.beam('metal', mid(i / n, off(e, i % 2 ? s : -s)), mid((i + 1) / n, off(e, i % 2 ? -s : s)), 0.016, 0xb0b8bc, 4);
}

function stage(mats: Mats) {
  const k = new Kit(), g = new THREE.Group();
  barge(k, 15, 7.4);
  k.box('plain', 11, 0.5, 5.4, 0, 1.12, 0.3, 0x191b1f);
  k.box('deck', 10.9, 0.06, 5.3, 0, 1.39, 0.3, 0x3a3634, { grain: 'x' });
  for (const x of [-5.3, 5.3]) for (const z of [-2.2, 2.8]) truss(k, [x, 1.3, z], [x, 6.3, z]);
  for (const z of [-2.2, 2.8]) truss(k, [-5.5, 6.4, z], [5.5, 6.4, z]);
  for (const x of [-5.3, 5.3]) truss(k, [x, 6.4, -2.2], [x, 6.4, 2.8]);
  // Speaker hangs, floor subs, drum riser, keys and amps.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) k.box('plain', 0.95, 0.42, 0.6, s * 6.2, 5.6 - i * 0.44, -2.3 - i * i * 0.018, 0x121316, { rx: 0.04 * i });
    k.beam('metal', [s * 5.4, 6.5, -2.2], [s * 6.3, 6.5, -2.2], 0.06, 0xc2c8cc);
    k.beam('plain', [s * 6.2, 6.5, -2.3], [s * 6.2, 5.8, -2.3], 0.02, 0x121316, 4);
    for (let i = 0; i < 2; i++) { k.box('plain', 1.1, 0.8, 0.8, s * (5.0 + i * 1.15), 1.3 + (i ? -0.4 : 0.1), -2.9, 0x141519); k.cyl('metal', 0.3, 0.3, 0.02, s * (5.0 + i * 1.15), 1.3 + (i ? -0.4 : 0.1), -3.31, 0x2c3034, { rx: Math.PI / 2, seg: 16 }); }
    k.box('plain', 0.9, 0.85, 0.4, s * 2.9, 1.85, 2.1, 0x1d1e22);
    k.box('plain', 0.7, 0.3, 0.45, s * 1.5, 1.55, -1.95, 0x141519, { rx: 0.4 });
  }
  k.box('plain', 2.6, 0.4, 2, 0, 1.6, 1.7, 0x24262a);
  k.cyl('gloss', 0.36, 0.36, 0.42, 0, 2.18, 1.15, 0xb02430, { rx: Math.PI / 2, seg: 18 });
  k.cyl('plain', 0.33, 0.33, 0.44, 0, 2.18, 1.15, 0xf0ece0, { rx: Math.PI / 2, seg: 18 });
  for (const [x, y, z, r, h] of [[-0.38, 2.6, 1.3, 0.19, 0.2], [0.38, 2.6, 1.3, 0.19, 0.2], [0.75, 2.2, 1.75, 0.24, 0.42], [-0.62, 2.35, 1.75, 0.2, 0.16]] as const) k.cyl('gloss', r, r, h, x, y, z, 0xb02430, { seg: 14 });
  for (const [x, y, z] of [[-0.95, 2.85, 1.3], [0.98, 2.95, 1.35], [-0.92, 2.6, 1.9]] as const) { k.cyl('chrome', 0.27, 0.27, 0.015, x, y, z, 0xe8c868, { rx: 0.2, seg: 16 }); k.beam('chrome', [x, 1.8, z], [x, y, z], 0.014, 0xffffff, 4); }
  k.box('plain', 1.5, 0.12, 0.42, -3.7, 2.32, 0.4, 0x1a1a1d); k.box('plain', 1.36, 0.03, 0.2, -3.7, 2.4, 0.28, 0xf2f0ea);
  for (const e of [-0.5, 0.5]) k.beam('metal', [-3.7 + e, 1.42, 0.4], [-3.7 - e, 2.28, 0.4], 0.022, 0x3a3e42, 4);
  k.beam('chrome', [0, 1.42, -1.3], [0, 2.95, -1.4], 0.018, 0xffffff, 5);
  for (let i = 0; i < 9; i++) k.sphere('neon', 0.11, -4.8 + i * 1.2, 6.15, -2.35, [0xff4a6a, 0x48b8ff, 0xffc04a][i % 3], 1, 7);
  k.bulbs([-5.4, 6.3, 2.9], [5.4, 6.3, 2.9], 16, 0.35);
  k.box('neon', 10.9, 0.05, 0.05, 0, 1.38, -2.42, 0x40b8ff);
  g.add(k.build(mats));

  const led = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 3.6), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uGlow: U.uGlow },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uGlow; varying vec2 vU;
      void main(){ vec2 c = floor(vU * vec2(12.0, 14.0)); float b = uTime * 5.65, beat = exp(-fract(b / 3.1416) * 2.4), bar = 0.25 + 0.7 * abs(sin(c.x * 1.7 + floor(b) * 1.3) * sin(c.x * 0.6 + b * 0.5)) * (0.55 + beat * 0.6);
        vec3 hue = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + c.y * 0.24 + uTime * 0.5);
        vec2 f = fract(vU * vec2(12.0, 14.0)) - 0.5; float cell = smoothstep(0.48, 0.36, max(abs(f.x), abs(f.y)));
        float on = step(c.y / 14.0, bar); gl_FragColor = vec4((hue * on + vec3(0.02, 0.025, 0.04)) * cell * (0.6 + uGlow * 1.3), 1.0); }`,
  }), 2);
  const o = new THREE.Object3D();
  [-1, 1].forEach((s, i) => { o.position.set(s * 6.55, 2.95, 0.6); o.rotation.y = s * 0.55; o.updateMatrix(); led.setMatrixAt(i, o.matrix); });
  g.add(led);

  const cg = new THREE.CylinderGeometry(0.1, 1.5, 13, 14, 1, true);
  cg.translate(0, -6.5, 0);
  const beams = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight },
    vertexShader: 'varying float vT; varying vec3 vN; varying vec3 vC; void main(){ vT = -position.y / 13.0; vC = instanceColor; mat4 m = modelViewMatrix * instanceMatrix; vN = mat3(m) * normal; gl_Position = projectionMatrix * m * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uNight; varying float vT; varying vec3 vN; varying vec3 vC; void main(){ float a = pow(max(1.0 - vT, 0.0), 1.7) * pow(abs(normalize(vN).z), 1.6) * uNight * 0.55; gl_FragColor = vec4(vC * a, 1.0); }',
  }), 6);
  beams.frustumCulled = false;
  beams.renderOrder = 9;
  const c = new THREE.Color();
  for (let i = 0; i < 6; i++) { beams.setMatrixAt(i, o.matrix); beams.setColorAt(i, c.set([0xff3c6e, 0x3ca8ff, 0xffb040, 0x8a5cff, 0x3cffc0, 0xff5a3c][i])); }
  g.add(beams);
  return { g, beams };
}

function launcher(mats: Mats) {
  const k = new Kit();
  barge(k, 8, 4.4);
  for (let r = 0; r < 3; r++) { k.box('wood', 6, 0.2, 0.7, 0, 1, -1.3 + r * 1.3, 0x8a6844); for (let i = 0; i < 12; i++) k.cyl('plain', 0.17, 0.17, 0.8, -2.75 + i * 0.5, 1.35, -1.3 + r * 1.3, 0x2a2e32, { rx: (r - 1) * 0.12, seg: 9 }); }
  for (const s of [-1, 1]) { k.cyl('gloss', 0.12, 0.16, 0.7, s * 3.7, 1.2, 1.9, 0xe8782a, { seg: 9 }); k.sphere('glow', 0.12, s * 3.7, 1.65, 1.9, 0xff9a30, 1, 7); }
  return k.build(mats);
}
/** One yacht split by material, for instancing the whole fleet. */
function yacht(mats: Mats) {
  const k = new Kit();
  hull(k, { len: 7.8, beam: 2.1, free: 0.7, draft: 0.5, side: 0xf4f4f0, bottom: 0x1c3a5c, stripe: 0xf4f4f0, deck: 0xc8a878 });
  k.box('gloss', 1.1, 0.4, 2.1, 0, 0.92, 0.5, 0xf4f4f0);
  k.box('glass', 1.13, 0.14, 1.6, 0, 0.98, 0.5, 0x1c2a34);
  k.beam('chrome', [0, 0.8, 0.9], [0, 10, 0.7], 0.05);
  k.beam('chrome', [0, 1.5, 0.8], [0.5, 1.5, -3], 0.045);
  return k.build(mats);
}
function sails() {
  const pos: number[] = [], idx: number[] = [], N = 8;
  const sheet = (tack: number[], head: number[], clew: number[], belly: number) => {
    const b = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= 5; j++) { const v = i / N, u = (j / 5) * (1 - v * 0.96), f = Math.sin((j / 5) * Math.PI) * (1 - v) * belly; for (let q = 0; q < 3; q++) pos.push(tack[q] + (head[q] - tack[q]) * v + (clew[q] - tack[q]) * u + (q === 0 ? f : 0)); }
    for (let i = 0; i < N; i++) for (let j = 0; j < 5; j++) { const a = b + i * 6 + j; idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); }
  };
  sheet([0, 1.6, 0.72], [0, 9.8, 0.66], [0.5, 1.6, -3], 0.55);
  sheet([0, 0.95, 3.9], [0, 8.6, 0.85], [0.6, 1.3, 0.2], 0.6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function beachEvents(g: Game): Feature {
  const scene = g.env.scene, fw = new Fireworks(scene), o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  let booked: number[] = [], live: Id | null = null, taken = 0, shellT = 0, finale = false;
  let st: ReturnType<typeof stage> | null = null, pad: THREE.Group | null = null, fleet: THREE.InstancedMesh[] = [], band: Body[] = [];
  let fans: { a: Agent; x: number; z: number }[] = [], fanT = 0;
  const race = Array.from({ length: 6 }, (_, i) => ({ s: i * 7, v: 5.4 + i * 0.12, x: 0, z: 0, ry: 0 }));
  let burst = { x: 0, y: 0, z: 0, k: 0, c: new THREE.Color() };

  const setUp = (id: Id) => {
    if (id === 'festival' && !st) {
      st = stage(g.mats);
      st.g.position.set(STAGE.x, 0, STAGE.z);
      scene.add(st.g);
      const who: [number, number, number, Body['pose']][] = [[0, -1.0, 0, 'talk'], [-2.2, -0.5, 0.2, 'dance'], [2.3, -0.4, -0.2, 'dance'], [-3.7, 0.9, 0, 'work'], [0, 2.35, 0, 'work']];
      band = who.map(([x, z, r, pose], i) => { const b = makeBody(touristLook(true), STAGE.x + x, STAGE.z + z); b.ry = Math.PI + r; b.pose = pose; b.y = i === 4 ? 1.75 : 1.42; b.phase = i * 1.3; g.people.bodies.add(b); return b; });
      g.env.setLamps('festival', [{ x: STAGE.x, z: STAGE.z, r: 13, c: '#a08cff', i: 0.6 }, { x: STAGE.x, z: STAGE.z - 12, r: 13, c: '#ff8a60', i: 0.4 }]);
    } else if (id === 'fireworks' && !pad) {
      pad = launcher(g.mats);
      pad.position.set(LAUNCH.x, 0, LAUNCH.z);
      scene.add(pad);
    } else if (id === 'regatta' && !fleet.length) {
      const body = yacht(g.mats), sail = new THREE.InstancedMesh(sails(), g.mats.cloth, 6), c = new THREE.Color();
      for (const m of body.children as THREE.Mesh[]) fleet.push(new THREE.InstancedMesh(m.geometry, m.material, 6));
      for (let i = 0; i < 6; i++) sail.setColorAt(i, c.set([0xffffff, 0xe85a48, 0xf2c23a, 0x3c9ab4, 0xfff4e0, 0x54a88a][i]));
      fleet.push(sail);
      for (const m of fleet) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }
    }
  };
  const tearDown = () => {
    if (st) { free(st.g); st.beams.dispose(); st = null; for (const b of band) g.people.bodies.delete(b); band = []; g.env.setLamps('festival', null); }
    if (pad) { free(pad); pad = null; }
    for (const m of fleet) { free(m); m.dispose(); }
    fleet = [];
    for (const f of fans) { f.a.body.pose = 'walk'; f.a.goTo(pick([-32, 0]), -29.5); g.leaving.push(f.a); }
    fans = [];
  };
  const turnout = () => (g.env.sky.rain > 0.75 ? 0.35 : g.env.sky.rain > 0.3 ? 0.65 : 1);
  const track = (s: number): [number, number] => {
    // Rounded rectangle of 60 by 6 metres each side of centre, inside the buoy line.
    const L = 60, R = 6, P = Math.PI * R, T = 4 * L + 2 * P, u = ((s % T) + T) % T;
    if (u < 2 * L) return [-L + u - 4, 79.5 - R];
    if (u < 2 * L + P) { const a = (u - 2 * L) / R; return [L - 4 + Math.sin(a) * R, 79.5 - Math.cos(a) * R]; }
    if (u < 4 * L + P) return [L - 4 - (u - 2 * L - P), 79.5 + R];
    const a = (u - 4 * L - P) / R;
    return [-L - 4 - Math.sin(a) * R, 79.5 + Math.cos(a) * R];
  };

  return {
    id: 'events',
    update(dt) {
      const id = showOn(g.day), S = SHOWS[id], on = booked.includes(g.day) && g.hour >= S.from && g.hour < S.to;
      if (booked.includes(g.day) && g.hour > S.from - 1.6 && g.hour < S.to) setUp(id);
      if (on && !live) { live = id; taken = 0; finale = false; shellT = 1; g.hooks.toast(`The ${S.name.toLowerCase()} has started.`, 'good'); g.sfx.play('fanfare'); g.hooks.changed(); }
      if (live && (!on || live !== id)) {
        const done = SHOWS[live];
        g.hooks.toast(`${done.name} is over. Ticket sales came to ${money(taken)}.`, 'good');
        live = null;
        booked = booked.filter((d) => d > g.day || (d === g.day && g.hour < S.from));
        tearDown();
        g.hooks.changed();
      }
      if (live) { const v = (S.take * turnout() * dt) / 15; g.clean += v; taken += v; }

      if (st) {
        if (fans.length < 28 * turnout() && g.hour > S.from - 1.4 && (fanT -= dt) < 0) {
          fanT = 0.5;
          const x = STAGE.x + rnd(-12, 12), z = shoreZ(x) - rnd(2.2, 7.5), a = new Agent(touristLook(false), pick([-32, 0]), -29.4, g.nav);
          a.gait = rnd(2, 2.6);
          g.add(a);
          if (a.goTo(x, z)) fans.push({ a, x, z }); else g.remove(a);
        }
        const t = U.uTime.value;
        fans.forEach((f, i) => { if (f.a.step(dt)) { f.a.face(STAGE.x, STAGE.z); f.a.body.pose = live ? (i % 5 ? 'dance' : 'talk') : 'idle'; } });
        for (const b of band) if (!live) b.pose = 'idle'; else if (b.pose === 'idle') b.pose = 'dance';
        for (let i = 0; i < 6; i++) { o.position.set(-4.5 + i * 1.8, 6.2, -2.3); o.rotation.set(0.75 + Math.sin(t * 0.9 + i * 1.3) * 0.35, Math.sin(t * 0.7 + i * 2.1) * 0.8, 0); o.updateMatrix(); st.beams.setMatrixAt(i, o.matrix); }
        st.beams.instanceMatrix.needsUpdate = true;
        st.beams.visible = !!live && g.env.night > 0.1;
        st.g.position.y = waveY(STAGE.x, STAGE.z, t) * 0.25;
      }
      if (pad) pad.position.y = waveY(LAUNCH.x, LAUNCH.z, U.uTime.value) * 0.5;
      if (live === 'fireworks') {
        const last = g.hour > S.to - 0.55;
        if (last && !finale) { finale = true; g.hooks.toast('Fireworks finale.', 'info'); }
        if ((shellT -= dt) < 0) {
          shellT = last ? rnd(0.25, 0.55) : rnd(1, 2.6);
          fw.fire(LAUNCH.x + rnd(-3, 3), LAUNCH.z, last || Math.random() < 0.25);
          g.sfx.play('launch');
        }
      }
      for (const p of fw.pending) if ((p.t -= dt) <= 0) { burst = { x: p.x, y: p.y, z: p.z, k: 1, c: p.c }; g.sfx.play('firework'); }
      if (fw.pending.some((p) => p.t <= 0)) fw.pending = fw.pending.filter((p) => p.t > 0);
      burst.k = Math.max(0, burst.k - dt * 1.1);

      if (fleet.length) race.forEach((b, i) => {
        b.s += (b.v + Math.sin(g.time * 0.2 + i * 2) * 1.3) * (1 + g.env.sky.wind * 0.6) * dt;
        const lane = (i % 3) * 2.5, [x, z] = track(b.s), [x2, z2] = track(b.s + 1.5);
        b.x = x; b.z = z + lane; b.ry = Math.atan2(x2 - x, z2 - z);
        const y = waveY(b.x, b.z, U.uTime.value);
        o.position.set(b.x, y, b.z); o.rotation.set(Math.sin(g.time + i) * 0.03, b.ry, 0.13 + Math.sin(g.time * 0.8 + i * 2) * 0.05); o.updateMatrix();
        for (const m of fleet) m.setMatrixAt(i, o.matrix);
        if (Math.random() < dt * 7) g.water.puff(b.x - Math.sin(b.ry) * 3.8, b.z - Math.cos(b.ry) * 3.8, 0, 0, 0.5, 0.25, 3, 0.4);
      });
      for (const m of fleet) m.instanceMatrix.needsUpdate = true;
    },
    frame() {
      fw.points.visible = !!pad || fw.pending.length > 0;
      if (fw.points.visible) fw.scale(g.env.renderer.domElement.height, g.env.view);
      g.sfx.stage = live === 'festival' ? STAGE : null;
      // This is the first feature each frame to touch the shared lights, so it clears them.
      const L = g.env.glows, n = g.env.night, t = U.uTime.value;
      L.length = 0;
      if (st && live) for (let i = 0; i < 2; i++) { const k = 0.9 * n * (0.75 + 0.25 * Math.sin(t * 5.6 + i * 2)); L.push({ x: STAGE.x + Math.sin(t * 0.6 + i * 3) * 8, y: 5, z: STAGE.z - 11 + Math.cos(t * 0.5 + i) * 3, r: 13, c: i ? [k * 0.3, k * 0.6, k * 1.5] : [k * 1.5, k * 0.35, k * 0.7] }); }
      if (burst.k > 0.02) { const k = burst.k * burst.k * 1.5; L.push({ x: burst.x, y: burst.y * 0.7, z: burst.z, r: 62, c: [burst.c.r * k, burst.c.g * k, burst.c.b * k] }); }
    },
    mods: () => ({ crowd: live ? 1 + (SHOWS[live].crowd - 1) * turnout() : 1 }),
    save: () => ({ booked, live, taken }),
    load(d) { booked = d.booked; live = d.live; taken = d.taken; },
    panel: {
      title: 'Beach events',
      icon: CalendarDays,
      badge: () => (live ? 'On' : null),
      html: () => {
        const first = g.hour < SHOWS[showOn(g.day)].to ? g.day : g.day + 1;
        return `<p>Each event needs a sponsor before it starts. Rain cuts the turnout, so check the forecast.</p>${[0, 1, 2].map((i) => {
          const day = first + i, id = showOn(day), S = SHOWS[id], has = booked.includes(day), late = day === g.day && g.hour >= S.from && !has;
          return `<div class="opt${has ? ' on' : ''}"><header><b>${ic(S.icon)} ${S.name}</b><em>${live && day === g.day ? 'On now' : has ? 'Sponsored' : ''}</em></header><p>${S.note}</p><div class="ln"><span>${day === g.day ? 'Today' : day === g.day + 1 ? 'Tomorrow' : `Day ${day}`}</span><b>${hh(S.from)} to ${hh(Math.ceil(S.to * 2) / 2)}</b></div>
            ${has ? (live && day === g.day ? `<div class="ln"><span>Ticket sales</span><b class="g">${money(Math.round(taken / 10) * 10)}</b></div>` : '') : late ? '<p>Too late to sponsor this one.</p>' : `<button class="go" data-act="f:events:${day}" data-c="${S.cost}">Sponsor for ${money(S.cost)}</button>`}</div>`;
        }).join('')}`;
      },
      act(a) {
        const day = Number(a), S = SHOWS[showOn(day)];
        if (!day || booked.includes(day) || day < g.day || (day === g.day && g.hour >= S.from)) return;
        if (!g.spend(S.cost, 0)) return;
        booked.push(day);
        g.sfx.play('hire');
        g.hooks.toast(`You are sponsoring the ${S.name.toLowerCase()}.`, 'good');
      },
    },
  };
}
