import * as THREE from 'three';
import { clamp, clamp01, seeded, smoothstep } from './util';

type RGB = [number, number, number];
export interface PBR { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

const N = 512;

/** Tileable fractal value noise, normalised to 0..1. */
function fbm(freqX: number, freqY: number, octaves: number, seed: number, size = N) {
  const out = new Float32Array(size * size);
  const r = seeded(seed);
  let amp = 1, total = 0, fx = freqX, fy = freqY;
  for (let o = 0; o < octaves; o++) {
    const lat = new Float32Array(fx * fy);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < size; y++) {
      const v = (y / size) * fy, y0 = Math.floor(v), ty = v - y0, sy = ty * ty * (3 - 2 * ty);
      const ra = (y0 % fy) * fx, rb = ((y0 + 1) % fy) * fx;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * fx, x0 = Math.floor(u), tx = u - x0, sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % fx, xb = (x0 + 1) % fx;
        const a = lat[ra + xa] + (lat[ra + xb] - lat[ra + xa]) * sx;
        const b = lat[rb + xa] + (lat[rb + xb] - lat[rb + xa]) * sx;
        out[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.5;
    fx = Math.min(size, fx * 2);
    fy = Math.min(size, fy * 2);
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Tileable distance to the nearest and second nearest cell point. */
function worley(cells: number, seed: number, size = N) {
  const r = seeded(seed);
  const pts: number[][] = [];
  for (let i = 0; i < cells * cells; i++) pts.push([r(), r()]);
  const f1 = new Float32Array(size * size), f2 = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells, cx = Math.floor(u), cy = Math.floor(v);
      let a = 9, b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = pts[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          const d = Math.hypot(cx + i + p[0] - u, cy + j + p[1] - v);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
      f1[y * size + x] = a;
      f2[y * size + x] = b;
    }
  return { f1, f2 };
}

function toTexture(data: Uint8ClampedArray, srgb: boolean, size = N) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.putImageData(new ImageData(data, size, size), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Turns per-pixel colour, height and roughness into the three PBR maps. */
function bake(bump: number, fn: (x: number, y: number, i: number) => { c: RGB; h: number; r: number }): PBR {
  const col = new Uint8ClampedArray(N * N * 4), rough = new Uint8ClampedArray(N * N * 4), nor = new Uint8ClampedArray(N * N * 4);
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x, p = fn(x, y, i), k = i * 4;
      col[k] = p.c[0]; col[k + 1] = p.c[1]; col[k + 2] = p.c[2]; col[k + 3] = 255;
      const r = clamp01(p.r) * 255;
      rough[k] = r; rough[k + 1] = r; rough[k + 2] = 0; rough[k + 3] = 255;
      h[i] = p.h;
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x, k = i * 4;
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * bump;
      const dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * bump;
      const l = 1 / Math.hypot(dx, dy, 1);
      nor[k] = (-dx * l * 0.5 + 0.5) * 255;
      nor[k + 1] = (dy * l * 0.5 + 0.5) * 255;
      nor[k + 2] = (l * 0.5 + 0.5) * 255;
      nor[k + 3] = 255;
    }
  return { map: toTexture(col, true), normalMap: toTexture(nor, false), roughnessMap: toTexture(rough, false) };
}

const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function sand() {
  const big = fbm(6, 6, 4, 1), fine = fbm(180, 180, 2, 2), dune = worley(11, 3), rip = fbm(4, 4, 3, 5);
  return bake(9, (x, y, i) => {
    const foot = smoothstep(0.05, 0.45, dune.f1[i]);
    const ripple = Math.sin((y / N) * Math.PI * 2 * 14 + rip[i] * 9) * 0.5 + 0.5;
    const h = big[i] * 0.8 + foot * 0.28 + fine[i] * 0.1 + ripple * 0.05;
    const speck = fine[i] > 0.72 ? 0.9 : 1;
    return { c: mul([226, 196, 146], (0.8 + h * 0.2 + (fine[i] - 0.5) * 0.12) * speck), h, r: 0.96 };
  });
}

/** Grain runs along U; ten boards are stacked along V. */
function planks(base: RGB, wear: RGB, wearAmt: number, seed: number, gap = 0.035) {
  const grain = fbm(6, 200, 2, seed), blot = fbm(5, 8, 4, seed + 1), r = seeded(seed + 2);
  const boards = 10;
  const tone = Array.from({ length: boards }, () => 0.88 + r() * 0.2);
  const joint = Array.from({ length: boards }, () => r());
  return bake(5, (x, y, i) => {
    const v = (y / N) * boards, b = Math.floor(v), f = v - b;
    const edge = Math.min(f, 1 - f);
    let ju = Math.abs(x / N - joint[b]);
    ju = Math.min(ju, 1 - ju);
    const g = grain[i];
    const seam = smoothstep(0, gap, edge) * smoothstep(0, 0.004, ju);
    const nail = Math.hypot((ju - 0.012) * 10, Math.abs(f - 0.5) - 0.26) < 0.05 ? 0.45 : 1;
    const c = mix(base, wear, clamp01((blot[i] - 0.4) * 2.4) * wearAmt);
    return {
      c: mul(c, tone[b] * (0.72 + g * 0.5) * (0.22 + 0.78 * seam) * nail),
      h: seam * 0.9 + g * 0.22 - (1 - nail) * 0.2,
      r: 0.68 + g * 0.3,
    };
  });
}

function thatch() {
  const s1 = fbm(150, 5, 3, 21), s2 = fbm(60, 3, 2, 22), blot = fbm(6, 6, 3, 23);
  return bake(6, (x, y, i) => {
    const s = s1[i] * 0.6 + s2[i] * 0.4;
    return { c: mul(mix([196, 156, 92], [134, 98, 56], clamp01(blot[i] * 1.5 - 0.35)), 0.5 + s * 0.95), h: s, r: 0.95 };
  });
}

/** Ragged straw strip: solid at the top edge, individual strands at the bottom. */
function thatchFringe() {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!, r = seeded(31);
  g.clearRect(0, 0, N, N);
  for (let i = 0; i < 1500; i++) {
    const x = r() * N, len = N * (0.62 + Math.pow(r(), 0.7) * 0.38), w = 2 + r() * 4, sway = (r() - 0.5) * 34;
    const l = 88 + r() * 118;
    g.strokeStyle = `rgb(${l * 1.12},${l * 0.87},${l * 0.5})`;
    g.lineWidth = w;
    for (const o of [-N, 0, N]) {
      g.beginPath();
      g.moveTo(x + o, -4);
      g.quadraticCurveTo(x + o + sway * 0.3, len * 0.5, x + o + sway, len);
      g.stroke();
    }
  }
  const sh = g.createLinearGradient(0, 0, 0, N);
  sh.addColorStop(0, 'rgba(40,22,6,.62)');
  sh.addColorStop(0.4, 'rgba(40,22,6,0)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = sh;
  g.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function stucco() {
  const a = fbm(90, 90, 3, 41), b = fbm(5, 7, 5, 42), drip = fbm(40, 3, 3, 43);
  return bake(4, (x, y, i) => {
    const stain = clamp01((b[i] - 0.52) * 3) * 0.24 + clamp01((drip[i] - 0.6) * 3) * 0.16;
    return { c: mul([244, 241, 234], 0.88 + a[i] * 0.16 - stain), h: a[i] * 0.7, r: 0.86 + a[i] * 0.1 };
  });
}

function concrete() {
  const a = fbm(60, 60, 4, 51), b = fbm(4, 4, 5, 52), crack = worley(4, 53);
  return bake(4, (x, y, i) => {
    const cr = smoothstep(0, 0.02, crack.f2[i] - crack.f1[i] + (a[i] - 0.5) * 0.05);
    const seam = Math.min(x % 256, y % 256) < 3 ? 0.66 : 1;
    return {
      c: mul([192, 186, 174], (0.66 + b[i] * 0.44 + (a[i] - 0.5) * 0.2) * (0.8 + 0.2 * cr) * seam),
      h: a[i] * 0.5 + cr * 0.4 + seam * 0.5, r: 0.88,
    };
  });
}

function asphalt() {
  const a = fbm(256, 256, 1, 61), b = fbm(4, 4, 5, 62), crack = worley(3, 63), c2 = fbm(30, 30, 3, 64);
  return bake(3.2, (x, y, i) => {
    const cr = smoothstep(0, 0.014, crack.f2[i] - crack.f1[i] + (c2[i] - 0.5) * 0.09);
    const patch = clamp01((b[i] - 0.5) * 4);
    return {
      c: mul([84, 84, 88], (0.74 + a[i] * 0.42 + patch * 0.16) * (0.62 + 0.38 * cr)),
      h: a[i] * 0.6 + cr * 0.6, r: 0.8 + a[i] * 0.16 - patch * 0.18,
    };
  });
}

/** Ribs run along U. */
function corrugated() {
  const rust = fbm(5, 9, 5, 71), s = fbm(70, 10, 3, 72);
  return bake(16, (x, y, i) => {
    const rib = Math.sin((y / N) * Math.PI * 2 * 14) * 0.5 + 0.5;
    const rs = clamp01((rust[i] - 0.5) * 5);
    return {
      c: mul(mix([206, 210, 214], [146, 82, 46], rs * 0.85), 0.6 + rib * 0.3 + s[i] * 0.2),
      h: rib * 0.6 + rs * s[i] * 0.1, r: 0.42 + rs * 0.5,
    };
  });
}

function brushed() {
  const a = fbm(4, 200, 2, 81), b = fbm(6, 6, 4, 82);
  return bake(1.4, (x, y, i) => ({ c: mul([238, 240, 243], 0.84 + a[i] * 0.16), h: a[i], r: 0.26 + b[i] * 0.3 }));
}

function brick() {
  const a = fbm(80, 80, 3, 91), b = fbm(5, 5, 4, 92), r = seeded(93);
  const rows = 16, cols = 8, tone = Array.from({ length: rows * cols }, () => 0.78 + r() * 0.36);
  return bake(5, (x, y, i) => {
    const v = (y / N) * rows, row = Math.floor(v), u = ((x / N) * cols + (row % 2) * 0.5) % cols, col = Math.floor(u);
    const e = Math.min(Math.min(u - col, 1 - u + col) * 2, Math.min(v - row, 1 - v + row));
    const m = smoothstep(0.05, 0.13, e);
    return { c: mul(mix([178, 170, 158], [226, 214, 204], m), (m ? tone[row * cols + col] : 0.8) * (0.76 + a[i] * 0.3 + b[i] * 0.1)), h: m + a[i] * 0.3, r: 0.9 };
  });
}

/** R,G hold two independent smooth noises, B holds a fine one. */
function noise() {
  const a = fbm(8, 8, 5, 101), b = fbm(8, 8, 5, 102), c = fbm(64, 64, 2, 103);
  const d = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = clamp((a[i] - 0.5) * 1.7 + 0.5, 0, 1) * 255;
    d[i * 4 + 1] = clamp((b[i] - 0.5) * 1.7 + 0.5, 0, 1) * 255;
    d[i * 4 + 2] = c[i] * 255;
    d[i * 4 + 3] = 255;
  }
  return toTexture(d, false);
}

/** Lacy sea foam in R, broad bubbles in G. */
function foam() {
  const w1 = worley(9, 111), w2 = worley(22, 112), n = fbm(12, 12, 4, 113);
  const d = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const a = 1 - smoothstep(0.02, 0.2, w1.f2[i] - w1.f1[i]), b = 1 - smoothstep(0.02, 0.26, w2.f2[i] - w2.f1[i]);
    d[i * 4] = clamp01(a * 0.75 + b * 0.4) * (0.45 + n[i] * 0.9) * 255;
    d[i * 4 + 1] = clamp01(b * 0.6 + n[i] * 0.6) * 255;
    d[i * 4 + 2] = 0;
    d[i * 4 + 3] = 255;
  }
  return toTexture(d, false);
}

function waterNormals() {
  const a = fbm(9, 9, 5, 121), b = fbm(20, 20, 4, 122);
  return bake(17, (x, y, i) => ({ c: [0, 0, 0], h: (1 - Math.abs(a[i] * 2 - 1)) * 0.7 + b[i] * 0.4, r: 1 })).normalMap;
}

export function makeTextures() {
  return {
    sand: sand(),
    deck: planks([176, 130, 88], [186, 164, 138], 0.75, 11, 0.06),
    wood: planks([206, 172, 130], [214, 184, 146], 0.5, 12, 0.05),
    painted: planks([236, 232, 224], [176, 152, 124], 0.45, 13, 0.06),
    thatch: thatch(),
    fringe: thatchFringe(),
    stucco: stucco(),
    concrete: concrete(),
    asphalt: asphalt(),
    corrugated: corrugated(),
    brushed: brushed(),
    brick: brick(),
    noise: noise(),
    foam: foam(),
    waterN: waterNormals(),
  };
}
export type Textures = ReturnType<typeof makeTextures>;
