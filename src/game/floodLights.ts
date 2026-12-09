import * as THREE from 'three';

/**
 * Architectural floodlights for a single landmark, evaluated only in that landmark's own materials: a short
 * loop of spot-shaped lights added to the physical BRDF at night. The rest of the city never pays for them,
 * which is what makes real-looking floodlighting affordable on every tier (a THREE.SpotLight would add its cost
 * to every lit material in the scene).
 *
 * Each flood: position, aim point, colour (linear), intensity, beam (inner/outer half-angles in degrees) and
 * `reach`, the distance at which the light has fallen to half (wide-beam LED panels lose little over ~10 m).
 */
export interface Flood {
  p: [number, number, number];
  aim: [number, number, number];
  color: [number, number, number];
  intensity: number;
  inner: number;
  outer: number;
  reach: number;
}

const MAX = 8;
const night = { value: 0 };
let poll = 0;
function startPoll() {
  if (poll || typeof window === 'undefined') return;
  poll = window.setInterval(() => {
    const tod = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay;
    night.value = tod === 'night' ? 1 : 0;
  }, 400);
}

/**
 * Warm uplighting along eave and balcony lines: a light strip at each height washes up the wall above it,
 * fading over `rise` metres. Analytic (no light objects), limited to a disc round the building so shared
 * materials elsewhere are untouched.
 */
export interface EaveWash {
  center: [number, number];
  radius: number;
  heights: number[];
  color: [number, number, number];
  intensity: number;
  rise: number;
  /** weight of walls and of downward faces (eave soffits, bracket sets), and how far up the soffits still catch it (m) */
  wall?: number;
  under?: number;
  underRise?: number;
  /**
   * Lamps on a ledge are points, not a strip: spacing (m) of the pools along each wall (0 = an even band). Each pool
   * spreads as it rises, so the soffits a few metres up read as lit bays and the band evens out higher up.
   */
  pool?: number;
  /** 0..1: how much less of the wash pale, unsaturated finishes (cream fascias) take: the photographed lamps light
   * the lacquer and the soffits, the cream infill only by spill (it clipped white at the same strength). */
  paleCut?: number;
}

/** Patch every MeshStandardMaterial under `root` with the given floods (and optional eave wash), night only. */
export function applyFloodlights(root: THREE.Object3D, floods: Flood[], key: string, wash?: EaveWash) {
  const fl = floods.slice(0, MAX);
  const P = fl.map((f) => new THREE.Vector3(...f.p));
  const D = fl.map((f) => new THREE.Vector3(f.aim[0] - f.p[0], f.aim[1] - f.p[1], f.aim[2] - f.p[2]).normalize());
  const C = fl.map((f) => new THREE.Vector3(...f.color).multiplyScalar(f.intensity));
  const K = fl.map((f) => new THREE.Vector3(Math.cos((f.outer * Math.PI) / 180), Math.cos((f.inner * Math.PI) / 180), f.reach));
  while (P.length < MAX) {
    P.push(new THREE.Vector3());
    D.push(new THREE.Vector3(0, -1, 0));
    C.push(new THREE.Vector3());
    K.push(new THREE.Vector3(0, 1, 1));
  }
  const H = (wash?.heights ?? []).slice(0, MAX);
  while (H.length < MAX) H.push(-1e4);
  const k = '_' + key.replace(/\W/g, '');
  const uniforms: Record<string, { value: unknown }> = {
    ['uFlP' + k]: { value: P }, ['uFlD' + k]: { value: D }, ['uFlC' + k]: { value: C }, ['uFlK' + k]: { value: K },
    uFlN: night, ['uFlAmt' + k]: { value: 1 },
    ['uWsH' + k]: { value: H },
    ['uWsC' + k]: { value: new THREE.Vector3(...(wash?.color ?? [0, 0, 0])).multiplyScalar(wash?.intensity ?? 0) },
    ['uWsA' + k]: { value: new THREE.Vector4(wash?.center[0] ?? 0, wash?.center[1] ?? 0, wash?.radius ?? 0, wash?.rise ?? 1) },
    ['uWsW' + k]: { value: new THREE.Vector4(wash?.wall ?? 1, wash?.under ?? 0.4, wash?.underRise ?? wash?.rise ?? 1, wash?.pool ?? 0) },
    ['uWsP' + k]: { value: wash?.paleCut ?? 0 },
  };
  (window as unknown as Record<string, unknown>)['__flood_' + key] = uniforms;
  const nF = fl.length, nW = wash ? Math.min(wash.heights.length, MAX) : 0;
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || seen.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      seen.add(m);
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, uniforms);
        // world position for the wash (once per shader, shared by every patch)
        if (!sh.vertexShader.includes('varying vec3 vFlW;')) {
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vFlW;')
            .replace(
              '#include <project_vertex>',
              `#include <project_vertex>
{
  vec4 flw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  flw = instanceMatrix * flw;
  #endif
  vFlW = (modelMatrix * flw).xyz;
}`
            );
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlW;\nuniform float uFlN;');
        }
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform vec3 uFlP${k}[${MAX}]; uniform vec3 uFlD${k}[${MAX}]; uniform vec3 uFlC${k}[${MAX}]; uniform vec3 uFlK${k}[${MAX}];
uniform float uFlAmt${k}; uniform float uWsH${k}[${MAX}]; uniform vec3 uWsC${k}; uniform vec4 uWsA${k}; uniform vec4 uWsW${k}; uniform float uWsP${k};`
          )
          .replace(
            '#include <lights_fragment_end>',
            `if (uFlN > 0.5) {
  for (int i = 0; i < ${nF}; i++) {
    vec3 lv = (viewMatrix * vec4(uFlP${k}[i], 1.0)).xyz - geometryPosition;
    float d = length(lv);
    vec3 L = lv / d;
    vec3 sd = normalize((viewMatrix * vec4(uFlD${k}[i], 0.0)).xyz);
    float cone = smoothstep(uFlK${k}[i].x, uFlK${k}[i].y, dot(-L, sd));
    float att = 1.0 / (1.0 + (d / uFlK${k}[i].z) * (d / uFlK${k}[i].z));
    IncidentLight fli;
    fli.color = uFlC${k}[i] * (cone * att * uFlAmt${k});
    fli.direction = L;
    fli.visible = true;
    RE_Direct(fli, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  ${nW ? `if (length(vFlW.xz - uWsA${k}.xy) < uWsA${k}.z) {
    // walls only (the light grazes up them); undersides of the eave above catch a little too
    vec3 nW = (vec4(geometryNormal, 0.0) * viewMatrix).xyz;
    float wall = 1.0 - abs(nW.y);
    float under = max(-nW.y, 0.0);
    // a lamp on each ledge throws its light up: the wall above it within a couple of metres, the soffit and
    // bracket sets of the eave above it (facing down, so they take it head-on) over a longer reach
    float w = 0.0, u = 0.0;
    // along-wall coordinate for the pools (the wall's own tangent; soffits use the world x + z diagonal)
    vec2 tw = length(nW.xz) > 0.3 ? normalize(vec2(-nW.z, nW.x)) : vec2(0.7071);
    float sAl = dot(vFlW.xz - uWsA${k}.xy, tw);
    float cyc = uWsW${k}.w > 0.0 ? 0.5 + 0.5 * cos(6.2832 * sAl / uWsW${k}.w) : 1.0;
    for (int i = 0; i < ${nW}; i++) {
      float dy = vFlW.y - uWsH${k}[i];
      // the pool narrows the band near the lamp and evens out over about 3 m of rise (mean kept at 1)
      float pl = uWsW${k}.w > 0.0 ? mix(2.6 * cyc * cyc * cyc, 1.0, smoothstep(0.0, 3.0, dy)) : 1.0;
      w += dy > 0.0 ? exp(-dy / uWsA${k}.w) * pl : 0.0;
      u += dy > 0.0 ? exp(-dy / uWsW${k}.z) * pl : 0.0;
    }
    // pale finishes judged on the smooth colour (material x vertex tint), not the textured albedo, whose grain made
    // the cut flicker pixel by pixel
    #if defined( USE_COLOR_ALPHA )
    vec3 alb = diffuse * vColor.rgb;
    #elif defined( USE_COLOR )
    vec3 alb = diffuse * vColor;
    #else
    vec3 alb = diffuse;
    #endif
    float pale = smoothstep(0.45, 0.8, dot(alb, vec3(0.2126, 0.7152, 0.0722))) * (1.0 - smoothstep(0.3, 0.6, (max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) / max(max(alb.r, max(alb.g, alb.b)), 1e-3)));
    reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * uWsC${k} * ((w * wall * uWsW${k}.x + u * under * uWsW${k}.y) * uFlAmt${k} * (1.0 - uWsP${k} * pale));
  }` : ''}
}
#include <lights_fragment_end>`
          );
      };
      m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|flood:' + key;
      m.needsUpdate = true;
    }
  });
  startPoll();
}

// 5000-5500 K LED panels and a ~6000 K porch light, as linear RGB
// neutral, not warm: the 2023 photos read cool-white with saturated figures
const K5200: [number, number, number] = [1.0, 0.95, 0.9];
const K6000: [number, number, number] = [0.96, 0.97, 1.0];

/**
 * Sri Mariamman's gateway floodlighting, from the night photographs (Commons, Wikimania 2023, "Sri Mariamman
 * Temple" 03003 / 03004, 2023-08-21): four LED panels on the gateway cornice aimed up and in at the middle of
 * the third tier (lowest tiers nearly blown out, the top still clearly lit), one up each side face, and a cool
 * porch downlight under the door lintel. Positions from the landmark model (am-landmarks).
 */
export const SRI_MARIAMMAN_FLOODS: Flood[] = [
  { p: [-97.94, 6.75, 178.24], aim: [-97.2, 11.6, 182.0], color: K5200, intensity: 3.3, inner: 28, outer: 55, reach: 9 },
  { p: [-99.16, 6.75, 185.34], aim: [-97.2, 11.6, 182.0], color: K5200, intensity: 3.3, inner: 28, outer: 55, reach: 9 },
  { p: [-98.34, 6.75, 180.2], aim: [-97.2, 11.6, 182.0], color: K5200, intensity: 2.1, inner: 24, outer: 50, reach: 9 },
  { p: [-98.88, 6.75, 183.36], aim: [-97.2, 11.6, 182.0], color: K5200, intensity: 2.1, inner: 24, outer: 50, reach: 9 },
  { p: [-95.4, 6.75, 178.3], aim: [-95.0, 13.6, 179.3], color: K5200, intensity: 1.2, inner: 20, outer: 45, reach: 8 },
  { p: [-96.6, 6.75, 186.2], aim: [-96.2, 13.6, 185.2], color: K5200, intensity: 1.2, inner: 20, outer: 45, reach: 8 },
  { p: [-97.86, 5.2, 181.91], aim: [-97.6, 0.2, 181.95], color: K6000, intensity: 1.2, inner: 35, outer: 70, reach: 3 },
];
