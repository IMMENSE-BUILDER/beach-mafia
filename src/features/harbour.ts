import * as THREE from 'three';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { Kit } from '../kit';
import { LIGHTHOUSE } from '../layout';
import { U, type Mats } from '../materials';
import { seeded, wrapAngle } from '../util';
import { hull } from '../vehicles';

const LAMP_Y = 17.2;

/** Striped lighthouse on a rock islet off the west headland. */
function lighthouse(mats: Mats) {
  const k = new Kit(), r = seeded(41);
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 7.5, s = 1.2 + r() * 2.1 * (1.15 - d / 9), g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) { const n = 1 + Math.sin(p.getX(j) * 3.1 + i) * Math.cos(p.getZ(j) * 2.7 + i) * 0.2; p.setXYZ(j, p.getX(j) * n, p.getY(j) * n * 0.72, p.getZ(j) * n); }
    g.computeVertexNormals();
    k.add('concrete', g, Math.sin(a) * d, 0.1 - d * 0.06, Math.cos(a) * d, 0x857f73, { ry: r() * 6 });
  }
  k.cyl('concrete', 4.1, 4.6, 1.6, 0, 1.6, 0, 0xb8b2a4, { seg: 20 });
  const R = (y: number) => 2.15 - (y / 13.2) * 0.75;
  for (let i = 0; i < 6; i++) k.cyl('stucco', R((i + 1) * 2.2), R(i * 2.2), 2.2, 0, 3.5 + i * 2.2, 0, i % 2 ? 0xc23a2c : 0xf4f1e8, { seg: 24 });
  k.box('plain', 1, 1.9, 0.2, 0, 3.3, 2.1, 0x2e4a58);
  for (const [y, a] of [[7, 0.5], [10, 2.4], [12.6, 4.3], [8.4, 5.4]]) k.box('window', 0.5, 0.8, 0.1, Math.sin(a) * (R(y - 2.4) + 0.01), y, Math.cos(a) * (R(y - 2.4) + 0.01), 0xffc070, { ry: a });
  k.cyl('concrete', 2.15, 1.7, 0.4, 0, 15.75, 0, 0xe8e4da, { seg: 24 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, b = ((i + 1) / 14) * 6.283; k.beam('metal', [Math.sin(a) * 2, 15.95, Math.cos(a) * 2], [Math.sin(a) * 2, 16.85, Math.cos(a) * 2], 0.035, 0x2c3236, 5); k.beam('metal', [Math.sin(a) * 2, 16.85, Math.cos(a) * 2], [Math.sin(b) * 2, 16.85, Math.cos(b) * 2], 0.035, 0x2c3236, 5); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.beam('metal', [Math.sin(a) * 1.05, 15.9, Math.cos(a) * 1.05], [Math.sin(a) * 1.05, 18.3, Math.cos(a) * 1.05], 0.045, 0x2c3236, 5); }
  k.cyl('glow', 0.45, 0.45, 1.1, 0, LAMP_Y, 0, 0xffe9b8, { seg: 14 });
  k.cyl('gloss', 0.12, 1.45, 1.2, 0, 18.85, 0, 0xa83226, { seg: 20 });
  k.sphere('gloss', 0.2, 0, 19.55, 0, 0xa83226);
  k.box('stucco', 3.4, 2.4, 2.8, 3.3, 2.9, -1.2, 0xf4f1e8);
  for (const e of [-1, 1]) k.box('metalRoof', 3.8, 0.12, 1.85, 3.3, 4.55, -1.2 + e * 0.78, 0xb05040, { rx: e * 0.55 });
  k.box('window', 0.8, 0.8, 0.06, 3.3, 3.1, 0.23, 0xffc070);
  return k.build(mats);
}

/** Cruise liner, about 62 metres long. */
function liner(mats: Mats) {
  const k = new Kit(), white = 0xf3f4f2;
  hull(k, { len: 62, beam: 11, free: 4.4, draft: 1.5, side: white, bottom: 0x1c3a5c, stripe: 0x1f5a7c, deck: 0xb89468, bluff: 3 });
  const decks: [number, number, number, number][] = [[4.9, 9.4, 44, -3.4], [7.1, 8.8, 40, -4], [9.3, 8.0, 34, -4.6], [11.5, 6.6, 20, -1]];
  for (const [y, w, d, z] of decks) {
    k.box('gloss', w, 1.7, d, 0, y + 0.85, z, white);
    k.box('deck', w + 0.9, 0.14, d + 1.2, 0, y + 1.9, z, 0xd8c4a0, { grain: 'z' });
    for (const s of [-1, 1]) {
      k.box('glass', 0.06, 0.8, d - 1.6, s * (w / 2), y + 1, z, 0x1c2c38);
      for (let i = 0; i < Math.floor((d - 3) / 2.6); i++) k.box('window', 0.1, 0.62, 1.2, s * (w / 2 + 0.01), y + 1, z - d / 2 + 2.4 + i * 2.6, i % 5 === 3 ? 0x8ab0c8 : 0xffd090);
      k.beam('chrome', [s * (w / 2 + 0.4), y + 2.7, z - d / 2 - 0.4], [s * (w / 2 + 0.4), y + 2.7, z + d / 2 + 0.4], 0.045, 0xffffff, 4);
    }
    k.box('window', w - 1.4, 0.62, 0.1, 0, y + 1, z + d / 2 + 0.02, 0xffd090);
  }
  k.box('glass', 7.2, 0.9, 0.2, 0, 12.6, 9.05, 0x1c2c38, { rx: -0.2 });
  k.box('gloss', 9.8, 0.4, 2, 0, 13.6, 7.6, white);
  // Raked funnel, mast, pool and lifeboats.
  k.box('gloss', 3, 3.6, 4.4, 0, 14.6, -7, 0x1f5a7c, { rx: -0.16 });
  k.box('gloss', 3.05, 0.7, 4.5, 0, 15.4, -7.1, 0xe8b23a, { rx: -0.16 });
  k.beam('metal', [0, 13.4, 5], [0, 18.6, 4.2], 0.12, 0xd8dcde);
  k.sphere('gloss', 0.7, 0, 17.2, 4, 0xffffff);
  k.box('gloss', 4.4, 0.24, 7, 0, 11.3, -16.2, 0x3cb8c8);
  k.sphere('glow', 0.16, 0, 18.7, 4.2, 0xff4030, 1, 6);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    k.at(s * 5.4, 7.5, -17 + i * 5.2, 0, () => { const g = new THREE.CapsuleGeometry(0.62, 2.4, 4, 8); g.rotateX(Math.PI / 2); k.add('gloss', g, 0, 0, 0, 0xe8782a); k.box('gloss', 1, 0.45, 2.4, 0, 0.55, 0, white); });
  }
  const a: [number, number, number] = [0, 18.6, 4.2];
  k.bulbs(a, [0, 7.4, 26], 22, -0.6);
  k.bulbs(a, [0, 11, -26], 26, 0.4);
  return k.build(mats);
}

/** Slow scenery at sea: a working lighthouse, and a cruise ship that anchors every other day. */
export function harbour(g: Game): Feature {
  const scene = g.env.scene, tower = lighthouse(g.mats);
  tower.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
  tower.traverse((o) => { o.matrixAutoUpdate = false; });
  tower.updateMatrix();
  scene.add(tower);
  const bg = new THREE.CylinderGeometry(0.4, 4.6, 70, 20, 1, true);
  bg.translate(0, -35, 0);
  bg.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uI: { value: 0 } },
    vertexShader: 'varying float vT; varying vec3 vN; void main(){ vT = abs(position.z) / 70.0; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uI; varying float vT; varying vec3 vN; void main(){ float a = pow(max(1.0 - vT, 0.0), 1.5) * pow(abs(normalize(vN).z), 2.0) * uI; gl_FragColor = vec4(vec3(1.0, 0.92, 0.74) * a, 1.0); }',
  }));
  beam.position.set(LIGHTHOUSE.x, LAMP_Y, LIGHTHOUSE.z);
  beam.rotation.order = 'YXZ';
  beam.renderOrder = 9;
  scene.add(beam);
  let ship: THREE.Group | null = null, horn = 6, called = 0;
  const visiting = () => g.day % 2 === 0;
  // Position follows the clock, so a loaded game picks up wherever the ship should be.
  const shipX = (h: number) => (h < 10 ? -210 + (1 - Math.pow(1 - (h - 7.5) / 2.5, 2)) * 170 : h < 17 ? -40 : -40 + Math.pow((h - 17) / 2.4, 2) * 260);
  const anchored = () => visiting() && g.hour >= 10 && g.hour < 17;
  return {
    id: 'harbour',
    update(dt) {
      const here = visiting() && g.hour >= 7.5 && g.hour < 19.4;
      if (here && !ship) { ship = liner(g.mats); ship.rotation.y = Math.PI / 2; scene.add(ship); }
      if (!here && ship) { scene.remove(ship); ship.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); ship = null; }
      if (ship) {
        const x = shipX(g.hour), t = U.uTime.value;
        const v = Math.abs(x - ship.position.x) / Math.max(dt, 0.001);
        ship.position.set(x, Math.sin(t * 0.4) * 0.12, 150);
        ship.rotation.z = Math.sin(t * 0.3) * 0.008;
        if (v > 1 && v < 60 && Math.random() < dt * 16) { for (const e of [-1, 1]) g.water.puff(x + 24, 150 + e * 4, 0, e * 1.8, 1.6, 0.4, 6, 0.55); g.water.puff(x - 31, 150 + (Math.random() - 0.5) * 6, 0, 0, 2.2, 0.5, 9, 0.6); }
      }
      if (anchored() && called !== g.day) { called = g.day; g.hooks.toast('A cruise ship has anchored in the bay. More visitors are coming ashore.', 'good'); g.sfx.play('horn'); }
      if (g.env.sky.fog > 0.6 && (horn -= dt) < 0) { horn = 24; g.sfx.play('horn'); }
    },
    frame() {
      const I = Math.max(g.env.night, g.env.sky.fog * 0.6);
      beam.visible = I > 0.08;
      if (!beam.visible) return;
      const a = wrapAngle(U.uTime.value * 0.55);
      beam.rotation.set(0.12, a, 0);
      (beam.material as THREE.ShaderMaterial).uniforms.uI.value = I * (0.2 + g.env.sky.fog * 0.2);
    },
    mods: () => ({ crowd: anchored() ? 1.15 : 1 }),
    save: () => ({ called }),
    load(d) { called = d.called; },
  };
}
