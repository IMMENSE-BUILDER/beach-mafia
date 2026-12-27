import { Cloud, CloudFog, CloudLightning, CloudRain, createElement, Sun, type IconNode } from 'lucide';
import * as THREE from 'three';
import './sea.css';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { SEA } from '../layout';
import { U } from '../materials';
import { damp, lerp, rnd } from '../util';

export type Kind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
interface Look { name: string; icon: IconNode; cloud: number; rain: number; fog: number; wind: number; sea: number; shade: number; crowd: number; boat: number; beam: number; note: string }
const KINDS: Record<Kind, Look> = {
  clear: { name: 'Clear', icon: Sun, cloud: 0, rain: 0, fog: 0, wind: 0, sea: 1, shade: 0, crowd: 1, boat: 1, beam: 1, note: 'Full crowds and calm water.' },
  cloudy: { name: 'Cloudy', icon: Cloud, cloud: 0.38, rain: 0, fog: 0, wind: 0.25, sea: 1.35, shade: 0.55, crowd: 0.92, boat: 1, beam: 1, note: 'Slightly smaller crowds.' },
  rain: { name: 'Rain', icon: CloudRain, cloud: 0.78, rain: 0.6, fog: 0.08, wind: 0.45, sea: 1.8, shade: 0, crowd: 0.6, boat: 0.94, beam: 0.78, note: 'Thin crowds. The searchlight reaches less far.' },
  storm: { name: 'Thunderstorm', icon: CloudLightning, cloud: 1, rain: 1, fog: 0.14, wind: 1, sea: 2.7, shade: 0, crowd: 0.35, boat: 0.84, beam: 0.62, note: 'The beach empties. Rough water slows the boat and pushes it around.' },
  fog: { name: 'Sea fog', icon: CloudFog, cloud: 0.35, rain: 0, fog: 1, wind: 0.05, sea: 0.8, shade: 0, crowd: 0.8, boat: 0.97, beam: 0.48, note: 'The searchlight only reaches half as far. A good night to smuggle.' },
};
const NEXT: Record<Kind, [Kind, number][]> = {
  clear: [['clear', 3], ['cloudy', 4], ['fog', 1.4]],
  cloudy: [['clear', 3], ['rain', 2.6], ['storm', 1.5], ['fog', 1]],
  rain: [['cloudy', 3], ['storm', 1.3], ['clear', 2], ['fog', 1]],
  storm: [['rain', 2], ['cloudy', 3]],
  fog: [['clear', 3], ['cloudy', 2]],
};
interface Spell { kind: Kind; at: number }

const N = 1500, FALL = 30;
/** One draw call: streaks wrap inside a box that follows the camera, animated on the GPU. */
function makeRain() {
  const seed = new Float32Array(N * 12), corner = new Float32Array(N * 8), idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    for (let j = 0; j < 4; j++) { seed.set(s, (i * 4 + j) * 3); corner.set([j % 2 ? 1 : -1, j > 1 ? 1 : 0], (i * 4 + j) * 2); }
    const a = i * 4;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uAmt: { value: 0 }, uMid: { value: new THREE.Vector3() }, uBox: { value: 80 }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uSlant: { value: 0.1 }, uCol: { value: new THREE.Color() } },
    vertexShader: `attribute vec2 corner; uniform float uTime, uBox, uAmt, uSlant; uniform vec3 uMid, uRight; varying float vA;
      void main(){
        float sp = 0.85 + fract(position.x * 37.0) * 0.3, y = ${FALL.toFixed(1)} - mod(position.y * ${FALL.toFixed(1)} + uTime * 34.0 * sp, ${FALL.toFixed(1)});
        vec2 h = mod(position.xz * uBox - uMid.xz + vec2(-y * uSlant, 0.0), uBox) - 0.5 * uBox + uMid.xz;
        float len = 1.5 * uBox / 100.0 + 0.6;
        vec3 p = vec3(h.x, y, h.y) + vec3(-uSlant, 1.0, 0.0) * corner.y * len + uRight * corner.x * 0.00020 * uBox;
        vA = step(fract(position.z * 91.7), uAmt) * (0.35 + 0.65 * corner.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uCol, vA * 0.42); }',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.visible = false;
  return { mesh, u: m.uniforms };
}

/** Low drifting banks over the water, thickest offshore. */
function makeFog() {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
  [1.6, 3.6, 5.6].forEach((y, i) => { pos.push(-260, y, 6, 260, y, 6, 260, y, 260, -260, y, 260); const a = i * 4; idx.push(a, a + 2, a + 1, a, a + 3, a + 2); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uAmt: { value: 0 }, uCol: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uAmt; uniform vec3 uCol; varying vec3 vP;
      void main(){ vec2 p = vP.xz + vP.y * 17.0;
        float n = texture2D(uNoise, p * 0.0065 + vec2(uTime * 0.0022, uTime * 0.0006)).r * 0.65 + texture2D(uNoise, p * 0.021 - vec2(uTime * 0.0035, 0.0)).g * 0.35;
        float a = (0.3 + 0.7 * smoothstep(0.34, 0.68, n)) * smoothstep(8.0, 60.0, vP.z) * uAmt * 0.42;
        gl_FragColor = vec4(uCol, a); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  mesh.visible = false;
  return { mesh, u: m.uniforms };
}

/** Jagged ribbon with two forks, rebuilt in place for each strike. */
class Bolt {
  mesh: THREE.Mesh;
  private pos = new Float32Array(44 * 6 * 3);
  private n = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 9), side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 21;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  private run(x: number, y: number, z: number, steps: number, dy: number, w: number, r: THREE.Vector3, lean: number) {
    this.a.set(x, y, z);
    for (let i = 0; i < steps; i++) {
      this.b.copy(this.a).addScaledVector(r, rnd(-2.2, 2.2) + lean);
      this.b.y -= dy;
      const w0 = w * (1 - i / steps * 0.6), w1 = w * (1 - (i + 1) / steps * 0.6);
      for (const [q, k] of [[this.a, -w0], [this.a, w0], [this.b, w1], [this.a, -w0], [this.b, w1], [this.b, -w1]] as const) {
        this.pos[this.n++] = q.x + r.x * k; this.pos[this.n++] = q.y; this.pos[this.n++] = q.z + r.z * k;
      }
      this.a.copy(this.b);
    }
  }
  strike(x: number, z: number, r: THREE.Vector3) {
    this.n = 0;
    this.run(x, 66, z, 22, 3, 0.26, r, 0);
    this.run(x + rnd(-3, 3), 42, z, 10, 2.4, 0.12, r, 1.6);
    this.run(x + rnd(-3, 3), 30, z, 8, 2.2, 0.1, r, -1.5);
    this.mesh.geometry.setDrawRange(0, this.n / 3);
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

const ic = (n: IconNode) => { const e = createElement(n); e.setAttribute('class', 'ic'); return e.outerHTML; };
const clock = (h: number) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:00`;

export function weather(g: Game): Feature {
  const env = g.env, sky = env.sky, rain = makeRain(), fog = makeFog(), bolt = new Bolt(env.scene);
  env.scene.add(rain.mesh, fog.mesh);
  const now = () => g.day * 24 + g.hour;
  let plan: Spell[] = [{ kind: 'clear', at: now() }, { kind: 'cloudy', at: 24 + 15 }, { kind: 'clear', at: 24 + 19 }];
  let wet = 0, sea = 1, shade = 0, nextBolt = 6, thunder = -1, flicker = 0;
  const right = new THREE.Vector3();

  const extend = () => {
    while (plan[plan.length - 1].at < now() + 26) {
      const last = plan[plan.length - 1], opts = NEXT[last.kind];
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0), kind = opts[0][0];
      for (const [k, w] of opts) { if ((r -= w) <= 0) { kind = k; break; } }
      const dur = last.kind === 'storm' ? rnd(2, 4) : last.kind === 'clear' ? rnd(5, 10) : rnd(3, 6);
      plan.push({ kind, at: Math.round(last.at + dur) });
    }
    while (plan.length > 1 && plan[1].at <= now()) {
      plan.shift();
      if (plan[0].kind === 'storm') g.hooks.toast('A thunderstorm is moving in. The beach will empty.', 'warn');
      else if (plan[0].kind === 'fog') g.hooks.toast('Sea fog is rolling in. The searchlight will not reach far.', 'info');
      else if (plan[0].kind === 'rain') g.hooks.toast('It is starting to rain.', 'info');
    }
  };
  extend();

  return {
    id: 'weather',
    update(dt) {
      extend();
      const L = KINDS[plan[0].kind], k = 0.16;
      sky.cloud = damp(sky.cloud, L.cloud, k, dt);
      sky.rain = damp(sky.rain, L.rain && sky.cloud > L.cloud * 0.6 ? L.rain : 0, k * 1.3, dt);
      sky.fog = damp(sky.fog, L.fog, k * 0.8, dt);
      sky.wind = damp(sky.wind, L.wind, k, dt);
      sky.beam = damp(sky.beam, L.beam, k, dt);
      sea = damp(sea, L.sea, k, dt);
      shade = damp(shade, L.shade, k, dt);
      wet = damp(wet, sky.rain > 0.08 ? 1 : 0, sky.rain > 0.08 ? 0.22 : 0.05, dt);
      if (plan[0].kind === 'storm' && sky.cloud > 0.75 && (nextBolt -= dt) < 0) {
        nextBolt = rnd(5, 14);
        const x = env.target.x + rnd(-40, 40), z = Math.max(70, env.target.z + rnd(15, 60));
        right.set(Math.cos(env.azimuth), 0, -Math.sin(env.azimuth));
        bolt.strike(x, z, right);
        flicker = 0.42;
        thunder = rnd(0.5, 1.5);
      }
      if (thunder > 0 && (thunder -= dt) <= 0) g.sfx.play('thunder');
    },
    frame(real) {
      flicker = Math.max(0, flicker - real);
      // Two pulses per strike, kept gentle so the screen never strobes.
      sky.flash = flicker > 0.3 ? 0.9 : flicker > 0.22 ? 0.15 : flicker > 0 ? (flicker / 0.22) * 0.55 : 0;
      bolt.mesh.visible = flicker > 0.2;
      SEA.rough.value = sea;
      U.uWet.value = wet;
      U.uWind.value = 1 + sky.wind * 1.7;
      U.uShade.value = shade * (1 - env.night);
      rain.mesh.visible = sky.rain > 0.02;
      if (rain.mesh.visible) {
        const u = rain.u, b = 0.24 + (1 - env.night) * 0.5 + sky.flash;
        u.uAmt.value = sky.rain;
        u.uMid.value.copy(env.target);
        u.uBox.value = Math.max(44, env.view * 2.3);
        u.uSlant.value = 0.05 + sky.wind * 0.3;
        u.uRight.value.set(Math.cos(env.azimuth), 0, -Math.sin(env.azimuth));
        u.uCol.value.setRGB(b * 0.92, b, b * 1.08);
      }
      fog.mesh.visible = sky.fog > 0.2;
      if (fog.mesh.visible) { const b = lerp(0.72, 0.085, env.night) + sky.flash * 0.3; fog.u.uAmt.value = sky.fog; fog.u.uCol.value.setRGB(b * 0.93, b, b * 1.04); }
    },
    mods() { const L = KINDS[plan[0].kind]; return { crowd: L.crowd, boatSpeed: L.boat }; },
    save: () => ({ plan, wet, sea, shade, sky: { ...sky, flash: 0 } }),
    load(d) { plan = d.plan; wet = d.wet; sea = d.sea; shade = d.shade; Object.assign(sky, d.sky); extend(); },
    panel: {
      title: 'Weather forecast',
      icon: CloudRain,
      html() {
        const L = KINDS[plan[0].kind], pct = (v: number) => `${v >= 1 ? 'Normal' : `${Math.round((v - 1) * 100)}%`}`;
        const rows = plan.slice(1).filter((p, i) => p.kind !== plan[i].kind && p.at < now() + 24);
        return `<div class="wx">${ic(L.icon)}<div><b>${L.name}</b><p>${L.note}</p></div></div>
          <div class="box"><div class="ln"><span>Crowds</span><b>${pct(L.crowd)}</b></div><div class="ln"><span>Boat speed</span><b>${pct(L.boat)}</b></div><div class="ln"><span>Searchlight range</span><b>${pct(L.beam)}</b></div></div>
          <div class="box"><h4>Next 24 hours</h4>${rows.length ? rows.map((p) => `<div class="ln wxr"><span>${ic(KINDS[p.kind].icon)} ${KINDS[p.kind].name}</span><b>${p.at >= (g.day + 1) * 24 ? 'Tomorrow ' : ''}${clock(p.at)}</b></div>`).join('') : '<p>No change expected.</p>'}</div>`;
      },
      act(a) { if (import.meta.env.DEV && a in KINDS) plan = [{ kind: a as Kind, at: now() }, { kind: 'clear', at: now() + 30 }]; },
    },
  };
}
