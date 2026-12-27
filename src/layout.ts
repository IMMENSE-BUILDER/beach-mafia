import { clamp, lerp, smoothstep } from './util';

/** World axes: +X runs along the coast, +Z points out to sea. One unit is one metre. */
export const DECK = 2.0;
export const ROAD_Y = 1.4;
export const BW = { z0: -28, z1: -6, lotZ1: -16, x0: -110, x1: 110 };
export const ROAD = { z0: -42, z1: -30 };
export const ALLEY = { z0: -56, z1: -44 };
export const PIER = { x0: 16, x1: 22, z0: -6, z1: 40 };
export const HEAD = { x0: 4, x1: 36, z0: 40, z1: 60 };
export const BEACH = { z0: -4, z1: 12 };
export const BOATHOUSE = { x: 31, z: 48, w: 8, d: 8 };
export const BERTH = { x: 39.4, z: 49 };
export const SKIFF_BERTH = { x: 20, z: 63.4 };
export const PILE = { x: 25, z: 57 };
export const VAN = { x: 12, z: -38.6 };
export const BUOY_Z = 92;
export const LIGHTHOUSE = { x: -104, z: 52 };
export const TILE_M = 2;

/** Gaps in the lots where the road meets the boardwalk, and stairs down to the sand. */
export const ROAD_LINKS = [-96, -64, -32, 0, 32, 64, 96];
export const STAIRS = [-80, -48, -16, 48, 80];

export interface Parcel { id: number; x0: number; x1: number; cost: number; owned: boolean }
export const makeParcels = (): Parcel[] => [
  { id: 0, x0: -96, x1: -64, cost: 22000, owned: false },
  { id: 1, x0: -64, x1: -32, cost: 9000, owned: false },
  { id: 2, x0: -32, x1: 0, cost: 0, owned: true },
  { id: 3, x0: 0, x1: 32, cost: 0, owned: true },
  { id: 4, x0: 32, x1: 64, cost: 9000, owned: false },
  { id: 5, x0: 64, x1: 96, cost: 22000, owned: false },
];

export const shoreZ = (x: number) => 22 + 2.2 * Math.sin(x * 0.045) + 1.3 * Math.sin(x * 0.11 + 1.7);
export const SHORE_GLSL = 'float shoreZ(float x) { return 22.0 + 2.2 * sin(x * 0.045) + 1.3 * sin(x * 0.11 + 1.7); }\nfloat seaDepth(vec2 p) { float s = max(0.0, p.y - shoreZ(p.x)); return min(9.0, s * 0.075 + s * s * 0.004); }';

export function terrainY(x: number, z: number) {
  const s = shoreZ(x) - z;
  if (s > 0) return (1.05 * (1 - Math.exp(-s * 0.055))) / 0.785;
  return -Math.min(9, -s * 0.075 + s * s * 0.004);
}

const onPier = (x: number, z: number) =>
  (x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1) || (x >= HEAD.x0 && x <= HEAD.x1 && z >= HEAD.z0 && z <= HEAD.z1);
export const PIER_STEPS = { z0: 4, z1: 8 };

/** Height a person stands at, including ramps and stairs. */
export function walkY(x: number, z: number) {
  if (z < BW.z0) return lerp(ROAD_Y + (z > ROAD.z1 || z < ROAD.z0 ? 0.12 : 0), DECK, smoothstep(-29.6, BW.z0, z));
  if (z <= BW.z1 && Math.abs(x) <= 110) return DECK;
  if (onPier(x, z)) return DECK;
  let y = terrainY(x, z);
  if (z < BW.z1 + 2.6) for (const s of STAIRS) if (Math.abs(x - s) < 2.4) y = lerp(DECK, y, clamp((z - BW.z1) / 2.4, 0, 1));
  if (z > PIER_STEPS.z0 - 0.4 && z < PIER_STEPS.z1 + 0.4) {
    const d = Math.min(Math.abs(x - PIER.x0), Math.abs(x - PIER.x1));
    if (d < 2) y = lerp(DECK, y, d / 2);
  }
  return y;
}

/** Wave height multiplier, shared with the water shader. */
export const SEA = { rough: { value: 1 } };

export function waveY(x: number, z: number, t: number) {
  const k = (smoothstep(0, 30, z - shoreZ(x)) * 0.8 + 0.2) * SEA.rough.value;
  return (
    (Math.sin(x * 0.11 + z * 0.23 + t * 1.1) * 0.13 + Math.sin(x * -0.19 + z * 0.13 + t * 0.8) * 0.1 + Math.sin(z * 0.41 + x * 0.05 + t * 1.7) * 0.05) * k +
    Math.sin(t * 0.55) * 0.045
  );
}
export const WAVE_GLSL = `
uniform float uRough;
float waveY(vec2 p, float t) {
  float k = (smoothstep(0.0, 30.0, p.y - shoreZ(p.x)) * 0.8 + 0.2) * uRough;
  return (sin(p.x * 0.11 + p.y * 0.23 + t * 1.1) * 0.13 + sin(p.x * -0.19 + p.y * 0.13 + t * 0.8) * 0.1 + sin(p.y * 0.41 + p.x * 0.05 + t * 1.7) * 0.05) * k + sin(t * 0.55) * 0.045;
}`;

/** Is open water at this point deep enough for a boat, and clear of the pier? */
export function navigable(x: number, z: number) {
  if (z - shoreZ(x) < 9) return false;
  if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 10) return false;
  if (x > HEAD.x0 - 1.6 && x < HEAD.x1 + 1.6 && z < HEAD.z1 + 1.4) return false;
  return Math.abs(x) < 170 && z < 172;
}
