import { Crown, createElement, Handshake, TrendingDown } from 'lucide';
import '../campaign.css';
import { addRep, career, DIFFICULTY, rank, type EndingId } from '../career';
import { DEFS, TYPES } from '../buildings';
import type { Feature } from '../feature';
import { WAGE, type Game } from '../game';
import { reboot } from '../save';
import { clamp, money } from '../util';

const ENDINGS = {
  crown: { icon: Crown, title: 'Don of the coast', text: 'Every pier light, bar stool and back alley answers to you. Vince hands over his ring and leaves for the hills. The coast is yours alone.' },
  partner: { icon: Handshake, title: 'The quiet partnership', text: 'You sign for the coast with Rosa and Marisol beside you. The money is clean, the police look elsewhere, and nobody has to watch the door.' },
  bankrupt: { icon: TrendingDown, title: 'Bankrupt', text: 'The money has run out and the crew has stopped answering the phone. Vince will cover your debts, but it will cost you 40 reputation.' },
} as const;
const LOAN = 8000, GRACE = 24;

/** Difficulty, reputation, morning autosaves and both endings. */
export function campaign(g: Game): Feature {
  let was = g.hour, owed = false, missed = 0, stuck = 0, warned = false, sales = 0, box: HTMLElement | null = null;
  const legit = TYPES.filter((t) => DEFS[t].legit);

  g.on('sale', (e) => { sales += e.amount; if (sales >= 600) { const n = Math.floor(sales / 600); sales -= n * 600; addRep(n); } });
  g.on('delivery', () => addRep(2));
  g.on('collect', (e) => addRep(e.crates));
  g.on('rivalDown', () => addRep(4));
  g.on('turf', () => addRep(15));
  g.on('place', () => addRep(3));
  g.on('upgrade', (e) => addRep(e.level * 3));
  g.on('day', () => addRep(4));
  g.on('raidEnd', (e) => { if (!e.seized) addRep(10); });

  const close = () => { box?.remove(); box = null; };
  const show = (e: EndingId) => {
    if (box) return;
    const E = ENDINGS[e], svg = createElement(E.icon);
    svg.setAttribute('class', 'ic');
    career.ending = e;
    box = document.createElement('div');
    box.className = `ending ${e}`;
    const stat = (l: string, v: string) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    box.innerHTML = `<div class="glass">${svg.outerHTML}<h2>${E.title}</h2><p>${E.text}</p><dl>${stat('Days', String(g.day))}${stat('Rank', rank())}${stat('Turf', `${g.parcels.filter((p) => p.owned).length} of ${g.parcels.length}`)}${stat('Laundered', money(g.laundered))}${stat('Packages sold', String(g.sold))}${stat('Difficulty', DIFFICULTY[career.difficulty].name)}</dl>
      <div class="two"><button class="go" data-act="f:campaign:keep">${e === 'bankrupt' ? `Take ${money(LOAN)} and keep playing` : 'Keep playing'}</button><button data-act="f:campaign:restart">Start a new game</button></div></div>`;
    document.getElementById('ui')!.append(box);
    g.sfx.play(e === 'bankrupt' ? 'deny' : 'fanfare');
  };
  career.finish = (e) => { if (e !== 'bankrupt') career.won = e; show(e); };

  const wages = () => (g.buildings.reduce((s, b) => s + b.staff.length, 0) * WAGE.clerk + g.runners.length * WAGE.runner + g.enforcers.length * WAGE.enforcer) * g.mod('wage');

  return {
    id: 'campaign',
    mods: () => DIFFICULTY[career.difficulty].mods,
    update(dt) {
      if (g.hour > 5.7 && g.hour < 6) owed = wages() > g.clean;
      if (was < 6 && g.hour >= 6) {
        missed = owed ? missed + 1 : 0;
        owed = false;
        if (missed && missed < 3) g.hooks.toast(`Wages missed ${missed} ${missed === 1 ? 'morning' : 'mornings'} in a row. Three in a row means bankruptcy.`, 'bad');
        if (!career.ending) career.autosave?.();
      }
      was = g.hour;
      // With no fronts and too little to build one, no clean cash can ever come in.
      const dead = !g.buildings.some((b) => DEFS[b.type].legit) && g.clean < Math.min(...legit.map((t) => g.buildCost(t)));
      stuck = dead ? stuck + dt / 15 : 0;
      if (dead && !warned) g.hooks.toast('You have no fronts and cannot afford one. You have a day to find clean cash.', 'bad');
      warned = dead;
      if (!career.ending && (missed >= 3 || stuck >= GRACE)) show('bankrupt');
    },
    frame() { if (box) g.speed = 0; },
    save: () => ({ rep: career.rep, earned: career.earned, won: career.won, ending: career.ending, missed, stuck, sales }),
    load(d) {
      const n = (v: unknown) => (Number.isFinite(v) ? Math.max(0, v as number) : 0);
      career.rep = n(d.rep); career.earned = n(d.earned); missed = n(d.missed); stuck = n(d.stuck); sales = n(d.sales);
      career.won = d.won === 'crown' || d.won === 'partner' ? d.won : null;
      was = g.hour;
      if (d.ending && d.ending in ENDINGS) show(d.ending);
    },
    // Never listed in the strip: the UI only needs this to route the ending buttons.
    act(arg) {
      if (arg === 'restart') return reboot({ fresh: career.difficulty });
      if (career.ending === 'bankrupt') {
        g.clean = Math.max(g.clean, LOAN);
        career.rep = clamp(career.rep - 40, 0, Infinity);
        missed = 0; stuck = 0;
        g.hooks.toast('Vince covered your debts. You lost 40 reputation.', 'warn');
      }
      career.ending = null;
      close();
      g.speed = 1;
      g.hooks.changed();
    },
  };
}
