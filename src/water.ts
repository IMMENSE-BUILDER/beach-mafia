import * as THREE from 'three';
import { BEACH_LIGHT, U } from './materials';
import type { Textures } from './textures';
import { HEAD, PIER, SEA, SHORE_GLSL, WAVE_GLSL, shoreZ } from './layout';
import type { Env } from './env';

const RECT = { x: -200, z: 10, w: 400, h: 200 };
const MAXP = 2600;

/** Wake particles are splatted top-down into a texture that the water shader reads as foam. */
export class Water {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private rt = new THREE.WebGLRenderTarget(2048, 1024, { depthBuffer: false });
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(RECT.x, RECT.x + RECT.w, -RECT.z, -(RECT.z + RECT.h), 0, 10);
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAXP * 3);
  private info = new Float32Array(MAXP * 2);
  private p: { x: number; z: number; vx: number; vz: number; age: number; life: number; r: number; g: number; a: number }[] = [];
  private pilings: [number, number][] = [];

  constructor(private env: Env, t: Textures) {
    for (let z = 24; z < PIER.z1; z += 5) this.pilings.push([PIER.x0 + 0.4, z], [PIER.x1 - 0.4, z]);
    for (let z = HEAD.z0 + 0.6; z <= HEAD.z1; z += 4.7) for (let x = HEAD.x0 + 0.6; x <= HEAD.x1; x += 5.13) this.pilings.push([x, z]);

    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('info', new THREE.BufferAttribute(this.info, 2).setUsage(THREE.DynamicDrawUsage));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 info; varying float vA; void main(){ vA = info.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = info.x * ${(2048 / RECT.w).toFixed(3)} * 2.; }`,
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = max(0.,1.-d); gl_FragColor = vec4(vec3(a*a*vA),1.); }',
    });
    const pts = new THREE.Points(this.geo, pm);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.cam.position.set(0, 5, 0);
    this.cam.up.set(0, 0, -1);
    this.cam.lookAt(0, 0, 0);

    const g = new THREE.PlaneGeometry(760, 420, 300, 190);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 16 + 210);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...U,
        uFoam: { value: t.foam }, uWaterN: { value: t.waterN }, uWake: { value: this.rt.texture },
        uSun: { value: env.sunDir }, uSunCol: { value: env.sunCol }, uSky: { value: env.skyCol }, uView: { value: new THREE.Vector3() },
        uRough: SEA.rough, uRain: { value: 0 },
        uFogR: { value: new THREE.Vector2(330, 760) }, uAmb: { value: 1 }, uSkyAmb: { value: new THREE.Color() },
      },
      vertexShader: `
        uniform float uTime; varying vec3 vP; varying float vD;
        ${SHORE_GLSL} ${WAVE_GLSL}
        void main(){ vec3 p = position; p.y = waveY(p.xz, uTime); vP = p;
          vec4 mv = modelViewMatrix * vec4(p,1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        ${BEACH_LIGHT} ${SHORE_GLSL}
        uniform sampler2D uFoam, uWaterN, uWake; uniform vec3 uSun, uSunCol, uSky, uView, uSkyAmb; uniform vec2 uFogR; uniform float uRough, uRain, uShade;
        varying vec3 vP; varying float vD;
        void main(){
          vec2 p = vP.xz; float off = p.y - shoreZ(p.x); float t = uTime;
          float depth = seaDepth(p) + vP.y;
          vec2 big = texture2D(uNoise, p * 0.009 + t * 0.002).rg - 0.5;
          vec3 n1 = texture2D(uWaterN, p * 0.055 + vec2(t * 0.013, -t * 0.021) + big * 0.12).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uWaterN, p * vec2(0.13, 0.15) + vec2(-t * 0.03, t * 0.018)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(uWaterN, p * 0.021 + vec2(t * 0.006, -t * 0.008)).xyz * 2.0 - 1.0;
          vec2 slope = (n1.xy * 0.42 + n2.xy * 0.26 + n3.xy * 0.4) * (0.72 + uRough * 0.28);
          float drops = 0.0;
          if (uRain > 0.01) for (int i = 0; i < 2; i++) {
            vec2 q = p * (1.15 + float(i) * 0.5) + float(i) * 7.3, c = floor(q), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5);
            float a = fract(t * 1.1 + h.x * 9.0), d = length(fract(q) - 0.3 - h * 0.4);
            drops += smoothstep(0.07, 0.0, abs(d - a * 0.34)) * (1.0 - a) * uRain * 0.42;
          }
          vec3 n = normalize(vec3(slope.x, 1.6, slope.y));
          float wake = texture2D(uWake, vec2((p.x - ${RECT.x.toFixed(1)}) / ${RECT.w.toFixed(1)}, 1.0 - (p.y - ${RECT.z.toFixed(1)}) / ${RECT.h.toFixed(1)})).r;

          // Water body: turquoise over the sand bar, blue past the drop-off, with darker reef patches.
          float dk = 1.0 - exp(-depth * 0.42);
          vec3 shallow = vec3(0.10, 0.56, 0.54), mid = vec3(0.012, 0.29, 0.36), deep = vec3(0.004, 0.105, 0.2);
          vec3 col = mix(shallow, mid, smoothstep(0.0, 0.62, dk));
          col = mix(col, deep, smoothstep(0.55, 1.0, dk));
          float reef = smoothstep(0.12, 0.3, texture2D(uNoise, p * 0.017 + 0.4).g - 0.5) * smoothstep(1.0, 2.6, depth) * smoothstep(9.0, 5.0, depth);
          col *= 1.0 - reef * 0.42;
          col *= 0.86 + big.x * 0.5 + (n1.x + n2.y) * 0.2;
          float sh = 1.0 - uShade * smoothstep(0.44, 0.6, texture2D(uNoise, p * 0.0042 + t * 0.0026).r);
          vec3 light = uSunCol * sh * max(uSun.y, 0.0) * 0.34 + uSkyAmb;
          float caus = texture2D(uFoam, p * 0.11 + slope * 0.12 + t * 0.01).r * texture2D(uFoam, p * 0.09 - slope * 0.1 - t * 0.012).r;
          col += vec3(0.5, 0.75, 0.6) * caus * exp(-depth * 1.0) * 0.9;
          col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.72, 1.0, 1.06), clamp(uRough - 1.0, 0.0, 1.5) * 0.36);
          col *= light;
          col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.72, 1.0, 1.22), uNight * 0.5);

          float ndv = max(dot(n, uView), 0.0);
          float fres = 0.04 + 0.9 * pow(max(1.0 - ndv, 0.0), 4.0);
          col = mix(col, uSky * 0.9, fres * 0.55);
          vec3 hv = normalize(uSun + uView);
          vec3 gn = normalize(vec3(slope.x * 1.5, 1.25, slope.y * 1.5));
          float spec = pow(max(dot(gn, hv), 0.0), 240.0) * 2.6 + pow(max(dot(gn, hv), 0.0), 40.0) * 0.09;
          col += uSunCol * spec * (1.0 - wake * 0.6);

          // Lamp reflections: march away from the viewer to the lamps that would mirror here.
          vec2 vh = normalize(uView.xz); vec3 refl = vec3(0.0);
          float br = 0.12 + 1.5 * smoothstep(0.02, 0.5, n1.y + n2.x * 0.6);
          for (int i = 0; i < 5; i++) { float k = 2.5 + float(i) * 3.2; vec3 lm = lampMap(p - vh * k + slope * (3.0 + k * 0.3)); refl += lm * sqrt(lm) * vec3(1.1, 0.85, 0.62) * (1.0 - float(i) * 0.15); }
          col += refl * uNight * 0.2 * br;
          vec3 dynL = beachLight(vP, n);
          col += dynL * (vec3(0.05, 0.13, 0.15) + br * 0.08);

          // Foam: rolling surf sets, the lapping edge, wakes and piling collars.
          float lace = texture2D(uFoam, p * vec2(0.13, 0.17) + slope * 0.1 + vec2(0.0, t * 0.02)).r;
          float lace2 = texture2D(uFoam, p * 0.31 - slope * 0.08 - vec2(t * 0.013, 0.0)).r;
          float wob = (texture2D(uNoise, vec2(p.x * 0.012, t * 0.006)).r - 0.5) * 9.0 + (texture2D(uNoise, p * 0.05).g - 0.5) * 2.4;
          float fr = fract((off + wob) / 8.5 + t * 0.085);
          float gate = smoothstep(0.38, 0.62, texture2D(uNoise, vec2(p.x * 0.009 + floor((off + wob) / 8.5 + t * 0.085) * 0.37, 0.7)).r + 0.12);
          float zone = smoothstep(19.0, 6.0, off) * smoothstep(-0.5, 2.0, off);
          float crest = pow(max(1.0 - fr, 0.0), 9.0) + pow(max(1.0 - fr, 0.0), 2.6) * lace * 0.75;
          float foam = crest * zone * mix(gate, 1.0, smoothstep(9.0, 3.0, off)) * (0.5 + lace2 * 0.9);
          float edge = smoothstep(0.3, 0.02, depth);
          foam += edge * (0.35 + lace2 * 0.9);
          foam += smoothstep(0.62, 0.9, wake + (lace2 - 0.5) * 0.4) * 0.9 + wake * (lace * 0.9 + lace2 * 0.7);
          foam += smoothstep(0.55, 0.9, n3.x * 0.6 + n1.y * 0.7) * lace2 * 0.22 * smoothstep(20.0, 60.0, off);
          foam += smoothstep(0.42, 0.95, n3.y * 0.7 + n1.x * 0.6 + big.y) * lace * (uRough - 1.0) * 0.3 * smoothstep(8.0, 30.0, off) + drops;
          foam = clamp(foam, 0.0, 1.0);
          vec3 fl = uSunCol * max(uSun.y, 0.0) * 0.26 + uSkyAmb * 0.85 + beachLight(vP, vec3(0.0, 1.0, 0.0)) * 0.3;
          col = mix(col, vec3(0.93, 0.97, 0.96) * fl, foam);

          float alpha = mix(0.32, 1.0, 1.0 - exp(-depth * 1.15));
          alpha = clamp(alpha * smoothstep(0.0, 0.07, depth) + foam * 0.85 * smoothstep(-0.01, 0.03, depth), 0.0, 1.0);
          col = mix(col, uSky, smoothstep(uFogR.x, uFogR.y, vD));
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
  }

  /** Foam puff drifting at (vx, vz) metres per second. */
  puff(x: number, z: number, vx: number, vz: number, r: number, grow: number, life: number, a: number) {
    if (this.p.length > MAXP - this.pilings.length - 80) this.p.shift();
    this.p.push({ x, z, vx, vz, age: 0, life, r, g: grow, a });
  }

  update(dt: number, floats: { x: number; z: number; r: number }[]) {
    let n = 0;
    const put = (x: number, z: number, r: number, a: number) => {
      if (n >= MAXP) return;
      this.pos[n * 3] = x;
      this.pos[n * 3 + 2] = z;
      this.info[n * 2] = r;
      this.info[n * 2 + 1] = a;
      n++;
    };
    const t = U.uTime.value;
    for (const [x, z] of this.pilings) if (z > shoreZ(x)) put(x, z, 1.15 + Math.sin(t * 1.4 + x + z) * 0.16, 0.95);
    for (const f of floats) put(f.x, f.z, f.r, 0.75);
    let w = 0;
    for (const p of this.p) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const k = p.age / p.life;
      put(p.x, p.z, p.r + p.g * p.age, p.a * (1 - k) * (1 - k * 0.4));
      this.p[w++] = p;
    }
    this.p.length = w;
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.info.needsUpdate = true;
    const r = this.env.renderer, old = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 1);
    r.clear();
    r.render(this.scene, this.cam);
    r.setRenderTarget(old);

    const u = this.mat.uniforms;
    this.env.camera.getWorldDirection(u.uView.value).negate();
    u.uSkyAmb.value.copy(this.env.hemi.color).multiplyScalar(this.env.hemi.intensity * 0.55);
    const f = this.env.scene.fog as THREE.Fog;
    u.uFogR.value.set(f.near, f.far);
    u.uRain.value = this.env.sky.rain;
    U.uSwash.value = Math.sin(t * 0.55) * 0.5 + 0.5;
  }
}
