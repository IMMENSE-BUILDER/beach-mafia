import { ArrowUp, createElement, LifeBuoy, Radio, Swords, Package, type IconNode } from 'lucide';
import * as THREE from 'three';
import './sea.css';
import type { Boat } from '../crime';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { Kit } from '../kit';
import { BERTH, waveY } from '../layout';
import { U, type Mats } from '../materials';
import { clamp, damp, dist, lerp, money, rnd, wrapAngle } from '../util';
import { speedboat } from '../vehicles';

type Job = 'convoy' | 'run' | 'salvage';
const JOBS: Record<Job, { name: string; icon: IconNode; note: string; pay: string }> = {
  convoy: { name: 'Hit the rival convoy', icon: Swords, note: 'Three rival boats cross the bay at night. Hold alongside each one until the crew gives up its cargo, then scoop the crates.', pay: '$900 dirty and 2 crates per boat' },
  run: { name: 'Midnight run', icon: Package, note: 'Collect a sealed package offshore, clear the beacons and bring it back to the boathouse. A Coast Guard helicopter hunts you with its own light.', pay: '' },
  salvage: { name: 'Wreck salvage', icon: LifeBuoy, note: 'Honest daytime work. Hold the boat still over three sunken containers while your diver hooks each one.', pay: '$800 clean per container' },
};
const PAD = 11, ROUTE: [number, number][] = [[-70, 118], [-20, 96], [38, 128], [92, 100]];
const ic = (n: IconNode) => { const e = createElement(n); e.setAttribute('class', 'ic'); return e.outerHTML; };

function chopper(mats: Mats) {
  const k = new Kit(), white = 0xf0f1ef, red = 0xd8401f;
  const body = new THREE.SphereGeometry(1, 18, 12);
  body.scale(1.05, 1.08, 2.3);
  k.add('gloss', body, 0, 0, 0.5, white);
  const nose = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0.25, 1.35);
  nose.scale(0.97, 1.02, 1.5);
  nose.rotateX(0.62);
  k.add('glass', nose, 0, 0.12, 1.32, 0x18242e);
  k.box('gloss', 2.0, 0.9, 1.5, 0, -0.1, -0.5, red);
  k.box('gloss', 0.9, 0.62, 2.3, 0, 1.12, -0.35, white);
  for (const s of [-1, 1]) k.box('plain', 0.16, 0.36, 0.7, s * 0.42, 1.14, 0.62, 0x26292c);
  const boom = new THREE.CylinderGeometry(0.2, 0.52, 5.2, 12);
  boom.rotateX(-Math.PI / 2);
  k.add('gloss', boom, 0, 0.35, -3.9, white);
  k.box('gloss', 0.55, 0.56, 0.5, 0, 0.36, -4.4, red);
  k.box('gloss', 0.12, 1.7, 0.95, 0, 1.0, -6.4, red, { rx: -0.35 });
  k.box('gloss', 2.1, 0.09, 0.6, 0, 0.42, -5.7, white);
  for (const s of [-1, 1]) {
    k.box('glass', 0.03, 0.6, 0.8, s * 1.02, 0.2, 0.75, 0x18242e);
    k.beam('metal', [s * 1.15, -1.45, -1.5], [s * 1.15, -1.45, 2.0], 0.065, 0x35393c);
    k.beam('metal', [s * 1.15, -1.45, 2.0], [s * 1.15, -1.2, 2.45], 0.065, 0x35393c);
    for (const z of [-0.8, 1.3]) k.beam('metal', [s * 0.62, -0.85, z], [s * 1.15, -1.45, z], 0.05, 0x35393c);
  }
  k.cyl('metal', 0.12, 0.16, 0.7, 0, 1.7, -0.1, 0x3a3e42);
  k.sphere('gloss', 0.3, 0, -1.02, 1.5, 0x22262a);
  k.sphere('glow', 0.15, 0, -1.2, 1.62, 0xf4faff, 1, 8);
  k.sphere('glow', 0.09, 0, 1.9, -6.6, 0xff3020, 1, 6);
  k.sphere('glow', 0.08, -1.05, 0, 0.2, 0xff3020, 1, 6);
  k.sphere('glow', 0.08, 1.05, 0, 0.2, 0x30ff60, 1, 6);
  const g = k.build(mats), r = new Kit();
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; r.box('plain', 0.3, 0.035, 5.1, Math.sin(a) * 2.7, 0, Math.cos(a) * 2.7, 0x1c1e20, { ry: a }); }
  const rotor = r.build(mats);
  rotor.position.set(0, 2.05, -0.1);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xaab4bc, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.y = 2.06;
  const t = new Kit();
  t.box('plain', 0.04, 1.7, 0.12, 0, 0, 0, 0x1c1e20);
  t.box('plain', 0.04, 0.12, 1.7, 0, 0, 0, 0x1c1e20);
  const tail = t.build(mats);
  tail.position.set(0.2, 1.1, -6.5);
  g.add(rotor, disc, tail);
  g.traverse((o) => (o.castShadow = false));
  return { g, rotor, tail };
}

function marker() {
  const g = new THREE.Group(), u = { uTime: U.uTime, uC: { value: new THREE.Color(1, 0.66, 0.2) } };
  const mk = (geo: THREE.BufferGeometry, f: string) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float uTime; uniform vec3 uC; varying vec2 vU; varying vec3 vP; void main(){ ${f} }` })); m.renderOrder = 9; g.add(m); };
  mk(new THREE.PlaneGeometry(PAD * 2, PAD * 2).rotateX(-Math.PI / 2), `float d = length(vP.xz) / ${PAD.toFixed(1)}; float r = smoothstep(0.05, 0.0, abs(d - 0.6)) + smoothstep(0.03, 0.0, abs(d - fract(uTime * 0.4) * 0.6)) * (1.0 - fract(uTime * 0.4)) * 0.7; gl_FragColor = vec4(uC * r * 1.3, 1.0);`);
  const c = new THREE.CylinderGeometry(0.7, 0.7, 13, 16, 1, true);
  c.translate(0, 6.5, 0);
  mk(c, 'gl_FragColor = vec4(uC * pow(max(1.0 - vU.y, 0.0), 1.8) * 0.5, 1.0);');
  g.visible = false;
  return { g, u };
}

interface Rival { b: Boat; hold: number; done: boolean; ph: number }

export function seaJobs(g: Game): Feature {
  const scene = g.env.scene, c = g.crime, mark = marker(), hud = document.createElement('div');
  scene.add(mark.g);
  hud.id = 'seajob';
  hud.className = 'glass';
  hud.hidden = true;
  document.getElementById('ui')?.append(hud);
  let active: Job | null = null, step = 0, won = 0, done: Partial<Record<Job, number>> = {}, record = { convoy: 0, run: 0, salvage: 0 }, hudT = 0, last = '';
  let rivals: Rival[] = [], wrecks: [number, number][] = [], hook = 0;
  const heli = { m: null as ReturnType<typeof chopper> | null, x: 0, z: 0, y: 22, ry: 0, vx: 0, vz: 0, sx: 0, sz: 0, on: false, seen: 0, lost: 0, light: 0, ph: 0 };
  const cg = new THREE.CylinderGeometry(0.05, 1, 1, 28, 1, true);
  cg.translate(0, -0.5, 0);
  const cone = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 } },
    vertexShader: 'varying float vT; varying vec3 vN; void main(){ vT = -position.y; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uI; varying float vT; varying vec3 vN; void main(){ float a = (0.18 + 0.5 * pow(max(1.0 - vT, 0.0), 1.6)) * pow(abs(normalize(vN).z), 1.8) * uI * smoothstep(1.0, 0.86, vT); gl_FragColor = vec4(vec3(0.75, 0.88, 1.0) * a, 1.0); }',
  }));
  cone.renderOrder = 9;
  cone.visible = false;
  scene.add(cone);

  const night = () => (g.hour < 12 ? g.day - 1 : g.day), dark = () => g.hour >= 20.5 || g.hour < 3.5;
  const today = (j: Job) => (j === 'salvage' ? g.day : night()), open = (j: Job) => (j === 'salvage' ? g.hour >= 7 && g.hour < 18 : dark());
  const pay = () => 4500 + Math.min(4500, g.day * 250);
  const spotR = () => 8.5 * lerp(0.75, 1, g.env.sky.beam);

  const start = (j: Job) => {
    if (active || !open(j) || done[j] === today(j)) return;
    if (!c.piloting) c.takeWheel();
    active = j; step = 0; won = 0;
    done[j] = today(j);
    if (j === 'convoy') {
      const dir = c.boat.x > 0 ? 1 : -1;
      rivals = [0, 1, 2].map((i) => {
        const m = speedboat(g.mats, 0x5c1216, 0x0f0f11);
        scene.add(m);
        return { b: { m, x: dir * (128 + i * 17), z: 108 + (i % 2) * 9, ry: (-dir * Math.PI) / 2, v: 10, steer: 0, bank: 0, cargo: 2, emit: 0 }, hold: 0, done: false, ph: i * 2 };
      });
      g.hooks.toast('A rival convoy is entering the bay. Follow the arrow and hold alongside.', 'info');
    } else if (j === 'salvage') {
      hook = 0;
      wrecks = [[-66, 0], [-2, 0], [62, 0]].map(([x]) => [x + rnd(-14, 14), rnd(82, 124)] as [number, number]);
      if (c.boat.x > 0) wrecks.reverse();
      g.hooks.toast('Follow the arrow to the first container and hold the boat still over it.', 'info');
    } else {
      heli.seen = 0; heli.lost = 0;
      g.hooks.toast('Head for the marker and collect the package.', 'info');
    }
    g.hooks.changed();
  };
  const finish = (ok: boolean, msg: string) => {
    if (!active) return;
    if (ok) { record[active]++; g.sfx.play('fanfare'); }
    g.hooks.toast(msg, ok ? 'good' : 'bad');
    active = null;
    mark.g.visible = false;
    g.hooks.changed();
  };
  const goal = (): [number, number] | null => {
    if (active === 'salvage') return wrecks[step] ?? null;
    if (active === 'run') return step <= ROUTE.length - 1 ? ROUTE[step] : [BERTH.x + 1, BERTH.z];
    if (active === 'convoy') { let best: Rival | null = null, bd = 1e9; for (const r of rivals) if (!r.done) { const d = dist(r.b.x, r.b.z, c.boat.x, c.boat.z); if (d < bd) { bd = d; best = r; } } return best ? [best.b.x, best.b.z] : null; }
    return null;
  };

  const stepConvoy = (dt: number) => {
    const p = c.boat;
    for (const r of rivals) {
      const b = r.b, d = dist(b.x, b.z, p.x, p.z), dir = Math.sin(r.b.ry) > 0 ? 1 : -1;
      if (r.done) { b.v = damp(b.v, 0, 1.2, dt); b.x += Math.sin(b.ry) * b.v * dt; b.z += Math.cos(b.ry) * b.v * dt; }
      else {
        const scared = active && d < 26 ? 1 : 0;
        // They weave away from you but stay inside the shipping lane.
        const tz = clamp(112 + Math.sin(g.time * 0.35 + r.ph) * 7 + scared * Math.sign(b.z - p.z || 1) * 9, 96, 134);
        c.drive(b, b.x + dir * 22, tz, (scared ? 10.6 : 9) * (r.hold > 0 ? 0.88 : 1) * (1 - g.env.sky.wind * 0.18), 1.1, dt);
        if (active === 'convoy' && d < 8) {
          r.hold += dt;
          if (r.hold > 1.9) {
            r.done = true; won++;
            for (const s of [-1, 1]) c.addCrate(b.x - Math.sin(b.ry) * 4 + s * 2.6, b.z + s * 2);
            g.gainDirty(900, b.x, 4, b.z);
            g.sfx.play('smash');
            g.hooks.toast(`Boat ${won} of 3 gave up its cargo.`, 'good');
          }
        } else r.hold = Math.max(0, r.hold - dt * 0.8);
      }
      if (dist(b.x, b.z, p.x, p.z) < 3 && c.piloting) { const a = Math.atan2(p.x - b.x, p.z - b.z); p.x += Math.sin(a) * dt * 5; p.z += Math.cos(a) * dt * 5; if (p.v - b.v > 6) { g.env.shake = 0.6; g.sfx.play('thud'); p.v *= 0.8; } }
      c.wake(b, dt, 8, 1.9);
      c.float(b, 8, dt, r.done);
    }
    const gone = (r: Rival) => Math.abs(r.b.x) > 150 && Math.sign(r.b.x) === Math.sign(Math.sin(r.b.ry));
    if (active === 'convoy' && rivals.every((r) => r.done || gone(r))) finish(won > 0, won ? `Convoy hit: ${won} of 3 boats. ${money(won * 900)} dirty taken. Collect the crates before dawn.` : 'The convoy got away.');
    if (active !== 'convoy') rivals = rivals.filter((r) => {
      const far = gone(r) || (r.done && Math.abs(r.b.v) < 0.4 && dist(r.b.x, r.b.z, g.env.target.x, g.env.target.z) > g.env.view + 14) || !dark();
      if (far) { scene.remove(r.b.m); r.b.m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
      return !far;
    });
  };

  const stepHeli = (dt: number) => {
    const h = heli, p = c.boat, hunting = active === 'run' && step > 0;
    if (hunting && !h.on) {
      h.on = true;
      h.m ??= chopper(g.mats);
      scene.add(h.m.g);
      h.x = p.x > 0 ? -120 : 120; h.z = 150; h.vx = h.vz = 0; h.sx = h.x; h.sz = h.z - 14;
      g.hooks.toast('Package aboard. A helicopter is coming. Keep out of its light.', 'warn');
      g.sfx.play('alarm');
    }
    if (!h.on || !h.m) return;
    h.ph += dt;
    // The crew sees you when lit, guesses your heading when not, and sweeps wider the longer you stay dark.
    const d = dist(h.sx, h.sz, p.x, p.z), lit = hunting && d < spotR() && h.light > 0.4;
    h.lost = lit ? 0 : h.lost + dt;
    const wide = clamp(h.lost * 2.2, 0, 20);
    let tx = p.x + Math.sin(p.ry) * p.v * 0.5 + Math.sin(h.ph * 0.9) * wide, tz = p.z + Math.cos(p.ry) * p.v * 0.5 + Math.cos(h.ph * 0.67) * wide * 0.8;
    if (!hunting) { tx = h.x + (h.x > 0 ? 60 : -60); tz = h.z + 50; }
    const dx = tx - h.x, dz = tz - h.z, l = Math.hypot(dx, dz) || 1, top = hunting ? 13.8 : 22, want = Math.min(top, l * 0.8);
    h.vx = damp(h.vx, (dx / l) * want, 0.75, dt); h.vz = damp(h.vz, (dz / l) * want, 0.75, dt);
    h.x += h.vx * dt; h.z += h.vz * dt;
    h.y = 20 + Math.sin(h.ph * 0.8) * 0.8;
    h.light = damp(h.light, hunting ? 1 : 0, 2, dt);
    h.sx = damp(h.sx, h.x + clamp(p.x - h.x + (hunting ? Math.sin(h.ph * 1.1) * wide * 0.5 : 0), -11, 11), 1.5, dt);
    h.sz = damp(h.sz, h.z + clamp(p.z - h.z + (hunting ? Math.cos(h.ph * 0.8) * wide * 0.5 : 0), -11, 11), 1.5, dt);
    const sp = Math.hypot(h.vx, h.vz);
    if (sp > 1) h.ry += wrapAngle(Math.atan2(h.vx, h.vz) - h.ry) * Math.min(1, dt * 1.8);
    const M = h.m;
    M.g.position.set(h.x, h.y, h.z);
    M.g.rotation.order = 'YXZ';
    M.g.rotation.set(sp * 0.016, h.ry, Math.sin(h.ph * 0.7) * 0.05);
    M.rotor.rotation.y += dt * 31;
    M.tail.rotation.x += dt * 44;
    if (Math.random() < dt * 26) { const a = rnd(6.28), r = rnd(3, 6); g.water.puff(h.x + Math.sin(a) * r, h.z + Math.cos(a) * r, Math.sin(a) * 3.4, Math.cos(a) * 3.4, 0.4, 0.4, 1.3, 0.3); }
    if (hunting) {
      if (lit) {
        h.seen += dt / c.spec.stealth;
        g.addHeat(dt * 1.6);
        if (h.seen > 4.2) {
          const fine = Math.min(g.clean, 2000);
          g.clean -= fine;
          g.addHeat(12, 'Helicopter bust');
          g.sfx.play('siren');
          g.emit('spotted', {});
          finish(false, `The helicopter stayed on you. Package dumped, fined ${money(fine)}.`);
        }
      } else h.seen = Math.max(0, h.seen - dt * 0.35);
    } else if (Math.abs(h.x) > 190 || h.z > 230) { h.on = false; scene.remove(M.g); }
  };

  const cv = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  return {
    id: 'seajobs',
    update(dt) {
      if (rivals.length) stepConvoy(dt);
      stepHeli(dt);
      if (active === 'run') {
        const t = goal()!, home = step >= ROUTE.length, r = home ? 8 : 7;
        mark.g.visible = true;
        mark.g.position.set(t[0], waveY(t[0], t[1], U.uTime.value) + 0.2, t[1]);
        mark.u.uC.value.setRGB(...((home ? [0.25, 1, 0.5] : [1, 0.62, 0.18]) as [number, number, number]));
        if (dist(c.boat.x, c.boat.z, t[0], t[1]) < r) {
          if (home) { const v = pay(); g.gainDirty(v, BERTH.x, 5, BERTH.z); g.emit('delivery', { amount: v }); finish(true, `Midnight run complete. ${money(v)} dirty earned.`); }
          else { step++; g.sfx.play(step === 1 ? 'crate' : 'coin'); if (step === ROUTE.length) g.hooks.toast('All beacons clear. Bring it home to the boathouse.', 'good'); }
        }
      }
      if (active === 'salvage') {
        const t = wrecks[step], still = dist(c.boat.x, c.boat.z, t[0], t[1]) < 6.5 && Math.abs(c.boat.v) < 3.5;
        mark.g.visible = true;
        mark.g.position.set(t[0], waveY(t[0], t[1], U.uTime.value) + 0.2, t[1]);
        mark.u.uC.value.setRGB(0.2, 0.85, 1);
        hook = Math.max(0, hook + (still ? dt : -dt * 0.5));
        if (still && Math.random() < dt * 9) g.water.puff(t[0] + rnd(-2, 2), t[1] + rnd(-2, 2), 0, 0, 0.3, 0.4, 1.2, 0.5);
        if (hook > 4) {
          hook = 0; step++; won++;
          g.clean += 800;
          g.hooks.float(t[0], 3, t[1], `+${money(800)}`, 'clean');
          g.sfx.play('crate');
          if (step === wrecks.length) finish(true, `Salvage complete. ${money(won * 800)} clean earned.`);
        } else if (g.hour >= 20) finish(won > 0, 'Too dark to dive. The salvage job is over.');
      }
      if (active && !c.piloting) finish(active !== 'run' && won > 0, 'You docked, so the job is over.');
      else if (active && active !== 'salvage' && g.hour > 5 && g.hour < 12) finish(active === 'convoy' && won > 0, 'Dawn broke before the job was done.');
      if ((hudT -= dt) > 0) return;
      hudT = 0.1;
      const t = goal();
      hud.hidden = !active || !t;
      if (!active || !t) return;
      const dx = t[0] - c.boat.x, dz = t[1] - c.boat.z, a = g.env.azimuth, sx = dx * Math.cos(a) - dz * Math.sin(a), sy = (-dx * Math.sin(a) - dz * Math.cos(a)) * 0.577;
      const ang = Math.round((Math.atan2(sx, sy) * 180) / Math.PI / 5) * 5, near = rivals.reduce((m, r) => (r.done ? m : Math.max(m, r.hold)), 0);
      const label = active === 'convoy' ? `${won} of 3 boats` : active === 'salvage' ? `Container ${step + 1} of ${wrecks.length}` : step === 0 ? 'Collect the package' : step < ROUTE.length ? `Beacon ${step} of ${ROUTE.length - 1}` : 'Return to the boathouse';
      const m = active === 'convoy' ? Math.round((near / 1.9) * 20) * 5 : active === 'salvage' ? Math.round((hook / 4) * 20) * 5 : Math.round((heli.seen / 4.2) * 20) * 5;
      const html = `<i style="display:grid;transform:rotate(${ang}deg)">${ic(ArrowUp)}</i><div><b>${label}</b><span>${Math.round(Math.hypot(dx, dz) / 5) * 5} m away</span></div><div><span>${active === 'convoy' ? 'Boarding' : active === 'salvage' ? 'Hooking' : 'Spotted'}</span><div class="meter"><i style="width:${clamp(m, 0, 100)}%${active !== 'run' ? ';background:#eebf62' : ''}"></i></div></div>`;
      if (html !== last) hud.innerHTML = last = html;
    },
    frame() {
      const h = heli, on = h.on && h.light > 0.02;
      g.sfx.heli = h.on ? h : null;
      cone.visible = on;
      if (!on) return;
      const R = spotR();
      cone.position.set(h.x + Math.sin(h.ry) * 1.6, h.y - 1.2, h.z + Math.cos(h.ry) * 1.6);
      cv.set(h.sx, 0.2, h.sz).sub(cone.position);
      const L = cv.length();
      cone.quaternion.setFromUnitVectors(down, cv.normalize());
      cone.scale.set(R, L, R);
      (cone.material as THREE.ShaderMaterial).uniforms.uI.value = h.light * 0.7;
      const k = h.light * 5;
      g.env.glows.push({ x: h.sx, y: 2, z: h.sz, r: R * 1.35, c: [k * 0.86, k * 0.95, k] });
    },
    save: () => ({ done, record }),
    load(d) { done = d.done; Object.assign(record, d.record); },
    panel: {
      title: 'Jobs at sea',
      icon: Radio,
      badge: () => (active ? null : (Object.keys(JOBS) as Job[]).filter((j) => open(j) && done[j] !== today(j)).length || null),
      html: () => (Object.keys(JOBS) as Job[]).map((j) => {
        const J = JOBS[j], used = done[j] === today(j);
        return `<div class="opt${active === j ? ' on' : ''}"><header><b>${ic(J.icon)} ${J.name}</b><em>${active === j ? 'In progress' : ''}</em></header><p>${J.note}</p><div class="ln"><span>Pays</span><b class="${j === 'salvage' ? 'g' : 'r'}">${J.pay || `${money(pay())} dirty`}</b></div><div class="ln"><span>Completed</span><b>${record[j]}</b></div>
          ${active === j ? '<button data-act="f:seajobs:quit">Abandon job</button>' : active ? '' : used ? '<p>Already taken. Come back tomorrow.</p>' : !open(j) ? `<p>Available from ${j === 'salvage' ? '07:00 to 18:00' : '20:30 to 03:30'}.</p>` : `<button class="go" data-act="f:seajobs:${j}">Take the job</button>`}</div>`;
      }).join(''),
      act(a) { if (a === 'quit') finish(false, 'Job abandoned.'); else if (a in JOBS) start(a as Job); },
    },
  };
}
