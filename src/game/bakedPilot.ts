import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Baked pilot (?bakedPilot=1): one stretch of Pagoda St (about 40 m, both rows, the walkways, paving, kerbs,
 * drains) built by code in Blender, lit by Cycles path tracing into lightmaps, exported as glTF with KTX2
 * textures and meshopt (tools/bakedpilot, docs/pipeline/BAKED.md). This module loads it, places it, swaps
 * out what the procedural layers draw there, and lights it from its bakes:
 *
 * - sky light and its bounces: lm_sky (the game's own day sky, path traced), scaled by the scene's
 *   environment intensity;
 * - sun bounce: lm_sun.rgb, scaled by the sun's intensity;
 * - direct sun: at the baked sun position (the game's SUN_DIR, 12:30) the baked direct term (lm_sun.a,
 *   soft path-traced shadows) replaces the shadow-mapped diffuse; at any other sun position the dynamic
 *   directional light and its shadow map take over, so the time of day still works;
 * - specular: the scene's environment and the dynamic sun, occluded by the baked AO.
 *
 * Small parts (louvre blades, balusters, dentils, stock) carry the same terms per vertex.
 */

// Street frame (tools/bakedpilot/plots.json): t along the OSM centre line of Pagoda St from A, s to its north side
const A = [-109.4, 194.7] as const;
const U = [0.8678614079316325, 0.496806377397598] as const;
const T0 = 74.0;
/** Paving level of the mall in the game (footpaths are 0.12). */
const GROUND_Y = 0.12;
/** The sun position the bake used (renderPipeline SUN_DIR, 2026-12-08 12:30 SGT). */
const BAKED_SUN = new THREE.Vector3(-0.10592697707862118, 0.9075564843160739, -0.40635046856480067).normalize();
const BAKED_SUN_I = 3.6;
const BASE = '/models/bakedpilot/';

export function bakedPilotEnabled(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('bakedPilot')) return q.get('bakedPilot') !== '0';
    return localStorage.getItem('zb.bakedPilot') === '1';
  } catch {
    return false;
  }
}

function toTS(x: number, z: number): [number, number] {
  const dx = x - A[0], dz = z - A[1];
  return [dx * U[0] + dz * U[1], -dx * U[1] + dz * U[0]];
}
function toXZ(t: number, s: number): [number, number] {
  return [A[0] + U[0] * t - U[1] * s, A[1] + U[1] * t + U[0] * s];
}

/** Buildings whose footprint centre lies in the pilot's two rows are not drawn by the procedural layers. */
export function pilotSkipsBuilding(cx: number, cz: number): boolean {
  if (!bakedPilotEnabled()) return false;
  const [t, s] = toTS(cx, cz);
  return t > 76 && t < 111.5 && Math.abs(s) > 4 && Math.abs(s) < 32;
}

/** Ground the pilot paves (its kiosks replace the game's there). */
export function inPilotStreet(x: number, z: number): boolean {
  if (!bakedPilotEnabled()) return false;
  const [t, s] = toTS(x, z);
  return t > 74 && t < 113 && s > -10.5 && s < 6.5;
}

export interface PilotData {
  kiosks: { x: number; z: number; fx: number; fz: number }[];
  colliders: [number, number][][];
}
let pilotData: PilotData | null = null;
/** Kiosk placements and collision rings of the pilot (public/models/bakedpilot/pilot.json), fetched once. */
export async function loadPilotData(): Promise<PilotData | null> {
  if (!bakedPilotEnabled()) return null;
  if (pilotData) return pilotData;
  try {
    const r = await fetch(BASE + 'pilot.json');
    pilotData = (await r.json()) as PilotData;
  } catch {
    pilotData = { kiosks: [], colliders: [] };
  }
  return pilotData;
}
export function pilotDataSync(): PilotData | null {
  return pilotData;
}

// ------------------------------------------------------------------------------------------------ shading

const LIGHT_PARS = /* glsl */ `
uniform sampler2D uLmSun;
uniform float uSkyK;
uniform float uSunK;
uniform float uBakedSun;
uniform vec3 uSunCol;
`;
// replaces <lights_fragment_maps>: irradiance from the bakes only (no IBL irradiance, no ambient/hemisphere)
const LIGHT_ATLAS = /* glsl */ `
#if defined( RE_IndirectDiffuse )
{
  vec4 zlS = texture2D( lightMap, vLightMapUv );
  vec4 zlU = texture2D( uLmSun, vLightMapUv );
  irradiance = zlS.rgb * zlS.rgb * 8.0 * uSkyK + zlU.rgb * zlU.rgb * 8.0 * uSunK + uBakedSun * zlU.a * zlU.a * 8.0 * uSunK * uSunCol;
}
#endif
`;
const LIGHT_VERTEX = /* glsl */ `
#if defined( RE_IndirectDiffuse )
irradiance = vLsky.rgb * vLsky.rgb * 8.0 * uSkyK + vLsun.rgb * vLsun.rgb * 8.0 * uSunK + uBakedSun * vLsun.a * vLsun.a * 8.0 * uSunK * uSunCol;
#endif
`;
/** The rest of three's lights_fragment_maps (environment specular), kept after our irradiance block. */
function specularTail(): string {
  const orig = THREE.ShaderChunk.lights_fragment_maps;
  const cut = orig.indexOf('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )');
  return cut >= 0 ? orig.slice(cut) : '';
}
/** ?bakedPilotDebug=diffuse|direct|specular shows one term of the pilot's shading (for checking captures). */
const DEBUG = (() => {
  try {
    return new URLSearchParams(location.search).get('bakedPilotDebug') ?? '';
  } catch {
    return '';
  }
})();
const DEBUG_OUT =
  DEBUG === 'diffuse' ? 'outgoingLight = reflectedLight.indirectDiffuse;'
  : DEBUG === 'direct' ? 'outgoingLight = reflectedLight.directDiffuse + reflectedLight.directSpecular;'
  : DEBUG === 'specular' ? 'outgoingLight = reflectedLight.indirectSpecular;'
  : '';
// the dynamic sun's diffuse is dropped while the baked direct term stands in for it (specular stays dynamic)
const DIRECT_GATE = /* glsl */ `
#include <lights_fragment_begin>
reflectedLight.directDiffuse *= 1.0 - uBakedSun;
`;
// specular occlusion from the baked AO only (the lightmap already holds the diffuse occlusion); the
// city's sky-visibility / GI patch in the global aomap chunk is deliberately not included here
const AO_ATLAS = /* glsl */ `
#ifdef USE_AOMAP
  float zbAo = texture2D( aoMap, vAoMapUv ).r;
  float zbDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( zbDotNV, zbAo, material.roughness );
#endif
`;
const AO_VERTEX = /* glsl */ `
{
  float zbDotNV = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( zbDotNV, vLsky.a, material.roughness );
}
`;

interface PilotUniforms {
  uLmSun: THREE.IUniform<THREE.Texture | null>;
  uSkyK: THREE.IUniform<number>;
  uSunK: THREE.IUniform<number>;
  uBakedSun: THREE.IUniform<number>;
  uSunCol: THREE.IUniform<THREE.Color>;
}
const shared: PilotUniforms = {
  uLmSun: { value: null },
  uSkyK: { value: 1 },
  uSunK: { value: 1 },
  uBakedSun: { value: 1 },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
};

function atlasMaterial(src: THREE.MeshStandardMaterial, lmSky: THREE.Texture, lmSun: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, aoMap: src.aoMap,
    metalness: 0, roughness: 1, lightMap: lmSky, lightMapIntensity: 1,
  });
  // the lightmaps sample the same unique UVs as the baked colour map (GLTFLoader set its channel)
  const ch = src.map?.channel ?? 0;
  lmSky.channel = ch;
  lmSun.channel = ch;
  m.name = src.name;
  const uni = { ...shared, uLmSun: { value: lmSun } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, { uSkyK: shared.uSkyK, uSunK: shared.uSunK, uBakedSun: shared.uBakedSun, uSunCol: shared.uSunCol });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIGHT_PARS)
      .replace('#include <lights_fragment_begin>', DIRECT_GATE)
      .replace('#include <lights_fragment_maps>', LIGHT_ATLAS + specularTail())
      .replace('#include <aomap_fragment>', AO_ATLAS)
      .replace('#include <opaque_fragment>', DEBUG_OUT + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bakedPilotAtlas' + DEBUG;
  m.userData.bakedPilot = true;
  return m;
}

function vertexMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.7 });
  m.name = 'bp_vtx';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSkyK: shared.uSkyK, uSunK: shared.uSunK, uBakedSun: shared.uBakedSun, uSunCol: shared.uSunCol, uLmSun: shared.uLmSun });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _alb;\nattribute vec4 _lsky;\nattribute vec4 _lsun;\nvarying vec4 vAlb;\nvarying vec4 vLsky;\nvarying vec4 vLsun;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlb = _alb; vLsky = _lsky; vLsun = _lsun;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIGHT_PARS + '\nvarying vec4 vAlb;\nvarying vec4 vLsky;\nvarying vec4 vLsun;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vAlb.rgb;')
      .replace('#include <lights_fragment_begin>', DIRECT_GATE)
      .replace('#include <lights_fragment_maps>', LIGHT_VERTEX + specularTail())
      .replace('#include <aomap_fragment>', AO_VERTEX);
  };
  m.customProgramCacheKey = () => 'bakedPilotVertex';
  m.userData.bakedPilot = true;
  return m;
}

export interface BakedPilot {
  group: THREE.Group;
  stats: { triangles: number[]; drawCalls: number; textureMB: number; loadMs: number; state: number[] };
}

/** Load and place the pilot; returns null when the switch is off or the files are missing. */
export async function loadBakedPilot(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Promise<BakedPilot | null> {
  if (!bakedPilotEnabled()) return null;
  const t0 = performance.now();
  const ktx2 = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const lm = async (name: string) => {
    const t = await ktx2.loadAsync(BASE + name);
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = false;
    // no mip chain: lightmaps are smooth, and their small charts would bleed into each other in the mips
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  };
  let gltf;
  try {
    gltf = await loader.loadAsync(BASE + 'pagoda_pilot.glb');
  } catch (e) {
    console.warn('[bakedPilot] could not load the pilot', e);
    return null;
  }
  const maps: Record<string, { sky: THREE.Texture; sun: THREE.Texture }> = {};
  for (const g of ['N', 'S', 'G']) {
    try {
      maps[g] = { sky: await lm(`${g}_lm_sky.ktx2`), sun: await lm(`${g}_lm_sun.ktx2`) };
    } catch {
      /* group not baked */
    }
  }
  const glass = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.06, metalness: 0 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff6ea });
  const vtx = vertexMaterial();
  const root = gltf.scene;
  const lods = new Map<string, THREE.LOD>();
  const tris = [0, 0, 0];
  let calls = 0;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  for (const mesh of meshes) {
    // node names: <group>_lod<k> (a multi-material node loads as a group of meshes)
    const nodeName = mesh.parent && mesh.parent !== root && /_lod\d$/.test(mesh.parent.name) ? mesh.parent.name : mesh.name;
    const m = /^([A-Z]v?)_lod(\d)/.exec(nodeName);
    if (!m) continue;
    const g = m[1], level = +m[2];
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (src.name === 'bp_glass') mesh.material = glass;
    else if (src.name === 'bp_glow') mesh.material = glow;
    else if (src.name === 'bp_vtx') mesh.material = vtx;
    else if (maps[g]) mesh.material = atlasMaterial(src, maps[g].sky, maps[g].sun);
    mesh.castShadow = g !== 'G';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    const idx = mesh.geometry.index;
    if (level < 3) tris[level] += (idx ? idx.count : mesh.geometry.attributes.position.count) / 3;
    if (level === 0) calls++;
    let lod = lods.get(g);
    if (!lod) {
      lod = new THREE.LOD();
      lod.name = 'bakedPilot_' + g;
      lods.set(g, lod);
    }
    let holder = lod.levels[level]?.object as THREE.Group | undefined;
    if (!holder) {
      holder = new THREE.Group();
      holder.name = `${g}_lod${level}`;
      // switch distances from the LOD origin (the stretch's middle): full detail within 50 m
      lod.addLevel(holder, [0, 50, 120][level] ?? 1e9);
      // small parts (one level) are left out beyond 90 m
      if (g.endsWith('v')) lod.addLevel(new THREE.Group(), 90);
    }
    mesh.updateWorldMatrix(true, false);
    const mw = mesh.matrixWorld.clone();
    holder.add(mesh);
    mesh.matrix.copy(mw);
  }
  // the stretch's frame: glTF x = t - T0, y up, z = s
  const group = new THREE.Group();
  group.name = 'bakedPilot';
  const [ox, oz] = toXZ(T0, 0);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(U[0], 0, U[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-U[1], 0, U[0]));
  basis.setPosition(ox, GROUND_Y, oz);
  group.matrix.copy(basis);
  group.matrixAutoUpdate = false;
  const mid = new THREE.Vector3(19.5, 0, -1.7);
  for (const lod of lods.values()) {
    lod.position.copy(mid);
    for (const l of lod.levels) l.object.position.copy(mid).negate();
    group.add(lod);
  }
  scene.add(group);
  group.updateMatrixWorld(true);
  const stats: BakedPilot['stats'] = { triangles: tris, drawCalls: calls, textureMB: 0, loadMs: 0, state: [] };
  // keep the shared terms in step with the game's light every frame
  let sun: THREE.DirectionalLight | null = null;
  const dir = new THREE.Vector3();
  const tick = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  tick.frustumCulled = false;
  tick.name = 'bakedPilotTick';
  tick.onBeforeRender = () => {
    if (!sun) scene.traverse((o) => { if (!sun && (o as THREE.DirectionalLight).isDirectionalLight && (o as THREE.DirectionalLight).castShadow) sun = o as THREE.DirectionalLight; });
    const envK = scene.environmentIntensity ?? 1;
    shared.uSkyK.value = envK;
    if (sun) {
      dir.copy(sun.position).sub(sun.target.position).normalize();
      shared.uSunK.value = Math.max(0, sun.intensity) / BAKED_SUN_I * (dir.y > 0 ? 1 : 0);
      shared.uBakedSun.value = dir.angleTo(BAKED_SUN) < THREE.MathUtils.degToRad(2) ? 1 : 0;
      shared.uSunCol.value.copy(sun.color);
    }
    // what the pilot is lit with right now (for captures): sky scale, sun scale, 1 = baked direct sun
    stats.state = [shared.uSkyK.value, shared.uSunK.value, shared.uBakedSun.value, sun ? 1 : 0];
  };
  scene.add(tick);
  const texMB = Object.values(maps).reduce((a, m) => a + [m.sky, m.sun].reduce((b, t) => b + ((t.image as { width: number }).width ** 2 * 1.33) / 1048576, 0), 0);
  stats.textureMB = Math.round(texMB);
  stats.loadMs = Math.round(performance.now() - t0);
  (window as unknown as { __bakedPilot?: unknown }).__bakedPilot = stats;
  console.info('[bakedPilot] loaded', JSON.stringify(stats));
  return { group, stats };
}
