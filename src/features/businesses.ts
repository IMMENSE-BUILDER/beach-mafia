import { ClipboardList } from 'lucide';
import type * as THREE from 'three';
import { Agent } from '../agents';
import { DEFS, type BType } from '../buildings';
import type { Feature } from '../feature';
import { LEVEL_MULT, Tourist, type Building, type Game } from '../game';
import { runnerLook, staffLook, touristLook, type Look } from '../people';
import { money, rnd } from '../util';
import './businesses.css';

/** Dirty dollars a minute and heat points a minute for a running workshop, by level. */
const PRINT = [420, 720, 1150], PRINT_HEAT = [0.35, 0.6, 0.9], BATCH = 15;
/** Room bill per guest per game hour, on top of the check-in price. */
const ROOM = 16;
const TOWER = { rivals: [25, 40, 60], raid: [8, 16, 26], heat: [0.88, 0.8, 0.7] };
const SPECIAL: BType[] = ['hotel', 'casino', 'counterfeit', 'lookout'];

const paused = new WeakSet<Building>();
const jackpots = new WeakMap<Building, number>();
/** The rival and raid clocks are private to Events; the tower only reads the first and extends the second. */
interface Clocks { rivalT?: number; raidT?: number }
const clocks = (g: Game) => g.events as unknown as Clocks;

const towerLevel = (g: Game) => { let l = 0; for (const b of g.buildings) if (b.type === 'lookout' && b.level > l) l = b.level; return l; };
const residents = (b: Building) => b.level * 2;
const casinoHeat = (b: Building) => Math.min(2.4, (b.washing / 1000) * 0.3);
const running = (g: Game, b: Building) => g.isOpen(b) && !paused.has(b);
const roughly = (s: number) => Math.max(5, Math.round(s / 5) * 5);
function threat(g: Game) {
  const l = towerLevel(g), c = clocks(g);
  if (!l) return '';
  if (g.events.raid && !g.events.raid.leaving) return 'Raid under way';
  if (g.events.rivals.length) return 'Rivals on the coast';
  if (g.heat >= 75 && c.raidT !== undefined) return `Raid in about ${roughly(c.raidT)}s`;
  if (c.rivalT !== undefined && c.rivalT < TOWER.rivals[l - 1] && g.legit().length) return `Rivals in about ${roughly(c.rivalT)}s`;
  return 'Coast is clear';
}

/** Extra inspector rows for the buildings this feature runs. The row count never changes for a given type. */
export function buildingLines(g: Game, b: Building): [string, string][] {
  const i = b.level - 1;
  switch (b.type) {
    case 'hotel': return [
      ['Rooms taken', `${g.guests(b)} of ${g.rooms(b)}`],
      ['Room income', `${money((g.guests(b) + residents(b)) * ROOM * LEVEL_MULT[i] * g.mod('income') * 4)}/min`],
      ['Now selling', g.checkIn ? 'Rooms' : 'Pool passes']];
    case 'casino': return [['Heat from washing', `+${casinoHeat(b).toFixed(1)}%/min`], ['Jackpots paid', money(jackpots.get(b) ?? 0)]];
    case 'counterfeit': return [
      ['Printing', running(g, b) ? `${money(PRINT[i] * g.mod('dirtyIncome'))}/min` : 'Stopped'],
      ['Heat', running(g, b) ? `+${(PRINT_HEAT[i] * g.mod('heat')).toFixed(1)}%/min` : 'None']];
    case 'lookout': return [
      ['Watch', threat(g)],
      ['Rival warning', `${TOWER.rivals[i]}s ahead`],
      ['Raid delay', `+${TOWER.raid[i]}s`],
      ['Heat gain', `-${Math.round((1 - TOWER.heat[i]) * 100)}%`]];
    default: return [];
  }
}
export const buildingAction = (_g: Game, b: Building) => (b.type === 'counterfeit' ? `<button data-act="f:businesses:toggle:${b.id}">${paused.has(b) ? 'Start printing' : 'Pause printing'}</button>` : '');

/** Runs hotels, casino jackpots, the counterfeit press and the lookout tower. */
export function businesses(g: Game): Feature {
  let crowd = 0, warnedRival = false, warnedRaid = false, roomT = 0, heatT = 0;
  const batch = new Map<number, number>();
  const crews = new Map<Building, { people: Agent[]; model: Building['model'] | null }>();
  const beams = new WeakMap<object, THREE.Object3D | null>();
  const has = (t: BType) => g.buildings.some((b) => b.type === t);
  const top = (b: Building) => b.y + Math.min(4, b.model.height);

  /** Lookouts and printers live in the building, so they need no wages and never walk the coast. */
  const crewLook = (b: Building): Look => {
    if (b.type === 'counterfeit') { const l = staffLook(false); l.torso = l.upperArm = 0x4a5a52; l.hips = l.thigh = l.shin = 0x2c3230; return l; }
    const l = runnerLook(); l.torso = l.upperArm = 0xf0ece0; l.hips = l.thigh = 0xc83a2c; l.shin = l.skin; l.hatColor = 0xc83a2c; l.glasses = true; return l;
  };
  function syncCrews() {
    for (const [b, c] of crews) if (!g.buildings.includes(b)) { for (const a of c.people) g.remove(a); crews.delete(b); }
    for (const b of g.buildings) {
      if (b.type !== 'counterfeit' && b.type !== 'lookout') continue;
      let c = crews.get(b);
      if (!c) crews.set(b, (c = { people: [], model: null }));
      if (c.model === b.model) continue;
      c.model = b.model;
      while (c.people.length < b.level) { const a = new Agent(crewLook(b), b.x, b.z, g.nav); g.add(a); c.people.push(a); }
      c.people.forEach((a, i) => {
        const s = b.model.staff[i % b.model.staff.length], [x, z] = g.local(b, s.x, s.z);
        a.body.x = x; a.body.z = z; a.fixedY = a.body.y = b.y + s.y;
        a.body.ry = s.ry + (b.rot * Math.PI) / 2;
        a.body.pose = b.type === 'counterfeit' ? 'work' : 'idle';
      });
    }
  }

  g.on('sale', (e) => {
    if (e.type !== 'casino' || Math.random() > 0.015) return;
    const open = g.of('casino').filter((b) => g.isOpen(b)), b = open[Math.floor(Math.random() * open.length)];
    if (!b) return;
    const win = Math.min(Math.round(g.clean), Math.round((rnd(1100, 2200) * LEVEL_MULT[b.level - 1]) / 50) * 50);
    if (win <= 0) return;
    g.clean -= win;
    crowd = 90;
    jackpots.set(b, (jackpots.get(b) ?? 0) + win);
    g.hooks.float(b.x, top(b), b.z, '-' + money(win), 'bad');
    g.hooks.toast(`Casino jackpot: ${money(win)} paid out. Word is spreading and more tourists are coming.`, 'warn');
  });
  g.on('raidEnd', () => {
    for (const b of g.of('counterfeit')) {
      if (!running(g, b)) continue;
      const loss = Math.round(Math.min(g.dirty * 0.15, 2000 * b.level));
      g.dirty -= loss;
      b.closed = 60; b.closedWhy = 'Raided';
      g.hooks.toast(`Police found the press running and seized ${money(loss)}.`, 'bad');
      g.hooks.changed();
    }
  });

  function watch() {
    const l = towerLevel(g), c = clocks(g);
    if (!l) return;
    const lead = TOWER.rivals[l - 1];
    if (typeof c.rivalT === 'number') {
      if (g.events.rivals.length || c.rivalT > lead) warnedRival = false;
      else if (!warnedRival && g.legit().some((b) => g.isOpen(b))) {
        warnedRival = true;
        g.hooks.toast(`Lookout: a rival crew will arrive in about ${roughly(c.rivalT)} seconds.`, 'warn');
        g.sfx.play('alert');
      }
    }
    if (typeof c.raidT === 'number' && !g.events.raid) {
      // Events holds this clock at 8 seconds until heat passes 75%, so a longer value here is extra time to react.
      if (g.heat < 75) {
        c.raidT = 8 + TOWER.raid[l - 1];
        if (warnedRaid && g.heat < 72) { warnedRaid = false; g.hooks.toast('Lookout: the police are standing down.', 'good'); }
      } else if (!warnedRaid) {
        warnedRaid = true;
        g.hooks.toast(`Lookout: police are gathering. You have about ${roughly(c.raidT)} seconds.`, 'warn');
        g.sfx.play('alert');
      }
    } else warnedRaid = false;
  }

  function hotels(dt: number) {
    if (!has('hotel')) return;
    if ((roomT += dt) < 15) return;
    roomT = 0;
    for (const b of g.of('hotel')) {
      if (!g.isOpen(b)) continue;
      const pay = Math.round((g.guests(b) + residents(b)) * ROOM * LEVEL_MULT[b.level - 1] * g.mod('income'));
      g.clean += pay;
      b.earned += pay;
      b.sales += (pay * 60) / 40;
      g.emit('sale', { type: 'hotel', amount: pay });
      g.hooks.float(b.x, top(b), b.z, '+' + money(pay), 'clean');
    }
  }

  return {
    id: 'businesses',
    update(dt) {
      crowd = Math.max(0, crowd - dt);
      hotels(dt);
      watch();
      for (const b of g.of('counterfeit')) {
        if (b.closed > 0) { b.closed -= dt; if (b.closed <= 0) { b.closed = 0; g.hooks.toast('Counterfeit Workshop is printing again.', 'info'); g.hooks.changed(); } continue; }
        if (paused.has(b)) continue;
        const t = (batch.get(b.id) ?? 0) + dt;
        if (t < BATCH) { batch.set(b.id, t); continue; }
        batch.set(b.id, t - BATCH);
        g.gainDirty((PRINT[b.level - 1] * BATCH) / 60, b.x, top(b), b.z);
        g.addHeat((PRINT_HEAT[b.level - 1] * BATCH) / 60);
      }
      if ((heatT += dt) >= 10) { let h = 0; for (const b of g.of('casino')) h += casinoHeat(b); if (h > 0) g.addHeat((h * heatT) / 60); heatT = 0; }
      // Guests of a hotel that was sold leave straight away.
      for (const t of g.tourists) if (t.state === 'inside' && t.at && t.wait > 1 && !g.buildings.includes(t.at)) t.wait = 0;
    },
    frame() {
      syncCrews();
      for (const b of g.buildings) {
        if (b.type !== 'lookout') continue;
        let m = beams.get(b.model);
        if (m === undefined) beams.set(b.model, (m = b.model.group.getObjectByName('watchbeam') ?? null));
        if (!m) continue;
        m.children[0].visible = g.env.night > 0.4;
        m.rotation.y = Math.sin(g.time * 0.35 + b.id) * 1.25;
      }
    },
    mods() {
      const l = towerLevel(g);
      return { heat: l ? TOWER.heat[l - 1] : 1, crowd: crowd > 0 ? 1.15 : 1 };
    },
    save() {
      const at = (b: Building) => [b.x, b.z];
      return {
        crowd, roomT,
        paused: g.of('counterfeit').filter((b) => paused.has(b)).map(at),
        batch: g.of('counterfeit').map((b) => [...at(b), batch.get(b.id) ?? 0]),
        guests: g.of('hotel').map((b) => [...at(b), g.guests(b)]),
        jackpots: g.of('casino').map((b) => [...at(b), jackpots.get(b) ?? 0]),
      };
    },
    load(d) {
      if (!d) return;
      const find = (t: BType, p: number[]) => g.of(t).find((b) => Math.abs(b.x - p[0]) < 0.1 && Math.abs(b.z - p[1]) < 0.1);
      crowd = d.crowd ?? 0;
      roomT = d.roomT ?? 0;
      for (const p of d.paused ?? []) { const b = find('counterfeit', p); if (b) paused.add(b); }
      for (const p of d.batch ?? []) { const b = find('counterfeit', p); if (b) batch.set(b.id, p[2]); }
      for (const p of d.jackpots ?? []) { const b = find('casino', p); if (b) jackpots.set(b, p[2]); }
      for (const p of d.guests ?? []) {
        const b = find('hotel', p);
        if (!b) continue;
        const [x, z] = g.local(b, 0, DEFS.hotel.d / 2 + 1);
        for (let i = 0; i < Math.min(p[2], g.rooms(b)); i++) {
          const t = new Tourist(touristLook(), x, z, g.nav);
          t.state = 'inside'; t.at = b; t.body.hidden = true;
          t.wait = ((rnd(7.5, 10) - g.hour + 24) % 24) * 15;
          t.need.rest = 0;
          g.tourists.push(t);
          g.add(t);
        }
      }
    },
    panel: {
      title: 'Operations',
      icon: ClipboardList,
      html() {
        const list = g.buildings.filter((b) => SPECIAL.includes(b.type));
        if (!list.length) return '<p>Hotels, casinos, workshops and lookout towers report here once you build them.</p>';
        return list.map((b) => {
          const rows = buildingLines(g, b).map(([l, v]) => `<div class="ln"><span>${l}</span><b>${v}</b></div>`).join('');
          const full = b.type === 'hotel' ? Math.round((g.guests(b) / g.rooms(b)) * 100) : -1;
          return `<div class="box biz"><h4>${DEFS[b.type].name}<span>${b.closed > 0 ? b.closedWhy : `Level ${b.level}`}</span></h4>${rows}${full >= 0 ? `<div class="meter"><i style="width:${full}%"></i></div>` : ''}${buildingAction(g, b)}</div>`;
        }).join('');
      },
      act(arg) {
        const [k, id] = arg.split(':'), b = g.buildings.find((q) => q.id === Number(id));
        if (k !== 'toggle' || !b) return;
        if (paused.has(b)) paused.delete(b); else paused.add(b);
        g.hooks.changed();
      },
      badge() { const t = threat(g); return t && t !== 'Coast is clear' ? '!' : null; },
    },
  };
}

/** Lines build-card tips up with the hovered card and lets a plain mouse wheel scroll the dock. */
function dockScroll() {
  const place = (e: Event) => {
    const item = (e.target as HTMLElement).closest?.<HTMLElement>('#cards .item'), dock = item?.closest<HTMLElement>('.dock'), box = item?.closest<HTMLElement>('#cards');
    if (!item || !dock || !box) return;
    const r = item.getBoundingClientRect(), d = dock.getBoundingClientRect();
    box.style.setProperty('--tip', `${Math.round(r.left + r.width / 2 - d.left)}px`);
  };
  document.addEventListener('pointerover', place);
  document.addEventListener('focusin', place);
  document.addEventListener('wheel', (e) => {
    const box = (e.target as HTMLElement).closest?.<HTMLElement>('#cards');
    if (box && box.scrollWidth > box.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { box.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
}
dockScroll();
