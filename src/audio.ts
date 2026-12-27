import type { Game } from './game';
import { clamp } from './util';

export type Cue = 'click' | 'coin' | 'dirty' | 'deny' | 'build' | 'hire' | 'alert' | 'alarm' | 'siren' | 'crate' | 'splash' | 'horn' | 'thud' | 'punch' | 'smash' | 'bribe' | 'fanfare' | 'engine' | 'thunder' | 'launch' | 'firework';

/** Every sound is synthesised; nothing is loaded. */
export class Sfx {
  private c: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private surf!: GainNode;
  private surfF!: BiquadFilterNode;
  private crowd!: GainNode;
  private engine!: { a: OscillatorNode; b: OscillatorNode; g: GainNode; f: BiquadFilterNode };
  private crickets!: GainNode;
  private siren!: { o: OscillatorNode; g: GainNode };
  private rain!: GainNode;
  private wind!: { g: GainNode; fl: BiquadFilterNode };
  private rotor!: { g: GainNode; fl: BiquadFilterNode };
  private chop = 0;
  private bandT = 0;
  private band = 0;
  /** Live music position, or null. */
  stage: { x: number; z: number } | null = null;
  /** Helicopter position, or null. */
  heli: { x: number; z: number } | null = null;
  private last: Partial<Record<Cue, number>> = {};
  private gullT = 5;
  private beatT = 0;
  private beat = 0;
  muted = false;

  /** Browsers only allow audio after a gesture, so this runs on the first click or key. */
  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext());
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let l = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.92 + w * 0.08; d[i] = l * 3; }
    const loop = (type: BiquadFilterType, f: number, q: number, v: number) => {
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true;
      fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = v;
      s.connect(fl).connect(g).connect(this.out);
      s.start();
      return { g, fl };
    };
    const s = loop('lowpass', 700, 0.4, 0.25);
    this.surf = s.g; this.surfF = s.fl;
    this.crowd = loop('bandpass', 520, 1.6, 0).g;
    this.rain = loop('highpass', 2600, 0.3, 0).g;
    this.wind = loop('bandpass', 420, 2.4, 0);
    this.rotor = loop('lowpass', 210, 1.2, 0);
    const mk = (t: OscillatorType, f: number) => { const o = c.createOscillator(); o.type = t; o.frequency.value = f; o.start(); return o; };
    const g = c.createGain(), f = c.createBiquadFilter();
    g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 300;
    const a = mk('sawtooth', 50), b = mk('square', 25);
    a.connect(f); b.connect(f); f.connect(g).connect(this.out);
    this.engine = { a, b, g, f };
    this.crickets = c.createGain();
    this.crickets.gain.value = 0;
    const co = mk('sine', 4300), am = mk('square', 17), amg = c.createGain(), cg = c.createGain();
    amg.gain.value = 0.5; cg.gain.value = 0.5;
    am.connect(amg).connect(cg.gain);
    co.connect(cg).connect(this.crickets).connect(this.out);
    const so = mk('sawtooth', 700), sg = c.createGain(), sf = c.createBiquadFilter();
    sf.type = 'lowpass'; sf.frequency.value = 1500; sg.gain.value = 0;
    so.connect(sf).connect(sg).connect(this.out);
    this.siren = { o: so, g: sg };
  }
  setMuted(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.c.currentTime, 0.05); }

  private tone(f: number, dur: number, v: number, type: OscillatorType = 'sine', to = f, at = 0) {
    const c = this.c!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private burst(f: number, dur: number, v: number, type: BiquadFilterType = 'lowpass', at = 0) {
    const c = this.c!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = this.noise; fl.type = type; fl.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.out);
    s.start(t, Math.random() * 2, dur + 0.05);
  }
  play(q: Cue) {
    if (!this.c || this.muted) return;
    const now = this.c.currentTime, gap = q === 'coin' ? 0.28 : 0.05;
    if (now - (this.last[q] ?? -9) < gap) return;
    this.last[q] = now;
    switch (q) {
      case 'click': this.tone(900, 0.05, 0.08, 'triangle', 600); break;
      case 'coin': this.tone(1320, 0.09, 0.045); this.tone(1980, 0.16, 0.04, 'sine', 1980, 0.06); break;
      case 'dirty': this.tone(520, 0.1, 0.08, 'triangle'); this.tone(780, 0.2, 0.08, 'triangle', 780, 0.08); break;
      case 'deny': this.tone(200, 0.16, 0.12, 'square', 130); break;
      case 'build': this.burst(500, 0.3, 0.5); this.tone(130, 0.22, 0.3, 'sine', 60); this.burst(2600, 0.06, 0.3, 'bandpass', 0.13); this.burst(2600, 0.06, 0.3, 'bandpass', 0.26); break;
      case 'hire': this.tone(520, 0.1, 0.1, 'triangle'); this.tone(660, 0.14, 0.1, 'triangle', 660, 0.09); break;
      case 'alert': for (const i of [0, 0.18]) this.tone(740, 0.14, 0.12, 'triangle', 740, i); break;
      case 'alarm': for (const i of [0, 0.2, 0.4]) this.tone(620, 0.17, 0.13, 'square', 880, i); break;
      case 'siren': this.tone(600, 0.6, 0.1, 'sawtooth', 1200); break;
      case 'crate': this.burst(380, 0.18, 0.6); this.tone(170, 0.12, 0.25, 'sine', 90); break;
      case 'splash': this.burst(1400, 0.5, 0.35, 'bandpass'); break;
      case 'horn': this.tone(110, 1.5, 0.22, 'sawtooth', 106); this.tone(165, 1.5, 0.12, 'sawtooth', 160); break;
      case 'thud': this.tone(90, 0.25, 0.5, 'sine', 40); this.burst(500, 0.2, 0.5); break;
      case 'punch': this.burst(300, 0.1, 0.5); this.tone(150, 0.08, 0.25, 'sine', 70); break;
      case 'smash': this.burst(3200, 0.2, 0.22, 'highpass'); this.burst(700, 0.15, 0.3); break;
      case 'bribe': for (let i = 0; i < 5; i++) this.burst(3000, 0.05, 0.2, 'bandpass', i * 0.06); break;
      case 'fanfare': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 0.12, 'triangle', f, i * 0.1)); break;
      case 'thunder': this.burst(1800, 0.25, 0.35); this.burst(190, 3.4, 1.5); this.burst(120, 2.6, 1.3, 'lowpass', 0.5); this.tone(58, 1.8, 0.3, 'sine', 30, 0.1); break;
      case 'launch': this.tone(420, 0.8, 0.03, 'sine', 1500); this.burst(900, 0.5, 0.12, 'bandpass'); break;
      case 'firework': this.burst(320, 1.1, 0.8); this.tone(80, 0.5, 0.3, 'sine', 35); for (let i = 0; i < 6; i++) this.burst(4200, 0.05, 0.07, 'highpass', 0.35 + Math.random() * 0.7); break;
      case 'engine': this.tone(45, 0.7, 0.3, 'sawtooth', 85); break;
    }
  }

  update(g: Game, dt: number) {
    const c = this.c;
    if (!c) return;
    const t = c.currentTime, set = (p: AudioParam, v: number, k = 0.2) => p.setTargetAtTime(v, t, k);
    const e = g.env, zoom = clamp(46 / e.view, 0.4, 1.4), sea = clamp(0.35 + (e.target.z + 30) / 90, 0.15, 1), on = g.speed > 0 ? 1 : 0.35;
    const swell = 0.62 + 0.38 * Math.sin(t * 0.55) * Math.sin(t * 0.21 + 1);
    set(this.surf.gain, 0.34 * sea * zoom * swell * on, 0.4);
    set(this.surfF.frequency, 460 + swell * 700, 0.4);
    set(this.crowd.gain, Math.min(0.22, g.tourists.length / 500) * clamp(1.1 - Math.abs(e.target.z + 6) / 60, 0, 1) * zoom * on);
    set(this.crickets.gain, g.isNight ? 0.006 * clamp(1 - e.target.z / 60, 0, 1) * on : 0);
    const b = g.crime.boat, v = Math.abs(b.v) / 15, run = g.crime.piloting && g.speed > 0;
    set(this.engine.g.gain, run ? 0.05 + v * 0.07 : 0, 0.12);
    set(this.engine.a.frequency, 46 + v * 95 + (g.crime.keys.up ? 9 : 0), 0.09);
    set(this.engine.b.frequency, 23 + v * 48, 0.09);
    set(this.engine.f.frequency, 240 + v * 900, 0.1);
    const wail = (g.events.raid && !g.events.raid.leaving) || g.crime.chase;
    set(this.siren.g.gain, wail && g.speed > 0 ? 0.018 : 0, 0.3);
    set(this.siren.o.frequency, 760 + Math.sin(t * 2.4) * 330, 0.03);
    const sky = e.sky, gust = 0.7 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 0.33 + 2);
    set(this.rain.gain, sky.rain * 0.3 * on, 0.5);
    set(this.wind.g.gain, sky.wind * 0.5 * gust * on, 0.5);
    set(this.wind.fl.frequency, 300 + sky.wind * 260 * gust, 0.5);
    const hd = this.heli ? clamp(1.3 - Math.hypot(this.heli.x - e.target.x, this.heli.z - e.target.z) / 110, 0, 1) : 0;
    this.chop += dt;
    set(this.rotor.g.gain, hd && g.speed > 0 ? hd * (Math.sin(this.chop * 68) > 0 ? 0.75 : 0.12) : 0, 0.012);
    if (this.muted || g.speed === 0) return;
    if (this.stage && t > this.bandT) {
      const near = clamp(1.3 - Math.hypot(this.stage.x - e.target.x, this.stage.z - e.target.z) / 80, 0, 1) * zoom;
      this.bandT = t + 60 / 108 / 2;
      if (near > 0.03) {
        const i = this.band++, bar = [0, 5, 7, 5][(i >> 3) % 4], n = (st: number) => 110 * Math.pow(2, (st + bar) / 12);
        if (i % 4 === 0) this.tone(120, 0.18, 0.24 * near, 'sine', 45);
        if (i % 4 === 2) this.burst(1900, 0.13, 0.13 * near, 'bandpass');
        this.burst(7000, 0.03, 0.045 * near, 'highpass');
        this.tone(n([0, 0, 7, 0, 10, 7, 0, 3][i % 8]) / 2, 0.2, 0.1 * near, 'triangle');
        if (i % 2) for (const st of [12, 15, 19]) this.tone(n(st), 0.12, 0.024 * near, 'sawtooth');
        if ((i >> 4) % 2) this.tone(n([24, 27, 31, 29, 27, 24, 22, 24][i % 8]), 0.24, 0.036 * near, 'triangle');
      }
    }
    if ((this.gullT -= dt) < 0 && !g.isNight) {
      this.gullT = 5 + Math.random() * 11;
      const f = 1500 + Math.random() * 500, n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.tone(f, 0.24, 0.018 * sea, 'triangle', f * 0.66, i * 0.3);
    }
    const club = g.of('nightclub').find((q) => g.isOpen(q));
    if (club && (g.hour > 19 || g.hour < 4.5)) {
      const near = clamp(1.25 - Math.hypot(club.x - e.target.x, club.z - e.target.z) / 60, 0, 1) * zoom;
      if (t > this.beatT && near > 0.03) {
        this.beatT = t + 60 / 122 / 2;
        const i = this.beat++;
        if (i % 2 === 0) this.tone(115, 0.17, 0.26 * near, 'sine', 42); else this.burst(6500, 0.04, 0.09 * near, 'highpass');
        this.tone([55, 55, 65.4, 55, 49, 49, 73.4, 65.4][(i >> 1) % 8], 0.13, 0.09 * near, 'sawtooth');
      }
    }
  }
}
