import { ChartColumn } from 'lucide';
import type { Feature } from '../feature';
import { FEE, type Game } from '../game';
import { money } from '../util';

/** One game hour: sales, laundered, other clean, dirty earned, spent, average heat, clean and dirty cash. */
type Row = [number, number, number, number, number, number, number, number];
const KEEP = 240, W = 400, H = 116, L = 38, B = 16;
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `$${+(n / 1000).toFixed(n < 10000 ? 1 : 0)}K` : `$${Math.round(n)}`);
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(100, v))); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= v)!; };

/** Records income, cash and heat every game hour and charts them. */
export function stats(g: Game): Feature {
  let rows: Row[] = [], end = 0, span = 24, best = 0, days = 0, cached = '', dirtyCache = true;
  let cur: Row = [0, 0, 0, 0, 0, 0, 0, 0], secs = 0, heat = 0, prev: [number, number, number] | null = null;
  const total = { sales: 0, wash: 0, dirty: 0, spent: 0, rivals: 0, raids: 0, seized: 0, spotted: 0 };
  let sold = 0;
  g.on('sale', (e) => { sold += e.amount; });
  g.on('rivalDown', () => { total.rivals++; });
  g.on('raidEnd', (e) => { total.raids++; total.seized += e.seized; });
  g.on('spotted', () => { total.spotted++; });
  g.on('day', () => { const v = rows.slice(-24).reduce((s, r) => s + r[0] + r[1] + r[2], 0); best = Math.max(best, v); days++; });

  const bin = () => {
    const size = span / 24, src = rows.slice(-span), out: { v: Row; t: number }[] = [];
    for (let i = src.length; i > 0; i -= size) {
      const part = src.slice(Math.max(0, i - size), i), v: Row = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const r of part) r.forEach((x, k) => (v[k] += k === 5 ? x / part.length : k > 5 ? 0 : x));
      v[6] = part[part.length - 1][6]; v[7] = part[part.length - 1][7];
      out.unshift({ v, t: end - (src.length - i) });
    }
    return out;
  };
  const stamp = (t: number) => `Day ${Math.floor(t / 24) + 1}, ${String(((t % 24) + 24) % 24).padStart(2, '0')}:00`;
  const frame = (top: number, fmt: (n: number) => string, body: string, d: { t: number }[]) => `<svg viewBox="0 0 ${W} ${H + B}" role="img">${[0, 0.5, 1].map((k) => `<line x1="${L}" x2="${W}" y1="${H - k * (H - 8)}" y2="${H - k * (H - 8)}" class="ax"/><text x="${L - 5}" y="${H - k * (H - 8) + 4}" text-anchor="end">${fmt(top * k)}</text>`).join('')}${body}<text x="${L}" y="${H + 13}">${stamp(d[0].t)}</text><text x="${W}" y="${H + 13}" text-anchor="end">${stamp(d[d.length - 1].t)}</text></svg>`;
  const line = (d: { v: Row }[], k: number, top: number, cls: string, fill = false) => {
    const p = d.map((r, i) => `${(L + ((i + 0.5) / d.length) * (W - L)).toFixed(1)},${(H - (r.v[k] / top) * (H - 8)).toFixed(1)}`);
    return `${fill ? `<polygon class="${cls} area" points="${p[0].split(',')[0]},${H} ${p.join(' ')} ${p[p.length - 1].split(',')[0]},${H}"/>` : ''}<polyline class="${cls}" points="${p.join(' ')}"/>`;
  };
  const charts = () => {
    if (!rows.length) return '<p class="note">Charts start after the first game hour.</p>';
    const d = bin(), w = (W - L) / d.length, inc = nice(Math.max(...d.map((r) => Math.max(r.v[0] + r.v[1] + r.v[2], r.v[3])))), cash = nice(Math.max(...d.map((r) => Math.max(r.v[6], r.v[7]))));
    const bars = d.map((r, i) => {
      const x = L + i * w, bw = Math.min(14, w * 0.4), mid = x + w / 2;
      let y = H, s = '';
      for (const [k, c] of [[0, 'cs'], [1, 'cw'], [2, 'co']] as const) { const h = (r.v[k] / inc) * (H - 8); y -= h; if (h > 0.2) s += `<rect class="${c}" x="${(mid - bw).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}"/>`; }
      const h = (r.v[3] / inc) * (H - 8);
      return `<g><title>${stamp(r.t)}: sales ${money(r.v[0])}, laundered ${money(r.v[1])}, other clean ${money(r.v[2])}, dirty ${money(r.v[3])}</title><rect class="hit" x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${H}"/>${s}<rect class="cd" x="${(mid + 1).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}"/></g>`;
    }).join('');
    const per = span / 24, unit = per === 1 ? 'hour' : `${per} hours`, y = (n: number) => H - (n / 100) * (H - 8);
    return `<h4>Income per ${unit}</h4><div class="key"><i class="cs"></i>Sales<i class="cw"></i>Laundered<i class="co"></i>Other clean<i class="cd"></i>Dirty</div>${frame(inc, short, bars, d)}
      <h4>Heat</h4><div class="key"><i class="ch"></i>Average heat. Audits start at 40%, raids at 75%.</div>${frame(100, (n) => `${n}%`, `<line class="warn" x1="${L}" x2="${W}" y1="${y(40)}" y2="${y(40)}"/><line class="bad" x1="${L}" x2="${W}" y1="${y(75)}" y2="${y(75)}"/>${line(d, 5, 100, 'ch', true)}`, d)}
      <h4>Cash on hand</h4><div class="key"><i class="cs"></i>Clean<i class="cd"></i>Dirty</div>${frame(cash, short, line(d, 6, cash, 'cs') + line(d, 7, cash, 'cd'), d)}`;
  };
  return {
    id: 'stats',
    update(dt) {
      if (!prev) { prev = [g.clean, g.dirty, g.laundered]; end = Math.floor((g.day - 1) * 24 + g.hour); return; }
      // Cash moves in many places, so gains are read from the balance after taking laundering out.
      const washed = g.laundered - prev[2], dc = g.clean - prev[0] - washed * (1 - FEE), dd = g.dirty - prev[1] + washed;
      cur[0] += sold; cur[1] += washed * (1 - FEE);
      const other = dc - sold;
      if (other > 0.01) cur[2] += other; else cur[4] -= other;
      if (dd > 0.01) { cur[3] += dd; total.dirty += dd; } else cur[4] -= dd;
      total.sales += sold; total.wash += washed; total.spent += Math.max(0, -other) + Math.max(0, -dd);
      sold = 0;
      prev[0] = g.clean; prev[1] = g.dirty; prev[2] = g.laundered;
      secs += dt; heat += g.heat * dt;
      const h = Math.floor((g.day - 1) * 24 + g.hour);
      if (h <= end) return;
      cur[5] = secs ? heat / secs : g.heat; cur[6] = g.clean; cur[7] = g.dirty;
      rows.push(cur.map((v) => Math.round(v * 10) / 10) as Row);
      if (rows.length > KEEP) rows.shift();
      cur = [0, 0, 0, 0, 0, 0, 0, 0]; secs = heat = 0; end = h; dirtyCache = true;
    },
    save: () => ({ rows, end, total, best, days, cur, secs, heat }),
    load(d) {
      const ok = (r: unknown): r is Row => Array.isArray(r) && r.length === 8 && r.every(Number.isFinite);
      rows = Array.isArray(d.rows) ? d.rows.filter(ok).slice(-KEEP) : [];
      if (Number.isFinite(d.end)) end = d.end;
      if (ok(d.cur)) cur = d.cur;
      for (const k of Object.keys(total) as (keyof typeof total)[]) if (Number.isFinite(d.total?.[k])) total[k] = d.total[k];
      best = Number(d.best) || 0; days = Number(d.days) || 0; secs = Number(d.secs) || 0; heat = Number(d.heat) || 0;
      prev = [g.clean, g.dirty, g.laundered]; dirtyCache = true;
    },
    panel: {
      title: 'Statistics', icon: ChartColumn,
      html() {
        if (dirtyCache) {
          const cell = (l: string, v: string | number) => `<div><span>${l}</span><b>${v}</b></div>`;
          cached = `<div class="seg">${([[24, '1 day'], [72, '3 days'], [240, '10 days']] as const).map(([n, l]) => `<button data-act="f:stats:${n}" class="${span === n ? 'on' : ''}">${l}</button>`).join('')}</div><div class="charts">${charts()}</div>
            <div class="cells">${cell('Sales', short(total.sales))}${cell('Laundered', short(total.wash))}${cell('Dirty earned', short(total.dirty))}${cell('Spent', short(total.spent))}${cell('Best day', short(best))}${cell('Packages', g.sold)}${cell('Crates landed', g.collected)}${cell('Rivals beaten', total.rivals)}${cell('Raids', total.raids)}${cell('Crates seized', total.seized)}${cell('Times spotted', total.spotted)}${cell('Fronts', g.legit().length)}</div>`;
          dirtyCache = false;
        }
        return cached;
      },
      act(a) { span = Number(a) || 24; dirtyCache = true; },
    },
  };
}
