import * as THREE from 'three';
import { hallAmbient, hallFrame, hallSize, hallStall, hallTubes } from './worldAO';
import { MX_FLOOR, MX_INNER_FRONT, MX_OUTER_FRONT, MX_ROW_END, MX_ROW_START, MX_SLOT_W, maxwellStallLayout } from './maxwellStalls';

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
/** share of a line source's point-approximated specular that is kept (see the shader) */
const LINE_SPEC = '0.3';

const U = {
  uHlInv: { value: new THREE.Matrix4() },
  uHlRot: { value: new THREE.Matrix3() },
  uHlTube: { value: new THREE.Vector3() },
  uHlSky: { value: new THREE.Vector3() },
  uHlDesat: { value: 0.55 },
  /** gain on the tube rows' and skylights' highlights (representative point, see the shader) */
  uHlSpec: { value: 0.06 },
  uHlStall: { value: new THREE.Vector3() },
  uHlSign: { value: new THREE.Vector3() },
  uHlFood: { value: new THREE.Vector3() },
  /** per unit: 1 = trading (tube and display lamps on), 0 = shuttered; [slot] = (row 0, 1, 2, 3) */
  uHlOpen: { value: Array.from({ length: 26 }, () => new THREE.Vector4(1, 1, 1, 1)) },
  /** the hall's reflection probe: its position in hall-local metres (see setHallEnv) */
  uHlProbe: { value: new THREE.Vector3(-7.5, MX_FLOOR + 1.7, 0) },
  uHlProbeOn: { value: 0 },
};

/** hall surfaces that reflect the hall probe (tagged userData.hallEnv in maxwellHall.ts) */
const envMats: THREE.MeshStandardMaterial[] = [];

/**
 * The hall's reflection probe (maxwellDressing.ts captureProbe) on its own glossy surfaces: the moulded table tops,
 * the quarry-tile floor, the steel pilasters and the display glass. The lookup is box-projected onto the hall's
 * bounds (Lagarde and Zanuttini 2012), so the tables mirror the truss and the lamps above them, not the view
 * from the probe's spot in the aisle, and the reflection stays put as you walk.
 */
export function setHallEnv(tex: THREE.Texture | null, probeWorld?: THREE.Vector3) {
  if (probeWorld) U.uHlProbe.value.copy(probeWorld).applyMatrix4(U.uHlInv.value);
  probeOn.value = tex ? 1 : 0;
  for (const m of [...envMats, ...probeMats]) {
    if (m.envMap === tex) continue;
    m.envMap = tex;
    m.needsUpdate = true;
  }
  // the close-up dressing is disposed with its probe: drop its materials
  if (!tex) probeMats.clear();
}

/** 1 while the hall probe is in place (until the first capture the dressing still has the sky) */
const probeOn = U.uHlProbeOn;
/** materials outside the hall's own mesh that reflect the hall probe (useHallProbe) */
const probeMats = new Set<THREE.MeshStandardMaterial>();

/**
 * The hall probe, box-projected, on a material that is not part of the hall's own mesh: the close-up dressing's
 * table tops, rims and stools, the steel, glass and melamine of the stalls (hawker/propMats.ts, shared with the
 * shop rooms). Only points inside the hall's box take the probe as a local reflection, and only once it has been
 * captured; everywhere else the material keeps the sky environment and its sky-visibility term (worldAO.ts).
 * Without this the gloss under the roof reflected the sky darkened by the roof's shade: no sheen at all.
 */
export function useHallProbe(m: THREE.MeshStandardMaterial) {
  probeMats.add(m);
  if (m.userData.hallProbe) return;
  m.userData.hallProbe = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, { uHlInv: U.uHlInv, uHlRot: U.uHlRot, uHlProbe: U.uHlProbe, uHlProbeOn: U.uHlProbeOn });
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
    sh.fragmentShader = '#define ZB_HALL_PROBE\n' + sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHlW;\nuniform mat4 uHlInv; uniform mat3 uHlRot; uniform vec3 uHlProbe;')
      .replace('#include <envmap_physical_pars_fragment>', ENV_PARS);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|hallProbe';
  m.needsUpdate = true;
}

/** world y of the hall's roof plane used for the box projection: the truss chords, about 7.4 m over the floor */
const PROBE_BOX_TOP = MX_FLOOR + 7.4;

const ENV_PARS = `
uniform float uHlProbeOn;
// set where the hall probe is the reflection (inside the hall's box, probe captured): worldAO.ts then leaves the
// reflection at full strength instead of scaling it by the sky visibility
float zbHlHit = 0.0;
` + THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
  `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			{
				// box projection in hall-local axes: where does the reflected ray leave the hall's box?
				vec3 bp = ( uHlInv * vec4( vHlW, 1.0 ) ).xyz;
				vec3 br = transpose( uHlRot ) * reflectVec;
				br += vec3( 1e-5 );
				const vec3 bmax = vec3( 17.0, ${PROBE_BOX_TOP.toFixed(2)}, ${(HALF_LEN + 1).toFixed(1)} );
				const vec3 bmin = vec3( -17.0, ${(MX_FLOOR - 0.05).toFixed(2)}, ${(-(HALF_LEN + 1)).toFixed(1)} );
				vec3 tf = max( ( bmax - bp ) / br, ( bmin - bp ) / br );
				float bt = min( min( tf.x, tf.y ), tf.z );
				if ( bt > 0.0 && abs( bp.x ) < 17.0 && abs( bp.z ) < ${(HALF_LEN + 1).toFixed(1)} && bp.y < ${PROBE_BOX_TOP.toFixed(2)} && uHlProbeOn > 0.5 ) {
					reflectVec = normalize( uHlRot * ( bp + br * bt - uHlProbe ) );
					zbHlHit = 1.0;
				}
			}`
);
if (!ENV_PARS.includes('uHlProbe')) console.warn('maxwellLight: env chunk changed, no box projection');
const TUBE = new THREE.Color(1.0, 0.97, 0.92); // 4000 K tubes
const SKY = new THREE.Color(0.86, 0.92, 1.0); // overcast daylight through the skylights
const STALL = new THREE.Color(0.95, 0.98, 1.0); // the stalls' own tubes: cool white, 5000-6500 K in the photographs
const SIGN = new THREE.Color(1.0, 0.96, 0.9); // a lightbox's mixed colours, averaged
const FOOD = new THREE.Color(1.0, 0.78, 0.52); // warm display lamps over the food (about 3000 K)
/**
 * Levels. No dated night photograph of the hall was found: the fittings and surfaces come from the daytime set
 * (Commons, Maxwell Food Centre 2024 (04)-(11), 2024-05-14), the night level is judged (a hawker centre at
 * night is evenly and fairly brightly lit, a little cool, the stalls brighter than the aisles). The roof
 * underside is dark in every photograph, so the ridge strip only glows faintly by day and not at all at night.
 * ambDay / ambNight: the hall's bounced light (it also lights the people in it); leak: how much of the outdoor
 * ambient still counts under the roof.
 */
/**
 * Stalls (2024-05-14 set: every trading stall is brighter inside than the aisle, white tiled walls and steel
 * counters lit by a ceiling tube; the lightboxes are the brightest things in the hall and light the counter
 * fronts and the people queuing; food behind glass sits under warm lamps).
 */
export const stallLight = { tubeDay: 9, tubeNight: 6, signDay: 0.9, signNight: 1.6, foodDay: 0.35, foodNight: 0.5, peopleDay: 3.2, peopleNight: 5.5 };
export const hallLight = { tubeDay: 4.5, tubeNight: 7.5, sky: 1.2, ridgeDay: 0.22, ridgeNight: 0.01, ambDay: [1.05, 1.0, 0.94], ambNight: [0.5, 0.48, 0.45], leakDay: 0.6, leakNight: 0.35 };
const ridgeMats: THREE.MeshStandardMaterial[] = [];

let poll = 0;
function setNight(night: boolean) {
  const t = night ? hallLight.tubeNight : hallLight.tubeDay;
  U.uHlTube.value.set(TUBE.r * t, TUBE.g * t, TUBE.b * t);
  const s = night ? 0 : hallLight.sky;
  U.uHlSky.value.set(SKY.r * s, SKY.g * s, SKY.b * s);
  for (const m of ridgeMats) m.emissiveIntensity = night ? hallLight.ridgeNight : hallLight.ridgeDay;
  const v = (c: THREE.Color, k: number, out: THREE.Vector3) => out.set(c.r * k, c.g * k, c.b * k);
  v(STALL, night ? stallLight.tubeNight : stallLight.tubeDay, U.uHlStall.value);
  v(SIGN, night ? stallLight.signNight : stallLight.signDay, U.uHlSign.value);
  v(FOOD, night ? stallLight.foodNight : stallLight.foodDay, U.uHlFood.value);
  hallStall.set(night ? stallLight.peopleNight : stallLight.peopleDay, night ? stallLight.signNight : stallLight.signDay, 0, 0);
  // the same rows and skylights as key light for the people in the hall (worldAO.ts HALL)
  hallTubes.set(U.uHlTube.value.x, U.uHlTube.value.y, U.uHlTube.value.z, s);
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
    if (m && !Array.isArray(m) && m.userData.hallEnv && !envMats.includes(m)) envMats.push(m);
    if (m && !Array.isArray(m) && m.emissive && m.emissive.getHexString() === 'dff1ff' && !ridgeMats.includes(m)) ridgeMats.push(m);
  });
  // which units trade (same layout the hall was built from)
  {
    const rowIdx = (fx: number) => (Math.abs(fx) > 7.5 ? (fx < 0 ? 0 : 1) : fx < 0 ? 2 : 3);
    for (const L of maxwellStallLayout()) {
      const al = Math.abs(L.lz);
      const slot = (L.lz < 0 ? 0 : 13) + Math.min(12, Math.max(0, Math.floor((al - MX_ROW_START) / MX_SLOT_W)));
      U.uHlOpen.value[slot].setComponent(rowIdx(L.row.frontX), L.closed ? 0 : 1);
    }
  }
  setNight(false);
  (window as unknown as { __hallLight: unknown }).__hallLight = { U, hallLight, stallLight, setNight };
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
    // diffuse from the nearest point of the line; the highlight from its "representative point", the point of the
    // line nearest the reflected view ray (Karis 2013), so glossy table tops and wet floors show the tubes as streaks
    // where a mirror would put them, with the energy spread along the line (a / (a + 0.5 / r)); the nearest-point
    // highlight is dropped, it put the whole line into one hot spot on the steel pilasters
    vec3 hlSpec = reflectedLight.directSpecular;
    RE_Direct(hl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    reflectedLight.directSpecular = hlSpec;
    {
      float sr = max(dot(d, hlR.xy) / max(dot(hlR.xy, hlR.xy), 1e-4), 0.0);
      vec3 rep = vec3(d, sr * hlR.z);
      vec3 Ls = normalize((viewMatrix * vec4(uHlRot * normalize(rep), 0.0)).xyz);
      float a = material.roughness * material.roughness;
      float dnl = saturate(dot(geometryNormal, Ls));
      reflectedLight.directSpecular += hl.color * dnl * BRDF_GGX(Ls, geometryViewDir, geometryNormal, material) * (uHlSpec * a / (a + 0.5 / r));
    }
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
  #ifdef USE_BATCHING
  hw = batchingMatrix * hw;
  #endif
  #ifdef USE_INSTANCING
  hw = instanceMatrix * hw;
  #endif
  vHlW = (modelMatrix * hw).xyz;
}`
        );
        // the hall's own surfaces: worldAO.ts HALL leaves the stall light to this shader
        sh.fragmentShader = '#define ZB_HALL_OWN\n#define ZB_LOCAL_ENV\n' + sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vHlW;
uniform mat4 uHlInv; uniform mat3 uHlRot; uniform vec3 uHlTube; uniform vec3 uHlSky; uniform float uHlDesat; uniform vec3 uHlStall; uniform float uHlSpec; uniform vec3 uHlSign; uniform vec3 uHlFood; uniform vec4 uHlOpen[26]; uniform vec3 uHlProbe;`
          )
          .replace('#include <envmap_physical_pars_fragment>', ENV_PARS)
          .replace(
            '#include <lights_fragment_end>',
            `{
  vec3 hp = (uHlInv * vec4(vHlW, 1.0)).xyz;
  if (abs(hp.x) < 17.0 && abs(hp.z) < ${(HALF_LEN + 1).toFixed(1)} && hp.y < 9.6) {
    float ends = smoothstep(${(HALF_LEN + 0.6).toFixed(1)}, ${(HALF_LEN - 1.5).toFixed(1)}, abs(hp.z));
    // the reflected view ray in hall-local axes (for the line sources' highlights)
    vec3 hlR = transpose(uHlRot) * (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz;
${line(ROWS_X, ROW_Y, 'uHlTube')}
${line(SKY_X, SKY_Y, 'uHlSky')}
${stallGlsl()}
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

/**
 * The stalls' own light, in hall-local coordinates (hp). A unit is SLOT_W wide along z and 3 m deep across x;
 * d is the depth from its front (+ toward the aisle, - into the unit). Three segment sources per unit, all from
 * maxwellHall.ts / hawker/maxwellDressing.ts geometry: the ceiling tube (1.2 m, 1.2 m behind the front, y 2.88
 * above the floor), the lightbox over the front (2.45 m wide, centre 3.91 m up, 0.29 m out, facing the aisle and
 * tilted down) and the display lamps over the counter (0.45 m behind the front, 0.45 m over the counter top).
 * Inside a unit only its own sources count (the side walls block the neighbours); out in the aisle the
 * neighbours' tubes and signs add too, so the floor shows no seams at the unit edges.
 */
function stallGlsl(): string {
  const F = MX_FLOOR;
  const seg = (lx: string, ly: string, zc: string, half: string, col: string, fall: string, lobe: string) => `{
        vec3 q = vec3(${lx}, ${ly}, clamp(hp.z, ${zc} - ${half}, ${zc} + ${half}));
        vec3 dv = q - hp;
        float r = max(length(dv), 0.05);
        vec3 Lh = dv / r;
        float k = ${fall} * ${lobe};
        if (k > 0.0005) {
          IncidentLight hl;
          hl.color = ${col} * (k * ends);
          hl.direction = normalize((viewMatrix * vec4(uHlRot * Lh, 0.0)).xyz);
          hl.visible = true;
          vec3 hlSpec = reflectedLight.directSpecular;
          RE_Direct(hl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          reflectedLight.directSpecular = hlSpec + (reflectedLight.directSpecular - hlSpec) * ${LINE_SPEC};
        }
      }`;
  const tubeY = (F + 2.88).toFixed(3);
  const signY = (F + 3.91).toFixed(3);
  const foodY = (F + 0.99 + 0.45).toFixed(3);
  return `
    {
      float sx = abs(hp.x), az = abs(hp.z);
      bool outer = sx > 7.5;
      float side = hp.x < 0.0 ? -1.0 : 1.0;
      float front = side * (outer ? ${MX_OUTER_FRONT.toFixed(2)} : ${MX_INNER_FRONT.toFixed(2)});
      float face = outer ? -side : side; // the direction the unit opens to
      float d = (hp.x - front) * face;
      if (d > -3.2 && d < 5.0 && az > ${(MX_ROW_START - 1.0).toFixed(2)} && az < ${(MX_ROW_END + 1.0).toFixed(2)} && hp.y < ${(F + 4.6).toFixed(2)}) {
        int row = outer ? (side < 0.0 ? 0 : 1) : (side < 0.0 ? 2 : 3);
        float fs = (az - ${MX_ROW_START.toFixed(3)}) / ${MX_SLOT_W.toFixed(4)};
        int s0 = int(floor(fs));
        float zs = sign(hp.z + 1e-4);
        for (int o = -1; o <= 1; o++) {
          int s = s0 + o;
          if (s < 0 || s > 12) continue;
          bool own = o == 0;
          if (!own && d < 0.0) continue; // inside a unit the side walls hide the neighbours
          float open = uHlOpen[(zs < 0.0 ? 0 : 13) + s][row];
          float zc = zs * (${MX_ROW_START.toFixed(3)} + (float(s) + 0.5) * ${MX_SLOT_W.toFixed(4)});
          // out in the aisle a neighbour's light comes in at a slant past the pilasters
          float spill = own ? 1.0 : smoothstep(0.0, 1.2, d);
          if (open > 0.0) {
            float tx = front - face * 1.2;
            ${seg('tx', tubeY, 'zc', '0.6', 'uHlStall', '(open * spill / (r * r + 0.9))', 'smoothstep(-0.2, 0.4, ' + tubeY + ' - hp.y)')}
            if (own && d < 0.7) {
              float fx = front - face * 0.45;
              ${seg('fx', foodY, 'zc', '0.7', 'uHlFood', '(open / (r * r + 0.25)) * smoothstep(1.0, 0.4, r) * smoothstep(0.7, 0.25, d)', '1.0')}
            }
          }
          if (d > -0.15) {
            float gx = front + face * 0.29;
            // the lightbox faces the aisle, tilted 6 degrees down: nothing behind its face is lit
            ${seg('gx', signY, 'zc', '1.22', 'uHlSign', '(spill * (0.3 + 0.7 * open) / (r * r + 1.0))', 'max(0.0, dot(-Lh, normalize(vec3(face, -0.1, 0.0))))')}
          }
        }
      }
    }`;
}

/**
 * The hall's shader-only light sources as scene lights of the same strength, for the baked-GI tracer
 * (gi/giProbeBake.ts): without them the probes under the roof carry only the sky and the sun's bounce, and the
 * hall's tube-lit floor, stalls and trusses never bounce. Same conventions as the shader above (IncidentLight colour
 * = irradiance): a tube row gives E = C / r below it, which a row of point sources Δ apart matches with intensity
 * C Δ / 2 each (∫ r dz / (r² + z²)^1.5 = 2 / r); a stall tube and a lightbox give E = C / r², a point source of
 * intensity C. Spot lights aimed down (the rows and tubes light nothing above them), lightboxes aimed into the aisle.
 */
export function hallLightsForBake(night: boolean, center: THREE.Vector3, radius: number): THREE.Object3D[] {
  if (!U.uHlInv.value.determinant()) return [];
  const M = U.uHlInv.value.clone().invert();
  const out: THREE.Object3D[] = [];
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M);
  const add = (col: THREE.Color, k: number, p: THREE.Vector3, aim: THREE.Vector3, angle: number) => {
    if (k <= 0 || p.distanceTo(center) > radius) return;
    const s = new THREE.SpotLight(col.clone(), k, 0, angle, 0.6, 2);
    s.position.copy(p);
    s.target.position.copy(aim);
    out.push(s, s.target);
  };
  const t = night ? hallLight.tubeNight : hallLight.tubeDay;
  const STEP = 3;
  for (const x of ROWS_X)
    for (let z = -HALF_LEN + STEP / 2; z < HALF_LEN; z += STEP) add(TUBE, (t * STEP) / 2, at(x, ROW_Y, z), at(x, ROW_Y - 1, z), 1.45);
  const F = MX_FLOOR;
  for (const L of maxwellStallLayout()) {
    const fx = L.row.frontX;
    const outer = Math.abs(fx) > 7.5;
    const face = outer ? -Math.sign(fx) : Math.sign(fx);
    if (!L.closed) {
      const tx = fx - face * 1.2;
      add(STALL, night ? stallLight.tubeNight : stallLight.tubeDay, at(tx, F + 2.88, L.lz), at(tx, F + 1.88, L.lz), 1.45);
    }
    const gx = fx + face * 0.29;
    add(SIGN, (night ? stallLight.signNight : stallLight.signDay) * (L.closed ? 0.3 : 1), at(gx, F + 3.91, L.lz), at(gx + face, F + 3.81, L.lz), 1.4);
  }
  return out;
}
