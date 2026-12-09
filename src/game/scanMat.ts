import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { SCAN_DATA, type ScanName } from './scanMatData.gen';

/**
 * Scanned-material library (switch: ?scanMat=1). Measured CC0 PBR sets from Poly Haven and ambientCG
 * (tools/scanmat/materials.json, SOURCES in docs/playbook/shots/scanmat/SOURCES.md), compressed to KTX2 /
 * Basis with full mip chains in three tiers: 2048 (high), 1024 (medium), 512 (low) px per repeat. A tier
 * that was not built (no 2K original fetched yet) falls back to the next one down.
 *
 * Every set is three textures: albedo (sRGB), normal (OpenGL), and AO / roughness / height packed in R / G / B,
 * so a material that swaps its procedural canvas for a scan spends at most three samplers.
 *
 * The textures load asynchronously; materials get uniform objects whose value starts as a 1 x 1 texture of
 * the set's mean (so nothing flashes) and is swapped for the KTX2 texture when it arrives. Uniform names
 * are `sm*` on purpose: they count against the per-material sampler budget in the texunits gate.
 *
 * SCAN_GLSL gives the shaders hex-tiling (three offset lookups on a triangle grid, blended with sharpened
 * weights and shared gradients; Heitz & Neyret 2018 / Mikkelsen 2022, offsets only, no rotation, so the
 * tangent-space normals stay valid) and a world-space macro variation, so no repeat reads at any distance.
 */

export const SCAN_MAT = typeof location !== 'undefined' && /[?&]scanMat=1\b/.test(location.search);

export type { ScanName };

export interface ScanSet {
  c: { value: THREE.Texture };
  n: { value: THREE.Texture };
  m: { value: THREE.Texture };
  /** metres per repeat at the intended texel density */
  tile: number;
  /** linear mean albedo of the scan (to use it as a ratio over an existing per-building colour) */
  mean: THREE.Vector3;
  meanRough: number;
  /** resolution actually loaded for this tier */
  px: number;
}

const tierPx = (() => {
  try {
    const q = new URLSearchParams(location.search);
    const stored = localStorage.getItem('zb.gfx');
    let t = q.get('tier') ?? q.get('gfx') ?? (stored && stored !== 'auto' ? stored : null);
    if (!t || t === 'auto') t = (localStorage.getItem('zb.gfx.auto') ?? 'medium').split(':')[0];
    return t === 'low' ? 512 : t === 'high' ? 2048 : 1024;
  } catch {
    return 1024;
  }
})();

const sets = new Map<ScanName, ScanSet>();
const pending: Array<() => void> = [];
let loader: KTX2Loader | null = null;
/** textures loaded, for the memory report (window.__zbScanMat()) */
const loaded: Array<{ url: string; tex: THREE.Texture }> = [];

function solid(r: number, g: number, b: number, srgb: boolean) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const toSrgb8 = (x: number) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));

function pickPx(name: ScanName) {
  const have = SCAN_DATA[name].px.slice().sort((a, b) => b - a);
  return have.find((p) => p <= tierPx) ?? have[have.length - 1];
}

/** The scan set for one surface class (starts its load on first use). */
export function scanSet(name: ScanName): ScanSet {
  let s = sets.get(name);
  if (s) return s;
  const d = SCAN_DATA[name];
  const px = pickPx(name);
  const [mr, mg, mb] = d.mean;
  s = {
    c: { value: solid(toSrgb8(mr), toSrgb8(mg), toSrgb8(mb), true) },
    n: { value: solid(128, 128, 255, false) },
    m: { value: solid(255, Math.round(d.meanRough * 255), 128, false) },
    tile: d.tile,
    mean: new THREE.Vector3(mr, mg, mb),
    meanRough: d.meanRough,
    px,
  };
  sets.set(name, s);
  const set = s;
  const go = () => {
    for (const k of d.maps.split('') as Array<'c' | 'n' | 'm'>) {
      const url = `/textures/scan/${px}/${name}_${k}.ktx2`;
      loader!.load(
        url,
        (tex) => {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = 8;
          tex.colorSpace = k === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          set[k].value = tex;
          loaded.push({ url, tex });
        },
        undefined,
        (e) => console.warn('[scanMat] failed', url, e),
      );
    }
  };
  if (loader) go();
  else pending.push(go);
  return s;
}

/** Called once by the engine when the renderer exists (the transcoder picks the GPU's compressed format). */
export function initScanMat(renderer: THREE.WebGLRenderer) {
  if (!SCAN_MAT || loader) return;
  loader = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
  for (const go of pending.splice(0)) go();
  (window as unknown as { __zbScanMat?: () => unknown }).__zbScanMat = () => scanReport();
}

/** GPU bytes of the loaded scan textures (compressed formats are 0.5 or 1 byte per texel, plus a third for mips). */
export function scanReport() {
  let bytes = 0;
  const rows = loaded.map(({ url, tex }) => {
    const img = tex.image as { width: number; height: number };
    const f = tex.format as number;
    // RGB ETC1/ETC2/BC1 (DXT1) = 0.5 B/texel; RGBA BC3/BC7/ETC2-EAC/ASTC4x4 = 1; uncompressed RGBA8 = 4
    const bpp = tex instanceof THREE.CompressedTexture
      ? (f === THREE.RGB_ETC1_Format || f === THREE.RGB_ETC2_Format || f === THREE.RGB_S3TC_DXT1_Format || f === THREE.RGBA_S3TC_DXT1_Format ? 0.5 : 1)
      : 4;
    const b = Math.round(img.width * img.height * bpp * 4 / 3);
    bytes += b;
    return { url, w: img.width, h: img.height, format: f, bytes: b };
  });
  return { tierPx, mb: +(bytes / 1048576).toFixed(2), rows };
}

/**
 * GLSL helpers. smHexSetup(uv) once per fragment and per uv, then smHex(tex) for each map of that set.
 * smMacro(p) is world-space variation (about 1 +- 0.1) at 6 and 23 m that never repeats.
 */
export const SCAN_GLSL = /* glsl */ `
vec2 smHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float smVN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = smHash2(i).x, b = smHash2(i + vec2(1.0, 0.0)).x, c = smHash2(i + vec2(0.0, 1.0)).x, d = smHash2(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float smMacro(vec2 p) {
  return 1.0 + 0.13 * (smVN(p / 6.0) - 0.5) + 0.09 * (smVN(p / 23.0 + 5.3) - 0.5) + 0.05 * (smVN(p / 1.7 + 9.1) - 0.5);
}
vec2 smU1, smU2, smU3, smDx, smDy; vec3 smW;
/** triangle grid with cells of about cell repeats; each corner gets its own random offset into the texture */
void smHexSetup(vec2 uv, float cell) {
  smDx = dFdx(uv); smDy = dFdy(uv);
  vec2 g = uv / cell * 1.7320508;
  vec2 sk = vec2(g.x - 0.57735027 * g.y, 1.15470054 * g.y);
  vec2 b = floor(sk);
  vec3 t = vec3(fract(sk), 0.0);
  t.z = 1.0 - t.x - t.y;
  vec2 v1, v2, v3;
  if (t.z > 0.0) { smW = vec3(t.z, t.y, t.x); v1 = b; v2 = b + vec2(0.0, 1.0); v3 = b + vec2(1.0, 0.0); }
  else { smW = vec3(-t.z, 1.0 - t.y, 1.0 - t.x); v1 = b + vec2(1.0); v2 = b + vec2(1.0, 0.0); v3 = b + vec2(0.0, 1.0); }
  smU1 = uv + smHash2(v1 * 1.31); smU2 = uv + smHash2(v2 * 1.31); smU3 = uv + smHash2(v3 * 1.31);
  // sharpen the blend so most of each cell is a single, undamaged lookup (contrast is kept)
  smW = pow(smW, vec3(6.0));
  smW /= dot(smW, vec3(1.0));
}
vec4 smHex(sampler2D t) {
#ifdef SM_PLAIN
  return textureGrad(t, smU1, smDx, smDy);
#endif
  return textureGrad(t, smU1, smDx, smDy) * smW.x + textureGrad(t, smU2, smDx, smDy) * smW.y + textureGrad(t, smU3, smDx, smDy) * smW.z;
}
void smPlainSetup(vec2 uv) { smDx = dFdx(uv); smDy = dFdy(uv); smU1 = smU2 = smU3 = uv; smW = vec3(1.0, 0.0, 0.0); }
/** tangent frame from screen-space derivatives (three's getTangentFrame, which only exists with a normal map) */
mat3 smTBN(vec3 eye, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, n);
}
/** normal (GL, 0..1 encoded) blended in tangent space */
vec3 smHexN(sampler2D t) {
  return normalize(smHex(t).xyz * 2.0 - 1.0);
}
`;

export interface ScanApply {
  /** where the texture coordinates come from: the mesh uv (times `scale`), world XZ (floors), or object-space XY */
  uv?: 'uv' | 'worldXZ' | 'objectXY';
  /** uv units per texture repeat (uv mode: e.g. metres per repeat when uv is in metres); default the set's tile */
  per?: number;
  /** the same for the second texture coordinate, where the uv is not square (default per) */
  perV?: number;
  /** hex-tiling cell in repeats (0 = plain lookup, for patterned sets such as pavers and roof tiles) */
  hex?: number;
  /** 'ratio': the scan multiplies the existing colour as a ratio to its mean (keeps per-building and
   * per-instance colour, canvases and atlases); 'replace': the scan is the albedo (times material colour) */
  mode?: 'ratio' | 'replace';
  /** strength of the albedo ratio (ratio mode), of the hue in it (0 = luminance only), AO, normal and macro variation */
  albedo?: number;
  hue?: number;
  ao?: number;
  normal?: number;
  macro?: number;
  /** follow the scan's roughness (1) or keep the material's (0) */
  rough?: number;
}

/**
 * Puts a scan set on any MeshStandardMaterial (and subclasses) through onBeforeCompile: albedo after
 * map_fragment (so maps, vertex and instance colours stay, and weathering patches that run later stay on
 * top), roughness after roughnessmap_fragment, normal after normal_fragment_maps. Costs three samplers.
 */
export function applyScan<T extends THREE.MeshStandardMaterial>(mat: T, name: ScanName, o: ScanApply = {}): T {
  if (!SCAN_MAT) return mat;
  const s = scanSet(name);
  const uvMode = o.uv ?? 'uv';
  const per = o.per ?? s.tile;
  const perV = o.perV ?? per;
  const hex = o.hex ?? 0.55;
  const mode = o.mode ?? 'ratio';
  const f = (x: number) => x.toFixed(4);
  const k = { albedo: o.albedo ?? 1, hue: o.hue ?? 0.5, ao: o.ao ?? 0.9, normal: o.normal ?? 1, macro: o.macro ?? 1, rough: o.rough ?? 1 };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.smC = s.c;
    sh.uniforms.smN = s.n;
    sh.uniforms.smM = s.m;
    const uvExpr = uvMode === 'worldXZ' ? 'smWp.xz' : uvMode === 'objectXY' ? 'transformed.xy' : 'uv';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSmUv;\nvarying vec3 vSmW;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec4 smWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  smWp = instanceMatrix * smWp;
  #endif
  smWp = modelMatrix * smWp;
  vSmW = smWp.xyz;
  vSmUv = ${uvExpr} / vec2(${f(per)}, ${f(perV)});
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${hex > 0 ? '' : '#define SM_PLAIN'}
varying vec2 vSmUv;
varying vec3 vSmW;
uniform sampler2D smC; uniform sampler2D smN; uniform sampler2D smM;
${SCAN_GLSL}
vec3 smOrm;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  ${hex > 0 ? `smHexSetup(vSmUv, ${f(hex)});` : 'smPlainSetup(vSmUv);'}
  vec3 sc = smHex(smC).rgb;
  smOrm = smHex(smM).rgb;
  ${mode === 'ratio'
    ? `vec3 sr = sc / vec3(${s.mean.toArray().map(f).join(', ')});
  sr = mix(vec3(dot(sr, vec3(0.2126, 0.7152, 0.0722))), sr, ${f(k.hue)});
  diffuseColor.rgb *= clamp(mix(vec3(1.0), sr, ${f(k.albedo)}), vec3(0.4), vec3(1.8));`
    : 'diffuseColor.rgb *= sc;'}
  diffuseColor.rgb *= mix(1.0, smOrm.r, ${f(k.ao)}) * mix(1.0, smMacro(vSmW.xz + vec2(0.0, vSmW.y)), ${f(k.macro)});
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(mix(roughnessFactor, roughnessFactor * smOrm.g / ${f(s.meanRough)}, ${f(k.rough)}), 0.04, 1.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 tn = smHexN(smN);
  tn.xy *= ${f(k.normal)};
  normal = normalize(smTBN(-vViewPosition, normal, vSmUv) * normalize(tn));
}`,
      );
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|sm_${name}_${uvMode}_${per}_${perV}_${hex}_${mode}_${Object.values(k).join('_')}`;
  mat.needsUpdate = true;
  return mat;
}
