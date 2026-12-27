import { Anchor, Check, GraduationCap, Lock, Store, Swords, createElement, type IconNode } from 'lucide';
import { career, rank } from '../career';
import type { Feature, ModKey } from '../feature';
import type { Game } from '../game';

type Special = 'cool' | 'heal' | 'process' | 'coast';
interface Skill { id: string; name: string; text: string; cost: number; mods?: Partial<Record<ModKey, number>>; special?: Special }
const BRANCHES: { name: string; icon: IconNode; skills: Skill[] }[] = [
  { name: 'Business', icon: Store, skills: [
    { id: 'b1', name: 'Quick pour', text: 'Fronts serve 15% faster.', cost: 20, mods: { service: 1.15 } },
    { id: 'b2', name: 'Friendly contractor', text: 'Buildings cost 12% less.', cost: 40, mods: { buildCost: 0.88 } },
    { id: 'b3', name: 'Second ledger', text: 'Fronts can wash 20% more.', cost: 70, mods: { launder: 1.2 } },
    { id: 'b4', name: 'Word of mouth', text: 'The coast draws 15% more tourists.', cost: 110, mods: { crowd: 1.15 } },
    { id: 'b5', name: 'Premium prices', text: 'Customers pay 20% more.', cost: 170, mods: { income: 1.2 } },
  ] },
  { name: 'Smuggling', icon: Anchor, skills: [
    { id: 's1', name: 'Strong backs', text: 'Runners move 20% faster.', cost: 20, mods: { runnerSpeed: 1.2 } },
    { id: 's2', name: 'Tuned engine', text: 'Your speedboat is 18% faster.', cost: 40, mods: { boatSpeed: 1.18 } },
    { id: 's3', name: 'Bigger orders', text: 'Night drops carry 30% more crates.', cost: 70, mods: { dropSize: 1.3 } },
    { id: 's4', name: 'Night shift', text: 'Stash houses pack crates 50% faster.', cost: 110, special: 'process' },
    { id: 's5', name: 'Top shelf', text: 'All dirty income rises 25%.', cost: 170, mods: { dirtyIncome: 1.25 } },
  ] },
  { name: 'Muscle', icon: Swords, skills: [
    { id: 'm1', name: 'Heavy hands', text: 'Enforcers hit 25% harder.', cost: 20, mods: { enforcerDamage: 1.25 } },
    { id: 'm2', name: 'Loyal crew', text: 'Wages fall 15%.', cost: 40, mods: { wage: 0.85 } },
    { id: 'm3', name: 'House doctor', text: 'Enforcers recover three times as fast.', cost: 70, special: 'heal' },
    { id: 'm4', name: 'Code of silence', text: 'Crime adds 20% less heat.', cost: 110, mods: { heat: 0.8 } },
    { id: 'm5', name: 'Friends downtown', text: 'Heat falls by an extra 2% a minute.', cost: 170, special: 'cool' },
  ] },
];
const ALL = BRANCHES.flatMap((b) => b.skills);
const ic = (n: IconNode) => { const e = createElement(n); e.setAttribute('class', 'ic'); return e.outerHTML; };

/** Three branches bought in order with reputation. */
export function skills(g: Game): Feature {
  const have = new Set<string>();
  let mods: Partial<Record<ModKey, number>> = {};
  const refresh = () => {
    mods = {};
    for (const s of ALL) if (have.has(s.id)) for (const [k, v] of Object.entries(s.mods ?? {}) as [ModKey, number][]) mods[k] = (mods[k] ?? 1) * v;
  };
  const open = (s: Skill) => { const b = BRANCHES.find((q) => q.skills.includes(s))!.skills, i = b.indexOf(s); return !have.has(s.id) && (i === 0 || have.has(b[i - 1].id)); };
  const special = (s: Special) => ALL.some((q) => q.special === s && have.has(q.id));
  return {
    id: 'skills',
    mods: () => mods,
    update(dt) {
      if (special('cool') && !g.events.raid) g.heat = Math.max(0, g.heat - (2 / 60) * dt);
      if (special('heal')) for (const e of g.enforcers) if (e.down > 0) e.down = Math.max(0.01, e.down - dt * 2); else if (!e.foe) e.hp = Math.min(100, e.hp + dt * 4.4);
      if (special('process') && g.raw > 0 && g.rawCap) g['process'] += dt * 0.5 * g.of('stash').reduce((s, b) => s + b.level, 0);
    },
    save: () => [...have],
    load(d) { have.clear(); if (Array.isArray(d)) for (const s of ALL) if (d.includes(s.id)) have.add(s.id); refresh(); },
    panel: {
      title: 'Skills', icon: GraduationCap,
      badge: () => ALL.filter((s) => open(s) && career.rep >= s.cost).length || null,
      html: () => `<div class="rep"><div><b>${career.rep}</b><span>reputation to spend</span></div><div><b>${rank()}</b><span>${career.earned} earned in total</span></div></div>
        <div class="tree">${BRANCHES.map((b) => `<div><h4>${ic(b.icon)} ${b.name}</h4>${b.skills.map((s) => {
          const own = have.has(s.id), can = open(s), rich = career.rep >= s.cost;
          return `<button class="skill ${own ? 'own' : can ? (rich ? 'can' : '') : 'shut'}" data-act="f:skills:${s.id}" ${own || !can || !rich ? 'disabled' : ''}><b>${s.name}</b><span>${s.text}</span><i>${own ? `${ic(Check)} Learned` : `${can ? '' : ic(Lock)} ${s.cost} reputation`}</i></button>`;
        }).join('')}</div>`).join('')}</div><p class="note">Sales, crates, deliveries, fights, turf and missions all earn reputation.</p>`,
      act(id) {
        const s = ALL.find((q) => q.id === id);
        if (!s || !open(s) || career.rep < s.cost) return;
        career.rep -= s.cost;
        have.add(s.id);
        refresh();
        for (const r of g.runners) r.gait = 2.7 * g.mod('runnerSpeed');
        g.sfx.play('fanfare');
        g.hooks.toast(`Learned ${s.name}. ${s.text}`, 'good');
      },
    },
  };
}
