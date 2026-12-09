import * as THREE from 'three';
import { hallAmbient, hallFrame, hallSize } from './worldAO';

/**
 * Maxwell Food Centre hall lighting as one analytic field, evaluated only in the hall's own materials (no
 * scene lights, so nothing else in the city pays for it, and no per-light cost in the slowest spot of the game):
 *  - the lamp rows hung under the trusses (two per bay, the length of the hall) act as continuous line
 *    sources of cool white; they carry the hall at night and add a little by day;
 *  - by day the ridge skylights act as soft line sources of daylight;
 *  - the bounce off the orange trusses is kept subtle: inside the hall the ambient/GI term is partly
 *    desaturated, so steel counters and white tiles no longer take on a brown cast.
 * All in hall-local coordinates (maxwellHall.ts: floor 0.88, truss chord 6.18, ridge 8.78, bays at x = +-7.75).
 */
const ROWS_X = [-9.75, -5.75, 5.75, 9.75];
const ROW_Y = 5.52;
const SKY_X = [-7.75, 7.75];
const SKY_Y = 8.8;
const HALF_LEN = 36.6;

const U = {
  uHlInv: { value: new THREE.Matrix4() },
  uHlRot: { value: new THREE.Matrix3() },
  uHlTube: { value: new THREE.Vector3() },
  uHlSky: { value: new THREE.Vector3() },
  uHlDesat: { value: 0.55 },
};
const TUBE = new THREE.Color(1.0, 0.97, 0.92); // 4000 K tubes
const SKY = new THREE.Color(0.86, 0.92, 1.0); // overcast daylight through the skylights
/**
 * Levels. No dated night photograph of the hall was found: the fittings and surfaces come from the daytime set
 * (Commons, Maxwell Food Centre 2024 (04)-(11), 2024-05-14), the night level is judged (a hawker centre at
 * night is evenly and fairly brightly lit, a little cool, the stalls brighter than the aisles). The roof
 * underside is dark in every photograph, so the ridge strip only glows faintly by day and not at all at night.
 * ambDay / ambNight: the hall's bounced light (it also lights the people in it); leak: how much of the outdoor
 * ambient still counts under the roof.
 */
export const hallLight = { tubeDay: 4.5, tubeNight: 7.5, sky: 1.2, ridgeDay: 0.22, ridgeNight: 0.01, ambDay: [1.05, 1.0, 0.94], ambNight: [0.5, 0.48, 0.45], leakDay: 0.6, leakNight: 0.35 };
const ridgeMats: THREE.MeshStandardMaterial[] = [];

let poll = 0;
function setNight(night: boolean) {
  const t = night ? hallLight.tubeNight : hallLight.tubeDay;
  U.uHlTube.value.set(TUBE.r * t, TUBE.g * t, TUBE.b * t);
  const s = night ? 0 : hallLight.sky;
  U.uHlSky.value.set(SKY.r * s, SKY.g * s, SKY.b * s);
  for (const m of ridgeMats) m.emissiveIntensity = night ? hallLight.ridgeNight : hallLight.ridgeDay;
  const a = night ? hallLight.ambNight : hallLight.ambDay;
  hallAmbient.set(a[0], a[1], a[2], night ? hallLight.leakNight : hallLight.leakDay);
}

export function applyHallLight(hall: THREE.Object3D) {
  hall.updateMatrixWorld(true);
  U.uHlInv.value.copy(hall.matrixWorld).invert();
  U.uHlRot.value.setFromMatrix4(hall.matrixWorld);
  // the hall's box for the shared ambient (worldAO.ts HALL): x across, z along, from one corner
  {
    const e = hall.matrixWorld.elements;
    const ax = new THREE.Vector2(e[0], e[2]).normalize(); // hall +x in world xz
    const lz = new THREE.Vector2(e[8], e[10]).normalize(); // hall +z in world xz
    const d = new THREE.Vector2(-ax.y, ax.x); // the frame's depth direction
    const sgn = d.dot(lz) >= 0 ? -1 : 1;
    const o = new THREE.Vector3(-17, 0, sgn * (HALF_LEN + 1)).applyMatrix4(hall.matrixWorld);
    hallFrame.set(o.x, o.z, ax.x, ax.y);
    hallSize.set(34, (HALF_LEN + 1) * 2, o.y + 0.5, 9.5);
  }
  hall.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && !Array.isArray(m) && m.emissive && m.emissive.getHexString() === 'dff1ff' && !ridgeMats.includes(m)) ridgeMats.push(m);
  });
  setNight(false);
  (window as unknown as { __hallLight: unknown }).__hallLight = { U, hallLight, setNight };
  if (!poll && typeof window !== 'undefined') {
    let last = '';
    poll = window.setInterval(() => {
      const tod = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay ?? 'day';
      if (tod === last) return;
      last = tod;
      setNight(tod === 'night');
    }, 400);
  }
  const line = (xs: number[], y: number, col: string) =>
    xs
      .map(
        (x) => `{
    vec2 d = vec2(${x.toFixed(2)} - hp.x, ${y.toFixed(2)} - hp.y);
    float r = max(length(d), 0.05);
    vec3 Lw = uHlRot * vec3(d / r, 0.0);
    IncidentLight hl;
    // the lamps hang under the trusses and throw their light down: the roof above them stays dark
    hl.color = ${col} * (ends / (r + 0.8)) * ${col === 'uHlTube' ? 'smoothstep(-0.1, 0.9, d.y)' : '1.0'};
    hl.direction = normalize((viewMatrix * vec4(Lw, 0.0)).xyz);
    hl.visible = true;
    RE_Direct(hl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }`
      )
      .join('\n');
  const seen = new Set<THREE.Material>();
  hall.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || seen.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      seen.add(m);
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHlW;').replace(
          '#include <project_vertex>',
          `#include <project_vertex>
{
  vec4 hw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  hw = instanceMatrix * hw;
  #endif
  vHlW = (modelMatrix * hw).xyz;
}`
        );
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vHlW;
uniform mat4 uHlInv; uniform mat3 uHlRot; uniform vec3 uHlTube; uniform vec3 uHlSky; uniform float uHlDesat;`
          )
          .replace(
            '#include <lights_fragment_end>',
            `{
  vec3 hp = (uHlInv * vec4(vHlW, 1.0)).xyz;
  if (abs(hp.x) < 17.0 && abs(hp.z) < ${(HALF_LEN + 1).toFixed(1)} && hp.y < 9.6) {
    float ends = smoothstep(${(HALF_LEN + 0.6).toFixed(1)}, ${(HALF_LEN - 1.5).toFixed(1)}, abs(hp.z));
${line(ROWS_X, ROW_Y, 'uHlTube')}
${line(SKY_X, SKY_Y, 'uHlSky')}
    // keep the orange-truss bounce subtle: partly neutralise the ambient terms under the roof
    // (irradiance and radiance are added to reflectedLight inside lights_fragment_end, just below)
    irradiance = mix(irradiance, vec3(dot(irradiance, vec3(0.2126, 0.7152, 0.0722))), uHlDesat);
    #if defined( RE_IndirectSpecular )
    radiance = mix(radiance, vec3(dot(radiance, vec3(0.2126, 0.7152, 0.0722))), uHlDesat);
    iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(0.2126, 0.7152, 0.0722))), uHlDesat);
    #endif
  }
}
#include <lights_fragment_end>`
          );
      };
      m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|hallLight';
      m.needsUpdate = true;
    }
  });
}
