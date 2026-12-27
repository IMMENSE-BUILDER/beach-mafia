import * as THREE from 'three';
import type { Game } from '../../game';
import { Kit, signMesh } from '../../kit';
import { DECK, ROAD_Y } from '../../layout';
import * as P from '../../props';
import { car } from '../../vehicles';
import { U } from '../../materials';
import { rnd } from '../../util';

/** The Red Tide clubhouse stands on the last stretch of boardwalk, east of the buildable parcels. */
export const HQ = { x: 104, z: -21.4, w: 10.4, d: 9.6, door: [103.4, -14.6] as [number, number], terrace: [100.6, -18.6] as [number, number], roof: 3.7 };

const RED = 0x8e2a26, CREAM = 0xe2d2b4, DARK = 0x241a18;

export class Clubhouse {
  group = new THREE.Group();
  private neon: THREE.Object3D[] = [];
  private flames: THREE.Mesh[] = [];
  private scars: THREE.Group;
  private banner: THREE.Group;
  private flameGeo = new THREE.PlaneGeometry(1.7, 2.6).translate(0, 1.1, 0);
  /** Seconds of fire left after a sabotage job. */
  burn = 0;
  private puff = 0;
  private banners: THREE.Group[] = [];

  constructor(private g: Game) {
    const k = new Kit(), { w, d, roof } = HQ, fz = d / 2;
    // Ground floor with a terrace on its roof.
    k.box('stucco', w, roof, d, 0, roof / 2, 0, CREAM);
    k.box('stucco', w + 0.06, 1, d + 0.06, 0, 0.5, 0, RED);
    k.box('concrete', w + 0.3, 0.22, d + 0.3, 0, roof, 0, 0xb8a890);
    k.box('deck', w - 0.3, 0.06, d - 0.3, 0, roof + 0.13, 0, 0xb08c68, { grain: 'x' });
    // Upper floor set back to the north-east.
    const ux = 1.7, uz = -1.5, uw = 6.8, ud = 6.4, uh = 3.1, uy = roof + 0.1;
    k.box('stucco', uw, uh, ud, ux, uy + uh / 2, uz, 0xd6c09c);
    k.box('metalRoof', uw + 0.9, 0.14, ud / 2 + 0.75, ux, uy + uh + 0.5, uz + ud / 4 + 0.1, 0x9a4438, { rx: 0.28 });
    k.box('metalRoof', uw + 0.9, 0.14, ud / 2 + 0.75, ux, uy + uh + 0.5, uz - ud / 4 - 0.1, 0x9a4438, { rx: -0.28 });
    for (const e of [-1, 1]) k.quad('stucco', e > 0
      ? [[ux + uw / 2, uy + uh, uz + ud / 2], [ux + uw / 2, uy + uh, uz - ud / 2], [ux + uw / 2, uy + uh + 0.92, uz], [ux + uw / 2, uy + uh + 0.92, uz]]
      : [[ux - uw / 2, uy + uh, uz - ud / 2], [ux - uw / 2, uy + uh, uz + ud / 2], [ux - uw / 2, uy + uh + 0.92, uz], [ux - uw / 2, uy + uh + 0.92, uz]], [0, 0, 2, 0.5], 0xd6c09c);
    P.railing(k, -w / 2 + 0.1, fz - 0.1, w / 2 - 0.1, fz - 0.1, roof + 0.12, 0x5a2620);
    P.railing(k, -w / 2 + 0.1, -fz + 0.1, -w / 2 + 0.1, fz - 0.1, roof + 0.12, 0x5a2620);
    P.railing(k, -w / 2 + 0.1, -fz + 0.1, ux - uw / 2, -fz + 0.1, roof + 0.12, 0x5a2620);
    // Terrace furniture.
    P.umbrella(k, -3.3, roof + 0.15, -1.4, 0x9c1c1c, 0x2a1614, 1.5, 2.5);
    P.roundTable(k, -3.3, -1.4, roof + 0.16, 3, 0x6e3a28);
    P.pot(k, -4.5, roof + 0.15, 4, 1, 11);
    P.pot(k, 4.5, roof + 0.15, 4, 1, 12);
    k.bulbs([-5, roof + 2.4, 4.6], [ux - uw / 2, uy + 2.7, uz + ud / 2], 9, 0.4, 0xff7a50);
    k.cyl('wood', 0.05, 0.05, 2.4, -5, roof + 1.3, 4.6, DARK);
    // Upper windows and door.
    P.windowPane(k, ux - 1.8, uy + 1.6, uz + ud / 2 + 0.02, 0, 1.4, 1.3, 0xff9a60, DARK);
    P.windowPane(k, ux + 1.9, uy + 1.6, uz + ud / 2 + 0.02, 0, 1.4, 1.3, 0xff9a60, DARK);
    P.windowPane(k, ux - uw / 2 - 0.02, uy + 1.6, uz + 0.6, -Math.PI / 2, 1.5, 1.3, 0xff9a60, DARK);
    k.box('wood', 1, 2, 0.08, ux, uy + 1, uz + ud / 2 + 0.04, 0x4a2018);
    // Entrance: steel doors under a red awning.
    k.box('plain', 2.7, 2.75, 0.12, -0.6, 1.37, fz + 0.03, DARK);
    for (const e of [-1, 1]) {
      k.box('metal', 1.14, 2.45, 0.1, -0.6 + e * 0.6, 1.24, fz + 0.1, 0x5e2320);
      k.box('metal', 0.9, 0.1, 0.05, -0.6 + e * 0.6, 1.9, fz + 0.17, 0x2a1210);
      k.cyl('chrome', 0.025, 0.025, 0.5, -0.6 + e * 0.13, 1.2, fz + 0.2, 0xd8c08a);
      k.box('window', 0.5, 0.3, 0.03, -0.6 + e * 0.6, 2.15, fz + 0.16, 0xff6a40);
    }
    k.at(-0.6, 0, fz, 0, () => P.awning(k, 3.6, 1.7, 0, 3.2, 0, 0xa01c1c, 0x1c1414, 0.5));
    k.box('cloth', 2, 0.03, 2.6, -0.6, 0.03, fz + 1.4, 0x8a1418);
    P.windowPane(k, -4, 1.9, fz + 0.02, 0, 1.3, 1.2, 0xff8a50, DARK, true);
    P.windowPane(k, 2.4, 1.9, fz + 0.02, 0, 1.3, 1.2, 0xff8a50, DARK, true);
    P.windowPane(k, 4.2, 1.9, fz + 0.02, 0, 1.3, 1.2, null, DARK, true);
    for (const z of [-3, 0, 3]) P.windowPane(k, -w / 2 - 0.02, 1.9, z, -Math.PI / 2, 1.3, 1.2, z ? 0xff8a50 : null, DARK, true);
    // Sandbags, crates, services.
    for (const [bx, bz] of [[-3.9, fz + 1.5], [2.9, fz + 1.5]] as const) for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
      const b = new THREE.SphereGeometry(0.34, 8, 6);
      b.scale(1, 0.46, 0.62);
      k.add('concrete', b, bx + (i - (3 - r) / 2) * 0.6, 0.15 + r * 0.26, bz, 0xb09a70);
    }
    P.crateStack(k, 3.6, 0, fz + 0.65, 41, 3);
    P.acUnit(k, 3.6, uy + uh + 0.75, uz - 1.6, 1);
    k.cyl('metal', 0.75, 0.75, 1.5, -3.9, roof + 1.5, -3.6, 0x8a9094, { seg: 16 });
    k.cyl('metal', 0.05, 0.78, 0.4, -3.9, roof + 2.45, -3.6, 0x747a7e, { seg: 16 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('metal', 0.05, 0.05, 0.7, -3.9 + a * 0.5, roof + 0.4, -3.6 + b * 0.5, 0x3a3f42);
    for (const e of [-1, 1]) {
      k.cyl('metal', 0.05, 0.05, 0.4, -0.6 + e * 2.1, 2.4, fz + 0.2, DARK);
      k.sphere('glow', 0.15, -0.6 + e * 2.1, 2.25, fz + 0.24, 0xff6a3a);
    }
    this.group.add(k.build(g.mats));

    // Neon, dark once the war is won.
    const n = new Kit();
    n.box('neon', w + 0.1, 0.07, 0.07, 0, roof - 0.32, fz + 0.08, 0xff2a2a);
    n.box('neon', 0.07, 0.07, d, -w / 2 - 0.08, roof - 0.32, 0, 0xff2a2a);
    const lights = n.build(g.mats), sign = signMesh('RED TIDE\nSOCIAL CLUB', 4.4, 1.5, '#ff4a3c', { bg: '#1a0c0c' });
    sign.position.set(-0.6, roof + 1.05, fz + 0.12);
    const back = new Kit();
    back.box('plain', 4.6, 1.7, 0.12, -0.6, roof + 1.05, fz + 0.04, DARK);
    this.group.add(back.build(g.mats));
    this.neon = [lights, sign];
    this.group.add(lights, sign);

    // Boards and soot shown when the place has taken damage.
    const s = new Kit();
    for (const [x, y, a] of [[-4, 1.7, 0.2], [-4, 2.1, -0.15], [2.4, 1.6, -0.2], [2.4, 2.1, 0.12]] as const) s.box('wood', 1.9, 0.22, 0.05, x, y, fz + 0.2, 0x9a7048, { rz: a });
    s.box('plain', 1.7, 1.2, 0.02, -4, 3, fz + 0.03, 0x2c2622);
    s.box('plain', 1.5, 0.9, 0.02, 2.4, 3, fz + 0.03, 0x2c2622);
    this.scars = s.build(g.mats);
    this.group.add(this.scars);

    const b = new Kit();
    b.box('cloth', 3.4, 2, 0.03, 0, 0, 0, 0x1c6a86);
    b.box('cloth', 3.4, 0.16, 0.04, 0, 0.7, 0, 0xeebf62);
    b.box('cloth', 3.4, 0.16, 0.04, 0, -0.7, 0, 0xeebf62);
    this.banner = b.build(g.mats);
    this.banner.position.set(-0.6, roof + 1.05, fz + 0.2);
    this.group.add(this.banner);

    const fire = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, uNoise: U.uNoise },
      vertexShader: 'varying vec2 vUv; varying float vP; void main(){ vUv = uv; vP = modelMatrix[3].x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vP;
        void main(){ float n = texture2D(uNoise, vec2(vUv.x * 0.32 + vP * 0.37, vUv.y * 0.26 - uTime * 0.55)).r * 0.65 + texture2D(uNoise, vec2(vUv.x * 0.7 - vP, vUv.y * 0.5 - uTime * 0.95)).g * 0.5;
          float x = abs(vUv.x - 0.5 + (n - 0.55) * 0.35 * vUv.y) * 2.0, body = (1.0 - vUv.y) * 1.25 - x * x * 1.6 + (n - 0.55) * 1.3 - 0.12;
          float a = smoothstep(0.0, 0.35, body) * smoothstep(0.0, 0.08, vUv.y);
          gl_FragColor = vec4(mix(vec3(1.5, 0.22, 0.03), vec3(2.0, 1.15, 0.35), smoothstep(0.2, 0.9, body)) * a, a); }`,
    });
    for (const [x, y] of [[-4, 1.5], [2.4, 1.5], [0.6, 3.5]] as const) {
      const f = new THREE.Mesh(this.flameGeo, fire);
      f.position.set(x, y, fz + 0.3);
      f.visible = false;
      this.flames.push(f);
      this.group.add(f);
    }
    const ride = car(g.mats, 'convertible', 0x7a1014);
    ride.position.set(-6.8, -0.6, -13.6);
    ride.rotation.y = Math.PI / 2;
    this.group.add(ride);

    // Red Tide flags along the road, one pair for each parcel they dominate.
    const fk = new Kit();
    for (const x of [-9, 9]) {
      fk.cyl('metal', 0.05, 0.07, 5.2, x, 2.6, 0, 0x33383c, { seg: 7 });
      fk.sphere('chrome', 0.1, x, 5.25, 0, 0xd8c08a);
      fk.box('metal', 1.25, 0.05, 0.05, x + 0.6, 5, 0, 0x33383c);
      fk.box('cloth', 1.1, 2.5, 0.02, x + 0.66, 3.7, 0, 0x9c1c1c);
      fk.box('cloth', 1.12, 0.14, 0.03, x + 0.66, 2.7, 0, 0x1a1010);
      fk.cyl('cloth', 0.3, 0.3, 0.04, x + 0.66, 3.9, 0, 0xf0e4cc, { rx: Math.PI / 2, seg: 18 });
      fk.cyl('cloth', 0.2, 0.2, 0.06, x + 0.72, 3.94, 0, 0x9c1c1c, { rx: Math.PI / 2, seg: 18 });
    }
    const flag = fk.build(g.mats);
    for (let i = 0; i < 6; i++) { const f = i ? flag.clone() : flag; f.position.set(i * 32 - 80, ROAD_Y, -28.9); f.visible = false; this.banners.push(f); g.env.scene.add(f); }

    this.group.position.set(HQ.x, DECK, HQ.z);
    g.env.scene.add(this.group);
    g.nav.setRect(98, -27, 110, -16, 1);
    this.show(false, false);
  }

  flags(inf: number[]) { this.banners.forEach((f, i) => (f.visible = inf[i] > (f.visible ? 42 : 50))); }
  show(damaged: boolean, fallen: boolean) {
    this.scars.visible = damaged || fallen;
    this.banner.visible = fallen;
    for (const n of this.neon) n.visible = !fallen;
    const [x, z] = HQ.door;
    this.g.env.setLamps('redtide', fallen ? [{ x, z, r: 6, c: '#ffb765', i: 0.6 }] : [{ x, z: z + 0.5, r: 9, c: '#ff4a32', i: 1 }, { x: HQ.x - 7, z: HQ.z, r: 6, c: '#ff4a32', i: 0.6 }]);
  }
  update(dt: number) {
    this.burn = Math.max(0, this.burn - dt);
    const on = this.burn > 0;
    if (on && (this.puff -= dt) <= 0) { this.puff = 0.12; this.g.puffDust(HQ.x + rnd(-4.5, 3), DECK + rnd(2.6, 4.2), HQ.z + HQ.d / 2 + 0.4); }
    this.flames.forEach((f, i) => {
      f.visible = on;
      if (on) { const k = Math.min(1, this.burn / 6), t = this.g.time * 11 + i * 2.1; f.scale.set(k, k * (1 + Math.sin(t * 0.4) * 0.12), k); f.rotation.y = this.g.env.azimuth; }
    });
  }
}
