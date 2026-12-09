// Materials of the hero taxi, authored in code. One instance per key, shared across the car.
import * as THREE from 'three';
import type { MatKey } from './types';

const cache = new Map<string, THREE.Material>();
type Def = THREE.MeshPhysicalMaterialParameters;
const DEFS: Record<MatKey, Def> = {
  paint: { color: '#0049d0', roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 },
  paintJamb: { color: '#0a47c4', roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 },
  primerBlack: { color: '#0b0c0d', roughness: 0.75 },
  // casts a shadow, draws nothing (shell.ts, shadow_hull)
  shadowOnly: { color: '#000000', colorWrite: false, depthWrite: false },
  glass: { color: '#dfe9e6', roughness: 0.02, metalness: 0, transmission: 0, transparent: true, opacity: 0.22, ior: 1.52, specularIntensity: 1, envMapIntensity: 2.6, depthWrite: false },
  glassScreen: { color: '#dfe9e6', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.16, ior: 1.52, envMapIntensity: 2.6, depthWrite: false },
  glassTint: { color: '#28322f', roughness: 0.02, transparent: true, opacity: 0.34, envMapIntensity: 2.6, depthWrite: false },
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

const NOISE = /* glsl */ `
float heroH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float heroN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(heroH(i), heroH(i + vec3(1,0,0)), f.x), mix(heroH(i + vec3(0,1,0)), heroH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(heroH(i + vec3(0,0,1)), heroH(i + vec3(1,0,1)), f.x), mix(heroH(i + vec3(0,1,1)), heroH(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 heroG(vec3 p){ float e = 0.3; float n = heroN(p); return vec3(heroN(p + vec3(e,0,0)) - n, heroN(p + vec3(0,e,0)) - n, heroN(p + vec3(0,0,e)) - n) / e; }
`;
/** How used the car looks: 0 showroom, 1 a three-year-old taxi washed weekly. */
export const heroWear = { value: 1 };

/** Car paint: base coat under a clear coat with fine orange peel and swirl marks, road film low on the body,
 *  spray plumes behind the wheels, stone chips on the nose, rain-streak ghosts under the belt. All from the
 *  vehicle-space position, so no texture is used. The vertex colour is the occlusion of gaps and returns. */
function paintHooks(m: THREE.MeshPhysicalMaterial, jamb: boolean) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.heroWear = heroWear;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeroPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeroPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHeroPos;\nuniform float heroWear;\nuniform mat3 normalMatrix;\n${NOISE}\nfloat heroFilm; float heroAo;`)
      .replace('#include <color_fragment>', /* glsl */ `
        heroAo = 1.0;
        #ifdef USE_COLOR
          heroAo = vColor.r;
          diffuseColor.rgb *= vColor.rgb;
        #endif
        {
          vec3 p = vHeroPos;
          float low = smoothstep(0.66, 0.2, p.y);
          float film = low * (0.45 + 0.55 * heroN(p * vec3(7.0, 16.0, 7.0)));
          // plumes thrown up behind each wheel
          float side = smoothstep(0.6, 0.8, abs(p.x));
          float plume = 0.0;
          plume += smoothstep(1.02, 0.86, p.z) * smoothstep(0.25, 0.8, p.z) * smoothstep(0.62, 0.2, p.y);
          plume += smoothstep(-1.68, -1.8, p.z) * smoothstep(-2.25, -1.9, p.z) * smoothstep(0.7, 0.25, p.y);
          film = clamp(film + plume * side * (0.5 + 0.5 * heroN(p * 40.0)), 0.0, 1.0);
          // ghosts of rain runs below the glass, the mirrors and the handles
          float run = 0.6 * pow(heroN(vec3(p.z * 85.0, 3.7, p.x * 2.0)), 5.0) * smoothstep(0.97, 0.86, p.y) * smoothstep(0.45, 0.7, p.y) * side;
          heroFilm = clamp((film * 0.85 + run * 0.5) * heroWear, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.31, 0.28), heroFilm * 0.2);
          // stone chips on the nose: pin-pricks through to the primer
          vec3 cp = p * 520.0;
          float fw = length(fwidth(cp));
          float chip = step(0.9935, heroH(floor(cp))) * smoothstep(1.95, 2.2, p.z) * smoothstep(0.78, 0.6, p.y) * clamp(1.0 - fw * 0.9, 0.0, 1.0) * heroWear;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.17), chip * 0.85);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + heroFilm * 0.3, 0.0, 1.0);')
      .replace('#include <clearcoat_normal_fragment_begin>', /* glsl */ `#include <clearcoat_normal_fragment_begin>
        #ifdef USE_CLEARCOAT
        {
          // orange peel: the lacquer's own gentle waviness, a few millimetres across
          vec3 q = vHeroPos * 520.0;
          float fade = clamp(1.0 - length(fwidth(q)) * 0.55, 0.0, 1.0);
          // (each band fades out before its waves get as small as a pixel, so nothing sparkles at a distance)
          vec3 q2 = vHeroPos * 170.0, q3 = vHeroPos * 45.0;
          float fade2 = clamp(1.0 - length(fwidth(q2)) * 0.55, 0.0, 1.0), fade3 = clamp(1.0 - length(fwidth(q3)) * 0.55, 0.0, 1.0);
          vec3 g = heroG(q2) * ${jamb ? '0.02' : '0.0075'} * fade2 + heroG(q) * ${jamb ? '0.015' : '0.006'} * fade + heroG(q3) * 0.003 * fade3;
          // swirl marks: hairline rings from years of washing, seen only round a highlight
          vec3 cell = floor(vHeroPos * 5.0) + 0.5;
          vec3 cc = (cell + (vec3(heroH(cell), heroH(cell + 7.1), heroH(cell + 13.7)) - 0.5) * 0.8) / 5.0;
          vec3 d = vHeroPos - cc;
          float rr = length(d) * 4200.0;
          float fr = clamp(1.0 - fwidth(rr) * 0.6, 0.0, 1.0);
          g += normalize(d + 1e-5) * sin(rr) * 0.006 * fr * heroWear;
          clearcoatNormal = normalize(clearcoatNormal + normalMatrix * g);
        }
        #endif`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= (1.0 - heroFilm * 0.65) * smoothstep(0.15, 0.7, heroAo);
          material.clearcoatRoughness = clamp(material.clearcoatRoughness + heroFilm * 0.3, 0.0, 1.0);
        #endif`);
  };
  m.customProgramCacheKey = () => 'heroPaint' + (jamb ? 'J' : '');
}

/** Glass: reflections stay at full strength however clear the pane is; the windscreen also carries a light
 *  dust with the two wiper sweeps wiped clean in it. */
function glassHooks(m: THREE.MeshPhysicalMaterial, screen: boolean) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.heroWear = heroWear;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeroPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeroPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHeroPos;\nuniform float heroWear;\n${NOISE}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        {
          float dust = 0.0;
          ${screen ? /* glsl */ `
          // position on the glass: across the car and up the slope from the screen's foot
          vec2 g = vec2(vHeroPos.x, length(vec2(vHeroPos.z - 1.16, vHeroPos.y - 0.935)));
          vec2 a = g - vec2(0.06, 0.03), b = g - vec2(0.66, 0.02);
          float ra = length(a), rb = length(b);
          float sa = smoothstep(0.7, 0.685, ra) * smoothstep(0.1, 0.13, ra) * step(0.0, a.y) * smoothstep(-0.02, 0.03, -a.x + a.y * 0.2);
          float sb = smoothstep(0.6, 0.585, rb) * smoothstep(0.08, 0.11, rb) * step(0.0, b.y) * smoothstep(-0.02, 0.03, -b.x + b.y * 0.12);
          float swept = clamp(sa + sb, 0.0, 1.0);
          float lip = (smoothstep(0.672, 0.688, ra) * smoothstep(0.704, 0.69, ra) * step(0.0, a.y) * step(a.x, 0.0) + smoothstep(0.572, 0.588, rb) * smoothstep(0.604, 0.59, rb) * step(0.0, b.y) * step(b.x, 0.0)) * 0.5;
          dust = (0.085 * (1.0 - swept * 0.85) + lip * 0.05) * (0.7 + 0.3 * heroN(vHeroPos * 60.0)) * heroWear;` : 'dust = 0.02 * heroWear * heroN(vHeroPos * 50.0);'}
          vec3 spec = totalSpecular;
          // what the pane hides of the scene behind it is its Fresnel reflectance, not how bright the reflection happens to be
          float s = 0.04 + 0.96 * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 5.0);
          float base = clamp(diffuseColor.a + dust, 0.0, 1.0);
          float al = base + (1.0 - base) * s;
          vec3 body = mix(totalDiffuse, vec3(0.62, 0.6, 0.56) * (0.35 + totalDiffuse * 0.0 + 0.65 * clamp(dot(normal, vec3(0.0, 1.0, 0.0)) * 0.5 + 0.6, 0.0, 1.0)), clamp(dust / max(base, 1e-3), 0.0, 1.0));
          outgoingLight = (body * base + spec + totalEmissiveRadiance) / max(al, 1e-3);
          diffuseColor.a = al;
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'heroGlass' + (screen ? 'S' : '');
}

export function heroMaterial(key: MatKey): THREE.Material {
  let m = cache.get(key);
  if (!m) {
    const d = DEFS[key];
    // every part carries an occlusion value per vertex in its colour attribute (assemble() adds white where a part has none)
    m = new THREE.MeshPhysicalMaterial({ vertexColors: !d.transparent, ...d });
    m.name = 'hero_' + key;
    if (key === 'paint' || key === 'paintJamb') paintHooks(m as THREE.MeshPhysicalMaterial, key === 'paintJamb');
    if (key === 'glass' || key === 'glassTint' || key === 'glassScreen' || key === 'lensClear' || key === 'lensRed') glassHooks(m as THREE.MeshPhysicalMaterial, key === 'glassScreen');
    cache.set(key, m);
  }
  return m;
}
/** Lamps: 0 is daytime (emitters barely glow), 1 is night with the side, head, fog and tail lamps on. Sets
 *  the shared emitter materials, so every lamp of the car follows at once. */
const LAMP_GLOW: Partial<Record<MatKey, [number, number]>> = { emitWhite: [0.6, 28], emitWarm: [0.6, 14], emitRed: [0.25, 9], emitAmber: [0.1, 0.1] };
export function setHeroLamps(level: number) {
  for (const k of Object.keys(LAMP_GLOW) as MatKey[]) {
    const [day, night] = LAMP_GLOW[k]!;
    (heroMaterial(k) as THREE.MeshPhysicalMaterial).emissiveIntensity = day + (night - day) * Math.min(1, Math.max(0, level));
  }
}
export const isTransparent = (key: MatKey) => Boolean(DEFS[key].transparent);
