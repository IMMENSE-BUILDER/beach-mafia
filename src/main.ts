import '@fontsource/roboto-condensed/latin-400.css';
import '@fontsource/roboto-condensed/latin-600.css';
import '@fontsource/roboto-condensed/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { Sfx } from './audio';
import { buildModel, DEFS, TYPES } from './buildings';
import { Env } from './env';
import { Game } from './game';
import { SIGNS } from './kit';
import { waveY } from './layout';
import { makeMaterials, U } from './materials';
import { Placement } from './placement';
import { makeTextures } from './textures';
import { UI } from './ui';
import { clamp, dist } from './util';
import { Water } from './water';
import { World } from './world';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ui = new UI();
ui.shell();

async function boot() {
  await Promise.all([document.fonts.load('700 40px "Roboto Condensed"'), document.fonts.load('400 16px "Roboto Condensed"')]);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const env = new Env(canvas), tex = makeTextures(), mats = makeMaterials(tex);
  const water = new Water(env, tex), world = new World(mats, env), sfx = new Sfx();
  env.scene.add(water.mesh);
  const g = new Game(env, mats, world, water, ui, sfx), pl = new Placement(g);
  ui.g = g;
  ui.pl = pl;
  thumbnails(env, g);
  g.speed = 0;
  ui.onStart = () => { g.speed = 1; sfx.start(); };
  ui.ready();

  // ---------- input ----------
  const keys = new Set<string>(), ptr = { x: innerWidth / 2, y: innerHeight / 2 };
  let drag: { x: number; y: number; btn: number; moved: number } | null = null, started = false;
  const pan = (dx: number, dy: number) => {
    const s = Math.sin(env.azimuth), c = Math.cos(env.azimuth);
    env.goal.x = clamp(env.goal.x + dx * c - dy * s, -96, 96);
    env.goal.z = clamp(env.goal.z - dx * s - dy * c, -46, 124);
  };
  const act = ui.act.bind(ui);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!document.getElementById('title')) started = true;
    if (!started) return;
    const k = e.code;
    if (k === 'Space') e.preventDefault();
    const slider = (e.target as HTMLElement).tagName === 'INPUT';
    if (slider && k.startsWith('Arrow')) return;
    keys.add(k);
    if (e.repeat) return;
    if (k === 'KeyQ') env.rotate(-1);
    else if (k === 'KeyE') env.rotate(1);
    else if (k === 'KeyR' && pl.type) pl.rotate(ptr.x, ptr.y);
    else if (k === 'KeyB') ui.wheel();
    else if (k === 'KeyM') act('mute');
    else if (k === 'Space') act(`speed:${g.speed ? 0 : 1}`);
    else if (k === 'Digit1') act('speed:1');
    else if (k === 'Digit2') act('speed:2');
    else if (k === 'Escape') { if (pl.type) act('cancel'); else ui.close(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, btn: e.button, moved: 0 }; canvas.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement)?.blur?.(); });
  canvas.addEventListener('pointermove', (e) => {
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!g.crime.piloting && drag.moved > 5 && (drag.btn !== 0 || !pl.type)) { const u = env.view / innerHeight; pan(-dx * u, (dy * u) / 0.5774); }
    }
    pl.hover(ptr.x, ptr.y);
    canvas.style.cursor = drag && drag.moved > 5 ? 'grabbing' : pl.type ? 'crosshair' : rivalAt(ptr.x, ptr.y) || pl.pickSign(ptr.x, ptr.y) || pl.pickBuilding(ptr.x, ptr.y) ? 'pointer' : 'default';
  });
  const rivalAt = (x: number, y: number) => {
    const v = new THREE.Vector3();
    return g.events.rivals.find((r) => {
      if (r.state === 'flee' || r.state === 'down') return false;
      v.set(r.x, r.body.y + 1, r.z).project(env.camera);
      return dist(((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, x, y) < 26;
    });
  };
  canvas.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    if (!d || d.moved > 5) return;
    if (d.btn === 2 && pl.type) { act('cancel'); return; }
    if (d.btn !== 0 || g.crime.piloting) return;
    if (pl.type) {
      pl.hover(e.clientX, e.clientY);
      const b = g.place(pl.type, pl.x, pl.z, pl.rot);
      if (b) { if (!e.shiftKey) pl.cancel(); ui.changed(); }
      return;
    }
    const r = rivalAt(e.clientX, e.clientY);
    if (r) return g.events.rally(r);
    const p = pl.pickSign(e.clientX, e.clientY);
    if (p) return ui.offer(p);
    const b = pl.pickBuilding(e.clientX, e.clientY);
    if (b) { sfx.play('click'); ui.inspect(b); } else if (ui.busy) ui.close();
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); env.viewGoal = clamp(env.viewGoal * Math.exp(e.deltaY * 0.0011), 14, 92); }, { passive: false });

  // ---------- moving lights ----------
  const lights = () => {
    const P = U.uDynPos.value, C = U.uDynCol.value, n = env.night, t = U.uTime.value;
    let i = 0;
    const put = (x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number) => { if (i < P.length) { P[i].set(x, y, z, r); C[i++].set(cr, cg, cb); } };
    const strobe = (x: number, y: number, z: number, r: number) => { const red = Math.sin(t * 13) > 0, k = 0.7 + n * 1.9; put(x, y, z, r, red ? k : 0, 0.03, red ? 0.04 : k * 1.15); };
    const b = g.crime.boat;
    if (g.crime.piloting) put(b.x + Math.sin(b.ry) * 9, 2.4, b.z + Math.cos(b.ry) * 9, 15, 1.5 * n, 1.35 * n, 1.05 * n);
    if (g.events.raid && !g.events.raid.leaving) for (const c of g.events.raid.cars.slice(0, 2)) strobe(c.m.position.x, 4, -39.5, 19);
    if (g.crime.guard.m.visible && (g.isNight || g.events.raid)) strobe(g.crime.guard.x, 4.5, g.crime.guard.z, 17);
    for (const q of env.glows) put(q.x, q.y, q.z, q.r, q.c[0], q.c[1], q.c[2]);
    if (n > 0.05) {
      const near = [...g.crime.crates].sort((p, q) => dist(p.x, p.z, env.target.x, env.target.z) - dist(q.x, q.z, env.target.x, env.target.z));
      for (const c of near) put(c.x, 1.4, c.z, 6.5, 1.7 * n, 0.85 * n, 0.2 * n);
    }
    while (i < P.length) { P[i].set(0, -99, 0, 1); C[i++].set(0, 0, 0); }
  };

  // ---------- loop ----------
  let last = performance.now(), slow = 0, auto = true;
  ui.onQuality = () => (auto = false);
  // Drops one quality step after a few seconds under about 45 FPS, unless the player has chosen a setting.
  const watchRate = (raw: number) => {
    if (!auto || !started || document.hidden || raw > 0.5 || env.quality === 'low') return;
    slow = clamp(slow + (raw > 1 / 45 ? raw : -raw * 1.5), 0, 5);
    if (slow < 4) return;
    slow = 0;
    env.setQuality(env.quality === 'high' ? 'medium' : 'low');
    ui.toast('Graphics quality lowered to keep the game smooth. Change it in Settings.', 'info');
    ui.changed();
  };
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    watchRate((now - last) / 1000);
    last = now;
    const down = (a: string, b: string) => keys.has(a) || keys.has(b);
    const k = g.crime.keys, drive = g.crime.piloting;
    k.up = drive && down('KeyW', 'ArrowUp'); k.down = drive && down('KeyS', 'ArrowDown'); k.left = drive && down('KeyA', 'ArrowLeft'); k.right = drive && down('KeyD', 'ArrowRight');
    if (!drive) {
      const s = env.view * 0.9 * dt, x = +down('KeyD', 'ArrowRight') - +down('KeyA', 'ArrowLeft'), y = +down('KeyW', 'ArrowUp') - +down('KeyS', 'ArrowDown');
      if (x || y) { pan(x * s, y * s * 1.35); pl.hover(ptr.x, ptr.y); }
    }
    if (g.speed || !started) U.uTime.value += dt * (g.speed || 1);
    if (!document.getElementById('title')) started = true;
    g.update(dt);
    env.setTime(g.hour);
    water.update(dt * g.speed, g.crime.floats());
    const t = U.uTime.value;
    for (const b of world.buoys) { b.m.position.set(b.x, waveY(b.x, b.z, t), b.z); b.m.rotation.set(Math.sin(t * 0.9 + b.ph) * 0.1, 0, Math.cos(t * 0.8 + b.ph) * 0.1); }
    for (const m of world.moored) { m.position.y = waveY(m.position.x, m.position.z, t); m.rotation.z = Math.sin(t * 1.1 + m.position.x) * 0.04; }
    for (const s of SIGNS) s.color.setScalar(s.userData.neon ? 0.8 + env.night * 1.5 : 0.75 + env.night * 0.15);
    lights();
    pl.update(t);
    env.update(dt);
    env.render();
    ui.update(dt);
    sfx.update(g, dt);
    requestAnimationFrame(frame);
  };
  env.setTime(g.hour);
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) Object.assign(window, { G: { g, env, ui, pl, U } });
}

/** Photographs each building for its build card. */
function thumbnails(env: Env, g: Game) {
  const r = env.renderer, s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  s.background = new THREE.Color(0x24313b);
  s.environment = env.scene.environment;
  s.environmentIntensity = 0.5;
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
  sun.position.set(-3, 9, 7);
  s.add(sun, new THREE.HemisphereLight(0xcfe2f6, 0xb09468, 1));
  r.setPixelRatio(1);
  r.setSize(240, 168, false);
  for (const t of TYPES) {
    const m = buildModel(t, 1, g.mats);
    s.add(m.group);
    const box = new THREE.Box3().setFromObject(m.group), c = box.getCenter(new THREE.Vector3());
    box.min.y = Math.max(box.min.y, -0.3);
    const h = DEFS[t].view ?? (t === 'nightclub' ? 6.4 : 5.6);
    cam.left = -h * 1.43; cam.right = h * 1.43; cam.top = h; cam.bottom = -h;
    cam.position.set(c.x - 50, c.y + 50, c.z + 50);
    cam.lookAt(c.x, c.y - 0.6, c.z);
    cam.updateProjectionMatrix();
    for (const q of SIGNS) q.color.setScalar(0.9);
    r.render(s, cam);
    ui.thumbs[t] = canvas.toDataURL('image/png');
    s.remove(m.group);
    m.group.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh) q.geometry.dispose(); if (o.name === 'sign') SIGNS.delete(q.material as THREE.MeshBasicMaterial); });
  }
  env.resize();
}

boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('load');
  if (l) l.textContent = 'This browser could not start WebGL2. Turn on hardware acceleration and reload.';
});
