import { Check, BriefcaseBusiness, Clock, createElement, Medal, type IconNode } from 'lucide';
import { addRep, clock } from '../career';
import { DEFS, type BType } from '../buildings';
import type { Feature } from '../feature';
import type { Game } from '../game';
import { clamp, money, pick, rnd } from '../util';

interface Job { id: number; key: string; title: string; n: number; cash: boolean; hours: number; clean: number; dirty: number; rep: number; from: number | null; end: number }
const MAX = 2;
const ic = (n: IconNode, c = '') => { const e = createElement(n); e.setAttribute('class', `ic ${c}`); return e.outerHTML; };
const round = (v: number, k: number) => Math.max(k, Math.round(v / k) * k);

interface Milestone { id: string; name: string; text: string; n: number; rep: number; cash?: boolean; at(g: Game, c: (k: string) => number): number }
const MILESTONES: Milestone[] = [
  { id: 'guests', name: 'Full house', text: 'Serve 250 customers', n: 250, rep: 15, at: (_, c) => c('guests') },
  { id: 'crates', name: 'Deep water', text: 'Land 40 crates', n: 40, rep: 20, at: (g) => g.collected },
  { id: 'packs', name: 'Door to door', text: 'Deliver 50 packages', n: 50, rep: 20, at: (g) => g.sold },
  { id: 'wash', name: 'Spin cycle', text: 'Launder $50,000', n: 50000, rep: 25, cash: true, at: (g) => g.laundered },
  { id: 'rivals', name: 'Bouncer', text: 'Beat 15 rivals', n: 15, rep: 25, at: (_, c) => c('rivals') },
  { id: 'raid', name: 'Nothing to see here', text: 'End a raid with no crates seized', n: 1, rep: 20, at: (_, c) => c('quiet') },
  { id: 'stars', name: 'Five star coast', text: 'Reach a 4.5 star rating', n: 4.5, rep: 30, at: (g) => Math.floor(g.rating * 10) / 10 },
  { id: 'max', name: 'Nothing but the best', text: 'Own 5 buildings at level 3', n: 5, rep: 30, at: (g) => g.buildings.filter((b) => b.level === 3).length },
  { id: 'jobs', name: 'Reliable', text: 'Finish 10 side jobs', n: 10, rep: 30, at: (_, c) => c('jobs') },
  { id: 'cash', name: 'Rainy day fund', text: 'Hold $250,000 clean', n: 250000, rep: 40, cash: true, at: (g) => g.clean },
  { id: 'days', name: 'Old timer', text: 'Reach day 30', n: 30, rep: 40, at: (g) => g.day },
];

/** Three timed side jobs a day, and long-running milestones that pay reputation. */
export function jobs(g: Game): Feature {
  let list: Job[] = [], next = 1, was = g.hour, check = 0, started = false;
  const n: Record<string, number> = {}, won = new Set<string>();
  const add = (k: string, v = 1) => { n[k] = (n[k] ?? 0) + v; };
  const total = (k: string) => (k === 'washed' ? g.laundered : (n[k] ?? 0));
  g.on('sale', (e) => { add('sales', e.amount); add('sale:' + e.type); add('guests'); });
  g.on('delivery', () => add('delivery'));
  g.on('collect', (e) => add('crates', e.crates));
  g.on('rivalDown', () => add('rivals'));
  g.on('raidEnd', (e) => { if (!e.seized) add('quiet'); });

  const deal = () => {
    const L = g.legit(), size = 1 + Math.min(3, g.day * 0.12 + L.length * 0.15), out: Job[] = [];
    const make = (key: string, title: string, amount: number, hours: number, clean: number, dirty: number, rep: number, cash = false) => out.push({ id: next++, key, title, n: amount, cash, hours, clean, dirty, rep, from: null, end: 0 });
    const sales = round(1800 * size * rnd(0.8, 1.2), 100), wash = round(2200 * size * rnd(0.8, 1.2), 100), crates = Math.round(4 + size * rnd(0.8, 2)), packs = Math.round(4 * size * rnd(0.8, 1.2));
    make('sales', `Earn ${money(sales)} from customers`, sales, 24, round(sales * 0.35, 100), 0, 8, true);
    make('washed', `Launder ${money(wash)}`, wash, 24, round(wash * 0.25, 100), 0, 8, true);
    make('crates', `Land ${crates} crates`, crates, 24, 0, crates * 300, 10);
    if (g.of('stash').length) make('delivery', `Deliver ${packs} packages`, packs, 24, 0, packs * 260, 10);
    if (g.enforcers.length) make('rivals', 'Beat 2 rivals', 2, 36, 0, round(1800 * size, 100), 12);
    if (L.length) {
      const t = pick(L).type as BType, c = Math.round(14 * size), pay = round(c * DEFS[t].price * 0.5, 100);
      make('sale:' + t, `Serve ${c} customers at a ${DEFS[t].name}`, c, 24, pay, 0, 9);
    }
    while (out.length > 3) out.splice(Math.floor(Math.random() * out.length), 1);
    list = [...list.filter((j) => j.from !== null), ...out];
  };
  const done = (j: Job) => clamp(total(j.key) - (j.from ?? total(j.key)), 0, j.n);
  const show = (v: number, m: number, cash?: boolean) => (cash ? `${money(Math.floor(v / 10) * 10)} of ${money(m)}` : `${v} of ${m}`);
  const bar = (l: string, v: number, m: number, cash?: boolean) => `<div class="pr"><span>${l}</span><b>${show(v, m, cash)}</b><i style="width:${Math.round((v / m) * 100)}%"></i></div>`;

  return {
    id: 'jobs',
    update(dt) {
      if (!started) { started = true; if (!list.length) deal(); }
      if (was < 6 && g.hour >= 6) { deal(); g.hooks.toast('New side jobs are available.', 'info'); }
      was = g.hour;
      if ((check -= dt) > 0) return;
      check = 0.5;
      const now = clock(g);
      list = list.filter((j) => {
        if (j.from === null) return true;
        if (done(j) >= j.n) {
          g.clean += j.clean; g.dirty += j.dirty;
          addRep(j.rep); add('jobs');
          g.hooks.toast(`Side job done: ${j.title}. ${j.clean ? `${money(j.clean)} clean` : `${money(j.dirty)} dirty`} paid.`, 'good');
          g.sfx.play('fanfare');
          return false;
        }
        if (now < j.end) return true;
        g.hooks.toast(`Side job expired: ${j.title}.`, 'warn');
        return false;
      });
      for (const m of MILESTONES) if (!won.has(m.id) && m.at(g, total) >= m.n) {
        won.add(m.id);
        addRep(m.rep);
        g.hooks.toast(`Milestone: ${m.name}. ${m.rep} reputation earned.`, 'good');
        g.sfx.play('fanfare');
      }
    },
    save: () => ({ list, next, n, won: [...won] }),
    load(d) {
      const ok = (j: Job) => !!j && typeof j.key === 'string' && typeof j.title === 'string' && [j.id, j.n, j.hours, j.clean, j.dirty, j.rep, j.end].every(Number.isFinite) && j.n > 0 && (j.from === null || Number.isFinite(j.from));
      list = Array.isArray(d.list) ? d.list.filter(ok) : [];
      next = Number(d.next) || list.length + 1;
      Object.assign(n, d.n);
      if (Array.isArray(d.won)) for (const m of MILESTONES) if (d.won.includes(m.id)) won.add(m.id);
      was = g.hour; started = true;
    },
    panel: {
      title: 'Side jobs', icon: BriefcaseBusiness,
      html() {
        const mine = list.filter((j) => j.from !== null), open = list.filter((j) => j.from === null);
        const pay = (j: Job) => `<div class="rw">${j.clean ? `<em class="g">${money(j.clean)} clean</em>` : `<em class="r">${money(j.dirty)} dirty</em>`}<em class="y">${j.rep} reputation</em></div>`;
        return `<h4>In progress: ${mine.length} of ${MAX}</h4>${mine.map((j) => `<div class="box"><b>${j.title}</b>${bar('Progress', done(j), j.n, j.cash)}<p>${ic(Clock)} ${Math.max(0, Math.ceil(j.end - clock(g)))} hours left</p>${pay(j)}</div>`).join('') || '<p class="note">Accept a job to start its clock.</p>'}
          <h4>Available today</h4>${open.map((j) => `<div class="box offer"><div><b>${j.title}</b><p>Within ${j.hours} hours</p>${pay(j)}</div><button class="go" data-act="f:jobs:${j.id}" ${mine.length >= MAX ? 'disabled' : ''}>Accept</button></div>`).join('') || '<p class="note">New jobs arrive at 06:00.</p>'}
          <h4>Milestones: ${won.size} of ${MILESTONES.length}</h4><div class="medals">${MILESTONES.map((m) => won.has(m.id) ? `<div class="ok">${ic(Medal, 'y')}<div><b>${m.name}</b><span>${m.text}</span></div>${ic(Check, 'g')}</div>` : `<div>${ic(Medal)}<div><b>${m.name}</b>${bar(m.text, clamp(Math.floor(m.at(g, total) * 10) / 10, 0, m.n), m.n, m.cash)}</div></div>`).join('')}</div>`;
      },
      act(a) {
        const j = list.find((q) => q.id === Number(a));
        if (!j || j.from !== null || list.filter((q) => q.from !== null).length >= MAX) return;
        j.from = total(j.key);
        j.end = clock(g) + j.hours;
        g.sfx.play('hire');
      },
    },
  };
}
