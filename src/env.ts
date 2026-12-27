import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { LIGHTMAP, U } from './materials';
import { clamp, damp, lerp, smoothstep } from './util';

interface Key {
  h: number; sun: number; sunI: number; sky: number; ground: number; hemi: number; env: number; exp: number; fog: number; night: number;
}
const KEYS: Key[] = [
  { h: 0, sun: 0x9db8ee, sunI: 1.15, sky: 0x4a66a8, ground: 0x2a3040, hemi: 0.95, env: 0.2, exp: 1.12, fog: 0x0b1626, night: 1 },
  { h: 4.6, sun: 0x9db8ee, sunI: 1.1, sky: 0x4a66a8, ground: 0x2a3040, hemi: 0.95, env: 0.2, exp: 1.12, fog: 0x0b1626, night: 1 },
  { h: 5.7, sun: 0xffa878, sunI: 0.9, sky: 0x8a86b8, ground: 0x6a5a50, hemi: 0.95, env: 0.32, exp: 1.06, fog: 0x6a6a88, night: 0.5 },
  { h: 7.2, sun: 0xffd9a8, sunI: 3, sky: 0xb4cdea, ground: 0xb99a70, hemi: 0.85, env: 0.45, exp: 1, fog: 0xbfd2dc, night: 0 },
  { h: 10, sun: 0xfff0d6, sunI: 3.7, sky: 0xbfdcf6, ground: 0xc8a878, hemi: 0.9, env: 0.5, exp: 0.98, fog: 0xc4dfe8, night: 0 },
  { h: 15, sun: 0xffeccb, sunI: 3.7, sky: 0xbfdcf6, ground: 0xc8a878, hemi: 0.9, env: 0.5, exp: 0.98, fog: 0xc4dfe8, night: 0 },
  { h: 17.3, sun: 0xffc27a, sunI: 3.6, sky: 0xc0bcd8, ground: 0xc09060, hemi: 0.82, env: 0.42, exp: 1, fog: 0xf0c49c, night: 0.12 },
  { h: 18.9, sun: 0xff8a4e, sunI: 3, sky: 0xa290b8, ground: 0xa06a50, hemi: 0.8, env: 0.34, exp: 1.03, fog: 0xe09a80, night: 0.45 },
  { h: 20, sun: 0xc87a8c, sunI: 0.9, sky: 0x5a64a0, ground: 0x4a3c48, hemi: 0.95, env: 0.24, exp: 1.1, fog: 0x3c3658, night: 0.9 },
  { h: 21, sun: 0x9db8ee, sunI: 1.1, sky: 0x4a66a8, ground: 0x2a3040, hemi: 0.95, env: 0.2, exp: 1.12, fog: 0x0b1626, night: 1 },
  { h: 24, sun: 0x9db8ee, sunI: 1.15, sky: 0x4a66a8, ground: 0x2a3040, hemi: 0.95, env: 0.2, exp: 1.12, fog: 0x0b1626, night: 1 },
];

export interface Lamp { x: number; z: number; r: number; c: string; i: number }

/** Weather as smoothed 0 to 1 amounts, plus the searchlight range multiplier. The weather feature writes it. */
export interface Sky { cloud: number; rain: number; fog: number; wind: number; flash: number; beam: number }
/** Moving light for this frame: position, radius, linear colour. */
export interface Glow { x: number; y: number; z: number; r: number; c: [number, number, number] }

export type Quality = 'high' | 'medium' | 'low';

export class Env {
  scene = new THREE.Scene();
  renderer: THREE.WebGLRenderer;
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  sunDir = new THREE.Vector3(0, 1, 0);
  sunCol = new THREE.Color();
  skyCol = new THREE.Color();
  night = 0;
  sky: Sky = { cloud: 0, rain: 0, fog: 0, wind: 0, flash: 0, beam: 1 };
  /** Lights features add to the shared moving-light slots. */
  glows: Glow[] = [];
  target = new THREE.Vector3(4, 1, 0);
  goal = new THREE.Vector3(4, 1, 0);
  azimuth = Math.PI * 1.75;
  azGoal = Math.PI * 1.75;
  view = 40;
  viewGoal = 40;
  shake = 0;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private lampCanvas = document.createElement('canvas');
  private lampTex: THREE.CanvasTexture;
  private lamps = new Map<string, Lamp[]>();
  private shadowSize = 0;
  private a = new THREE.Color();
  private b = new THREE.Color();
  quality: Quality = 'high';
  scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog(0xffffff, 330, 760);
    this.scene.background = new THREE.Color();
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.lampCanvas.width = LIGHTMAP.w * 4;
    this.lampCanvas.height = LIGHTMAP.h * 4;
    this.lampTex = new THREE.CanvasTexture(this.lampCanvas);
    this.lampTex.flipY = false;
    this.lampTex.generateMipmaps = false;
    this.lampTex.minFilter = THREE.LinearFilter;
    U.uLightMap.value = this.lampTex;
    this.scene.environment = this.makeSky();
    this.setQuality('high');
    window.addEventListener('resize', () => this.resize());
  }

  private makeSky() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#5e97d8');
    gr.addColorStop(0.42, '#cfe4f2');
    gr.addColorStop(0.5, '#ffe9cf');
    gr.addColorStop(0.53, '#8a7a62');
    gr.addColorStop(1, '#a88c62');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(255,250,235,.95)';
    for (const [x, y, w] of [[40, 34, 26], [150, 26, 34], [210, 44, 18]]) {
      g.beginPath();
      g.ellipse(x, y, w, 7, 0, 0, 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.PMREMGenerator(this.renderer), rt = p.fromEquirectangular(t);
    p.dispose();
    t.dispose();
    return rt.texture;
  }

  setQuality(q: Quality) {
    this.quality = q;
    const size = q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024;
    if (size !== this.shadowSize) {
      this.shadowSize = size;
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.scale = q === 'high' ? 1 : q === 'medium' ? 0.8 : 0.6;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q === 'low' ? 0 : 4 });
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 1);
    // One invalid pixel would spread through the blur and black out the whole frame.
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace(/(vec4 texel = [^;]+;)/, '$1 texel = vec4(texel.r >= 0.0 ? min(texel.r, 64.0) : 0.0, texel.g >= 0.0 ? min(texel.g, 64.0) : 0.0, texel.b >= 0.0 ? min(texel.b, 64.0) : 0.0, 1.0);');
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, pr = Math.min(window.devicePixelRatio, 2) * this.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.setSize((w * pr) / 2, (h * pr) / 2);
  }

  setLamps(id: string, l: Lamp[] | null) {
    if (l) this.lamps.set(id, l); else this.lamps.delete(id);
    const g = this.lampCanvas.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.lampCanvas.width, this.lampCanvas.height);
    g.globalCompositeOperation = 'lighter';
    for (const set of this.lamps.values())
      for (const p of set) {
        const x = (p.x - LIGHTMAP.x) * 4, y = (p.z - LIGHTMAP.z) * 4, r = p.r * 4;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, p.c);
        gr.addColorStop(0.25, `color-mix(in srgb, ${p.c} 52%, black)`);
        gr.addColorStop(0.55, `color-mix(in srgb, ${p.c} 15%, black)`);
        gr.addColorStop(1, '#000');
        g.globalAlpha = p.i;
        g.fillStyle = gr;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    g.globalAlpha = 1;
    this.lampTex.needsUpdate = true;
  }

  /** Tints the time-of-day lighting for cloud, fog and lightning. */
  private applySky() {
    const s = this.sky, k = s.cloud, fog = this.scene.fog as THREE.Fog, day = 1 - this.night;
    const grey = this.a.setRGB(0.42, 0.49, 0.55).multiplyScalar(0.12 + day * 0.88);
    fog.color.lerp(grey, k * 0.8);
    grey.setRGB(0.66, 0.72, 0.75).multiplyScalar(0.1 + day * 0.9);
    fog.color.lerp(grey, s.fog * 0.85);
    fog.near = lerp(330, 235, s.fog);
    fog.far = lerp(760, 640, s.fog);
    this.sun.intensity *= 1 - Math.max(k * (0.55 + day * 0.27), s.fog * 0.55);
    grey.setRGB(0.6, 0.68, 0.78).multiplyScalar(0.35 + day * 0.65);
    this.hemi.color.lerp(grey, k * 0.75);
    this.hemi.groundColor.lerp(grey.multiplyScalar(0.55), k * 0.6);
    this.hemi.intensity *= 1 + k * day * 0.12;
    this.scene.environmentIntensity *= 1 - k * 0.25;
    if (s.flash > 0.01) {
      this.hemi.intensity += s.flash * 3.2;
      this.hemi.color.lerp(this.b.setRGB(0.72, 0.82, 1), Math.min(1, s.flash));
      fog.color.lerp(this.b.setRGB(0.5, 0.58, 0.75), Math.min(0.6, s.flash * 0.5));
    }
    (this.scene.background as THREE.Color).copy(fog.color);
  }

  setTime(hour: number) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= hour) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = smoothstep(A.h, B.h, hour);
    const mixC = (x: number, y: number, out: THREE.Color) => out.copy(this.a.set(x)).lerp(this.b.set(y), t);
    mixC(A.sun, B.sun, this.sun.color);
    mixC(A.sky, B.sky, this.hemi.color);
    mixC(A.ground, B.ground, this.hemi.groundColor);
    const fog = (this.scene.fog as THREE.Fog).color;
    mixC(A.fog, B.fog, fog);
    (this.scene.background as THREE.Color).copy(fog);
    this.sun.intensity = lerp(A.sunI, B.sunI, t);
    this.hemi.intensity = lerp(A.hemi, B.hemi, t);
    this.scene.environmentIntensity = lerp(A.env, B.env, t);
    this.renderer.toneMappingExposure = lerp(A.exp, B.exp, t);
    this.night = lerp(A.night, B.night, t);
    U.uNight.value = this.night;
    U.uGlow.value = this.night;
    this.bloom.strength = lerp(0.12, 0.42, this.night);
    this.applySky();
    this.sunCol.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    this.skyCol.copy(fog);

    // The sun arcs over the water side of town; the moon takes over near dusk and dawn.
    const day = clamp((hour - 5.4) / 14.4, 0, 1), ang = day * Math.PI;
    const isDay = hour > 5.4 && hour < 19.8;
    if (isDay) this.sunDir.set(Math.cos(ang) * 0.95 - 0.12, 0.12 + Math.sin(ang) * 1.05, 0.52).normalize();
    else this.sunDir.set(-0.62, 0.85, 0.28).normalize();
    // Fade through the swap so shadows do not jump.
    this.sun.intensity *= Math.min(1, Math.min(Math.abs(hour - 5.4), Math.abs(hour - 19.8)) * 3.5);
  }

  rotate(dir: number) {
    this.azGoal += (dir * Math.PI) / 2;
  }

  update(dt: number) {
    this.target.x = damp(this.target.x, this.goal.x, 9, dt);
    this.target.z = damp(this.target.z, this.goal.z, 9, dt);
    this.view = damp(this.view, this.viewGoal, 8, dt);
    this.azimuth = damp(this.azimuth, this.azGoal, 7, dt);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const asp = window.innerWidth / window.innerHeight, h = this.view / 2;
    this.camera.left = -h * asp;
    this.camera.right = h * asp;
    this.camera.top = h;
    this.camera.bottom = -h;
    const pitch = 0.6154797, D = 340, c = Math.cos(pitch) * D;
    const sx = (Math.random() - 0.5) * this.shake, sz = (Math.random() - 0.5) * this.shake;
    this.camera.position.set(this.target.x + Math.sin(this.azimuth) * c + sx, 1 + Math.sin(pitch) * D, this.target.z + Math.cos(this.azimuth) * c + sz);
    this.camera.lookAt(this.target.x + sx, 1, this.target.z + sz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const R = Math.min(150, Math.hypot(h * asp, h * 1.75) + 6), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - R) > 0.5) {
      cam.left = cam.bottom = -R;
      cam.right = cam.top = R;
      cam.near = 1;
      cam.far = 480;
      cam.updateProjectionMatrix();
    }
    // Snap the shadow frustum to whole texels to stop edges crawling while panning.
    const texel = (2 * cam.right) / this.shadowSize;
    const f = this.sunDir, right = new THREE.Vector3(0, 1, 0).cross(f).normalize(), up = f.clone().cross(right);
    const u = Math.round(this.target.dot(right) / texel) * texel, v = Math.round(this.target.dot(up) / texel) * texel, w = this.target.dot(f);
    this.sun.target.position.copy(right).multiplyScalar(u).addScaledVector(up, v).addScaledVector(f, w);
    this.sun.position.copy(this.sun.target.position).addScaledVector(f, 230);
  }

  render() {
    this.composer.render();
  }
}
