import { Check, Clock, createElement, Scroll, type IconNode } from 'lucide';
import { addRep, career, clock } from '../career';
import type { Feature, ModKey } from '../feature';
import type { Game } from '../game';
import { clamp, money } from '../util';

type Who = 'vince' | 'rosa' | 'marisol' | 'boone';
/** Each contact gives a lasting bonus once they trust you. */
const PEOPLE: Record<Who, { name: string; role: string; short: string; mod: ModKey; k: number; perk: string }> = {
  vince: { name: 'Vince Calabrese', role: 'Retired don', short: 'Vince', mod: 'enforcerDamage', k: 1.15, perk: 'enforcers hit 15% harder' },
  rosa: { name: 'Rosa Delgado', role: 'Harbor clerk', short: 'Rosa', mod: 'dropSize', k: 1.15, perk: 'night drops are 15% bigger' },
  marisol: { name: 'Marisol Vega', role: 'Club promoter', short: 'Marisol', mod: 'crowd', k: 1.1, perk: '10% more tourists' },
  boone: { name: 'Lieutenant Boone', role: 'County police', short: 'Boone', mod: 'heat', k: 0.88, perk: 'crime adds 12% less heat' },
};
const TRUST = 3;

type Count = (key: string) => number;
interface Goal { text: string; n: number; at: (g: Game, d: Count) => number; cash?: boolean }
interface Reward { clean?: number; dirty?: number; rep?: number; heat?: number; trust?: Partial<Record<Who, number>>; runner?: boolean; end?: 'crown' | 'partner' }
interface Choice {
  label: string; detail: string; cost?: { c?: number; d?: number };
  /** Reason the choice is closed right now. */
  block?: (g: Game) => string | null;
  goals: Goal[]; hours?: number;
  /** Consecutive hours a condition must hold. */
  hold?: { text: string; n: number; ok: (g: Game) => boolean };
  fail?: { text: string; when: (g: Game, d: Count) => boolean };
  reward: Reward; after: string;
}
interface Mission { id: string; who: Who; title: string; brief: string; choices: [Choice, Choice] }

const owned = (g: Game) => g.parcels.filter((p) => p.owned).length;
const kinds = (g: Game) => new Set(g.legit().map((b) => b.type)).size;
const crates = (n: number): Goal => ({ text: 'Crates landed', n, at: (_, d) => d('crates') });

const MISSIONS: Mission[] = [
  { id: 'seat', who: 'vince', title: 'A seat at the table', brief: 'You have a strip of sand and a big mouth. Before I put my name behind you, show me you can run an honest till.', choices: [
    { label: 'Prove it with sales', detail: 'Earn $1,500 from customers.', goals: [{ text: 'Customer sales', n: 1500, at: (_, d) => d('sales'), cash: true }], reward: { clean: 1500, rep: 12, trust: { vince: 1 } }, after: 'Honest money. It smells different, no?' },
    { label: 'Buy the seat', detail: 'Send Vince $1,500 now.', cost: { c: 1500 }, goals: [], reward: { rep: 6 }, after: 'Fast. I will remember that you paid instead of worked.' },
  ] },
  { id: 'light', who: 'rosa', title: 'First light on the water', brief: 'I type the patrol schedule, so I know what it misses. A ship passes the buoys at 21:00. Bring in four crates and we can do business.', choices: [
    { label: 'Just get them in', detail: 'Land 4 crates by speedboat or skiff.', goals: [crates(4)], reward: { dirty: 1500, rep: 12, trust: { rosa: 1 } }, after: 'Four on the pier, none in my paperwork.' },
    { label: 'Stay invisible', detail: 'Land 4 crates without being spotted.', goals: [crates(4)], fail: { text: 'The Coast Guard spotted you.', when: (_, d) => d('spotted') > 0 }, reward: { dirty: 3500, rep: 22, trust: { rosa: 2 } }, after: 'Nobody saw a thing. You are careful. I like careful.' },
  ] },
  { id: 'notice', who: 'marisol', title: 'Make them notice', brief: 'One bar is a rumor. I need a scene before I send my people here. Give them variety or give them polish.', choices: [
    { label: 'Offer variety', detail: 'Own three different kinds of front.', goals: [{ text: 'Kinds of front', n: 3, at: kinds }], reward: { clean: 3000, rep: 16, trust: { marisol: 1 } }, after: 'Now there is a reason to stay past lunch.' },
    { label: 'Build one great place', detail: 'Upgrade any front to level 3.', goals: [{ text: 'Best front level', n: 3, at: (g) => Math.max(0, ...g.legit().map((b) => b.level)) }], reward: { clean: 6000, rep: 22, trust: { marisol: 2 } }, after: 'That one is going in the magazines.' },
  ] },
  { id: 'hands', who: 'vince', title: 'Clean hands', brief: 'Dirty money is only paper until it goes through a till. Wash some. Slow and quiet, or fast and loud. It tells me who you are.', choices: [
    { label: 'Slow and quiet', detail: 'Launder $4,000 and never let heat reach 40%.', goals: [{ text: 'Laundered', n: 4000, at: (_, d) => d('washed'), cash: true }], fail: { text: 'Heat reached 40%.', when: (g) => g.heat >= 40 }, reward: { clean: 3000, rep: 24, trust: { vince: 2 } }, after: 'Not a whisper. You will last.' },
    { label: 'Fast and loud', detail: 'Launder $4,000 within 30 hours.', goals: [{ text: 'Laundered', n: 4000, at: (_, d) => d('washed'), cash: true }], hours: 30, reward: { clean: 4500, rep: 18, heat: 6, trust: { vince: 1 } }, after: 'Quick work. Watch who else noticed.' },
  ] },
  { id: 'coffee', who: 'boone', title: "The lieutenant's coffee", brief: 'Nice boardwalk. A shame if someone checked every permit on it. I drink my coffee with $2,500 in the saucer.', choices: [
    { label: 'Pay him', detail: 'Costs $2,500 clean. Heat falls by 20%.', cost: { c: 2500 }, goals: [], reward: { heat: -20, rep: 8, trust: { boone: 2 } }, after: 'Best coffee in the county.' },
    { label: 'Send him away', detail: 'Heat rises by 15%, then keep it under 40% for 12 hours.', goals: [], hold: { text: 'Hours under 40% heat', n: 12, ok: (g) => g.heat < 40 }, reward: { rep: 28, trust: { boone: -1, vince: 1 } }, after: 'You have nerve. Half of it is luck.' },
  ] },
  { id: 'regulars', who: 'rosa', title: 'Regulars', brief: 'Buyers from the marina want packages. A stash house turns crates into stock. Move it as you make it, or hold it back until they beg.', choices: [
    { label: 'Keep it moving', detail: 'Deliver 6 packages.', goals: [{ text: 'Packages delivered', n: 6, at: (_, d) => d('delivery') }], reward: { dirty: 3500, rep: 20, trust: { rosa: 1 } }, after: 'They are asking for you by name.' },
    { label: 'Hold it back', detail: 'Have 8 packages in stock at once.', goals: [{ text: 'Packages in stock', n: 8, at: (g) => g.packs }], reward: { dirty: 6000, rep: 24, trust: { rosa: 1 } }, after: 'They doubled the price by midnight.' },
  ] },
  { id: 'east', who: 'vince', title: 'The east side crew', brief: 'Those kids with bats used to work for me. They will test your doors. You can teach them manners or you can feed them.', choices: [
    { label: 'Teach them manners', detail: 'Knock down 4 rivals with enforcers.', goals: [{ text: 'Rivals beaten', n: 4, at: (_, d) => d('rivals') }], reward: { dirty: 4000, rep: 32, trust: { vince: 2 } }, after: 'They send their regards. And one shoe.' },
    { label: 'Feed them', detail: 'Costs $4,000 dirty. No fight needed.', cost: { d: 4000 }, goals: [], reward: { rep: 10, trust: { vince: -1, marisol: 1 } }, after: 'Peace has a price. They will ask again.' },
  ] },
  { id: 'room', who: 'marisol', title: 'Room to grow', brief: 'My guests are standing in line for the line. Get more coast, or do more with what you have.', choices: [
    { label: 'Buy more coast', detail: 'Own 3 or more turf parcels.', goals: [{ text: 'Turf parcels', n: 3, at: owned }], reward: { clean: 4500, rep: 22, trust: { marisol: 1 } }, after: 'Space. Finally, somewhere to put the band.' },
    { label: 'Improve what you have', detail: 'Buy 3 building upgrades.', goals: [{ text: 'Upgrades bought', n: 3, at: (_, d) => d('upgrade') }], reward: { clean: 7000, rep: 24, trust: { marisol: 1 } }, after: 'Small and sharp. Good taste.' },
  ] },
  { id: 'quiet', who: 'boone', title: 'A quiet week', brief: 'The captain wants an arrest or an empty blotter by Friday. I do not mind which one you give me.', choices: [
    { label: 'Keep the coast quiet', detail: 'Keep heat under 30% for 24 hours in a row.', goals: [], hold: { text: 'Hours under 30% heat', n: 24, ok: (g) => g.heat < 30 }, reward: { clean: 5000, rep: 28, trust: { boone: 1 } }, after: 'Nothing to report. My favorite kind of report.' },
    { label: 'Give him a runner', detail: 'One dock runner is arrested. Heat falls by 40%.', block: (g) => (g.runners.some((r) => r.state !== 'aboard') ? null : 'You have no runner on shore.'), goals: [], reward: { runner: true, heat: -40, rep: 6, trust: { boone: 2, rosa: -2 } }, after: 'He will be out in a year. Probably.' },
  ] },
  { id: 'big', who: 'rosa', title: 'The big night', brief: 'I can lose one page of the patrol log. That is a lot of water with nobody on it. Or bribe the Harbor Master and take your time.', choices: [
    { label: 'Use the missing page', detail: 'Land 12 crates within 48 hours.', goals: [crates(12)], hours: 48, reward: { dirty: 9000, rep: 36, trust: { rosa: 2 } }, after: 'I counted twelve and wrote down zero.' },
    { label: 'Take your time', detail: 'Land 12 crates with no deadline. A Smuggling Pier Dock lets each trip carry more.', goals: [crates(12)], reward: { dirty: 5000, rep: 24, trust: { rosa: 1 } }, after: 'Slow boats still get there.' },
  ] },
  { id: 'opening', who: 'marisol', title: 'Opening night', brief: 'It is time. A real club, lights over the water, my name on the door list. Fill it, or make it bigger than anything in the city.', choices: [
    { label: 'Fill the floor', detail: 'Serve 30 nightclub guests.', goals: [{ text: 'Club guests served', n: 30, at: (_, d) => d('sale:nightclub') }], reward: { clean: 9000, rep: 34, trust: { marisol: 2 } }, after: 'They danced until the staff turned the chairs over.' },
    { label: 'Build it bigger', detail: 'Own a level 2 nightclub.', goals: [{ text: 'Nightclub level', n: 2, at: (g) => Math.max(0, ...g.of('nightclub').map((b) => b.level)) }], reward: { clean: 14000, rep: 34, trust: { marisol: 1 } }, after: 'You can see the lights from the highway.' },
  ] },
  { id: 'debt', who: 'vince', title: "The old man's debt", brief: 'I owe people in the city. Bad people with good suits. Wash enough to settle it, or settle it yourself and own my gratitude.', choices: [
    { label: 'Wash the money', detail: 'Launder $15,000.', goals: [{ text: 'Laundered', n: 15000, at: (_, d) => d('washed'), cash: true }], reward: { clean: 6000, rep: 40, trust: { vince: 1 } }, after: 'The suits went home. First time in ten years I slept.' },
    { label: 'Settle it yourself', detail: 'Costs $12,000 clean.', cost: { c: 12000 }, goals: [], reward: { rep: 46, trust: { vince: 3 } }, after: 'Nobody ever did that for me. Nobody.' },
  ] },
  { id: 'ends', who: 'boone', title: 'Loose ends', brief: 'There is a file on you. Thick one. I can lose it for a price, or you can show the prosecutor there is nothing worth reading.', choices: [
    { label: 'Buy the file', detail: 'Costs $15,000 dirty. Heat falls by 50%. Set a dirty cash reserve under Syndicate to save up.', cost: { d: 15000 }, goals: [], reward: { heat: -50, rep: 24, trust: { boone: 2 } }, after: 'It burned nicely. Good paper.' },
    { label: 'Look respectable', detail: 'Reach 4 stars and keep heat under 40% for 24 hours.', goals: [{ text: 'Beach rating', n: 4, at: (g) => Math.floor(g.rating * 10 + 0.01) / 10 }], hold: { text: 'Hours under 40% heat', n: 24, ok: (g) => g.heat < 40 }, reward: { clean: 12000, rep: 44, trust: { boone: -1, marisol: 1 } }, after: 'The prosecutor asked me for a table reservation.' },
  ] },
  { id: 'don', who: 'vince', title: 'Don of the coast', brief: 'I am tired and you are not. Take the ring and rule alone, or share the coast with the people who built it with you. Choose carefully. This is how they will remember you.', choices: [
    { label: 'Take the ring', detail: 'Own all 6 parcels and hold $150,000 clean.', goals: [{ text: 'Turf parcels', n: 6, at: owned }, { text: 'Clean cash', n: 150000, at: (g) => g.clean, cash: true }], reward: { rep: 100, end: 'crown' }, after: 'Wear it well.' },
    { label: 'Share the coast', detail: 'Own 4 parcels, run 6 fronts and launder $40,000 in total.', goals: [{ text: 'Turf parcels', n: 4, at: owned }, { text: 'Fronts', n: 6, at: (g) => g.legit().length }, { text: 'Laundered in total', n: 40000, at: (g) => g.laundered, cash: true }], reward: { rep: 100, end: 'partner' }, after: 'Smarter than I was.' },
  ] },
];

const ic = (n: IconNode, c = '') => { const e = createElement(n); e.setAttribute('class', `ic ${c}`); return e.outerHTML; };
const face = (w: Who) => `<span class="face ${w}">${PEOPLE[w].name.replace('Lieutenant ', '').split(' ').map((s) => s[0]).join('')}</span>`;

/** Fourteen story missions, offered one at a time by four contacts. */
export function missions(g: Game): Feature {
  let at = 0, pick = -1, since = 0, hold = 0, wait = 20, told = false, check = 0;
  let base: Record<string, number> = {};
  const n: Record<string, number> = {}, trust: Record<Who, number> = { vince: 0, rosa: 0, marisol: 0, boone: 0 };
  let log: { id: string; pick: number }[] = [];
  let mods: Partial<Record<ModKey, number>> = {};
  const add = (k: string, v = 1) => { n[k] = (n[k] ?? 0) + v; };
  const total = (k: string) => (k === 'washed' ? g.laundered : (n[k] ?? 0));
  const d: Count = (k) => total(k) - (base[k] ?? 0);
  g.on('sale', (e) => { add('sales', e.amount); add('sale:' + e.type); });
  g.on('delivery', () => add('delivery'));
  g.on('collect', (e) => add('crates', e.crates));
  g.on('rivalDown', () => add('rivals'));
  g.on('spotted', () => add('spotted'));
  g.on('upgrade', () => add('upgrade'));

  const refresh = () => { mods = {}; for (const w of Object.keys(PEOPLE) as Who[]) if (trust[w] >= TRUST) mods[PEOPLE[w].mod] = PEOPLE[w].k; };
  const cur = () => MISSIONS[at] as Mission | undefined;
  const offered = () => !!cur() && pick < 0 && wait <= 0;
  const val = (q: Goal) => Math.max(0, Math.min(q.n, q.at(g, d)));
  const show = (q: Goal, v = val(q)) => (q.cash ? `${money(Math.floor(v / 10) * 10)} of ${money(q.n)}` : `${Math.floor(v * 10) / 10} of ${q.n}`);
  const left = (c: Choice) => Math.max(0, Math.ceil(c.hours! - (clock(g) - since)));

  const pay = (m: Mission, c: Choice) => {
    const r = c.reward;
    g.clean += r.clean ?? 0;
    g.dirty += r.dirty ?? 0;
    if (r.heat) g.heat = clamp(g.heat + r.heat, 0, 100);
    if (r.runner) { const last = g.runners.filter((q) => q.state !== 'aboard').pop(); if (last) g.fire('runner'); }
    addRep(r.rep ?? 0);
    for (const [w, v] of Object.entries(r.trust ?? {}) as [Who, number][]) {
      const had = trust[w] >= TRUST;
      trust[w] = clamp(trust[w] + v, -5, 9);
      if (!had && trust[w] >= TRUST) g.hooks.toast(`${PEOPLE[w].short} trusts you: ${PEOPLE[w].perk}.`, 'good');
    }
    refresh();
    log.push({ id: m.id, pick });
    at++; pick = -1; wait = 25; told = false; hold = 0;
    g.sfx.play('fanfare');
    g.hooks.toast(`${PEOPLE[m.who].short}: ${c.after}`, 'good');
    g.hooks.changed();
    if (r.end) career.finish?.(r.end);
  };

  const rewards = (r: Reward) => [
    r.clean && `<em class="g">${money(r.clean)} clean</em>`, r.dirty && `<em class="r">${money(r.dirty)} dirty</em>`, r.rep && `<em class="y">${r.rep} reputation</em>`,
    ...(Object.entries(r.trust ?? {}) as [Who, number][]).map(([w, v]) => `<em>${PEOPLE[w].short} ${v > 0 ? '+' : '-'}${Math.abs(v)} trust</em>`),
  ].filter(Boolean).join('');
  const progress = (c: Choice) => [
    ...c.goals.map((q) => { const v = val(q); return `<div class="pr"><span>${q.text}</span><b>${show(q, v)}</b><i style="width:${Math.round((v / q.n) * 100)}%"></i></div>`; }),
    ...(c.hold ? [`<div class="pr"><span>${c.hold.text}</span><b>${Math.floor(hold)} of ${c.hold.n}</b><i style="width:${Math.round((Math.min(hold, c.hold.n) / c.hold.n) * 100)}%"></i></div>`] : []),
  ].join('');

  career.tracker = () => {
    const m = cur();
    if (!m || (pick < 0 && wait > 0)) return '';
    const P = PEOPLE[m.who];
    if (pick < 0) return `<div class="job">${face(m.who)}<div><b>${m.title}</b><p>${P.short} has a job for you.</p></div><button data-act="sheet:missions">Open</button></div>`;
    const c = m.choices[pick];
    return `<div class="job">${face(m.who)}<div><b>${m.title}</b>${c.goals.map((q) => `<p>${q.text}: ${show(q)}</p>`).join('')}${c.hold ? `<p>${c.hold.text}: ${Math.floor(hold)} of ${c.hold.n}</p>` : ''}${c.hours ? `<p class="y">${left(c)} hours left</p>` : ''}</div></div>`;
  };

  return {
    id: 'missions',
    mods: () => mods,
    update(dt) {
      const m = cur();
      if (!m) return;
      if (pick < 0) {
        if (wait > 0) { wait -= dt; return; }
        if (!told) { told = true; g.hooks.toast(`${PEOPLE[m.who].name} has a job for you.`, 'info'); g.sfx.play('alert'); }
        return;
      }
      const c = m.choices[pick];
      if (c.hold) hold = c.hold.ok(g) ? hold + dt / 15 : 0;
      if ((check -= dt) > 0) return;
      check = 0.4;
      const late = !!c.hours && clock(g) - since > c.hours;
      if (c.goals.every((q) => q.at(g, d) >= q.n) && (!c.hold || hold >= c.hold.n) && !c.fail?.when(g, d)) return pay(m, c);
      if (late || c.fail?.when(g, d)) {
        g.hooks.toast(`${m.title} failed. ${late ? 'Time ran out.' : c.fail!.text} ${PEOPLE[m.who].short} will ask again soon.`, 'bad');
        g.sfx.play('deny');
        pick = -1; wait = 60; told = false; hold = 0;
        g.hooks.changed();
      }
    },
    save: () => ({ at, pick, since, hold, wait, base, n, trust, log }),
    load(s) {
      const f = (v: unknown, e = 0) => (Number.isFinite(v) ? (v as number) : e);
      at = clamp(Math.floor(f(s.at)), 0, MISSIONS.length);
      pick = at < MISSIONS.length && (s.pick === 0 || s.pick === 1) ? s.pick : -1;
      since = f(s.since); hold = f(s.hold); wait = f(s.wait, 5);
      base = { ...s.base }; Object.assign(n, s.n);
      for (const w of Object.keys(trust) as Who[]) trust[w] = f(s.trust?.[w]);
      log = Array.isArray(s.log) ? s.log.filter((q: { id: string; pick: number }) => MISSIONS.some((m) => m.id === q?.id && m.choices[q.pick])) : [];
      told = pick < 0 && wait <= 0;
      refresh();
    },
    panel: {
      title: 'Missions', icon: Scroll,
      badge: () => (offered() ? 1 : null),
      html() {
        const m = cur();
        let h = '';
        if (!m) h = `<div class="box"><b>${ic(Check, 'g')} Every mission is done.</b><p>The coast runs on your word now.</p></div>`;
        else if (pick < 0 && wait > 0) h = `<div class="box"><b>No job right now</b><p>Your contacts will call soon.</p></div>`;
        else {
          const P = PEOPLE[m.who];
          h = `<div class="who">${face(m.who)}<div><b>${P.name}</b><span>${P.role}. Mission ${at + 1} of ${MISSIONS.length}</span></div></div><h2>${m.title}</h2><p>${m.brief}</p>`;
          if (pick < 0) h += m.choices.map((c, i) => {
            const no = c.block?.(g);
            return `<div class="box choice"><b>${c.label}</b><p>${c.detail}</p><div class="rw">${rewards(c.reward)}</div><button class="go" data-act="f:missions:${i}" data-c="${c.cost?.c ?? 0}" data-d="${c.cost?.d ?? 0}" ${no ? 'disabled' : ''}>${no ?? (c.cost ? `Pay ${money(c.cost.c ?? c.cost.d!)}${c.cost.d ? ' dirty' : ''}` : 'Choose')}</button></div>`;
          }).join('');
          else { const c = m.choices[pick]; h += `<div class="box"><b>${c.label}</b><p>${c.detail}</p>${progress(c)}${c.hours ? `<p class="y">${ic(Clock)} ${left(c)} hours left</p>` : ''}<div class="rw">${rewards(c.reward)}</div></div><button data-act="f:missions:drop">Choose a different approach</button>`; }
        }
        h += `<h4>Contacts</h4><div class="ppl">${(Object.keys(PEOPLE) as Who[]).map((w) => { const P = PEOPLE[w], ok = trust[w] >= TRUST; return `<div>${face(w)}<div><b>${P.short}</b><span class="${ok ? 'g' : ''}">${ok ? P.perk[0].toUpperCase() + P.perk.slice(1) : `Trust ${trust[w]} of ${TRUST}: ${P.perk}`}</span></div></div>`; }).join('')}</div>`;
        if (log.length) h += `<h4>Finished</h4><div class="log">${[...log].reverse().map((q) => { const z = MISSIONS.find((k) => k.id === q.id)!; return `<div>${ic(Check, 'g')} <b>${z.title}</b><span>${z.choices[q.pick].label}</span></div>`; }).join('')}</div>`;
        return h;
      },
      act(a) {
        const m = cur();
        if (!m) return;
        if (a === 'drop') { if (pick >= 0) { pick = -1; hold = 0; } return; }
        const i = Number(a), c = m.choices[i];
        if (!offered() || !c || c.block?.(g) || !g.spend(c.cost?.c ?? 0, c.cost?.d ?? 0)) return;
        pick = i; since = clock(g); hold = 0; check = 0;
        base = { ...n, washed: g.laundered };
        if (m.id === 'coffee' && i === 1) g.heat = clamp(g.heat + 15, 0, 100);
        if (!c.goals.length && !c.hold) pay(m, c);
      },
    },
  };
}
