import * as THREE from 'three';
import type { Game, Runner } from './game';
import { BERTH, DECK, SKIFF_BERTH, navigable, walkY, waveY } from './layout';
import { Kit } from './kit';
import { BEACH_LIGHT, U } from './materials';
import * as V from './vehicles';
import { runnerLook, makeBody } from './people';
import { crate } from './props';
import { clamp, damp, dist, money, rnd, wrapAngle } from './util';

interface SeaCrate { m: THREE.Group; x: number; z: number; ph: number; claimed: boolean }
export interface Boat { m: THREE.Group; x: number; z: number; ry: number; v: number; steer: number; bank: number; cargo: number; emit: number }

/** How the player's speedboat handles. Features swap it with setBoat. */
export interface BoatSpec { speed: number; accel: number; turn: number; hold: number; len: number; beam: number; seat: [number, number, number]; /** Seconds in the beam before the Coast Guard reacts, relative to the default. */ stealth: number }
export const DEFAULT_BOAT: BoatSpec = { speed: 15, accel: 9.5, turn: 1, hold: 3, len: 8, beam: 1.9, seat: [0.4, 0.6, -0.55], stealth: 1 };

const boat = (m: THREE.Group, x: number, z: number, ry: number): Boat => ({ m, x, z, ry, v: 0, steer: 0, bank: 0, cargo: 0, emit: 0 });
const BEAM_LEN = 48, BEAM_COS = Math.cos(0.2);

/** Offshore drops, both ways of collecting them, and the Coast Guard patrol. */
export class Crime {
  crates: SeaCrate[] = [];
  boat: Boat;
  spec: BoatSpec = DEFAULT_BOAT;
  skiff: Boat;
  guard: Boat;
  piloting = false;
  keys = { up: false, down: false, left: false, right: false };
  crew: Runner | null = null;
  /** Seconds the player has been lit by the searchlight. */
  exposure = 0;
  chase: 'boat' | 'skiff' | null = null;
  lost = 0;
  bribed = 0;
  bigOrder = false;
  dropsTonight = false;
  private trawler: Boat | null = null;
  private pending: number[] = [];
  private proto: THREE.Group;
  private cone: THREE.Mesh;
  private wp = 0;
  private sweep = 0;
  private driver = makeBody(runnerLook());
  private skiffStop = 0;
  private flash = 0;

  constructor(private g: Game) {
    this.boat = boat(g.world.playerBoat, BERTH.x, BERTH.z, 0);
    this.skiff = boat(V.skiff(g.mats, 0x35505c), SKIFF_BERTH.x, SKIFF_BERTH.z, Math.PI / 2);
    this.guard = boat(V.patrolBoat(g.mats), 165, 118, -Math.PI / 2);
    g.env.scene.add(this.skiff.m, this.guard.m);
    const k = new Kit();
    crate(k, 0, -0.35, 0, 1.15);
    k.box('gloss', 1.22, 0.22, 1.22, 0, 0.1, 0, 0xe8862a);
    k.cyl('glow', 0.1, 0.13, 0.26, 0, 0.94, 0, 0xffa030, { seg: 8 });
    this.proto = k.build(g.mats);
    this.driver.hidden = true;
    this.driver.look.torso = this.driver.look.upperArm = 0x14161c;
    this.driver.look.hat = 'none';
    g.people.bodies.add(this.driver);

    const geo = new THREE.CylinderGeometry(0.25, 1, 1, 28, 12, true);
    geo.translate(0, -0.5, 0);
    geo.rotateX(-Math.PI / 2);
    this.cone = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { ...U, uI: { value: 0 } },
      vertexShader: 'varying float vT; varying vec3 vW; varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); vT = position.z; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `${BEACH_LIGHT} varying float vT; varying vec3 vW; varying vec3 vN; uniform float uI;
        void main(){ float a = pow(max(1.0 - vT, 0.0), 1.4) * uI * 1.7 * pow(abs(normalize(vN).z), 2.2); a *= 0.75 + 0.5 * texture2D(uNoise, vW.xz * 0.03 + uTime * 0.02).r; gl_FragColor = vec4(vec3(0.75, 0.88, 1.0) * a, 1.0); }`,
    }));
    this.cone.frustumCulled = false;
    this.cone.renderOrder = 8;
    g.env.scene.add(this.cone);
  }

  get capacity() { return this.spec.hold + this.g.of('dock').reduce((s, b) => s + b.level, 0); }
  get topSpeed() { return (this.spec.speed + this.g.of('dock').reduce((s, b) => Math.max(s, b.level * 1.6), 0)) * this.g.mod('boatSpeed'); }
  get canLaunch() { return !this.piloting && this.crates.length > 0; }
  get canDispatch() { return !this.crew && this.crates.some((c) => !c.claimed); }
  get skiffCrates() { return this.skiff.cargo; }

  setBoat(m: THREE.Group, spec: BoatSpec) {
    m.position.copy(this.boat.m.position);
    m.rotation.copy(this.boat.m.rotation);
    this.boat.m.removeFromParent();
    this.g.env.scene.add(m);
    this.boat.m = m;
    this.spec = spec;
  }
  /** Drops a floating crate at sea. */
  addCrate(x: number, z: number) {
    const m = this.proto.clone();
    this.g.env.scene.add(m);
    this.crates.push({ m, x, z, ph: rnd(6), claimed: false });
    for (let i = 0; i < 8; i++) this.g.water.puff(x, z, rnd(-1.6, 1.6), rnd(-1.6, 1.6), 0.7, 0.5, 2.4, 0.7);
    this.g.sfx.play('splash');
    this.g.hooks.changed();
  }

  takeWheel() {
    if (this.piloting) return this.leaveWheel();
    this.piloting = true;
    this.g.sfx.play('engine');
    this.g.hooks.toast('W/S throttle, A/D steer. Scoop the crates, stay out of the beam, then return to the pier.', 'info');
    this.g.env.viewGoal = 52;
    this.g.hooks.changed();
  }
  leaveWheel() {
    if (dist(this.boat.x, this.boat.z, BERTH.x, BERTH.z) > 9) { this.g.hooks.toast('Bring the boat back to the boathouse first.', 'warn'); return; }
    this.unload(this.boat);
    this.piloting = false;
    this.chase = this.chase === 'boat' ? null : this.chase;
    this.g.env.goal.set(24, 1, 34);
    this.g.env.viewGoal = 42;
    this.g.hooks.changed();
  }
  dispatch() {
    if (!this.canDispatch) return;
    const r = this.g.runners.find((q) => q.state === 'idle' || q.state === 'toPile');
    if (!r) { this.g.hooks.toast(this.g.runners.length ? 'All your runners are busy.' : 'Hire a dock runner first.', 'warn'); this.g.sfx.play('deny'); return; }
    r.state = 'toBoat';
    this.crew = r;
    r.goTo(SKIFF_BERTH.x, 58.5);
    this.g.hooks.toast('A runner is taking the skiff out.', 'info');
    this.g.hooks.changed();
  }
  board(r: Runner) { r.state = 'aboard'; r.path = []; this.skiffStop = 1; }

  private unload(b: Boat) {
    if (!b.cargo) return;
    const room = Math.max(0, this.g.pileCap - this.g.pile), n = Math.min(room, b.cargo);
    this.g.pile += n;
    this.g.collected += n;
    this.g.emit('collect', { crates: n });
    if (n < b.cargo) this.g.hooks.toast('The pier is full. Some crates were lost.', 'warn');
    this.g.hooks.float(b.x - 3, DECK + 2.5, b.z, `+${n} crate${n === 1 ? '' : 's'}`, 'dirty');
    this.g.gainDirty(n * 250, b.x - 3, DECK + 4, b.z);
    this.g.hooks.toast(`${n} crate${n === 1 ? '' : 's'} landed. ${this.g.runners.length ? 'Runners will move them.' : 'Hire a dock runner to move them.'}`, 'good');
    this.g.sfx.play('crate');
    b.cargo = 0;
    this.g.hooks.changed();
  }
  confiscate(b: Boat, who: string) {
    this.g.hooks.toast(`The Coast Guard caught ${who}. ${b.cargo} crates seized.`, 'bad');
    b.cargo = 0;
    this.g.addHeat(12, 'Smuggling bust');
    this.g.sfx.play('alarm');
    this.chase = null;
    this.exposure = 0;
  }

  /** Public so features can move their own boats the same way. */
  wake(b: Boat, dt: number, len: number, beam: number, k = 1) {
    const w = this.g.water, sp = Math.abs(b.v);
    if (sp < 1) return;
    b.emit += dt * Math.min(44, 8 + sp * 2.6);
    const fx = Math.sin(b.ry), fz = Math.cos(b.ry), rx = fz, rz = -fx;
    while (b.emit > 1) {
      b.emit--;
      const j = rnd(-0.5, 0.5), s = Math.min(1, sp / 9) * k;
      w.puff(b.x - fx * len * 0.5 + rx * j * beam, b.z - fz * len * 0.5 + rz * j * beam, rnd(-0.3, 0.3), rnd(-0.3, 0.3), 0.75 * k, 0.3, 5.2, 0.62 * s);
      for (const e of [-1, 1]) w.puff(b.x + fx * len * 0.2 + rx * e * beam * 0.45, b.z + fz * len * 0.2 + rz * e * beam * 0.45, rx * e * (1.1 + sp * 0.1), rz * e * (1.1 + sp * 0.1), 0.5 * k, 0.16, 3.6, 0.55 * s);
    }
  }
  float(b: Boat, len: number, dt: number, moored = false) {
    const t = U.uTime.value, fx = Math.sin(b.ry), fz = Math.cos(b.ry), h = len * 0.38;
    const y0 = waveY(b.x + fx * h, b.z + fz * h, t), y1 = waveY(b.x - fx * h, b.z - fz * h, t);
    const plane = moored ? 0 : clamp(b.v / 15, 0, 1);
    b.m.position.set(b.x, (y0 + y1) / 2 + plane * 0.22, b.z);
    b.m.rotation.order = 'YXZ';
    b.m.rotation.y = b.ry;
    b.m.rotation.x = -Math.atan2(y0 - y1, h * 2) - plane * 0.1;
    b.bank = damp(b.bank, clamp(b.steer * b.v * 0.03, -0.42, 0.42), 5, dt);
    b.m.rotation.z = -b.bank + Math.sin(t * 1.3 + b.x) * 0.02;
  }
  drive(b: Boat, tx: number, tz: number, speed: number, turn: number, dt: number) {
    const want = Math.atan2(tx - b.x, tz - b.z), d = wrapAngle(want - b.ry);
    b.steer = damp(b.steer, clamp(d * 1.6, -1, 1), 4, dt);
    b.ry += b.steer * turn * dt;
    b.v = damp(b.v, speed * (Math.abs(d) > 1.2 ? 0.45 : 1), 1.1, dt);
    b.x += Math.sin(b.ry) * b.v * dt;
    b.z += Math.cos(b.ry) * b.v * dt;
  }

  private pilot(dt: number) {
    const b = this.boat, k = this.keys, top = this.topSpeed;
    const thr = (k.up ? 1 : 0) - (k.down ? 0.55 : 0);
    b.v += thr * this.spec.accel * dt;
    b.v -= b.v * (0.32 + Math.abs(b.v) * 0.33 / this.spec.speed) * dt;
    b.v = clamp(b.v, -4, top);
    b.steer = damp(b.steer, (k.left ? 1 : 0) - (k.right ? 1 : 0), 5.5, dt);
    const grip = clamp(Math.abs(b.v) / 6, 0, 1) * (1.75 - Math.min(0.75, Math.abs(b.v) / 28));
    b.ry += b.steer * grip * this.spec.turn * dt * Math.sign(b.v || 1);
    // Wind pushes the bow around and sets the boat down the coast.
    const wind = this.g.env.sky.wind;
    b.ry += Math.sin(this.g.time * 0.9) * wind * 0.13 * dt * clamp(Math.abs(b.v) / 6, 0, 1);
    b.v -= Math.abs(b.steer) * b.v * 0.22 * dt;
    const nx = b.x + Math.sin(b.ry) * b.v * dt + wind * 0.9 * dt, nz = b.z + Math.cos(b.ry) * b.v * dt;
    if (navigable(nx, nz)) { b.x = nx; b.z = nz; }
    else {
      if (Math.abs(b.v) > 5) { this.g.env.shake = 1.2; this.g.sfx.play('thud'); }
      b.v *= -0.35;
      // Slide along whichever axis is still open.
      if (navigable(nx, b.z)) b.x = nx; else if (navigable(b.x, nz)) b.z = nz;
    }
    for (const c of [...this.crates]) {
      if (dist(c.x, c.z, b.x + Math.sin(b.ry) * 1.6, b.z + Math.cos(b.ry) * 1.6) > 3.4) continue;
      if (b.cargo >= this.capacity) { if (this.flash <= 0) { this.g.hooks.toast('The boat is full. Return to the pier.', 'warn'); this.flash = 4; } continue; }
      b.cargo++;
      this.take(c);
      this.g.sfx.play('crate');
      this.g.hooks.float(c.x, 2.4, c.z, `Crate ${b.cargo}/${this.capacity}`, 'dirty');
      this.g.hooks.changed();
    }
    if (dist(b.x, b.z, BERTH.x + 1, BERTH.z) < 7 && Math.abs(b.v) < 6 && b.cargo) this.unload(b);
    const e = this.g.env;
    e.goal.x = clamp(b.x + Math.sin(b.ry) * b.v * 0.55, -120, 120);
    e.goal.z = clamp(b.z + Math.cos(b.ry) * b.v * 0.55, -40, 150);
  }
  private take(c: SeaCrate) { this.g.env.scene.remove(c.m); this.crates = this.crates.filter((q) => q !== c); }

  private runSkiff(dt: number) {
    const s = this.skiff, r = this.crew;
    if (!r || r.state !== 'aboard') { this.float(s, 5.4, dt, true); return; }
    r.fixedY = s.m.position.y + 0.95;
    r.body.x = s.x - Math.sin(s.ry) * 1.7;
    r.body.z = s.z - Math.cos(s.ry) * 1.7;
    r.body.y = s.m.position.y + 0.72;
    r.body.ry = s.ry;
    r.body.pose = 'sit';
    if (this.skiffStop > 0) { this.skiffStop -= dt; s.v = damp(s.v, 0, 3, dt); this.float(s, 5.4, dt); return; }
    const full = s.cargo >= 3 + Math.min(3, this.g.of('dock').length * 2);
    const c = full || this.chase === 'skiff' ? undefined : [...this.crates].sort((a, b) => dist(a.x, a.z, s.x, s.z) - dist(b.x, b.z, s.x, s.z))[0];
    this.crates.forEach((q) => (q.claimed = q === c));
    if (c) {
      const d = dist(c.x, c.z, s.x, s.z);
      this.drive(s, c.x, c.z, d < 8 ? 3.2 : 7.2, 1.3, dt);
      if (d < 2.8) { s.cargo++; this.take(c); this.skiffStop = 2.2; this.g.hooks.float(c.x, 2.4, c.z, 'Crate aboard', 'dirty'); }
    } else {
      const d = dist(s.x, s.z, SKIFF_BERTH.x, SKIFF_BERTH.z);
      this.drive(s, SKIFF_BERTH.x, SKIFF_BERTH.z + 0.6, d < 9 ? 2.6 : 8, 1.5, dt);
      if (d < 2.4) {
        s.x = SKIFF_BERTH.x; s.z = SKIFF_BERTH.z; s.ry = Math.PI / 2; s.v = 0; s.steer = 0;
        this.unload(s);
        r.fixedY = null;
        r.body.x = SKIFF_BERTH.x; r.body.z = 58.8; r.body.y = walkY(20, 58.8);
        r.state = 'idle';
        r.body.pose = 'idle';
        this.crew = null;
        if (this.chase === 'skiff') this.chase = null;
        this.g.hooks.changed();
      }
    }
    this.wake(s, dt, 5.4, 1.5, 0.75);
    this.float(s, 5.4, dt);
  }

  private inBeam(x: number, z: number) {
    const p = U.uBeamPos.value, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), b = U.uBeam.value;
    return b.z > 0.2 && d < b.y * 0.9 && (dx * U.uBeamDir.value.x + dz * U.uBeamDir.value.y) / d > b.x;
  }

  private patrol(dt: number) {
    const c = this.guard, night = this.g.hour >= 20.4 || this.g.hour < 5.2, eased = this.bribed > 0;
    const route: [number, number][] = [[92, 104], [70, 134], [0, 126], [-70, 138], [-94, 108], [-30, 98], [30, 112]];
    let light = night ? 1 : 0;
    const tgt = this.chase === 'boat' ? this.boat : this.chase === 'skiff' ? this.skiff : null;
    if (!night && !this.chase && !this.g.events.raid) {
      if (c.x < 164) this.drive(c, 190, 120, 9, 0.8, dt); else c.v = 0;
    } else if (this.g.events.raid && !tgt) {
      light = this.g.isNight ? 1 : 0.35;
      const d = dist(c.x, c.z, 24, 76);
      this.drive(c, 24, 76, d > 10 ? 11 : 0.4, 0.9, dt);
    } else if (tgt) {
      const boost = eased ? 0.85 : 1;
      this.drive(c, tgt.x, tgt.z, (this.chase === 'skiff' ? 7.3 : 12.6) * boost, 1.15, dt);
      const near = tgt.z < 68 && Math.abs(tgt.x - 24) < 26;
      if (dist(c.x, c.z, tgt.x, tgt.z) < 5.6) {
        this.confiscate(tgt, tgt === this.boat ? 'your speedboat' : 'your runner');
        if (tgt === this.boat) { const fine = Math.min(this.g.clean, 1500); this.g.clean -= fine; if (fine) this.g.hooks.toast(`Fined ${money(fine)}.`, 'bad'); this.boat.v *= 0.2; this.g.env.shake = 1.5; }
        this.lost = 6;
      } else if (near || !this.inBeam(tgt.x, tgt.z)) { this.lost += dt; if (near ? this.lost > 1.2 : this.lost > 7) { this.chase = null; this.lost = 3; this.g.hooks.toast('You lost the Coast Guard.', 'good'); } }
      else this.lost = 0;
    } else {
      const [x, z] = route[this.wp];
      this.drive(c, x, z, eased ? 4 : 6.4, 0.7, dt);
      if (dist(c.x, c.z, x, z) < 9) this.wp = (this.wp + 1) % route.length;
      this.lost = Math.max(0, this.lost - dt);
    }
    // Never let the patrol run onto the pier or the sand bar.
    if (c.z < 72) c.z = damp(c.z, 72, 4, dt);

    this.sweep += dt * (eased ? 0.35 : 0.62);
    const aim = tgt ? Math.atan2(tgt.x - c.x, tgt.z - c.z) : this.g.events.raid ? Math.atan2(24 - c.x, 52 - c.z) + Math.sin(this.sweep * 1.4) * 0.35 : c.ry + Math.sin(this.sweep) * 1.35;
    const lx = c.x - Math.sin(c.ry) * 0.2, lz = c.z - Math.cos(c.ry) * 0.2;
    const cur = Math.atan2(U.uBeamDir.value.x, U.uBeamDir.value.y), a = cur + wrapAngle(aim - cur) * Math.min(1, dt * (tgt ? 2.6 : 3.5));
    U.uBeamDir.value.set(Math.sin(a), Math.cos(a));
    U.uBeamPos.value.set(lx, 3.8, lz);
    const L = BEAM_LEN * (eased ? 0.62 : 1) * this.g.env.sky.beam, I = damp(U.uBeam.value.z, light * 2.1, 2, dt);
    U.uBeam.value.set(BEAM_COS, L, I);
    this.cone.position.set(lx, 3.9, lz);
    this.cone.rotation.set(Math.atan2(3.6, L), a, 0, 'YXZ');
    const rad = Math.tan(0.2) * L;
    this.cone.scale.set(rad, 3.2, L);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uI.value = I * 0.085;
    this.cone.visible = I > 0.05;

    if (night && light) {
      const watch = (b: Boat, who: 'boat' | 'skiff', active: boolean) => {
        if (!active || this.chase || this.lost > 0) return;
        if (this.inBeam(b.x, b.z) && (b.z > 66 || b.cargo > 0)) {
          this.exposure += dt;
          this.g.addHeat(dt * (who === 'boat' ? 5 : 3.2) * (eased ? 0.5 : 1));
          if (this.exposure > (eased ? 1.6 : 0.8) * (who === 'boat' ? this.spec.stealth : 1)) {
            this.chase = who;
            this.g.emit('spotted', {});
            this.g.hooks.toast(who === 'boat' ? 'Spotted! Race back to the pier.' : 'Your runner has been spotted.', 'bad');
            this.g.sfx.play('alarm');
          }
        }
      };
      const before = this.exposure;
      watch(this.boat, 'boat', this.piloting);
      watch(this.skiff, 'skiff', this.crew?.state === 'aboard');
      if (this.exposure === before) this.exposure = Math.max(0, this.exposure - dt * 0.6);
      if (this.chase === 'boat' && this.inBeam(this.boat.x, this.boat.z)) this.g.addHeat(dt * 1.8);
    }
    this.wake(c, dt, 12, 3, 1.35);
    this.float(c, 12, dt);
    V.flashBar(c.m.userData.bar, U.uTime.value, !!tgt || (this.g.isNight && !!light) || !!this.g.events.raid);
    c.m.visible = c.x < 172;
  }

  private drops(dt: number) {
    const h = this.g.hour;
    if (h >= 21 && h < 21.5 && !this.dropsTonight) {
      this.dropsTonight = true;
      const n = Math.round((6 + this.g.of('dock').reduce((s, b) => s + b.level * 2, 0) + (this.bigOrder ? 4 : 0)) * this.g.mod('dropSize'));
      this.bigOrder = false;
      this.pending = Array.from({ length: n }, (_, i) => -62 + (i / (n - 1)) * 124 + rnd(-4, 4));
      this.trawler = boat(V.trawler(this.g.mats), -168, 128, Math.PI / 2);
      this.g.env.scene.add(this.trawler.m);
      this.g.hooks.toast('A smuggling vessel is dropping crates past the buoys.', 'warn');
      this.g.sfx.play('horn');
    }
    if (h > 12 && h < 13) this.dropsTonight = false;
    const t = this.trawler;
    if (t) {
      t.v = 17;
      t.x += t.v * dt;
      t.z = 128 + Math.sin(t.x * 0.03) * 7;
      t.ry = Math.atan2(1, Math.cos(t.x * 0.03) * 0.21);
      this.wake(t, dt, 16, 4, 1.5);
      this.float(t, 16, dt);
      while (this.pending.length && t.x > this.pending[0]) {
        const m = this.proto.clone(), x = this.pending.shift()!, z = t.z - rnd(4, 20);
        this.g.env.scene.add(m);
        this.crates.push({ m, x, z, ph: rnd(6), claimed: false });
        for (let i = 0; i < 8; i++) this.g.water.puff(x, z, rnd(-1.6, 1.6), rnd(-1.6, 1.6), 0.7, 0.5, 2.4, 0.7);
        this.g.sfx.play('splash');
        this.g.hooks.changed();
      }
      if (t.x > 190) { this.g.env.scene.remove(t.m); t.m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.trawler = null; }
    }
    if (h > 6 && h < 12 && this.crates.length) {
      this.g.hooks.toast(`${this.crates.length} uncollected crates sank at dawn.`, 'warn');
      for (const c of [...this.crates]) this.take(c);
      this.g.hooks.changed();
    }
    for (const c of this.crates) {
      const y = waveY(c.x, c.z, U.uTime.value);
      c.m.position.set(c.x, y + 0.02, c.z);
      c.m.rotation.set(Math.sin(this.g.time * 1.3 + c.ph) * 0.1, c.ph + this.g.time * 0.08, Math.cos(this.g.time * 1.1 + c.ph) * 0.1);
    }
  }

  update(dt: number) {
    this.flash -= dt;
    this.bribed = Math.max(0, this.bribed - dt);
    this.drops(dt);
    if (this.piloting) { this.pilot(dt); this.wake(this.boat, dt, this.spec.len, this.spec.beam, 1); }
    else {
      this.boat.x = damp(this.boat.x, BERTH.x, 2, dt);
      this.boat.z = damp(this.boat.z, BERTH.z, 2, dt);
      this.boat.ry += wrapAngle(-this.boat.ry) * Math.min(1, dt * 2);
      this.boat.v = 0;
      this.boat.steer = 0;
    }
    this.float(this.boat, this.spec.len, dt, !this.piloting);
    const d = this.driver, b = this.boat, s = this.spec.seat;
    d.hidden = !this.piloting;
    d.x = b.x + Math.sin(b.ry) * s[2] + Math.cos(b.ry) * s[0];
    d.z = b.z + Math.cos(b.ry) * s[2] - Math.sin(b.ry) * s[0];
    d.y = b.m.position.y + s[1];
    d.ry = b.ry;
    d.pose = 'pilot';
    this.runSkiff(dt);
    this.patrol(dt);
  }

  /** Foam rings for everything floating. */
  floats() {
    const f = this.crates.map((c) => ({ x: c.x, z: c.z, r: 1.35 }));
    for (const b of this.g.world.buoys) f.push({ x: b.x, z: b.z, r: 1.5 });
    return f;
  }
}
