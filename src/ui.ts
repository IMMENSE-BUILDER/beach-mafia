import {
  Anchor, Banknote, Bell, Beer, Boxes, Building2, Check, createElement, Dumbbell, Flame, Gauge, HandCoins, Landmark, Moon, Pause, PiggyBank, Play, FastForward,
  RotateCw, Settings, Ship, ShieldAlert, Star, Sun, Sunset, Target, TriangleAlert, Trash2, UserPlus, Users, Volume2, VolumeX, WashingMachine, Wrench, X, type IconNode,
} from 'lucide';
import * as THREE from 'three';
import { DEFS, type BType } from './buildings';
import { FEE, HIRE, WAGE, type Building, type Game, type Hooks, type Tone } from './game';
import { buildingAction, buildingLines } from './features/businesses';
import type { Placement } from './placement';
import { BOATHOUSE, BUOY_Z, BW, HEAD, PIER, ROAD, shoreZ, type Parcel } from './layout';
import { U } from './materials';
import { addRep, career, type DifficultyId } from './career';
import { saveMenu, titleHtml, type TitleView } from './menus';
import { begin, eraseSlot, readSlot, reboot, restore, snapshot, takeBoot, writeSlot, type SlotId } from './save';
import { clamp, money } from './util';

const ic = (n: IconNode, c = '') => { const e = createElement(n); e.setAttribute('class', `ic ${c}`); return e.outerHTML; };
type Tab = 'fronts' | 'syndicate' | 'staff' | 'bribes';
const short = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : Math.abs(n) >= 1e5 ? `$${(n / 1e3).toFixed(1)}K` : money(n));

interface Goal { text: string; hint: string; done: (g: Game) => boolean; prog?: (g: Game) => string }
const GOALS: Goal[] = [
  { text: 'Build a Tiki Cocktail Bar', hint: 'Open Legit Fronts, pick the bar, then click the sand.', done: (g) => g.of('tiki').length > 0 },
  { text: 'Hire a dock runner', hint: 'Open Hire Staff. Runners are paid in dirty cash.', done: (g) => g.runners.length > 0 },
  { text: 'Collect a midnight drop', hint: 'Crates fall past the buoys at 21:00. Press B to drive, or send a runner.', done: (g) => g.collected > 0 },
  { text: 'Launder $2,000 of dirty cash', hint: 'Busy fronts wash more. Click a front to set its laundering slider.', done: (g) => g.laundered >= 2000, prog: (g) => `${money(Math.min(2000, g.laundered))} of $2,000` },
  { text: 'Expand your turf', hint: 'Click a Turf For Sale sign on the boardwalk.', done: (g) => g.parcels.filter((p) => p.owned).length > 2 },
  { text: 'Sell 6 VIP packages', hint: 'A stash house turns crates into packages. Runners deliver them.', done: (g) => g.sold >= 6, prog: (g) => `${g.sold} of 6` },
  { text: 'Open a Boardwalk Nightclub', hint: 'It launders large sums after dark.', done: (g) => g.of('nightclub').length > 0 },
  { text: 'Own the whole coast', hint: 'Buy every turf parcel.', done: (g) => g.parcels.every((p) => p.owned), prog: (g) => `${g.parcels.filter((p) => p.owned).length} of ${g.parcels.length} parcels` },
];

export class UI implements Hooks {
  g!: Game;
  pl!: Placement;
  thumbs: Partial<Record<BType, string>> = {};
  private root = document.getElementById('ui')!;
  private tab: Tab | null = 'fronts';
  private sel: Building | null = null;
  private parcel: Parcel | null = null;
  private goal = 0;
  private cache = new Map<string, string>();
  private t = 0;
  private mini!: CanvasRenderingContext2D;
  private base!: HTMLCanvasElement;
  private floats: { el: HTMLElement; p: THREE.Vector3; t: number }[] = [];
  private menu = false;
  private sheet: string | null = null;
  private notice = '';
  /** A destructive action waiting for its confirming click. */
  private armed = '';
  private begun = false;
  onQuality: () => void = () => {};
  onStart: () => void = () => {};

  shell() {
    this.root.innerHTML = `
      <div class="vig"></div><div id="floats"></div>
      <header class="bar glass" hidden>
        <div class="grp">
          <div class="stat" title="Earned from customers and laundering. Buys fronts, turf, clerks and bribes.">${ic(Banknote, 'g')}<div><label>Clean cash</label><b class="g" data-v="clean"></b></div></div>
          <div class="stat" title="Earned from contraband. Buys syndicate buildings, runners and enforcers.">${ic(HandCoins, 'r')}<div><label>Dirty cash</label><b class="r" data-v="dirty"></b></div></div>
          <div class="stat" title="Dirty cash currently being washed per minute.">${ic(WashingMachine, 'b')}<div><label>Laundering</label><b class="b" data-v="wash"></b></div></div>
        </div>
        <div class="logo">Beach Mafia</div>
        <div class="grp">
          <div class="stat heat" title="40% brings auditors. 75% brings a raid.">${ic(Flame, 'h')}<div><label>Heat <em data-v="heatTag"></em></label><div class="gauge"><i id="heatbar"></i><s style="left:40%"></s><s style="left:75%"></s></div></div><b data-v="heat"></b></div>
          <div class="stat" title="Tourists on your coast and your beach rating.">${ic(Users)}<div><label data-v="tour"></label><div class="stars" id="stars"></div></div></div>
          <div class="stat clock"><span id="tod"></span><div><label data-v="day"></label><b data-v="clock"></b></div></div>
          <div class="speeds"><button data-act="speed:0" title="Pause (Space)">${ic(Pause)}</button><button data-act="speed:1" title="Normal speed (1)">${ic(Play)}</button><button data-act="speed:2" title="Double speed (2)">${ic(FastForward)}</button></div>
        </div>
      </header>
      <div id="alert"></div><div id="toasts"></div>
      <section id="goal" class="glass" hidden></section>
      <aside id="inspect" class="glass" hidden></aside>
      <div id="event"></div>
      <section class="mini glass" hidden><canvas width="440" height="380"></canvas>
        <div class="tools"><button data-act="rot:-1" title="Rotate left (Q)">${ic(RotateCw, 'flip')}</button><button data-act="rot:1" title="Rotate right (E)">${ic(RotateCw)}</button><button data-act="mute" id="mute" title="Mute (M)"></button><button data-act="menu" title="Settings">${ic(Settings)}</button></div>
      </section>
      <div id="menu" class="glass" hidden></div>
      <nav id="strip" hidden></nav><aside id="sheet" class="glass" hidden></aside>
      <div id="build" class="hint" hidden></div>
      <footer class="dock" hidden><div id="run"></div><nav class="tabs glass"></nav><div class="cards glass" id="cards"></div></footer>
      <div id="title"><div class="card"><h1>Beach Mafia</h1><p id="load">Building the coast…</p></div></div>`;
    this.root.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (b && !b.hasAttribute('disabled')) this.act(b.dataset.act!); });
    this.root.addEventListener('input', (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.agg && this.sel) { this.sel.agg = Number(i.value); this.live(); }
    });
  }
  ready() {
    const l = document.getElementById('load')!;
    l.outerHTML = '<div id="tbody"></div>';
    this.title('home');
    this.mini = this.root.querySelector<HTMLCanvasElement>('.mini canvas')!.getContext('2d')!;
    this.root.querySelector('.mini canvas')!.addEventListener('pointerdown', (e) => {
      const m = e as PointerEvent, r = (e.target as HTMLElement).getBoundingClientRect();
      if (this.g.crime.piloting) return;
      this.g.env.goal.set(clamp(((m.clientX - r.left) / r.width) * 220 - 110, -96, 96), 1, clamp(((m.clientY - r.top) / r.height) * 190 - 58, -46, 120));
    });
    this.drawBase();
    this.changed();
    const boot = takeBoot();
    if (!boot) return;
    if ('error' in boot) { this.notice = boot.error; this.title('home'); }
    else if ('load' in boot || 'fresh' in boot) {
      if ('load' in boot) this.load(boot.load); else this.fresh(boot.fresh);
      // The page reloaded, so sound has to wait for the next click.
      addEventListener('pointerdown', () => this.g.sfx.start(), { once: true });
    }
  }
  private title(v: TitleView) { this.view = v; this.html('#tbody', titleHtml(v, this.notice, this.armed)); }
  private view: TitleView = 'home';
  private fresh(d: DifficultyId) {
    if (this.begun) return reboot({ fresh: d });
    begin(this.g, d);
    this.start();
  }
  private load(id: SlotId) {
    if (this.begun) return reboot({ load: id });
    const s = readSlot(id);
    if (s.state !== 'ok') { this.notice = s.state === 'bad' ? `${s.why}. Pick another save or start a new game.` : 'That save is empty.'; return this.title('home'); }
    try { this.goal = clamp(Math.round(restore(this.g, s.data)), 0, GOALS.length); }
    catch (e) { console.error(e); return reboot({ error: 'That save could not be opened. Your other saves are not affected.' }); }
    this.start();
    this.toast(`Welcome back. Day ${this.g.day}.`, 'good');
  }
  save(id: SlotId) {
    const ok = writeSlot(id, snapshot(this.g, this.goal));
    this.toast(ok ? (id === 'auto' ? 'Game autosaved.' : `Saved to slot ${id}.`) : 'The browser blocked saving. Free up storage or leave private mode.', ok ? 'good' : 'bad');
  }
  start() {
    this.begun = true;
    career.autosave = () => this.save('auto');
    document.getElementById('title')!.classList.add('off');
    setTimeout(() => document.getElementById('title')?.remove(), 700);
    this.root.querySelectorAll<HTMLElement>('header.bar,.mini,footer,#goal,#strip').forEach((e) => (e.hidden = false));
    this.root.classList.add('in');
    this.onStart();
    this.changed();
  }

  // ---------- actions ----------
  act(a: string) {
    const [k, v] = a.split(':'), g = this.g;
    if (this.begun) g.sfx.play('click');
    if ((['load', 'quit', 'erase'].includes(k) && (this.begun || k === 'erase')) || (k === 'save' && readSlot(v as SlotId).state !== 'empty')) {
      if (this.armed !== a) { this.armed = a; if (!this.begun) this.title(this.view); return this.changed(); }
    }
    this.armed = '';
    switch (k) {
      case 'title': this.notice = ''; this.title(v as TitleView); break;
      case 'new': this.fresh(v as DifficultyId); break;
      case 'load': this.load(v as SlotId); break;
      case 'save': this.save(v as SlotId); break;
      case 'erase': eraseSlot(v as SlotId); if (!this.begun) this.title(this.view); break;
      case 'quit': reboot({ title: true }); break;
      case 'speed': g.speed = Number(v); break;
      case 'rot': g.env.rotate(Number(v)); break;
      case 'mute': g.sfx.setMuted(!g.sfx.muted); break;
      case 'menu': this.menu = !this.menu; break;
      case 'quality': g.env.setQuality(v as 'high'); this.onQuality(); break;
      case 'tab': this.tab = this.tab === v ? null : (v as Tab); this.pl.cancel(); break;
      case 'build': if (this.pl.type === v) this.pl.cancel(); else { this.close(); this.pl.begin(v as BType); } break;
      case 'cancel': this.pl.cancel(); break;
      case 'close': this.close(); break;
      case 'upgrade': if (this.sel) { g.upgrade(this.sel); this.pl.select(this.sel); } break;
      case 'clerk': if (this.sel) g.hireClerk(this.sel); break;
      case 'clerkAny': {
        const b = g.legit().filter((q) => q.staff.length < g.staffCap(q)).sort((x, y) => x.staff.length - y.staff.length || y.queue.length - x.queue.length)[0];
        if (b) g.hireClerk(b); else this.toast(g.legit().length ? 'All staff slots are full. Upgrade a front for more.' : 'Build a front business first.', 'warn');
        break;
      }
      case 'repair': if (this.sel) g.repair(this.sel); break;
      case 'sell': if (this.sel) { const b = this.sel; this.close(); g.demolish(b); } break;
      case 'runner': g.hireRunner(); break;
      case 'enforcer': g.hireEnforcer(); break;
      case 'fire': g.fire(v as 'runner'); break;
      case 'harbor': g.events.bribeHarbor(); break;
      case 'chief': g.events.bribeChief(); break;
      case 'fine': g.events.settleAudit('fine'); break;
      case 'payoff': g.events.settleAudit('bribe'); break;
      case 'wheel': this.wheel(); break;
      case 'dispatch': g.crime.dispatch(); break;
      case 'order': if (!g.crime.bigOrder && g.spend(0, 1500)) { g.crime.bigOrder = true; this.toast('Four extra crates are coming with the next drop.', 'good'); } break;
      case 'reserve': { const o = [0, 2500, 5000, 10000, 25000]; g.reserve = o[(o.indexOf(g.reserve) + 1) % o.length]; break; }
      case 'sheet': { const next = this.sheet === v ? null : v; this.close(); this.sheet = next; break; }
      case 'f': { const f = g.features.find((q) => q.id === v), arg = a.split(':').slice(2).join(':'); if (f?.panel?.act) f.panel.act(arg); else f?.act?.(arg); break; }
      case 'turf': if (this.parcel && g.buyParcel(this.parcel)) this.close(); break;
    }
    this.changed();
  }
  wheel() {
    const c = this.g.crime;
    if (!c.piloting) { this.close(); this.pl.cancel(); }
    c.takeWheel();
    this.changed();
  }
  inspect(b: Building) { this.parcel = null; this.sheet = null; this.sel = b; this.pl.select(b); this.changed(); }
  offer(p: Parcel) { this.close(); this.parcel = p; this.changed(); }
  close() { this.armed = ''; this.sel = null; this.parcel = null; this.menu = false; this.sheet = null; this.pl.select(null); this.changed(); }
  get busy() { return !!(this.sel || this.parcel || this.menu || this.sheet); }

  // ---------- hooks ----------
  toast(msg: string, tone: Tone = 'info') {
    const box = document.getElementById('toasts');
    if (!box) return;
    const e = document.createElement('div');
    e.className = `toast glass ${tone}`;
    e.textContent = msg;
    box.append(e);
    while (box.children.length > 4) box.firstElementChild!.remove();
    setTimeout(() => e.classList.add('out'), 4600);
    setTimeout(() => e.remove(), 5000);
  }
  float(x: number, y: number, z: number, text: string, tone: 'clean' | 'dirty' | 'bad') {
    if (this.floats.length > 26 || !this.root.classList.contains('in')) return;
    const el = document.createElement('span');
    el.className = `fl ${tone}`;
    el.textContent = text;
    document.getElementById('floats')!.append(el);
    this.floats.push({ el, p: new THREE.Vector3(x, y, z), t: 0 });
  }
  /** Rebuilds the panels; live numbers are patched separately so buttons are never replaced mid-click. */
  changed() {
    if (!this.g || !this.pl) return;
    this.html('.tabs', ([['fronts', 'Legit Fronts', Beer], ['syndicate', 'Syndicate', Building2], ['staff', 'Hire Staff', UserPlus], ['bribes', 'Bribes', Landmark]] as const)
      .map(([k, l, i]) => `<button data-act="tab:${k}" class="${this.tab === k ? 'on' : ''}">${ic(i)}<span>${l}</span></button>`).join(''));
    this.html('#cards', this.cards());
    this.root.querySelector<HTMLElement>('#cards')!.hidden = !this.tab || this.g.crime.piloting;
    this.html('#inspect', this.panel());
    this.root.querySelector<HTMLElement>('#inspect')!.hidden = !(this.sel || this.parcel);
    this.html('#menu', `<h3>Settings</h3><label>Graphics quality</label><div class="seg">${(['high', 'medium', 'low'] as const).map((q) => `<button data-act="quality:${q}" class="${this.g.env.quality === q ? 'on' : ''}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div><p>Lower this if the frame rate drops.</p>${this.menu ? saveMenu(this.armed) : ''}`);
    this.root.querySelector<HTMLElement>('#menu')!.hidden = !this.menu;
    this.panels();
    this.html('#mute', ic(this.g.sfx.muted ? VolumeX : Volume2));
    this.live();
  }
  private panels() {
    const list = this.g.features.filter((f) => f.panel);
    this.html('#strip', list.map((f) => { const b = f.panel!.badge?.(); return `<button data-act="sheet:${f.id}" class="${this.sheet === f.id ? 'on' : ''}" title="${f.panel!.title}">${ic(f.panel!.icon)}${b ? `<em>${b}</em>` : ''}</button>`; }).join(''));
    const p = list.find((f) => f.id === this.sheet)?.panel, box = this.root.querySelector<HTMLElement>('#sheet')!;
    box.hidden = !p;
    if (p) this.html('#sheet', `<header><h3>${p.title}</h3><button data-act="close" aria-label="Close">${ic(X)}</button></header><div class="body">${p.html()}</div>`);
  }
  private html(q: string, h: string) {
    if (this.cache.get(q) === h) return;
    this.cache.set(q, h);
    this.root.querySelector(q)!.innerHTML = h;
  }

  private card(act: string, img: string, name: string, cost: string, price: { c?: number; d?: number }, tip: string, on = false) {
    return `<button class="item ${on ? 'on' : ''}" data-act="${act}" data-c="${price.c ?? 0}" data-d="${price.d ?? 0}"><span class="pic">${img}</span><b>${name}</b><i class="${price.d ? 'r' : 'g'}">${cost}</i><span class="tip glass">${tip}</span></button>`;
  }
  private cards() {
    const g = this.g, t = this.tab;
    if (!t) return '';
    if (t === 'fronts' || t === 'syndicate') {
      const list = (Object.keys(DEFS) as BType[]).filter((k) => DEFS[k].legit === (t === 'fronts'));
      let h = list.map((k) => { const D = DEFS[k]; return this.card(`build:${k}`, `<img src="${this.thumbs[k] ?? ''}" alt="">`, D.name, money(g.buildCost(k)) + (D.legit ? '' : ' dirty'), D.legit ? { c: g.buildCost(k) } : { d: g.buildCost(k) }, `${D.blurb} Builds on ${D.zones.map((z) => (z === 'alley' ? 'back alley' : z)).join(', ')}.`, this.pl.type === k); }).join('');
      if (t === 'syndicate') h += this.card('order', ic(Boxes), g.crime.bigOrder ? 'Bigger drop ordered' : 'Order a bigger drop', '$1,500 dirty', { d: 1500 }, 'Adds four crates to the next midnight drop.', g.crime.bigOrder);
      if (t === 'syndicate') h += this.card('reserve', ic(PiggyBank), 'Dirty cash reserve', g.reserve ? money(g.reserve) : 'Off', { d: 0 }, 'Your fronts stop laundering at this amount, so you can save for syndicate buildings. Click to change it.', g.reserve > 0);
      return h;
    }
    if (t === 'staff') {
      const slots = g.legit().reduce((s, b) => s + g.staffCap(b), 0), have = g.legit().reduce((s, b) => s + b.staff.length, 0);
      const row = (act: string, i: IconNode, n: string, c: string, p: { c?: number; d?: number }, tip: string, count: string, fire?: string) => `<div class="hire">${this.card(act, ic(i), n, c, p, tip)}<div class="cnt"><span>${count}</span>${fire ? `<button data-act="fire:${fire}" title="Dismiss one">Dismiss</button>` : ''}</div></div>`;
      return row('clerkAny', Beer, 'Bartender or clerk', money(HIRE.clerk), { c: HIRE.clerk }, `Speeds up service and laundering. Goes to the front that needs help most. Wage ${money(WAGE.clerk)} a day.`, `${have} of ${slots} slots`)
        + row('runner', Anchor, 'Dock runner', money(HIRE.runner) + ' dirty', { d: HIRE.runner }, `Hauls crates, delivers packages and can sail out for drops. Wage ${money(WAGE.runner)} a day.`, `${g.runners.length} of ${g.runnerCap}`, g.runners.length ? 'runner' : '')
        + row('enforcer', Dumbbell, 'Enforcer', money(HIRE.enforcer) + ' dirty', { d: HIRE.enforcer }, `Patrols your turf and fights off rivals. Wage ${money(WAGE.enforcer)} a day.`, `${g.enforcers.length} of ${g.enforcerCap}`, g.enforcers.length ? 'enforcer' : '');
    }
    const hp = Math.round(g.events.harborPrice / 100) * 100, cp = Math.round(g.events.chiefPrice / 100) * 100;
    return this.card('harbor', ic(Ship), 'Harbor Master', money(hp), { c: hp }, 'Slows the Coast Guard and shortens its searchlight for a full day.', g.crime.bribed > 0)
      + this.card('chief', ic(ShieldAlert), 'Police Chief', money(cp), { c: cp }, 'Cuts heat by 35% and calls off an active raid.');
  }

  private panel() {
    const g = this.g;
    if (this.parcel) {
      const p = this.parcel;
      return `<header><h3>Turf for sale</h3><button data-act="close" aria-label="Close">${ic(X)}</button></header><p>Adds beach, boardwalk and back-alley lots along 32 metres of coast.</p><button class="go" data-act="turf" data-c="${p.cost}">Buy for ${money(p.cost)}</button>`;
    }
    const b = this.sel;
    if (!b) return '';
    const D = DEFS[b.type], up = b.level < 3 ? D.upgrade[b.level - 1] : 0;
    const line = (l: string, v: string) => `<div class="ln"><span>${l}</span><b data-v="${v}"></b></div>`;
    let h = `<header><h3>${D.name}</h3><button data-act="close" aria-label="Close">${ic(X)}</button></header>
      <div class="hero"><img src="${this.thumbs[b.type] ?? ''}" alt=""><div><span class="lvl">${[1, 2, 3].map((i) => `<i class="${i <= b.level ? 'on' : ''}"></i>`).join('')} Level ${b.level}</span><em data-v="state"></em></div></div>`;
    if (D.legit) {
      h += `<div class="box">${line('Sales', 'sales')}${line('Earned so far', 'earned')}${line('In line', 'queue')}</div>
        <div class="box"><h4>${ic(WashingMachine)} Laundering</h4><div class="sl"><input type="range" min="0" max="100" value="${b.agg}" data-agg="1" aria-label="Laundering aggression"><b data-v="agg"></b></div><div class="ends"><span>Low</span><span>Balanced</span><span>Aggressive</span></div>${line('Washing', 'rate')}${line('Risk', 'risk')}</div>
        <div class="box"><div class="ln"><span>Staff</span><b data-v="staff"></b></div>${b.staff.length < g.staffCap(b) ? `<button data-act="clerk" data-c="${HIRE.clerk}">Hire staff for ${money(HIRE.clerk)}</button>` : ''}</div>`;
    } else if (b.type === 'stash') h += `<div class="box">${line('Raw crates', 'raw')}${line('Packages ready', 'packs')}${line('Delivered', 'sold')}</div>`;
    else if (b.type === 'dock') h += `<div class="box">${line('Crates on the pier', 'pile')}${line('Boat capacity', 'cap')}${line('Runners', 'run')}</div>`;
    else if (b.type === 'security') h += `<div class="box">${line('Protection radius', 'radius')}${line('Enforcers', 'enf')}</div>`;
    const extra = buildingLines(g, b);
    if (extra.length) h += `<div class="box">${extra.map(([l], i) => line(l, `x${i}`)).join('')}${buildingAction(g, b)}</div>`;
    if (up) h += `<button class="go" data-act="upgrade" data-${D.legit ? 'c' : 'd'}="${up}">Upgrade to level ${b.level + 1}: ${money(up)}${D.legit ? '' : ' dirty'}</button>`;
    h += `<div class="two">${D.legit ? `<button data-act="repair" id="fix">${ic(Wrench)} <span data-v="fix"></span></button>` : ''}<button data-act="sell">${ic(Trash2)} Sell for ${money(D.cost * 0.4)}</button></div>`;
    return h;
  }

  private live() {
    const g = this.g, v: Record<string, string> = {};
    v.clean = short(g.clean); v.dirty = short(g.dirty); v.wash = `${money(g.washRate * (1 - FEE))}/min`; v.heat = `${Math.round(g.heat)}%`;
    v.heatTag = g.events.raid && !g.events.raid.leaving ? 'Raid' : g.heat >= 75 ? 'Raid risk' : g.heat >= 40 ? 'Audit risk' : 'Low';
    v.tour = `${g.tourists.length} tourists`;
    const m = Math.floor((g.hour % 1) * 6) * 10;
    v.clock = `${String(Math.floor(g.hour)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    v.day = `Day ${g.day}`;
    const b = this.sel;
    if (b) {
      const p = g.washPlan(b);
      v.state = b.closed > 0 ? `${b.closedWhy}, ${Math.ceil(b.closed)}s` : b.health < 60 ? `Damaged (${Math.round(b.health)}%)` : 'Open';
      v.sales = `${money(b.sales)}/min`; v.earned = money(b.earned); v.queue = `${b.queue.length} ${b.queue.length === 1 ? 'person' : 'people'}`;
      v.agg = `${b.agg}%`; v.rate = `${money(b.washing)}/min${g.dirty <= 0.5 ? ' (no dirty cash)' : g.dirty <= g.reserve ? ' (reserve)' : ''}`;
      v.risk = p.excess < 0.02 ? 'None' : p.excess < 0.5 ? 'Medium' : 'High';
      v.staff = `${b.staff.length} of ${g.staffCap(b)}`;
      v.raw = `${g.raw} of ${g.rawCap}`; v.packs = String(g.packs); v.sold = String(g.sold); v.pile = `${g.pile} of ${g.pileCap}`; v.cap = `${g.crime.capacity} crates`; v.run = `${g.runners.length} of ${g.runnerCap}`;
      buildingLines(g, b).forEach(([, t], i) => (v[`x${i}`] = t));
      v.radius = `${g.radius(b)} m`; v.enf = `${g.enforcers.length} of ${g.enforcerCap}`;
      v.fix = b.health >= 99.5 ? 'No repairs needed' : `Repair for ${money(g.repairCost(b))}`;
      const fix = document.getElementById('fix') as HTMLButtonElement | null;
      if (fix) fix.disabled = b.health >= 99.5;
    }
    this.root.querySelectorAll<HTMLElement>('[data-v]').forEach((e) => { const t = v[e.dataset.v!]; if (t !== undefined && e.textContent !== t) e.textContent = t; });
    this.root.querySelectorAll<HTMLElement>('[data-c],[data-d]').forEach((e) => e.classList.toggle('poor', g.clean < Number(e.dataset.c ?? 0) || g.dirty < Number(e.dataset.d ?? 0)));
    this.root.querySelectorAll<HTMLElement>('.speeds button').forEach((e, i) => e.classList.toggle('on', g.speed === i));
    const hb = document.getElementById('heatbar')!;
    hb.style.width = `${g.heat}%`;
    this.root.querySelector('.heat')!.classList.toggle('hot', g.heat >= 75);
    this.html('#stars', [1, 2, 3, 4, 5].map((i) => { const f = clamp(g.rating - i + 1, 0, 1); return `<span class="st">${ic(Star)}<i style="width:${Math.round(f * 4) * 25}%">${ic(Star)}</i></span>`; }).join(''));
    this.html('#tod', ic(g.hour >= 17 && g.hour < 20 ? Sunset : g.isNight ? Moon : Sun, g.isNight ? 'b' : 'y'));
  }

  private context() {
    const g = this.g, c = g.crime, a = g.events.alert, au = g.events.audit;
    this.html('#alert', a ? `<div class="alarm">${ic(TriangleAlert)}<div><b>${a.text}</b><span>${a.sub}</span></div>${ic(TriangleAlert)}</div>` : '');
    this.html('#event', au ? `<div class="glass ev"><h3>${ic(ShieldAlert)} Tax and health audit</h3><p>${au.arrived ? `${DEFS[au.b.type].name} is closed until the inspectors finish.` : `Inspectors are walking to your ${DEFS[au.b.type].name}.`}</p><button data-act="fine" data-c="${au.fine}">Pay fine ${money(au.fine)}</button><button data-act="payoff" data-c="${au.bribe}">Bribe ${money(au.bribe)}</button></div>`
      : g.events.raid && !g.events.raid.leaving ? `<div class="glass ev"><h3>${ic(ShieldAlert)} Raid in progress</h3><p>Crates on the pier are exposed. Crates in a stash house are safe.</p><button data-act="chief" data-c="${Math.round(g.events.chiefPrice)}">Bribe the chief ${money(g.events.chiefPrice)}</button></div>` : '');
    let run = '';
    if (c.piloting) run = `<div class="glass boat"><div>${ic(Ship)}<b>${c.boat.cargo} of ${c.capacity} crates</b><span>${c.crates.length} still floating</span></div><div class="spd">${ic(Gauge)}<b data-kn></b></div><button data-act="wheel">Dock boat</button></div>`;
    else if (c.crates.length || c.crew) run = `<div class="glass launch"><div>${ic(Bell)}<b>${c.crates.length ? `${c.crates.length} crates offshore` : 'Runner returning'}</b><span>${c.crew ? `Skiff carrying ${c.skiffCrates}` : 'They sink at dawn'}</span></div>${c.crates.length ? `<button class="go pulse" data-act="wheel">Launch speedboat</button>` : ''}${c.canDispatch ? '<button data-act="dispatch">Send a runner</button>' : ''}</div>`;
    this.html('#run', run);
    const kn = this.root.querySelector('[data-kn]');
    if (kn) kn.textContent = `${Math.round(Math.abs(c.boat.v) * 1.94)} kn`;
    this.html('#build', this.pl.type ? `<div class="glass"><b>${DEFS[this.pl.type].name}</b><span class="${this.pl.why ? 'r' : 'g'}">${this.pl.why ?? 'Click to build'}</span><button data-act="cancel">${ic(X)} Cancel</button></div>` : '');
    this.root.querySelector<HTMLElement>('#build')!.hidden = !this.pl.type;
    while (this.goal < GOALS.length && GOALS[this.goal].done(g)) { this.toast(`Objective complete: ${GOALS[this.goal].text}`, 'good'); g.sfx.play('fanfare'); addRep(6); this.goal++; }
    const q = GOALS[this.goal];
    this.html('#goal', (q ? `<h4>${ic(Target)} Objective ${this.goal + 1} of ${GOALS.length}</h4><b>${q.text}</b><p>${q.hint}</p>${q.prog ? `<em>${q.prog(g)}</em>` : ''}<div class="steps">${GOALS.map((_, i) => `<i class="${i < this.goal ? 'ok' : i === this.goal ? 'now' : ''}"></i>`).join('')}</div>`
      : `<h4>${ic(Check)} Don of the coast</h4><p>Every objective is done. The coast is yours.</p>`) + (career.tracker?.() ?? ''));
    const box = this.root.querySelector<HTMLElement>('#goal')!;
    this.root.querySelector<HTMLElement>('#event')!.style.top = `${box.offsetTop + box.offsetHeight + 10}px`;
  }

  // ---------- minimap ----------
  private drawBase() {
    const c = (this.base = document.createElement('canvas'));
    c.width = 440; c.height = 380;
    const x = c.getContext('2d')!;
    x.scale(2, 2);
    x.translate(110, 58);
    const sea = x.createLinearGradient(0, 20, 0, 132);
    sea.addColorStop(0, '#2f8f96'); sea.addColorStop(0.4, '#175468'); sea.addColorStop(1, '#0d3044');
    x.fillStyle = sea; x.fillRect(-110, -58, 220, 190);
    x.fillStyle = '#c9ac7c'; x.beginPath(); x.moveTo(-110, -58); x.lineTo(110, -58);
    for (let i = 110; i >= -110; i -= 2) x.lineTo(i, shoreZ(i));
    x.fill();
    x.fillStyle = '#7a7568'; x.fillRect(-110, -58, 220, 16);
    x.fillStyle = '#3b3f46'; x.fillRect(-110, ROAD.z0, 220, ROAD.z1 - ROAD.z0);
    x.fillStyle = '#8a6243'; x.fillRect(-110, BW.z0, 220, BW.z1 - BW.z0); x.fillRect(PIER.x0, PIER.z0, 6, 46); x.fillRect(HEAD.x0, HEAD.z0, 32, 20);
    x.fillStyle = '#c8cfd0'; x.fillRect(BOATHOUSE.x - 4, BOATHOUSE.z - 4, 8, 8);
    x.strokeStyle = 'rgba(255,255,255,.3)'; x.setLineDash([3, 3]); x.lineWidth = 0.7; x.beginPath(); x.moveTo(-110, BUOY_Z + 2); x.lineTo(110, BUOY_Z + 2); x.stroke();
  }
  private drawMini() {
    const c = this.mini, g = this.g;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(this.base, 0, 0);
    c.fillStyle = `rgba(6,12,30,${g.env.night * 0.45})`;
    c.fillRect(0, 0, 440, 380);
    c.setTransform(2, 0, 0, 2, 220, 116);
    for (const p of g.parcels) if (!p.owned) { c.fillStyle = 'rgba(120,20,16,.42)'; c.fillRect(p.x0, -58, 32, 72); }
    for (const b of g.buildings) { c.fillStyle = b.closed > 0 ? '#ff5a48' : DEFS[b.type].legit ? '#6dffa8' : '#ffb14a'; c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d); }
    const dot = (x: number, z: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); };
    for (const t of g.tourists) dot(t.x, t.z, 0.8, 'rgba(255,255,255,.75)');
    for (const r of g.runners) dot(r.x, r.z, 1.5, '#ffc24a');
    for (const e of g.enforcers) dot(e.x, e.z, 1.6, '#58b4ff');
    for (const r of g.events.rivals) dot(r.x, r.z, 2, '#ff3a30');
    if (g.events.raid) for (const k of g.events.raid.cops) dot(k.x, k.z, 1.6, '#5a7aff');
    for (const k of g.crime.crates) dot(k.x, k.z, 2.2, '#ffa030');
    dot(g.crime.boat.x, g.crime.boat.z, 2.4, '#ffffff');
    const u = g.crime.guard;
    if (g.crime.guard.m.visible) {
      const p = U.uBeamPos.value, d = U.uBeamDir.value, L = U.uBeam.value.y, a = Math.atan2(d.y, d.x);
      if (U.uBeam.value.z > 0.2) { c.fillStyle = 'rgba(200,230,255,.4)'; c.beginPath(); c.moveTo(p.x, p.z); c.arc(p.x, p.z, L, a - 0.2, a + 0.2); c.fill(); }
      dot(u.x, u.z, 2.8, Math.sin(g.time * 8) > 0 ? '#ff4a40' : '#4a80ff');
    }
    const e = g.env, h = e.view / 2, w = (h * innerWidth) / innerHeight, s = Math.sin(e.azimuth), k = Math.cos(e.azimuth), dp = h / 0.5774;
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1; c.beginPath();
    for (const [a, b] of [[-w, -dp], [w, -dp], [w, dp], [-w, dp]]) c.lineTo(e.target.x + a * k + b * s, e.target.z - a * s + b * k);
    c.closePath(); c.stroke();
  }

  update(dt: number) {
    const cam = this.g.env.camera, v = new THREE.Vector3();
    this.floats = this.floats.filter((f) => {
      f.t += dt;
      if (f.t > 1.7) { f.el.remove(); return false; }
      v.copy(f.p).project(cam);
      f.el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight - f.t * 32}px) translate(-50%,-50%)`;
      f.el.style.opacity = String(Math.min(1, (1.7 - f.t) * 2));
      return true;
    });
    if ((this.t += dt) < 0.12) return;
    this.t = 0;
    if (this.sel && !this.g.buildings.includes(this.sel)) this.close();
    this.context();
    this.panels();
    this.live();
    this.drawMini();
  }
}
