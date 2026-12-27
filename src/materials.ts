import * as THREE from 'three';
import type { PBR, Textures } from './textures';

export const LIGHTMAP = { x: -130, z: -80, w: 260, h: 150 };
const MAX_DYN = 8;

/** Uniforms shared by every material, including the water. */
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uGlow: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  uLightMap: { value: null as THREE.Texture | null },
  uLmRect: { value: new THREE.Vector4(LIGHTMAP.x, LIGHTMAP.z, LIGHTMAP.w, LIGHTMAP.h) },
  uDynPos: { value: Array.from({ length: MAX_DYN }, () => new THREE.Vector4(0, -99, 0, 1)) },
  uDynCol: { value: Array.from({ length: MAX_DYN }, () => new THREE.Vector3()) },
  uBeamPos: { value: new THREE.Vector3(0, 6, 0) },
  uBeamDir: { value: new THREE.Vector2(1, 0) },
  uBeam: { value: new THREE.Vector3(0.97, 50, 0) },
  uSwash: { value: 0 },
  /** Weather: surface wetness, wind strength (1 is a breeze), and drifting cloud shade. */
  uWet: { value: 0 },
  uWind: { value: 1 },
  uShade: { value: 0 },
};

/**
 * Night lighting without per-lamp light objects: static lamps are splatted into a top-down light map,
 * moving lights (sirens, headlamps) and the Coast Guard beam are evaluated analytically.
 */
export const BEACH_LIGHT = /* glsl */ `
uniform float uTime, uNight, uGlow;
uniform sampler2D uNoise, uLightMap;
uniform vec4 uLmRect;
uniform vec4 uDynPos[${MAX_DYN}];
uniform vec3 uDynCol[${MAX_DYN}];
uniform vec3 uBeamPos; uniform vec2 uBeamDir; uniform vec3 uBeam;
vec3 lampMap(vec2 xz) {
  vec2 uv = (xz - uLmRect.xy) / uLmRect.zw;
  vec2 e = smoothstep(vec2(0.0), vec2(0.02), uv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - uv);
  return texture2D(uLightMap, clamp(uv, 0.0, 1.0)).rgb * e.x * e.y;
}
vec3 beamLight(vec3 p) {
  vec2 d = p.xz - uBeamPos.xz; float l = length(d);
  float c = dot(d / max(l, 0.001), uBeamDir);
  float edge = smoothstep(uBeam.x, mix(uBeam.x, 1.0, 0.45), c);
  return vec3(0.86, 0.94, 1.0) * edge * smoothstep(uBeam.y, uBeam.y * 0.45, l) * uBeam.z;
}
vec3 beachLight(vec3 p, vec3 n) {
  vec3 c = lampMap(p.xz + n.xz * 0.8) * 2.1 * uNight * (0.55 + 0.45 * max(n.y, 0.0)) * smoothstep(11.0, 2.5, p.y);
  for (int i = 0; i < ${MAX_DYN}; i++) {
    vec3 d = uDynPos[i].xyz - p; float l = length(d);
    float a = max(0.0, 1.0 - l / uDynPos[i].w);
    c += uDynCol[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(l, 0.01)), 0.0));
  }
  return c + beamLight(p) * (0.5 + 0.5 * max(n.y, 0.0));
}
`;

interface PatchOpts { sway?: 'palm' | 'cloth'; macro?: number; sand?: boolean; glow?: boolean }

const SWAY: Record<string, string> = {
  palm: `
    vec3 wo = vec3(modelMatrix[3]);
    #ifdef USE_INSTANCING
    wo = (modelMatrix * instanceMatrix[3]).xyz;
    #endif
    float bend = clamp(position.y / 8.0, 0.0, 1.4); bend *= bend;
    float tip = uv.x;
    transformed.x += (sin(uTime * 0.9 + wo.x * 0.13 + wo.z * 0.07) * 0.22 + 0.1 + (uWind - 1.0) * (0.2 + 0.16 * sin(uTime * 2.6 + wo.x * 0.09))) * bend * (0.6 + uWind * 0.4);
    transformed.y += sin(uTime * 2.3 + wo.x + position.x * 1.7 + position.z * 1.3) * 0.13 * uWind * tip * tip;
    transformed.z += cos(uTime * 1.7 + wo.z + position.x) * 0.1 * uWind * tip;`,
  cloth: `transformed.y += sin(uTime * 2.2 + position.x * 2.0 + position.z * 1.4) * 0.04 * uv.y;`,
};

export function patch<T extends THREE.Material>(mat: T, o: PatchOpts = {}): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${o.sway ? 'uniform float uTime, uWind;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.sway ? SWAY[o.sway] : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp0 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp0 = instanceMatrix * wp0;
        #endif
        vWP = (modelMatrix * wp0).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nuniform float uSwash, uWet, uShade;\n${BEACH_LIGHT}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float soak = uWet * smoothstep(-0.2, 0.7, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
        diffuseColor.rgb *= 1.0 - soak * ${o.sand ? '0.36' : '0.42'};
        ${o.macro ? `{ vec3 mn = texture2D(uNoise, vWP.xz * 0.011).rgb; vec3 mm = texture2D(uNoise, vWP.xz * 0.043 + 0.3).rgb;
          diffuseColor.rgb *= mix(1.0, 0.62 + mn.r * 0.45 + mm.g * 0.32, ${o.macro.toFixed(2)}); }` : ''}
        ${o.sand ? `float wet = 1.0 - smoothstep(0.02, 0.26 + uSwash * 0.1, vWP.y + (texture2D(uNoise, vWP.xz * 0.06).r - 0.5) * 0.12);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.5, 0.45), wet);` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${o.sand ? 'roughnessFactor = mix(roughnessFactor, 0.32, wet);' : ''}
        roughnessFactor = mix(roughnessFactor, ${o.sand ? 'roughnessFactor * 0.7' : 'mix(0.38, 0.1, smoothstep(0.45, 0.62, texture2D(uNoise, vWP.xz * 0.05).r))'}, soak * 0.9);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.sand ? 'normal = normalize(mix(normal, nonPerturbedNormal, wet * 0.85));' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= 1.0 - uShade * smoothstep(0.44, 0.6, texture2D(uNoise, vWP.xz * 0.0042 + uTime * 0.0026).r);
        reflectedLight.indirectDiffuse += beachLight(vWP, inverseTransformDirection(normal, viewMatrix)) * diffuseColor.rgb;`);
  };
  mat.customProgramCacheKey = () => JSON.stringify(o);
  return mat;
}

export type MatKey =
  | 'sand' | 'deck' | 'wood' | 'painted' | 'thatch' | 'fringe' | 'stucco' | 'concrete' | 'asphalt' | 'metalRoof'
  | 'metal' | 'chrome' | 'brick' | 'plain' | 'gloss' | 'glass' | 'cloth' | 'glow' | 'window' | 'leaf' | 'neon' | 'skin';

/** Metres covered by one texture repeat. */
export const TILE: Partial<Record<MatKey, number>> = {
  sand: 9, deck: 2.8, wood: 2.4, painted: 2.4, thatch: 2, stucco: 4, concrete: 6, asphalt: 9, metalRoof: 3, metal: 2, brick: 2.4,
};

export type Mats = Record<MatKey, THREE.Material>;

export function makeMaterials(t: Textures): Mats {
  U.uNoise.value = t.noise;
  const std = (p: PBR | null, o: THREE.MeshStandardMaterialParameters = {}, po: PatchOpts = {}) =>
    patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...(p ?? {}), ...o }), po);
  const glowMat = (scale: string) => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGlow;')
        .replace('#include <opaque_fragment>', `outgoingLight *= ${scale};\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => scale;
    return m;
  };
  const glass = patch(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6,
  }));
  return {
    sand: std(t.sand, { normalScale: new THREE.Vector2(0.9, 0.9) }, { macro: 0.45, sand: true }),
    deck: std(t.deck, {}, { macro: 0.5 }),
    wood: std(t.wood),
    painted: std(t.painted),
    thatch: std(t.thatch),
    fringe: std(null, { map: t.fringe, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95 }),
    stucco: std(t.stucco),
    concrete: std(t.concrete, {}, { macro: 0.7 }),
    asphalt: std(t.asphalt, {}, { macro: 0.6 }),
    metalRoof: std(t.corrugated, { metalness: 0.45 }),
    metal: std(t.brushed, { metalness: 0.75 }),
    chrome: std(null, { metalness: 1, roughness: 0.16, envMapIntensity: 1.5 }),
    brick: std(t.brick),
    plain: std(null, { roughness: 0.78 }),
    gloss: patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.2 })),
    glass,
    cloth: std(null, { roughness: 0.92, side: THREE.DoubleSide }, { sway: 'cloth' }),
    glow: glowMat('(0.55 + uGlow * 3.4)'),
    window: glowMat('(0.12 + uGlow * 1.5)'),
    leaf: std(null, { roughness: 0.62, side: THREE.DoubleSide }, { sway: 'palm' }),
    neon: glowMat('(0.8 + uGlow * 2.2)'),
    skin: std(null, { roughness: 0.66 }),
  };
}

export const palmDepth = () => patchDepth(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
function patchDepth(m: THREE.MeshDepthMaterial) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.uniforms.uWind = U.uWind;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY.palm.replace(/uv\.x/g, '0.5')}`);
  };
  return m;
}
