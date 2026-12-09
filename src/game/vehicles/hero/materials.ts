// Materials of the hero taxi, authored in code. One instance per key, shared across the car.
import * as THREE from 'three';
import type { MatKey } from './types';

const cache = new Map<string, THREE.Material>();
type Def = THREE.MeshPhysicalMaterialParameters;
const DEFS: Record<MatKey, Def> = {
  paint: { color: '#1f6ee8', roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035 },
  paintJamb: { color: '#1c62d0', roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 },
  primerBlack: { color: '#0b0c0d', roughness: 0.75 },
  glass: { color: '#dfe9e6', roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.22, ior: 1.52, specularIntensity: 1, envMapIntensity: 1.2, depthWrite: false },
  glassTint: { color: '#28322f', roughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.2, depthWrite: false },
  frit: { color: '#050505', roughness: 0.35 },
  blackGloss: { color: '#050506', roughness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.05 },
  blackSatin: { color: '#0d0e0f', roughness: 0.42 },
  blackGrain: { color: '#141516', roughness: 0.78 },
  greyGrain: { color: '#2a2c2f', roughness: 0.8 },
  rubber: { color: '#0a0a0a', roughness: 0.9 },
  tyre: { color: '#0d0d0e', roughness: 0.86 },
  chrome: { color: '#f2f4f6', roughness: 0.04, metalness: 1 },
  satinMetal: { color: '#b9bdc2', roughness: 0.32, metalness: 1 },
  alloy: { color: '#b5b8bc', roughness: 0.34, metalness: 0.9, clearcoat: 0.5, clearcoatRoughness: 0.12 },
  steelDark: { color: '#26282b', roughness: 0.55, metalness: 0.8 },
  castIron: { color: '#3a3532', roughness: 0.8, metalness: 0.6 },
  brakeDisc: { color: '#8a8d91', roughness: 0.38, metalness: 1 },
  caliper: { color: '#5a5d61', roughness: 0.6, metalness: 0.7 },
  zinc: { color: '#9aa0a6', roughness: 0.5, metalness: 0.9 },
  exhaust: { color: '#6b655e', roughness: 0.55, metalness: 0.9 },
  heatShield: { color: '#c9ccd0', roughness: 0.45, metalness: 1 },
  underbody: { color: '#101112', roughness: 0.9 },
  lensClear: { color: '#ffffff', roughness: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 1.3, depthWrite: false },
  lensRed: { color: '#c00a14', roughness: 0.05, transparent: true, opacity: 0.55, envMapIntensity: 1.2, depthWrite: false },
  lensAmber: { color: '#e88a10', roughness: 0.05, transparent: true, opacity: 0.7, depthWrite: false },
  lensSmoke: { color: '#1a1c1e', roughness: 0.05, transparent: true, opacity: 0.5, depthWrite: false },
  reflector: { color: '#f4f6f8', roughness: 0.06, metalness: 1 },
  emitWhite: { color: '#ffffff', emissive: '#f4f8ff', emissiveIntensity: 0.6, roughness: 0.3 },
  emitWarm: { color: '#fff1d6', emissive: '#ffe2ad', emissiveIntensity: 0.6, roughness: 0.3 },
  emitRed: { color: '#5a0508', emissive: '#ff1a1a', emissiveIntensity: 0.25, roughness: 0.3 },
  emitAmber: { color: '#6b3a05', emissive: '#ff9a1a', emissiveIntensity: 0.1, roughness: 0.3 },
  emitGreen: { color: '#0a3a14', emissive: '#30ff5a', emissiveIntensity: 1.2, roughness: 0.4 },
  emitBlue: { color: '#0a1a4a', emissive: '#4f8dff', emissiveIntensity: 1.0, roughness: 0.4 },
  fabricSeat: { color: '#2e3135', roughness: 0.95, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color('#6a6f78') },
  fabricDark: { color: '#1b1d20', roughness: 0.95, sheen: 0.4, sheenRoughness: 0.7 },
  headliner: { color: '#b9b7b0', roughness: 0.97 },
  carpet: { color: '#17181a', roughness: 1 },
  plasticDash: { color: '#17181a', roughness: 0.7 },
  plasticLight: { color: '#c8c8c4', roughness: 0.6 },
  softTouch: { color: '#1d1e21', roughness: 0.85 },
  leather: { color: '#16171a', roughness: 0.55 },
  seatbelt: { color: '#1a1b1d', roughness: 0.8 },
  rubberMat: { color: '#0e0e0f', roughness: 0.85 },
  screenOff: { color: '#020304', roughness: 0.06 },
  paper: { color: '#f1efe8', roughness: 0.9 },
  whitePlastic: { color: '#e6e7e4', roughness: 0.35, clearcoat: 0.4 },
};

export function heroMaterial(key: MatKey): THREE.Material {
  let m = cache.get(key);
  if (!m) {
    const d = DEFS[key];
    // every part carries an occlusion value per vertex in its colour attribute (assemble() adds white where a part has none)
    m = new THREE.MeshPhysicalMaterial({ vertexColors: !d.transparent, ...d });
    m.name = 'hero_' + key;
    cache.set(key, m);
  }
  return m;
}
export const isTransparent = (key: MatKey) => Boolean(DEFS[key].transparent);
