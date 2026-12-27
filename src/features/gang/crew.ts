import { IdCard } from 'lucide';
import type { Feature } from '../../feature';
import { Enforcer, Runner, type Game } from '../../game';
import type { Look } from '../../people';
import { enforcerLook, runnerLook } from '../../people';
import { clamp, money, pick, rnd } from '../../util';
import './gang.css';

export interface Profile { name: string; nick: string; kind: 'enforcer' | 'runner'; traits: string[]; xp: number; level: number; injury: number; loyalty: number; look: Look; jobs: number; /** Parcel they guard, or -1 to patrol every front. */ post: number }
const FIRST = ['Bruno', 'Jack', 'Marcus', 'Ray', 'Sal', 'Vince', 'Dante', 'Leo', 'Nico', 'Tommy', 'Gus', 'Frank', 'Enzo', 'Carlo', 'Mateo', 'Rico', 'Ivan', 'Paulie', 'Otis', 'Hector', 'Luca', 'Milo', 'Dario', 'Felix'];
const NICK = ['Anchor', 'Knuckles', 'Tides', 'Two-Tone', 'Bricks', 'Sandman', 'Lucky', 'Hook', 'Ledger', 'Bulldog', 'Slim', 'Gator', 'Copper', 'Dice', 'Harbor', 'Smokes', 'Driftwood', 'Pockets', 'Bell', 'Sunday'];
const TRAITS: Record<string, { name: string; tip: string; for: string }> = {
  brawler: { name: 'Brawler', tip: 'Deals 25% more damage', for: 'enforcer' },
  jaw: { name: 'Iron jaw', tip: 'Takes 25% less damage', for: 'enforcer' },
  quiet: { name: 'Quiet', tip: 'Better at sabotage', for: 'enforcer' },
  hothead: { name: 'Hothead', tip: '40% more damage, takes 20% more', for: 'enforcer' },
  quick: { name: 'Quick feet', tip: 'Moves 20% faster', for: 'both' },
  healer: { name: 'Tough hide', tip: 'Recovers from injuries twice as fast', for: 'enforcer' },
  loyal: { name: 'Old friend', tip: 'Never leaves you', for: 'both' },
  learner: { name: 'Fast learner', tip: 'Gains 50% more experience', for: 'both' },
  haggler: { name: 'Haggler', tip: 'Sells packages for 10% more', for: 'runner' },
  ghost: { name: 'Low profile', tip: 'Deliveries raise less heat', for: 'runner' },
};
const MAX = 6, need = (l: number) => 40 + l * 45;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** Head-and-shoulders badge drawn from the same colours as the person in the world. */
export function portrait(l: Look, bg = '#2a3843', cls = '') {
  const s = hex(l.skin), h = hex(l.hair), t = hex(l.torso), hat = hex(l.hatColor);
  const top = l.hat === 'cap' ? `<path d="M13 17q0-11 11-11t11 11z" fill="${hat}"/><path d="M12 17h27l3 2.4H12z" fill="${hat}" stroke="#0004"/>`
    : l.hat === 'bandana' ? `<path d="M13 18q0-12 11-12t11 12q-11-4-22 0z" fill="${hat}"/><path d="M35 16l5 4-4 1z" fill="${hat}"/>`
      : l.hat === 'straw' ? `<path d="M15 14q0-9 9-9t9 9z" fill="#e6cc92"/><ellipse cx="24" cy="14.5" rx="16" ry="2.6" fill="#d8bb7c"/>` : `<path d="M13.5 20q-1-14 10.5-14t10.5 14q-2-7-6-8-7 2-11 0-3 2-4 8z" fill="${h}"/>`;
  return `<svg class="face ${cls}" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${bg}"/><path d="M5 48q1-13 13-15h12q12 2 13 15z" fill="${t}"/>${l.suit ? '<path d="M19 33l5 11 5-11z" fill="#f4f4f4"/><path d="M23 35h2l1 9-2 3-2-3z" fill="#7a1018"/>' : ''}<path d="M19.5 27h9v7q-4.5 4-9 0z" fill="${s}"/><path d="M14 18q0-9 10-9t10 9q0 13-10 15-10-2-10-15z" fill="${s}"/><path d="M24 20l1.6 5h-3z" fill="#0003"/><path d="M20.5 28.5q3.5 1.6 7 0" stroke="#0008" stroke-width="1.2" fill="none"/>${l.glasses ? '<path d="M15.5 18.5h7.5v3.5q-3.5 2-6.5 0zM25 18.5h7.5l-1 3.5q-3 2-6.5 0z" fill="#0c0d10"/><path d="M15 19h18" stroke="#0c0d10"/>' : '<circle cx="20" cy="20" r="1.2" fill="#15110f"/><circle cx="28" cy="20" r="1.2" fill="#15110f"/>'}${top}</svg>`;
}

export class Crew {
  book = new Map<Enforcer | Runner, Profile>();
  private pending: Profile[] = [];
  private was = new Map<Runner, string>();
  private grace = 0;
  constructor(private g: Game) {}

  of(a: Enforcer | Runner) { let p = this.book.get(a); if (!p) this.book.set(a, (p = this.make(a))); return p; }
  haggle(r: Runner) { return (1 + (this.of(r).level - 1) * 0.02) * (this.has(r, 'haggler') ? 1.1 : 1); }
  has(a: Enforcer | Runner, t: string) { return this.of(a).traits.includes(t); }
  delivered(r: Runner) { this.xp(r, 12); if (this.has(r, 'ghost')) this.g.addHeat(-0.2); }
  mood(a: Enforcer | Runner, v: number) { const p = this.of(a); p.loyalty = clamp(p.loyalty + v, 0, 100); }

  private make(a: Enforcer | Runner): Profile {
    const kind = a instanceof Enforcer ? 'enforcer' : 'runner', i = this.pending.findIndex((p) => p.kind === kind);
    if (i >= 0) {
      const p = this.pending.splice(i, 1)[0];
      a.body.look = { ...p.look };
      if (a instanceof Enforcer) a.name = p.name;
      return p;
    }
    const used = new Set([...this.book.values(), ...this.pending].flatMap((p) => [p.name, p.nick]));
    const free = (l: string[]) => { const f = l.filter((n) => !used.has(n)); return pick(f.length ? f : l); };
    const p: Profile = { name: free(FIRST), nick: free(NICK), kind, traits: [this.trait(kind, [])], xp: 0, level: 1, injury: 0, loyalty: 60, look: { ...a.body.look }, jobs: 0, post: -1 };
    if (a instanceof Enforcer) a.name = p.name;
    return p;
  }
  private trait(kind: string, had: string[]) { return pick(Object.keys(TRAITS).filter((k) => !had.includes(k) && (TRAITS[k].for === 'both' || TRAITS[k].for === kind))); }

  xp(a: Enforcer | Runner, v: number) {
    const p = this.of(a);
    if (p.level >= MAX) return;
    p.xp += v * (p.traits.includes('learner') ? 1.5 : 1);
    while (p.level < MAX && p.xp >= need(p.level)) {
      p.xp -= need(p.level);
      p.level++;
      let extra = '';
      if (p.level === 3 || p.level === 5) { const t = this.trait(p.kind, p.traits); p.traits.push(t); extra = ` New trait: ${TRAITS[t].name}.`; }
      this.g.hooks.toast(`${p.name} "${p.nick}" reached level ${p.level}.${extra}`, 'good');
      this.g.sfx.play('hire');
    }
    if (p.level >= MAX) p.xp = 0;
  }
  injure(e: Enforcer, sec: number) {
    const p = this.of(e);
    p.injury = Math.max(p.injury, sec * (p.traits.includes('healer') ? 0.5 : 1));
    this.mood(e, -4);
  }
  payday(paid: boolean) {
    for (const p of this.book.values()) p.loyalty = clamp(paid ? p.loyalty + (p.loyalty < 70 ? 5 : 1) : p.loyalty - 18, 0, 100);
  }

  update(dt: number) {
    const g = this.g, live = new Set<Enforcer | Runner>([...g.enforcers, ...g.runners]);
    for (const a of this.book.keys()) if (!live.has(a)) { this.book.delete(a); this.was.delete(a as Runner); }
    for (const e of g.enforcers) {
      const p = this.of(e), T = p.traits;
      p.injury = Math.max(0, p.injury - dt);
      e.hurt = p.injury;
      e.post = p.post ?? -1;
      e.dmg = (1 + (p.level - 1) * 0.09) * (0.86 + p.loyalty / 430) * (T.includes('brawler') ? 1.25 : 1) * (T.includes('hothead') ? 1.4 : 1);
      e.tough = (1 + (p.level - 1) * 0.08) * (T.includes('jaw') ? 1.33 : 1) * (T.includes('hothead') ? 0.83 : 1);
      e.gait = 1.6 * (T.includes('quick') ? 1.2 : 1) * (p.injury > 0 ? 0.6 : 1);
    }
    const speed = g.mod('runnerSpeed');
    for (const r of g.runners) {
      const p = this.of(r), w = this.was.get(r);
      r.gait = 2.7 * speed * (1 + (p.level - 1) * 0.04) * (p.traits.includes('quick') ? 1.2 : 1);
      if (w !== r.state) { if (w === 'haul' && r.body.carry !== 'crate') this.xp(r, 5); else if (w === 'aboard') this.xp(r, 25); this.was.set(r, r.state); }
    }
    // A save that only restored buildings still gets its crew back.
    if (this.pending.length && (this.grace += dt) > 1) {
      for (const p of [...this.pending]) {
        const at: [number, number] = [rnd(-4, 4) + 20, -12];
        const a = p.kind === 'enforcer' ? new Enforcer(enforcerLook(), ...at, g.nav) : new Runner(runnerLook(), ...at, g.nav);
        g.add(a);
        if (a instanceof Enforcer) g.enforcers.push(a); else g.runners.push(a);
        this.of(a);
      }
      this.pending = [];
    }
  }
  save() { return [...this.g.enforcers, ...this.g.runners].map((a) => this.of(a)).concat(this.pending).map((p) => ({ ...p, traits: [...p.traits], look: { ...p.look } })); }
  load(l: Profile[]) {
    this.book.clear();
    this.pending = (l ?? []).map((p) => ({ ...p, traits: [...p.traits], look: { ...p.look } }));
    this.grace = 0;
    for (const a of [...this.g.enforcers, ...this.g.runners]) this.of(a);
  }
}

const CREWS = new WeakMap<Game, Crew>();
export const crewOf = (g: Game) => CREWS.get(g);

export const traitTags = (p: Profile) => p.traits.map((t) => `<i class="tag" title="${TRAITS[t].tip}">${TRAITS[t].name}</i>`).join('');

export function crew(g: Game): Feature {
  const c = new Crew(g);
  CREWS.set(g, c);
  let hour = g.hour, wait = 0, tab: 'enforcer' | 'runner' = 'enforcer';
  const list = () => (tab === 'enforcer' ? g.enforcers : g.runners) as (Enforcer | Runner)[];
  const leave = (a: Enforcer | Runner) => {
    const p = c.of(a);
    if (a instanceof Enforcer) g.enforcers = g.enforcers.filter((q) => q !== a);
    else g.runners = g.runners.filter((q) => q !== a);
    if (a instanceof Enforcer && a.foe) a.foe = null;
    a.goTo(32, -29.5);
    g.leaving.push(a);
    g.hooks.changed();
    return p;
  };
  return {
    id: 'crew',
    update(dt) {
      if ((wait += dt) > 0.2) { c.update(wait); wait = 0; }
      if (hour < 6 && g.hour >= 6) {
        c.payday(g.clean > 50);
        for (const [a, p] of [...c.book]) if (p.loyalty < 12 && !p.traits.includes('loyal') && !(a instanceof Runner && a.state !== 'idle') && !(a instanceof Enforcer && a.job)) {
          leave(a);
          g.hooks.toast(`${p.name} "${p.nick}" lost faith in you and left.`, 'bad');
        }
      }
      hour = g.hour;
    },
    save: () => c.save(),
    load: (d) => c.load(d),
    panel: {
      title: 'Your crew',
      icon: IdCard,
      badge: () => [...c.book.values()].filter((p) => p.injury > 0 || p.loyalty < 25).length || null,
      html() {
        const n = list();
        let h = `<div class="seg"><button data-act="f:crew:tab:enforcer" class="${tab === 'enforcer' ? 'on' : ''}">Enforcers ${g.enforcers.length}/${g.enforcerCap}</button><button data-act="f:crew:tab:runner" class="${tab === 'runner' ? 'on' : ''}">Runners ${g.runners.length}/${g.runnerCap}</button></div>`;
        if (!n.length) h += `<p class="gnote">You have no ${tab}s yet.</p>`;
        n.forEach((a, i) => {
          const p = c.of(a), nx = need(p.level), hurt = p.injury > 0, hp = a instanceof Enforcer ? Math.round(clamp(a.hp, 0, 100) / 5) * 5 : 0;
          const state = a instanceof Enforcer ? (a.down > 0 ? 'Knocked down' : hurt ? `Injured, ${Math.ceil(p.injury / 5) * 5}s` : a.job ? 'On a job' : a.foe ? 'Fighting' : `Health ${hp}%`)
            : ({ idle: 'Waiting', toPile: 'Going to the pier', haul: 'Hauling a crate', toStash: 'Fetching a package', deliver: 'Delivering', toBoat: 'Going to the skiff', aboard: 'At sea' } as const)[a.state];
          h += `<div class="box mem ${hurt ? 'hurt' : ''}"><div class="mh">${portrait(p.look, tab === 'enforcer' ? '#263c50' : '#2f4335')}<div><b>${p.name} "${p.nick}"</b><span>Level ${p.level}${p.level >= MAX ? ', top level' : ''}</span><em class="${hurt ? 'r' : ''}">${state}</em></div></div>
            <div class="tags">${traitTags(p)}</div>
            <div class="bar2"><span>Experience</span><i><u style="width:${p.level >= MAX ? 100 : Math.round((p.xp / nx) * 100)}%"></u></i></div>
            <div class="bar2 loy"><span>Loyalty</span><i><u style="width:${Math.round(p.loyalty)}%;${p.loyalty < 25 ? 'background:var(--dirty)' : ''}"></u></i></div>
            <div class="two"><button data-act="f:crew:bonus:${i}" data-d="400" ${p.loyalty >= 98 ? 'disabled' : ''}>Bonus $400</button>${tab === 'enforcer' ? (hurt ? `<button data-act="f:crew:doctor:${i}" data-c="350">Doctor $350</button>` : `<button data-act="f:crew:train:${i}" data-c="${300 * p.level}" ${p.level >= MAX ? 'disabled' : ''}>Train ${money(300 * p.level)}</button>`) : ''}<button data-act="f:crew:find:${i}">Find</button></div>${tab === 'enforcer' ? `<div class="posts"><span>Guards</span><button data-act="f:crew:post:${i}:-1" class="${p.post < 0 ? 'on' : ''}" title="Walks between your fronts">All</button>${g.parcels.map((q) => `<button data-act="f:crew:post:${i}:${q.id}" class="${p.post === q.id ? 'on' : ''}" title="Parcel ${q.id + 1} from the west">${q.id + 1}</button>`).join('')}</div>` : ''}</div>`;
        });
        return h + `<button class="go" data-act="f:crew:hire" data-d="${tab === 'enforcer' ? 800 : 500}">Hire ${tab === 'enforcer' ? 'an enforcer for $800' : 'a runner for $500'} dirty</button>`;
      },
      act(s) {
        const [k, v, w] = s.split(':'), a = list()[Number(v)];
        if (k === 'tab') tab = v as typeof tab;
        else if (k === 'hire') { if (tab === 'enforcer') g.hireEnforcer(); else g.hireRunner(); }
        else if (!a) return;
        else if (k === 'bonus') { if (g.spend(0, 400)) { c.mood(a, 18); g.sfx.play('bribe'); } }
        else if (k === 'doctor') { if (g.spend(350, 0)) { c.of(a).injury = 0; (a as Enforcer).hp = 100; g.sfx.play('hire'); } }
        else if (k === 'train') { if (g.spend(300 * c.of(a).level, 0)) c.xp(a, 30); }
        else if (k === 'post') { c.of(a).post = Number(w); a.wait = 0; if (!(a as Enforcer).job && !(a as Enforcer).foe) a.path = []; }
        else if (k === 'find') g.env.goal.set(clamp(a.x, -96, 96), 1, clamp(a.z, -46, 124));
      },
    },
  };
}
