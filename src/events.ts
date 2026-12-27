import * as THREE from 'three';
import { Agent } from './agents';
import { DEFS } from './buildings';
import type { Building, Enforcer, Game } from './game';
import { PILE, ROAD_LINKS, ROAD_Y } from './layout';
import { U } from './materials';
import { inspectorLook, policeLook, rivalLook } from './people';
import { car, flashBar } from './vehicles';
import { damp, dist, money, pick, rnd } from './util';

export class Rival extends Agent { hp = 100; foe: Enforcer | null = null; state: 'come' | 'extort' | 'fight' | 'flee' | 'down' | 'guard' = 'come'; t = 0; down = 0; swing = 0; dmg = 1; guard = false; boss = false; }
export interface Audit { b: Building; team: Agent[]; fine: number; bribe: number; arrived: boolean; t: number }
export interface Raid { t: number; cops: Agent[]; cars: { m: THREE.Group; x: number; to: number }[]; seized: number; leaving: boolean }

/** Heat consequences and the rival crew. */
export class Events {
  rivals: Rival[] = [];
  target: Building | null = null;
  audit: Audit | null = null;
  raid: Raid | null = null;
  patrolCar: { m: THREE.Group; x: number; t: number };
  private rivalT = 150;
  private auditT = 20;
  private raidT = 8;
  private leaving: Agent[] = [];
  chiefPrice = 4000;
  harborPrice = 2500;
  rings: THREE.InstancedMesh;
  /** Set by the gang war: stops shakedowns, changes how often they come, and picks where. */
  peace = false;
  /** Extra men on the next shakedown. */
  extra = 0;
  pressure = 1;
  aim: ((L: Building[]) => Building) | null = null;
  onDown: ((e: Enforcer, r: Rival) => void) | null = null;
  onHurt: ((e: Enforcer) => void) | null = null;
  onShakedown: ((b: Building) => void) | null = null;

  constructor(private g: Game) {
    const m = car(g.mats, 'police', 0x16191e);
    m.rotation.y = Math.PI / 2;
    m.visible = false;
    g.env.scene.add(m);
    this.patrolCar = { m, x: -240, t: 25 };
    const ring = new THREE.RingGeometry(0.62, 0.74, 32);
    ring.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), 40);
    this.rings.setColorAt(0, new THREE.Color());
    this.rings.frustumCulled = false;
    g.env.scene.add(this.rings);
  }

  actors(): Agent[] { return [...this.rivals, ...(this.audit?.team ?? []), ...(this.raid?.cops ?? []), ...this.leaving]; }
  danger(x: number, z: number) { return this.rivals.some((r) => (r.state === 'extort' || r.state === 'fight') && dist(r.x, r.z, x, z) < 14); }
  /** Most urgent warning, shown as a banner. */
  get alert(): { text: string; sub: string } | null {
    if (this.raid && !this.raid.leaving) return { text: 'Police raid', sub: 'Unstored contraband is being seized' };
    if (this.g.crime.chase) return { text: 'Coast Guard in pursuit', sub: this.g.crime.chase === 'boat' ? 'Get back to the pier' : 'Your runner is being chased' };
    if (this.rivals.some((r) => !r.guard && (r.state === 'extort' || r.state === 'fight'))) return { text: 'Rival shakedown in progress', sub: 'Click a rival to rally enforcers' };
    return null;
  }

  // ---------- rivals ----------
  startRivals() {
    const L = this.g.legit().filter((b) => this.g.isOpen(b));
    if (!L.length || this.rivals.length || this.peace) return;
    this.target = this.aim ? this.aim(L) : pick(L);
    const n = 2 + Math.floor(rnd(0, 1.4) + Math.min(1.5, this.g.day / 4)) + this.extra, side = Math.random() < 0.5 ? -107 : 107;
    for (let i = 0; i < Math.min(4 + this.extra, n); i++) {
      const r = new Rival(rivalLook(), side - Math.sign(side) * i * 1.3, -11 + (i % 2) * 1.6, this.g.nav);
      r.gait = 1.9;
      r.body.bat = i === 0;
      this.g.add(r);
      this.rivals.push(r);
      const [x, z] = this.g.local(this.target, -2 + i * 1.5, DEFS[this.target.type].d / 2 + 1.8);
      r.goTo(x, z);
    }
    this.extra = 0;
    this.g.hooks.toast(`Rival crew heading for your ${DEFS[this.target.type].name}.`, 'warn');
    this.g.sfx.play('alert');
  }
  rally(r: Rival) {
    const l = this.g.enforcers.filter((e) => e.down <= 0 && e.hp > 25 && e.hurt <= 0).sort((a, b) => dist(a.x, a.z, r.x, r.z) - dist(b.x, b.z, r.x, r.z)).slice(0, 4);
    if (!l.length) return void this.g.hooks.toast('You have no enforcers ready. Hire some under Hire Staff.', 'warn');
    const live = this.rivals.filter((q) => q.state !== 'flee' && q.state !== 'down');
    l.forEach((e, i) => { e.foe = i === 0 || !live.length ? r : live[i % live.length]; e.rally = 20; });
    this.g.hooks.toast(`${l.length} enforcer${l.length > 1 ? 's' : ''} rallied.`, 'good');
    this.g.sfx.play('hire');
  }
  private updateRivals(dt: number) {
    if ((this.rivalT -= dt) <= 0) { this.rivalT = rnd(130, 210) / this.pressure; this.startRivals(); }
    const b = this.target;
    for (const r of this.rivals) {
      const done = r.step(dt);
      if (r.state === 'come' && done && b) {
        r.state = 'extort';
        r.t = rnd(24, 30);
        r.face(b.x, b.z);
        this.g.scare(r.x, r.z, 13);
      }
      if (r.state === 'extort' && b) {
        r.body.pose = 'fight';
        r.t -= dt;
        if (this.g.buildings.includes(b)) {
          b.health = Math.max(0, b.health - dt * 1.25);
          const take = Math.min(this.g.clean, dt * 16);
          this.g.clean -= take;
          if ((r.swing -= dt) <= 0) { r.swing = rnd(1.6, 2.6); this.g.hooks.float(r.x, r.body.y + 2.3, r.z, '-' + money(32), 'bad'); this.g.sfx.play('smash'); }
          if (b.health <= 0 && b.closed <= 0) {
            b.closed = 45; b.closedWhy = 'Vandalised';
            for (const t of [...b.queue]) t.wait = 0;
            this.g.hooks.toast(`${DEFS[b.type].name} was wrecked and is closed.`, 'bad');
            this.g.scandal = Math.min(1.5, this.g.scandal + 0.4);
            r.t = 0;
          }
        } else r.t = 0;
        if (r.t <= 0) { if (this.rivals[0] === r) this.onShakedown?.(b); this.runOff(r); this.g.scandal = Math.min(1.5, this.g.scandal + 0.15); }
      }
      if (r.state === 'fight') {
        const e = r.foe;
        if (!e || e.down > 0) { r.foe = null; r.state = r.guard ? 'guard' : 'extort'; r.t = Math.max(r.t, 5); }
        else { r.path = []; r.face(e.x, e.z); r.body.pose = 'fight'; }
      }
      if (r.state === 'down') { r.body.pose = 'down'; if ((r.down -= dt) <= 0) this.runOff(r); }
      if (r.state === 'flee' && done) { r.gone = true; this.g.remove(r); }
    }
    this.rivals = this.rivals.filter((r) => !r.gone);
    if (!this.rivals.length) this.target = null;
  }
  runOff(r: Rival) {
    r.state = 'flee';
    r.run = true;
    r.body.pose = 'run';
    if (r.foe) r.foe.foe = null;
    r.foe = null;
    if (!r.goTo(r.x > 0 ? 107 : -107, -11)) r.gone = true;
  }

  private updateEnforcers(dt: number) {
    const g = this.g;
    for (const e of g.enforcers) {
      if (e.down > 0) {
        e.down -= dt;
        e.body.pose = 'down';
        if (e.down <= 0) { e.hp = 45; e.job = false; e.body.pose = 'idle'; }
        continue;
      }
      e.rally = Math.max(0, e.rally - dt);
      if (e.foe && (e.foe.gone || (e.foe as Rival).state === 'flee' || (e.foe as Rival).state === 'down')) { e.foe = null; e.path = []; e.run = false; e.body.pose = 'idle'; }
      if (!e.foe && !e.job && e.hurt <= 0) {
        const prey = this.rivals.filter((r) => !r.guard && r.state !== 'flee' && r.state !== 'down' && (g.protects(r.x, r.z) || e.rally > 0 || (e.post >= 0 && Math.abs(r.x - (e.post * 32 - 80)) < 24)) && g.enforcers.filter((q) => q.foe === r).length < 2)
          .sort((a, b) => dist(a.x, a.z, e.x, e.z) - dist(b.x, b.z, e.x, e.z))[0];
        if (prey) { e.foe = prey; e.wait = 0; }
      }
      const f = e.foe as Rival | null;
      if (f) {
        const d = dist(e.x, e.z, f.x, f.z);
        if (d > 1.5) {
          e.run = true;
          if ((e.wait -= dt) <= 0 || !e.moving) { e.wait = 0.7; e.goTo(f.x, f.z); }
          e.step(dt);
        } else {
          if (f.state !== 'fight') {
            f.state = 'fight'; f.foe = e; f.path = [];
            g.scare(e.x, e.z, 11);
            if (!g.isNight) g.addHeat(4, 'Daytime violence');
          }
          e.path = []; e.run = false;
          e.face(f.x, f.z);
          e.body.pose = 'fight';
          f.hp -= dt * g.mod('enforcerDamage') * e.dmg * (13 + g.of('security').reduce((s, b) => s + b.level * 2, 0));
          if (f.foe === e) e.hp -= (dt * 7.5 * f.dmg) / e.tough;
          if ((f.swing -= dt) <= 0) { f.swing = rnd(0.4, 0.8); g.sfx.play('punch'); }
          if (f.hp <= 0) { f.state = 'down'; f.down = 3.5; f.foe = null; e.foe = null; g.hooks.float(f.x, f.body.y + 2.3, f.z, 'Rival down', 'clean'); this.onDown?.(e, f); g.emit('rivalDown', {}); }
          if (e.hp <= 0) { e.down = 18; e.foe = null; f.foe = null; g.hooks.toast(`${e.name} was knocked down.`, 'bad'); this.onHurt?.(e); }
        }
        continue;
      }
      if (e.job) continue;
      e.run = false;
      e.hp = Math.min(100, e.hp + dt * 2.2);
      if (e.step(dt)) {
        if (e.body.pose === 'walk' || e.body.pose === 'fight' || e.body.pose === 'run') e.body.pose = 'idle';
        if ((e.wait -= dt) <= 0) {
          e.wait = rnd(3, 9);
          const L = g.legit(), b = L.length ? pick(L) : null;
          let [x, z] = b ? g.local(b, rnd(-5, 5), DEFS[b.type].d / 2 + rnd(2, 4)) : [rnd(-28, 28), rnd(-14, -8)];
          if (e.post >= 0) { x = e.post * 32 - 80 + rnd(-13, 13); z = rnd(-14, -8); }
          const p = g.nav.nearest(x, z);
          if (p) e.goTo(p[0], p[1]);
        }
      }
    }
  }

  // ---------- audits ----------
  private startAudit() {
    const b = this.g.legit().filter((q) => this.g.isOpen(q)).sort((a, c) => c.washing - a.washing)[0];
    if (!b) return;
    const team = [0, 1].map((i) => { const a = new Agent(inspectorLook(), pick([-32, 0, 32]) + i, -29.4, this.g.nav); this.g.add(a); const [x, z] = this.g.local(b, i * 1.2 - 0.6, DEFS[b.type].d / 2 + 1.4); a.goTo(x, z); return a; });
    const fine = Math.round((1200 + b.washing * 1.4 + this.g.heat * 14) / 50) * 50;
    this.audit = { b, team, fine, bribe: Math.round((fine * 0.6) / 50) * 50, arrived: false, t: 75 };
    this.g.hooks.toast(`Inspectors are auditing your ${DEFS[b.type].name}.`, 'warn');
    this.g.sfx.play('alert');
    this.g.hooks.changed();
  }
  settleAudit(how: 'fine' | 'bribe') {
    const a = this.audit;
    if (!a || !this.g.spend(how === 'fine' ? a.fine : a.bribe, 0)) return;
    if (how === 'fine') this.g.heat = Math.max(0, this.g.heat - 10);
    else if (Math.random() < 0.2) this.g.addHeat(6, 'The bribe was reported');
    if (a.b.closedWhy === 'Under audit') a.b.closed = 0.01;
    this.g.hooks.toast(how === 'fine' ? 'Fine paid. Inspectors are leaving and heat fell.' : 'The inspectors look the other way.', 'good');
    this.endAudit();
  }
  private endAudit() {
    if (!this.audit) return;
    for (const t of this.audit.team) { t.goTo(pick(ROAD_LINKS), -29.4); this.leaving.push(t); }
    this.audit = null;
    this.g.hooks.changed();
  }
  private updateAudit(dt: number) {
    const a = this.audit;
    if (!a) {
      this.auditT -= dt;
      if (this.g.heat >= 40 && this.auditT <= 0 && !this.raid) { this.auditT = 150; this.startAudit(); }
      return;
    }
    if (!this.g.buildings.includes(a.b)) return this.endAudit();
    let here = true;
    for (const t of a.team) { if (!t.step(dt)) here = false; else { t.body.pose = 'talk'; t.face(a.b.x, a.b.z); } }
    if (here && !a.arrived) {
      a.arrived = true;
      a.b.closed = a.t;
      a.b.closedWhy = 'Under audit';
      this.g.hooks.toast(`${DEFS[a.b.type].name} is shut for the audit.`, 'bad');
      this.g.hooks.changed();
    }
    if (a.arrived && (a.t -= dt) <= 0) { this.g.heat = Math.max(0, this.g.heat - 6); this.endAudit(); }
  }

  // ---------- raids ----------
  startRaid() {
    if (this.raid) return;
    const cars = [0, 1, 2].map((i) => { const m = car(this.g.mats, 'police', 0); m.rotation.y = Math.PI / 2; m.position.set(-190, ROAD_Y, -40.6); this.g.env.scene.add(m); return { m, x: -190 - i * 9, to: 2 - i * 7 }; });
    if (this.audit) this.endAudit();
    this.raid = { t: 62, cops: [], cars, seized: 0, leaving: false };
    this.g.hooks.toast('Raid! Police are on the service road and the Coast Guard is closing on the pier.', 'bad');
    this.g.sfx.play('siren');
    this.g.hooks.changed();
  }
  bribeChief() {
    if (!this.g.spend(this.chiefPrice, 0)) return;
    this.g.heat = Math.max(0, this.g.heat - 35);
    this.chiefPrice = Math.round((this.chiefPrice * 1.3) / 100) * 100;
    this.g.hooks.toast(this.raid ? 'The Police Chief called off the raid.' : 'The Police Chief lost some paperwork. Heat -35%.', 'good');
    if (this.raid) this.endRaid();
    this.g.sfx.play('bribe');
    this.g.hooks.changed();
  }
  bribeHarbor() {
    if (!this.g.spend(this.harborPrice, 0)) return;
    this.g.crime.bribed = 360;
    this.harborPrice = Math.round((this.harborPrice * 1.25) / 100) * 100;
    this.g.hooks.toast('The Harbor Master thinned out patrols for a full day.', 'good');
    this.g.sfx.play('bribe');
    this.g.hooks.changed();
  }
  private endRaid() {
    const r = this.raid;
    if (!r) return;
    r.leaving = true;
    r.t = 30;
    for (const c of r.cops) { c.run = false; c.goTo(8, -29.6); }
    for (const c of r.cars) c.to = 230;
  }
  private updateRaid(dt: number) {
    const g = this.g, r = this.raid;
    if (!r) {
      if (g.heat >= 75) { if ((this.raidT -= dt) <= 0) { this.raidT = 40; this.startRaid(); } } else this.raidT = 8;
      return;
    }
    r.t -= dt;
    for (const c of r.cars) {
      const v = Math.min(24, Math.abs(c.to - c.x) * 1.4 + (r.leaving ? 6 : 0));
      if (c.x < c.to - 0.05) c.x += v * dt;
      c.m.position.set(c.x, ROAD_Y, damp(c.m.position.z, r.leaving ? -35.9 : -40.6, 2.5, dt));
      flashBar(c.m.userData.bar, U.uTime.value + c.to, !r.leaving);
    }
    if (!r.leaving && !r.cops.length && r.cars[0].x > r.cars[0].to - 3) {
      for (let i = 0; i < 6; i++) {
        const c = new Agent(policeLook(), -8 + i * 1.6, -38.8, g.nav);
        c.run = true;
        c.gait = 1.45;
        g.add(c);
        r.cops.push(c);
        c.goTo(PILE.x + rnd(-3, 1), PILE.z - rnd(1.6, 4));
      }
    }
    for (const c of r.cops) {
      if (c.step(dt) && !r.leaving) {
        c.run = false;
        c.body.pose = 'work';
        if (Math.random() < dt * 0.25) c.goTo(rnd(18, 27), rnd(53.6, 57));
        if (dist(c.x, c.z, PILE.x, PILE.z) < 7) {
          if (g.pile > 0 && Math.random() < dt * 0.6) { g.pile--; r.seized++; g.hooks.float(PILE.x, 5, PILE.z, 'Crate seized', 'bad'); g.sfx.play('smash'); }
          for (const w of g.runners) if (w.body.carry !== 'none' && dist(w.x, w.z, c.x, c.z) < 9) { w.body.carry = 'none'; w.state = 'idle'; w.path = []; w.buyer = null; r.seized++; }
        }
      }
      if (r.leaving && !c.moving) c.body.hidden = true;
    }
    if (!r.leaving && r.t <= 0) {
      g.heat = Math.max(0, g.heat - 38);
      g.scandal = Math.min(1.5, g.scandal + 0.5);
      g.hooks.toast(r.seized ? `The raid is over. ${r.seized} crates seized.` : 'The raid is over. They found nothing.', r.seized ? 'bad' : 'good');
      this.endRaid();
      g.emit('raidEnd', { seized: r.seized });
      g.hooks.changed();
    }
    if (r.leaving && r.t <= 0) {
      for (const c of r.cops) g.remove(c);
      for (const c of r.cars) g.env.scene.remove(c.m);
      this.raid = null;
    }
  }

  private drawRings() {
    let n = 0;
    const m = new THREE.Matrix4(), blue = new THREE.Color(0x3aa8ff), red = new THREE.Color(0xff3a30), gold = new THREE.Color(0xffc850);
    const put = (a: Agent, c: THREE.Color, s = 1) => {
      if (n >= 40 || a.body.hidden) return;
      m.makeScale(s, 1, s).setPosition(a.x, a.body.y + 0.06, a.z);
      this.rings.setMatrixAt(n, m);
      this.rings.setColorAt(n++, c);
    };
    for (const r of this.rivals) put(r, red, 1 + Math.sin(U.uTime.value * 5) * 0.06);
    for (const e of this.g.enforcers) if (e.foe || e.down > 0) put(e, blue);
    for (const b of this.g.buyers) if (!b.moving) put(b, gold, 0.9);
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    this.rings.instanceColor!.needsUpdate = true;
  }

  update(dt: number) {
    this.updateRivals(dt);
    this.updateEnforcers(dt);
    this.updateAudit(dt);
    this.updateRaid(dt);
    for (const a of this.leaving) if (a.step(dt)) this.g.remove(a);
    this.leaving = this.leaving.filter((a) => !a.gone);
    this.chiefPrice = damp(this.chiefPrice, 4000, 0.0025, dt);
    this.harborPrice = damp(this.harborPrice, 2500, 0.0025, dt);
    const p = this.patrolCar;
    if (p.t > 0) { p.t -= dt; p.m.visible = false; }
    else {
      p.m.visible = true;
      p.x += dt * 7;
      if (p.x > 230) { p.x = -230; p.t = rnd(45, 90) * (1 - this.g.heat / 180); }
      p.m.position.set(p.x, ROAD_Y, -34.6);
      flashBar(p.m.userData.bar, U.uTime.value, this.g.heat > 55);
    }
    this.drawRings();
  }
}
