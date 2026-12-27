import { Crosshair, Swords } from 'lucide';
import { createElement } from 'lucide';
import { Agent } from '../../agents';
import { DEFS } from '../../buildings';
import { Rival } from '../../events';
import type { Feature } from '../../feature';
import type { Building, Enforcer, Game } from '../../game';
import { rivalLook, type Look } from '../../people';
import { clamp, dist, money, pick, rnd } from '../../util';
import { crewOf, portrait } from './crew';
import { Clubhouse, HQ } from './hq';
import './gang.css';

const BOSS = { name: 'Silvio Corrado', nick: 'The Heron', crew: 'Red Tide' };
const LIEUTENANTS = ['Nails Moretti', 'Big Otto', 'Lupo', 'Marta Vega', 'Pesca', 'Dry Dock', 'Cruz', 'The Twin'];
const bossLook = (): Look => ({ skin: 0xd8a47c, hair: 0xc8c4bc, longHair: false, torso: 0xf2ece0, upperArm: 0xf2ece0, foreArm: 0xf2ece0, hips: 0xf2ece0, thigh: 0xf2ece0, shin: 0xf2ece0, shoe: 0x5a1a18, female: false, band: null, suit: true, glasses: true, hat: 'none', hatColor: 0xffffff, scale: 1.24 });
const BOSS_HP = 720;
const TAUNTS = ['You walked a long way to lose, says Corrado.', 'This coast was mine before you had a boat, says Corrado.', 'Bring more men next time, says Corrado.'];

interface Job { kind: 'raid' | 'sabotage' | 'boss'; stage: 'march' | 'work' | 'brawl' | 'home'; team: Enforcer[]; foes: Rival[]; left: number; spawnT: number; t: number; boss: Rival | null; slam: number; backup: boolean; total: number }
type Phase = 'war' | 'won';

export function war(g: Game): Feature {
  const inf = [22, 16, 8, 12, 30, 58];
  let phase: Phase = 'war', strength = 100, calm = 0, truce = false, demand = 0, job: Job | null = null, wins = 0, feuds = 0, grudge = 0;
  const picked = new Set<Enforcer>();
  const hq = new Clubhouse(g), crew = () => crewOf(g)!;
  const parcelAt = (x: number) => clamp(Math.floor((x + 96) / 32), 0, 5);

  // Sentries by the door and Corrado on his terrace, outside any fight.
  const lookout = [0, 1].map((i) => { const a = new Agent(rivalLook(), HQ.door[0] + (i ? 2.6 : -2.6), -14.2, g.nav); a.body.ry = i ? -0.3 : 0.3; a.body.bat = i === 1; g.add(a); return a; });
  const don = new Agent(bossLook(), ...HQ.terrace, g.nav);
  don.fixedY = don.body.y = 2 + HQ.roof + 0.16;
  don.body.ry = -0.4;
  don.body.pose = 'talk';
  g.add(don);

  const ev = g.events;
  ev.aim = (L) => {
    let r = Math.random() * L.reduce((s, b) => s + 10 + inf[parcelAt(b.x)], 0);
    for (const b of L) if ((r -= 10 + inf[parcelAt(b.x)]) <= 0) return b;
    return pick(L);
  };
  const shift = (i: number, v: number) => { inf[i] = clamp(inf[i] + v, 0, 100); };
  const shiftAll = (v: number) => inf.forEach((_, i) => shift(i, v));
  ev.onShakedown = (b: Building) => { shift(parcelAt(b.x), 6); feuds++; };
  ev.onDown = (e, r) => {
    crew().xp(e, r.boss ? 90 : r.guard ? 26 : 20);
    crew().of(e).jobs++;
    if (r.guard) return;
    shift(parcelAt(r.x), -6);
    strength = Math.min(strength, Math.max(20, strength - 2));
  };
  ev.onHurt = (e) => { if (job?.team.includes(e)) crew().injure(e, rnd(110, 170)); else if (Math.random() < 0.35) crew().injure(e, rnd(50, 80)); };
  g.on('turf', ({ id }) => shift(id, -14));
  g.on('place', () => { const b = g.buildings[g.buildings.length - 1]; if (b) shift(parcelAt(b.x), -4); });

  const quiet = () => phase === 'won' || calm > 0;
  const tributeCost = () => Math.round((900 + g.day * 220 + strength * 6) / 50) * 50;
  const truceCost = () => Math.round((3500 + strength * 25 + g.day * 150) / 100) * 100;
  const guards = () => 3 + Math.round(strength / 25);
  const ready = (e: Enforcer) => e.down <= 0 && e.hurt <= 0 && e.hp > 30 && !e.job;
  const chosen = () => g.enforcers.filter((e) => picked.has(e) && ready(e));

  g.on('day', ({ day }) => {
    if (phase === 'won') return;
    strength = Math.min(100, strength + 5);
    if (demand > 0) { shiftAll(3); g.hooks.toast(`You ignored ${BOSS.name}. Red Tide is pushing harder.`, 'warn'); demand = 0; }
    else if (!quiet() && day >= 3 && Math.random() < 0.6) {
      demand = tributeCost();
      g.hooks.toast(`${BOSS.name} wants ${money(demand)} in tribute today. See Gang war.`, 'warn');
      g.sfx.play('alert');
    }
  });

  // ---------- jobs at the clubhouse ----------
  const begin = (kind: Job['kind']) => {
    const team = chosen();
    if (job) return;
    if (!team.length) return void g.hooks.toast('Choose at least one enforcer who is fit to fight.', 'warn');
    if (truce) { truce = false; calm = 0; shiftAll(5); g.hooks.toast('You broke the truce.', 'bad'); }
    team.forEach((e, i) => { e.job = true; e.foe = null; e.run = true; e.goTo(96.5 + (i % 4) * 1.8 - (kind === 'sabotage' ? 4 : 0), -11.4 + Math.floor(i / 4) * 1.6); });
    const n = guards();
    job = { kind, stage: 'march', team, foes: [], left: kind === 'boss' ? 2 : kind === 'raid' ? n : 0, spawnT: 0, t: 0, boss: null, slam: 5, backup: false, total: kind === 'boss' ? 3 : n };
    g.hooks.toast(kind === 'sabotage' ? 'Your team is heading for the clubhouse fuel store.' : `${team.length} enforcer${team.length > 1 ? 's are' : ' is'} heading for the Red Tide clubhouse.`, 'info');
    g.sfx.play('hire');
    if (kind !== 'sabotage') look();
  };
  const look = () => { if (g.crime.piloting) return; g.env.goal.set(105, 1, -18); g.env.viewGoal = 27; };
  const spawn = (boss: boolean) => {
    const r = new Rival(boss ? bossLook() : rivalLook(), HQ.door[0] + rnd(-1, 1), HQ.door[1], g.nav);
    r.guard = true;
    r.state = 'guard';
    r.boss = boss;
    r.gait = boss ? 1.5 : 1.7;
    r.hp = boss ? BOSS_HP : 82 + strength * 0.3;
    r.dmg = boss ? 2 : 1.05;
    r.body.bat = !boss && Math.random() < 0.4;
    g.add(r);
    ev.rivals.push(r);
    job!.foes.push(r);
    return r;
  };
  const openDoor = () => {
    const j = job!;
    j.stage = 'brawl';
    j.t = 0;
    lookout.forEach((a) => (a.body.hidden = true));
    if (j.kind === 'boss') { don.body.hidden = true; j.boss = spawn(true); g.hooks.toast(pick(TAUNTS), 'warn'); }
    g.sfx.play('alarm');
    g.scare(HQ.x - 4, -11, 22);
  };
  const goHome = () => {
    const j = job!;
    for (const e of j.team) { e.job = false; e.foe = null; e.run = false; e.wait = 0; e.path = []; e.body.pose = 'idle'; if (e.down <= 0) e.goTo(rnd(20, 60), -11); }
    for (const r of j.foes) if (r.state !== 'flee' && r.state !== 'down') ev.runOff(r);
    job = null;
    if (phase === 'war') { lookout.forEach((a) => (a.body.hidden = false)); don.body.hidden = false; }
    g.hooks.changed();
  };
  const victory = () => {
    phase = 'won';
    demand = 0; calm = 0; truce = false; grudge = 0;
    g.dirty += 25000;
    for (const e of job!.team) crew().mood(e, 20);
    lookout.forEach((a) => (a.body.hidden = true));
    don.body.hidden = true;
    hq.show(true, true);
    g.hooks.toast(`${BOSS.name} is finished. The coast is yours, and so is his ${money(25000)}.`, 'good');
    g.sfx.play('fanfare');
    g.env.shake = 1.2;
  };

  /** Keeps a crowd of fighters from standing inside each other. */
  const spread = (all: Agent[], dt: number) => {
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
      const a = all[i], b = all[k], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > 1.15) continue;
      const f = (((1.15 - d) / d) * dt) * 2.4, ux = dx * f - dz * f * 0.4, uz = dz * f + dx * f * 0.4;
      if (g.nav.ok(a.x + ux, a.z + uz)) { a.body.x += ux; a.body.z += uz; }
      if (g.nav.ok(b.x - ux, b.z - uz)) { b.body.x -= ux; b.body.z -= uz; }
    }
  };
  const runJob = (dt: number) => {
    const j = job!;
    j.t += dt;
    j.team = j.team.filter((e) => g.enforcers.includes(e) && e.job && e.down <= 0);
    if (j.stage === 'march') {
      let near = 0;
      for (const e of j.team) if (e.step(dt)) { near++; e.body.pose = 'idle'; e.face(HQ.x, HQ.z); }
      if (!j.team.length) return goHome();
      if (near < j.team.length && j.t < 75) return;
      if (j.kind === 'sabotage') {
        j.stage = 'work'; j.t = 0;
        j.team.forEach((e, i) => { e.run = false; e.goTo(96.6, -19 - i * 1.4); });
      } else openDoor();
      return;
    }
    if (j.stage === 'work') {
      for (const e of j.team) if (e.step(dt)) { e.body.pose = 'work'; e.face(HQ.x, HQ.z); }
      if (j.t < 9) return;
      const skill = j.team.reduce((s, e) => s + 0.12 + crew().of(e).level * 0.05 + (crew().has(e, 'quiet') ? 0.18 : 0), 0);
      if (Math.random() < clamp(0.3 + skill + (g.isNight ? 0.15 : 0), 0.3, 0.93)) {
        strength = Math.max(8, strength - 16);
        shiftAll(-3); shift(5, -6);
        hq.burn = 45;
        grudge = 50;
        hq.show(true, false);
        for (const e of j.team) crew().xp(e, 22);
        g.addHeat(3);
        g.env.shake = 0.8;
        g.sfx.play('smash');
        g.hooks.toast('The fuel store is on fire. Red Tide strength fell by 16.', 'good');
        goHome();
      } else {
        g.hooks.toast('Your team was seen. Guards are coming out.', 'bad');
        j.left = Math.min(3, 1 + Math.round(strength / 40));
        j.total = j.left;
        openDoor();
      }
      return;
    }
    // Brawl.
    const alive = j.foes.filter((r) => r.hp > 0 && r.state !== 'flee' && r.state !== 'down');
    if (j.left > 0 && alive.length < 4 && (j.spawnT -= dt) <= 0) { j.spawnT = 1.1; j.left--; alive.push(spawn(false)); }
    for (const r of alive) {
      const prey = r.foe && r.foe.down <= 0 && r.foe.job ? r.foe : j.team.length ? j.team.reduce((a, b) => (dist(a.x, a.z, r.x, r.z) + j.foes.filter((q) => q.foe === a).length * 3 <= dist(b.x, b.z, r.x, r.z) + j.foes.filter((q) => q.foe === b).length * 3 ? a : b)) : null;
      if (!prey) continue;
      r.foe = prey;
      if (dist(r.x, r.z, prey.x, prey.z) > 1.7) {
        if (r.state === 'fight') r.state = 'guard';
        r.run = true;
        if ((r.wait -= dt) <= 0 || !r.moving) { r.wait = 0.6; r.goTo(prey.x, prey.z); }
      } else {
        r.state = 'fight';
        // The shared fight code only hurts an enforcer through the rival they are hitting back at.
        if (prey.foe !== r) prey.hp -= (dt * 7.5 * r.dmg * 0.8) / prey.tough;
      }
    }
    for (const e of j.team) {
      if (e.foe && alive.includes(e.foe as Rival)) continue;
      e.foe = alive.length ? alive.reduce((a, b) => (dist(a.x, a.z, e.x, e.z) + g.enforcers.filter((q) => q.foe === a).length * 2 <= dist(b.x, b.z, e.x, e.z) + g.enforcers.filter((q) => q.foe === b).length * 2 ? a : b)) : null;
      if (!e.foe) { e.step(dt); e.run = false; e.body.pose = 'idle'; }
    }
    spread([...j.team, ...alive], dt);
    const b = j.boss;
    if (b && b.hp > 0) {
      if ((j.slam -= dt) <= 0) {
        j.slam = 6.5;
        let hit = 0;
        for (const e of j.team) if (dist(e.x, e.z, b.x, b.z) < 3.2) { e.hp -= 14 / e.tough; hit++; }
        if (hit) { g.env.shake = 0.9; g.sfx.play('thud'); g.hooks.float(b.x, b.body.y + 2.6, b.z, 'Slam', 'bad'); for (let i = 0; i < 8; i++) g.puffDust(b.x + rnd(-1.4, 1.4), b.body.y + 0.2, b.z + rnd(-1.4, 1.4)); }
      }
      if (!j.backup && b.hp < BOSS_HP / 2) { j.backup = true; j.left += 2; g.hooks.toast('Corrado is calling in the last of his crew.', 'warn'); }
    }
    if (b && b.hp <= 0) { victory(); return goHome(); }
    if (!j.team.length) {
      shiftAll(4);
      strength = Math.min(100, strength + 6);
      g.hooks.toast('Your enforcers were beaten back from the clubhouse.', 'bad');
      return goHome();
    }
    if (!b && !alive.length && j.left <= 0) {
      const raid = j.kind === 'raid';
      if (raid) { strength = Math.max(8, strength - 32); shiftAll(-7); wins++; grudge = 60; }
      const loot = Math.round((raid ? 1800 : 400) + rnd(900));
      g.dirty += loot;
      hq.show(true, false);
      g.addHeat(raid ? 6 : 3);
      g.hooks.toast(`Clubhouse guards beaten. Your crew took ${money(loot)}.${raid && strength <= 35 ? ' Corrado has nobody left to hide behind.' : ''}`, 'good');
      g.sfx.play('fanfare');
      goHome();
    }
  };

  // ---------- fight banner ----------
  const hud = document.createElement('div');
  hud.id = 'brawl';
  hud.className = 'glass';
  hud.hidden = true;
  document.getElementById('ui')?.append(hud);
  let shown = '', hudT = 0;
  const icon = (() => { const e = createElement(Crosshair); e.setAttribute('class', 'ic r'); return e.outerHTML; })();
  const drawHud = () => {
    const j = job, on = !!j && j.stage === 'brawl';
    if (hud.hidden === on) { hud.hidden = !on; document.getElementById('ui')?.classList.toggle('brawl', on); }
    if (!on) return;
    const out = j!.foes.filter((r) => r.hp > 0 && r.state !== 'flee').length + j!.left, b = j!.boss;
    const h = `${icon}<div><b>${b ? `${BOSS.name}, ${BOSS.nick}` : 'Brawl at the clubhouse'}</b><i class="hp"><u style="width:${b ? Math.round((Math.max(0, b.hp) / BOSS_HP) * 100) : Math.round((out / Math.max(1, j!.total)) * 100)}%"></u></i><span>${b ? out > 1 ? `${out - 1} guard${out === 2 ? '' : 's'} with him` : 'He is on his own' : `${out} guard${out === 1 ? '' : 's'} left`}</span></div>
      <div class="sq">${j!.team.map((e) => `<div title="${e.name}">${portrait(crew().of(e).look, '#263c50')}<i class="hp ok"><u style="width:${Math.round(clamp(e.hp, 0, 100) / 4) * 4}%"></u></i></div>`).join('')}</div><button data-act="f:war:retreat">Retreat</button>`;
    if (h !== shown) { shown = h; hud.innerHTML = h; }
  };

  // ---------- map ----------
  const map = () => {
    const X = (x: number) => 6 + ((x + 96) / 208) * 304;
    let s = '<svg class="turf" viewBox="0 0 316 112" role="img" aria-label="Red Tide influence over each parcel"><rect width="316" height="112" rx="4" fill="#1b3a4a"/><path d="M0 0h316v72q-40 8-79 2t-79 2-79-1-79-1z" fill="#c9ad7c"/><rect y="0" width="316" height="13" fill="#3a4148"/><path d="M0 6.500h316" stroke="#8b8f86" stroke-dasharray="7 6" stroke-width="1"/>'.replace('6.500', '6.5');
    s += `<rect x="${X(16)}" y="50" width="9" height="42" fill="#7c5a3c"/><rect x="${X(4)}" y="88" width="47" height="17" fill="#7c5a3c"/>`;
    g.parcels.forEach((p, i) => {
      const v = Math.round(inf[i]), x = X(p.x0) + 1.5, w = X(p.x1) - X(p.x0) - 3;
      s += `<g><rect x="${x}" y="17" width="${w}" height="50" rx="3" fill="rgba(200,40,34,${(0.06 + v / 125).toFixed(2)})" stroke="${p.owned ? '#63d98d' : 'rgba(20,26,32,.55)'}" stroke-width="${p.owned ? 2 : 1}"/><text x="${x + w / 2}" y="41">${v}%</text><text class="sm" x="${x + w / 2}" y="56">${p.owned ? 'Yours' : 'For sale'}</text></g>`;
      g.buildings.filter((b) => parcelAt(b.x) === i && b.z < 14).forEach((b) => { s += `<circle cx="${X(b.x).toFixed(0)}" cy="${(24 + ((b.z + 56) / 70) * 6).toFixed(0)}" r="2" fill="${DEFS[b.type].legit ? '#fff' : '#eebf62'}"/>`; });
    });
    s += `<g><rect x="${X(98)}" y="21" width="17" height="36" rx="3" fill="${phase === 'won' ? '#1c6a86' : '#8e1c1c'}" stroke="#ffb0a6"/><text class="sm" x="${X(98) + 8.5}" y="43">HQ</text></g>`;
    return s + '</svg>';
  };

  let slow = 0;
  const owned = () => g.parcels.filter((p) => p.owned);
  let hold = 0;
  const measure = () => { const o = owned(); hold = o.reduce((s, p) => s + inf[p.id], 0) / Math.max(1, o.length); hq.flags(inf); };
  measure();

  return {
    id: 'war',
    mods: () => ({ income: phase === 'won' ? 1.08 : 1 - 0.14 * clamp((hold - 30) / 70, 0, 1) }),
    update(dt) {
      calm = Math.max(0, calm - dt);
      if (truce && calm <= 0) { truce = false; g.hooks.toast('The truce with Red Tide has ended.', 'warn'); }
      ev.peace = quiet() || !!job;
      ev.pressure = 0.7 + strength / 400 + hold / 400;
      if ((slow += dt) > 1) {
        // Influence spreads from the clubhouse and is held back by fronts, guards and security offices.
        const per = slow / 60;
        slow = 0;
        for (const p of g.parcels) {
          const cx = (p.x0 + p.x1) / 2, i = p.id;
          let v = phase === 'won' ? -30 : (0.35 + i * 0.16) * (strength / 100) * (truce ? 0.2 : 1);
          const near = Math.max(i > 0 ? inf[i - 1] : 0, i < 5 ? inf[i + 1] : 100);
          if (near > inf[i] && phase === 'war') v += (near - inf[i]) * 0.012;
          v -= g.buildings.filter((b) => DEFS[b.type].legit && b.x >= p.x0 && b.x < p.x1).length * 0.45;
          v -= g.of('security').filter((b) => dist(b.x, b.z, cx, b.z) < g.radius(b)).length * 0.9;
          v -= g.enforcers.filter((e) => e.x >= p.x0 && e.x < p.x1 && e.hurt <= 0).length * 0.3;
          if (!p.owned) v += 0.5;
          shift(i, v * per);
        }
        measure();
      }
      if (grudge > 0 && !job && !quiet() && !ev.rivals.length && (grudge -= dt) <= 0) {
        ev.peace = false;
        ev.extra = 1;
        ev.startRivals();
        g.hooks.toast('Red Tide is hitting back.', 'bad');
      }
      if (job) runJob(dt);
      if (phase === 'war') {
        for (const a of lookout) { a.body.y = 2; a.body.pose = 'idle'; }
        don.body.pose = Math.sin(g.time * 0.2) > 0 ? 'talk' : 'idle';
      }
      hq.update(dt);
    },
    frame(real) { if ((hudT += real) > 0.12) { hudT = 0; drawHud(); } },
    save: () => ({ inf: inf.map((v) => Math.round(v * 10) / 10), phase, strength, calm, truce, demand, wins, feuds, grudge, hit: strength < 80 }),
    load(d) {
      if (!d) return;
      if (job) goHome();
      d.inf?.forEach((v: number, i: number) => (inf[i] = v));
      phase = d.phase ?? 'war'; strength = d.strength ?? 100; calm = d.calm ?? 0; truce = !!d.truce; demand = d.demand ?? 0; wins = d.wins ?? 0; feuds = d.feuds ?? 0; grudge = d.grudge ?? 0;
      const won = phase === 'won';
      hq.show(!!d.hit, won);
      measure();
      lookout.forEach((a) => (a.body.hidden = won));
      don.body.hidden = won;
    },
    panel: {
      title: 'Gang war',
      icon: Swords,
      badge: () => (demand > 0 ? '!' : null),
      html() {
        const st = Math.round(strength), word = st > 75 ? 'Strong' : st > 45 ? 'Shaken' : st > 35 ? 'Weak' : 'Exposed';
        let h = `<div class="box mem foe"><div class="mh">${portrait(don.body.look, '#4a1c1c')}<div><b>${BOSS.name}</b><span>${BOSS.nick}, head of ${BOSS.crew}</span><em class="${phase === 'won' ? 'g' : 'r'}">${phase === 'won' ? 'Driven out' : truce ? 'Truce' : calm > 0 ? 'Paid off' : 'At war with you'}</em></div></div>
          ${phase === 'won' ? '<p class="gnote">The war is over. Shakedowns have stopped and your fronts earn 8% more.</p>' : `<div class="bar2 foe"><span>Strength</span><i><u style="width:${st}%"></u></i><b>${word}</b></div><p class="gnote">With him: ${LIEUTENANTS.slice(0, 2 + Math.round(st / 25)).join(', ')}.</p>`}</div>
          <div class="box"><h4>Red Tide influence</h4>${map()}<p class="gnote">${phase === 'won' ? 'The coast is free of them.' : 'Fronts, enforcers and security offices push it down. High influence on your turf cuts income and draws shakedowns.'}</p></div>`;
        if (phase === 'won') return h;
        const days = calm > 0 ? `${Math.max(1, Math.round(calm / 15))} hours left` : '';
        h += `<div class="box"><h4>Talk</h4>${demand > 0 ? `<p class="y">Corrado demands ${money(demand)} today.</p>` : ''}${days ? `<p class="gnote">No shakedowns. ${days}.</p>` : ''}
          <button data-act="f:war:tribute" data-c="${demand || tributeCost()}" ${calm > 0 ? 'disabled' : ''}>Pay tribute ${money(demand || tributeCost())}, one quiet day</button>
          <button data-act="f:war:truce" data-d="${truceCost()}" ${truce ? 'disabled' : ''}>Agree a truce ${money(truceCost())} dirty, three days</button><p class="gnote">Tribute lets their influence grow. A truce holds it still.</p></div>`;
        const list = g.enforcers;
        h += '<div class="box"><h4>Move on the clubhouse</h4>';
        if (job) h += `<p>${job.stage === 'march' ? 'Your team is on the way.' : job.stage === 'work' ? 'Your team is setting the fire.' : 'The fight is on.'}</p><div class="two"><button data-act="f:war:look">Watch</button><button data-act="f:war:retreat">Call them back</button></div>`;
        else {
          h += list.length ? `<div class="team">${list.map((e, i) => { const p = crew().of(e), ok = ready(e); return `<button data-act="f:war:pick:${i}" class="${picked.has(e) && ok ? 'on' : ''}" ${ok ? '' : 'disabled'} title="${p.name}, level ${p.level}">${portrait(p.look, '#263c50')}<span>${ok ? p.name : p.injury > 0 ? 'Injured' : 'Resting'}</span></button>`; }).join('')}</div>` : '<p class="gnote">Hire enforcers to strike back.</p>';
          const n = chosen().length, boss = st <= 35;
          h += `<div class="two"><button data-act="f:war:sabotage" ${n ? '' : 'disabled'} title="Set fire to the fuel store. Works best at night.">Sabotage</button><button class="go" data-act="f:war:${boss ? 'boss' : 'raid'}" ${n ? '' : 'disabled'}>${boss ? 'Face Corrado' : 'Attack'}</button></div>
            <p class="gnote">${boss ? 'He has two guards left and hits hard. Bring everyone.' : `Expect ${guards()} guards. Each win weakens Corrado until he has to fight you himself.`} ${n} chosen.</p>`;
        }
        return h + `<button data-act="f:war:look">Show the clubhouse</button></div>`;
      },
      act(s) {
        const [k, v] = s.split(':');
        if (k === 'pick') { const e = g.enforcers[Number(v)]; if (e) { if (picked.has(e)) picked.delete(e); else picked.add(e); } }
        else if (k === 'raid' || k === 'sabotage' || k === 'boss') { if (phase === 'war') begin(k); }
        else if (k === 'look') look();
        else if (k === 'retreat') { if (job) { g.hooks.toast('Your team is pulling back.', 'info'); goHome(); } }
        else if (k === 'tribute' && calm <= 0) {
          if (!g.spend(demand || tributeCost(), 0)) return;
          demand = 0; calm = 360;
          shiftAll(3);
          g.sfx.play('bribe');
          g.hooks.toast('Corrado took the money. His crew stays home for a day.', 'good');
        } else if (k === 'truce' && !truce) {
          if (!g.spend(0, truceCost())) return;
          truce = true; calm = 1080; demand = 0;
          g.sfx.play('bribe');
          g.hooks.toast('You have a truce with Red Tide for three days.', 'good');
        }
      },
    },
  };
}
