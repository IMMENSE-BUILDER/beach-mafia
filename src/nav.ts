import { ALLEY, BOATHOUSE, BW, HEAD, PIER, PIER_STEPS, ROAD, ROAD_LINKS, STAIRS, terrainY } from './layout';

const X0 = -110, Z0 = -60, C = 2, W = 110, H = 62;
export type Pt = [number, number];

/** Two-metre walk grid. `level` keeps people from stepping through railings between sand, deck and road. */
export class Nav {
  private level = new Int8Array(W * H).fill(-1);
  private link = new Uint8Array(W * H);
  private block = new Uint8Array(W * H);
  private cost = new Float32Array(W * H).fill(1);
  private g = new Float32Array(W * H);
  private from = new Int32Array(W * H);
  private mark = new Int32Array(W * H);
  private run = 0;

  constructor() {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = X0 + i * C + 1, z = Z0 + j * C + 1, k = j * W + i;
      const pier = (x > PIER.x0 && x < PIER.x1 && z > PIER.z0 && z < PIER.z1) || (x > HEAD.x0 && x < HEAD.x1 && z > HEAD.z0 && z < HEAD.z1);
      if (pier) this.level[k] = 1;
      else if (z > ALLEY.z0 - 1 && z < BW.z0) this.level[k] = 2;
      else if (z > BW.z0 && z < BW.z1) this.level[k] = 1;
      else if (z > BW.z1 && terrainY(x, z) > 0.14) this.level[k] = 0;
      if (z > ROAD.z0 && z < ROAD.z1) this.cost[k] = 2.2;
      const near = (l: number[]) => l.some((c) => Math.abs(x - c) < 2);
      if ((Math.abs(z - BW.z1) < 2 && near(STAIRS)) || (Math.abs(z - BW.z0) < 2 && near(ROAD_LINKS))) this.link[k] = 1;
      if (z > PIER_STEPS.z0 && z < PIER_STEPS.z1 && (Math.abs(x - PIER.x0) < 2 || Math.abs(x - PIER.x1) < 2)) this.link[k] = 1;
      if (Math.abs(x - BOATHOUSE.x) < 4 && Math.abs(z - BOATHOUSE.z) < 4) this.block[k] = 1;
    }
  }

  private idx(x: number, z: number) {
    const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C);
    return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
  }
  ok(x: number, z: number) { const k = this.idx(x, z); return k >= 0 && this.level[k] >= 0 && !this.block[k]; }
  setRect(x0: number, z0: number, x1: number, z1: number, v: 0 | 1) {
    for (let z = z0 + 1; z < z1; z += C) for (let x = x0 + 1; x < x1; x += C) { const k = this.idx(x, z); if (k >= 0) this.block[k] = v; }
  }
  private step(a: number, b: number) {
    return this.level[b] >= 0 && !this.block[b] && (this.level[a] === this.level[b] || (this.link[a] === 1 && this.link[b] === 1));
  }
  nearest(x: number, z: number): Pt | null {
    if (this.ok(x, z)) return [x, z];
    for (let r = 1; r < 9; r++) for (let a = 0; a < 8 * r; a++) {
      const t = (a / (8 * r)) * 6.283, px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
      if (this.ok(px, pz)) return [px, pz];
    }
    return null;
  }
  private clear(a: Pt, b: Pt) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.4);
    const ox = (-(b[1] - a[1]) / (l || 1)) * 0.45, oz = ((b[0] - a[0]) / (l || 1)) * 0.45;
    for (const s of [-1, 1]) {
      let p = this.idx(a[0] + ox * s, a[1] + oz * s);
      if (p < 0) return false;
      for (let i = 1; i <= n; i++) {
        const t = i / n, q = this.idx(a[0] + (b[0] - a[0]) * t + ox * s, a[1] + (b[1] - a[1]) * t + oz * s);
        if (q < 0 || (q !== p && !this.step(p, q))) return false;
        if (this.cost[q] > 1 && l > 12) return false;
        p = q;
      }
    }
    return true;
  }

  path(ax: number, az: number, bx: number, bz: number): Pt[] | null {
    const A = this.nearest(ax, az), B = this.nearest(bx, bz);
    if (!A || !B) return null;
    if (this.clear(A, B)) return [B];
    const s = this.idx(...A), e = this.idx(...B), run = ++this.run, { g, from, mark } = this;
    const ex = e % W, ey = Math.floor(e / W);
    const heap: [number, number][] = [];
    const push = (f: number, k: number) => {
      let i = heap.push([f, k]) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const t = heap[0], l = heap.pop()!;
      if (heap.length) {
        heap[0] = l;
        for (let i = 0; ;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
      }
      return t;
    };
    g[s] = 0; mark[s] = run; from[s] = -1; push(0, s);
    let found = false;
    while (heap.length) {
      const [f, k] = pop(), x = k % W, y = Math.floor(k / W);
      if (k === e) { found = true; break; }
      if (f > g[k] + Math.hypot(ex - x, ey - y) + 0.01) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (!this.step(k, n)) continue;
        if (dx && dy && (!this.step(k, y * W + nx) || !this.step(k, ny * W + x))) continue;
        const c = g[k] + (dx && dy ? 1.414 : 1) * this.cost[n];
        if (mark[n] !== run || c < g[n]) { mark[n] = run; g[n] = c; from[n] = k; push(c + Math.hypot(ex - nx, ey - ny), n); }
      }
    }
    if (!found) return null;
    const raw: Pt[] = [B];
    for (let k = from[e]; k >= 0 && k !== s; k = from[k]) raw.push([X0 + (k % W) * C + 1, Z0 + Math.floor(k / W) * C + 1]);
    raw.reverse();
    const out: Pt[] = [];
    let cur: Pt = A, i = 0;
    while (i < raw.length) {
      let far = i;
      for (let q = Math.min(raw.length - 1, i + 24); q > i; q--) if (this.clear(cur, raw[q])) { far = q; break; }
      out.push(raw[far]);
      cur = raw[far];
      i = far + 1;
    }
    return out;
  }
}
