import { ChartLine } from 'lucide';
import type { Feature } from '../../feature';
import type { Game, Runner } from '../../game';
import { clamp, money, pick, rnd } from '../../util';
import { crewOf } from './crew';
import './gang.css';

interface Good { id: string; name: string; base: number; share: number; swing: number; heat: number; color: string; unit: string }
/** Shares weight what a crate turns into, so an untouched market averages close to $900 a package. */
export const GOODS: Good[] = [
  { id: 'cigars', name: 'Cuban cigars', base: 620, share: 0.3, swing: 0.1, heat: 0.4, color: '#c98f5a', unit: 'boxes' },
  { id: 'rum', name: 'Bootleg rum', base: 800, share: 0.28, swing: 0.13, heat: 0.5, color: '#e2a648', unit: 'cases' },
  { id: 'watches', name: 'Fake watches', base: 1000, share: 0.24, swing: 0.16, heat: 0.6, color: '#74c4ec', unit: 'rolls' },
  { id: 'papers', name: 'Forged passports', base: 1250, share: 0.08, swing: 0.2, heat: 1.1, color: '#b79bea', unit: 'sets' },
  { id: 'gems', name: 'Uncut gems', base: 1700, share: 0.1, swing: 0.26, heat: 0.9, color: '#63d98d', unit: 'pouches' },
];
const NEWS_UP = ['A buyer from Miami wants {n}.', 'Customs seized a shipment of {n}. Supply is short.', 'The marina crowd is asking for {n}.'];
const NEWS_DOWN = ['A rival boat flooded the coast with {n}.', 'Police are watching anyone who buys {n}.', 'Buyers say the last batch of {n} was poor.'];

interface Line { stock: number; hold: boolean; trend: number; glut: number; paid: number; hist: number[] }
const BULK = 0.75, MARKUP = 1.12;

export function market(g: Game): Feature {
  const L: Line[] = GOODS.map(() => ({ stock: 0, hold: false, trend: 1, glut: 0, paid: 0, hist: [] }));
  const carrying = new Map<Runner, number>();
  let focus = -1, news = 'Prices change every morning and drop as you sell.', earned = 0;
  const price = (i: number) => Math.round((GOODS[i].base * L[i].trend * (1 - L[i].glut)) / 10) * 10;
  const total = () => L.reduce((s, l) => s + l.stock, 0);
  const cap = () => g.of('stash').reduce((s, b) => s + 10 + b.level * 10, 0);
  /** A buyer who wants several of one thing before a deadline and pays above the market. */
  let order: { i: number; n: number; pay: number; day: number } | null = null, filled = 0;
  const newOrder = () => {
    const i = Math.floor(rnd(GOODS.length)), n = Math.max(2, Math.round(rnd(2, 5) * (GOODS[i].base > 1100 ? 0.7 : 1)));
    order = { i, n, pay: Math.round((n * GOODS[i].base * rnd(1.35, 1.7)) / 50) * 50, day: g.day + 2 };
    g.hooks.toast(`A buyer wants ${n} ${GOODS[i].unit} of ${GOODS[i].name.replace('Cuban ', '').toLowerCase()} by day ${order.day}. See Black market.`, 'info');
  };
  const seedHistory = () => L.forEach((l, i) => { l.hist = Array.from({ length: 7 }, () => Math.round(GOODS[i].base * (1 + rnd(-GOODS[i].swing, GOODS[i].swing) * 0.7))); l.hist.push(price(i)); });
  seedHistory();

  const draw = () => {
    if (focus >= 0 && Math.random() < 0.45) return focus;
    let r = Math.random();
    for (let i = 0; i < GOODS.length; i++) if ((r -= GOODS[i].share) <= 0) return i;
    return 0;
  };
  /** The game counts packages; this decides what is inside them. */
  const sync = () => {
    let n = total();
    while (n < g.packs) { L[draw()].stock++; n++; }
    while (n > g.packs) { const i = L.findIndex((l) => l.stock > 0); if (i < 0) break; L[i].stock--; n--; }
  };
  g.dealer = {
    ready: () => { sync(); return L.reduce((s, l) => s + (l.hold ? 0 : l.stock), 0); },
    take: (r) => {
      let best = -1;
      L.forEach((l, i) => { if (l.stock > 0 && !l.hold && (best < 0 || price(i) / GOODS[i].base > price(best) / GOODS[best].base)) best = i; });
      if (best < 0) best = L.findIndex((l) => l.stock > 0);
      if (best >= 0) { L[best].stock--; carrying.set(r, best); }
    },
    sell: (r) => {
      const i = carrying.get(r) ?? 0, p = Math.round(price(i) * (crewOf(g)?.haggle(r) ?? 1));
      carrying.delete(r);
      L[i].glut = clamp(L[i].glut + 0.03, 0, 0.6);
      earned += p;
      crewOf(g)?.delivered(r);
      return p;
    },
    back: (r) => { const i = carrying.get(r); if (i !== undefined) L[i].stock++; carrying.delete(r); },
  };

  g.on('day', () => {
    GOODS.forEach((q, i) => { const l = L[i]; l.trend = clamp(1 + (l.trend - 1) * 0.6 + rnd(-q.swing, q.swing), 0.5, 1.9); });
    if (Math.random() < 0.6) {
      const i = Math.floor(rnd(GOODS.length)), up = Math.random() < 0.55;
      L[i].trend = clamp(L[i].trend * (up ? rnd(1.25, 1.5) : rnd(0.6, 0.78)), 0.5, 1.9);
      news = pick(up ? NEWS_UP : NEWS_DOWN).replace('{n}', GOODS[i].name.toLowerCase().replace('cuban', 'Cuban'));
      if (total() > 0) g.hooks.toast(news, up ? 'good' : 'warn');
    } else news = 'A quiet day on the market.';
    if (order && g.day > order.day) { order = null; g.hooks.toast('The special order expired.', 'info'); }
    if (!order && g.of('stash').length && Math.random() < 0.6) newOrder();
    L.forEach((l, i) => { l.hist.push(price(i)); if (l.hist.length > 8) l.hist.shift(); });
  });

  const sellOut = (i: number, n: number) => {
    sync();
    n = Math.min(n, L[i].stock);
    if (!n) return;
    let sum = 0;
    for (let k = 0; k < n; k++) { sum += price(i) * BULK; L[i].glut = clamp(L[i].glut + 0.045, 0, 0.6); }
    L[i].stock -= n;
    g.packs -= n;
    g.sold += n;
    sum = Math.round(sum * g.mod('dirtyIncome'));
    g.dirty += sum;
    earned += sum;
    g.addHeat(GOODS[i].heat * n);
    g.emit('delivery', { amount: sum });
    g.sfx.play('dirty');
    g.hooks.toast(`The fence paid ${money(sum)} for ${n} ${GOODS[i].unit}.`, 'good');
  };

  const spark = (l: Line, now: number, c: string) => {
    const h = [...l.hist.slice(-7), now], lo = Math.min(...h) * 0.97, hi = Math.max(...h) * 1.03;
    const pts = h.map((v, i) => `${(i * 9 + 2).toFixed(0)},${(24 - ((v - lo) / (hi - lo || 1)) * 21).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 68 26" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="65" cy="${pts.split(',').pop()}" r="2.4" fill="${c}"/></svg>`;
  };

  return {
    id: 'market',
    update(dt) {
      for (const l of L) l.glut *= Math.exp(-dt / 260);
      for (const r of carrying.keys()) if (r.state !== 'deliver') carrying.delete(r);
      sync();
    },
    save: () => ({ L: L.map((l) => ({ ...l })), focus, news, earned, order, filled }),
    load(d) {
      if (!d) return;
      d.L?.forEach((s: Line, i: number) => { if (L[i]) Object.assign(L[i], s, { hist: [...s.hist] }); });
      focus = d.focus ?? -1; news = d.news ?? news; earned = d.earned ?? 0; order = d.order ?? null; filled = d.filled ?? 0;
    },
    panel: {
      title: 'Black market',
      icon: ChartLine,
      badge: () => ((order && L[order.i].stock >= order.n) || L.some((l) => l.hold && l.stock > 0 && l.trend * (1 - l.glut) > 1.3) ? '!' : null),
      html() {
        const st = g.of('stash').length;
        let h = `<div class="box"><div class="ln"><span>Packages in stock</span><b>${total()} of ${cap()}</b></div><div class="ln"><span>Earned from sales</span><b class="r">${money(earned)}</b></div><p class="gnote">${news}</p></div>`;
        if (!st) h += '<p class="gnote">Build a stash house to turn crates into packages and to store goods.</p>';
        if (order) {
          const q = GOODS[order.i], have = L[order.i].stock;
          h += `<div class="box good" style="--c:var(--gold)"><h4>Special order, by day ${order.day}</h4><div class="ln"><span>${order.n} ${q.unit}, ${q.name}</span><b class="r">${money(order.pay)}</b></div><button class="go" data-act="f:market:fill" ${have >= order.n ? '' : 'disabled'}>${have >= order.n ? 'Hand them over' : `You have ${have} of ${order.n}`}</button></div>`;
        }
        GOODS.forEach((q, i) => {
          const l = L[i], p = price(i), k = Math.round((p / q.base - 1) * 100), buy = Math.round((p * MARKUP) / 10) * 10;
          h += `<div class="box good" style="--c:${q.color}"><div class="gh"><b>${q.name}</b>${spark(l, p, q.color)}<div class="gp"><b>${money(p)}</b><em class="${k >= 0 ? 'g' : 'r'}">${k >= 0 ? '+' : ''}${k}%</em></div></div>
            <div class="ln"><span>In stock</span><b>${l.stock}</b></div>
            <div class="four"><button data-act="f:market:hold:${i}" class="${l.hold ? '' : 'on'}" title="Runners deliver this at full price unless you hold it">${l.hold ? 'On hold' : 'Runners sell'}</button><button data-act="f:market:sell:${i}:1" ${l.stock ? '' : 'disabled'} title="Sell to a fence now at 75% of the price">Fence 1</button><button data-act="f:market:sell:${i}:99" ${l.stock ? '' : 'disabled'}>All</button><button data-act="f:market:buy:${i}" data-d="${buy}" ${st ? '' : 'disabled'}>Buy ${money(buy)}</button></div></div>`;
        });
        return h + `<div class="box"><h4>Ask smugglers for more of</h4><div class="chips"><button data-act="f:market:focus:-1" class="${focus < 0 ? 'on' : ''}">Anything</button>${GOODS.map((q, i) => `<button data-act="f:market:focus:${i}" class="${focus === i ? 'on' : ''}">${q.name}</button>`).join('')}</div></div>`;
      },
      act(a) {
        const [k, s, n] = a.split(':'), i = Number(s);
        if (k === 'hold') L[i].hold = !L[i].hold;
        else if (k === 'sell') sellOut(i, Number(n));
        else if (k === 'focus') focus = i;
        else if (k === 'fill') {
          sync();
          if (!order || L[order.i].stock < order.n) return;
          const o = order;
          order = null;
          filled++;
          L[o.i].stock -= o.n; g.packs -= o.n; g.sold += o.n; g.dirty += o.pay; earned += o.pay;
          g.addHeat(1);
          g.emit('delivery', { amount: o.pay });
          g.sfx.play('fanfare');
          g.hooks.toast(`Order filled for ${money(o.pay)}.`, 'good');
        }
        else if (k === 'buy') {
          if (total() >= cap()) return void g.hooks.toast('Your stash houses are full.', 'warn');
          if (!g.spend(0, Math.round((price(i) * MARKUP) / 10) * 10)) return;
          L[i].stock++;
          g.packs++;
          L[i].glut = clamp(L[i].glut - 0.03, -0.3, 0.6);
          if (!L[i].hold) { L[i].hold = true; g.hooks.toast(`${GOODS[i].name} are on hold so runners do not sell them early.`, 'info'); }
        }
      },
    },
  };
}
