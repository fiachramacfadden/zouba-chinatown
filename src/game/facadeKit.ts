import * as THREE from 'three';
import { KOPITIAM_DISHES, KOPITIAM_DRINKS } from '../food/boards';
import { SCAN_MAT, SCAN_GLSL, scanSet, applyScan } from './scanMat';

// Shared facade materials for the shophouse and plain-building layers:
//  - world-space weathered lime plaster (Poly Haven painted_plaster_wall, CC0) with normal + roughness maps,
//    mould streaks under every sill and cornice line, and a splash-darkened base at the five-foot way;
//  - interior-mapped glass for upper-floor windows (rooms with curtains, some lit at night) and for
//    shopfronts (shelves, counters and tube-lit ceilings seen in parallax behind the glass);
//  - Peranakan glazed tiles, louvred-shutter leaf geometry for instancing.

const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function pbr(name: string, srgb: boolean) {
  let t = texCache.get(name);
  if (!t) {
    t = loader.load(`/textures/pbr/${name}.jpg`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    texCache.set(name, t);
  }
  return t;
}

/** Rain-run grime mask (generated, see SOURCES.md): white = grime, tiles across, runs down from the top edge. */
let streakTex: THREE.Texture | null = null;
function rainStreaks() {
  if (!streakTex) {
    streakTex = loader.load('/textures/gen/rain_streaks.webp');
    streakTex.wrapS = THREE.RepeatWrapping;
    streakTex.wrapT = THREE.ClampToEdgeWrapping;
    streakTex.anisotropy = 8;
  }
  return streakTex;
}

/** 0 by day, 1 at night: drives lit rooms and interior brightness. */
export const FACADE_NIGHT = { value: 0 };

/**
 * Smashed shopfront glass (drive/streetDamage.ts): up to 8 breaks, each (x, z) of the impact on the pane,
 * half the width broken out (m) and a seed, with the game time it happened. Toughened glass goes in two
 * beats: the whole pane round the impact crazes into a dense web in a blink, then it lets go from the
 * impact outward and drops as granules, leaving an open hole (the shop behind, no reflection) with a
 * ragged, crazed fringe still held by the frame.
 */
const SMASH_MAX = 8;
export const FACADE_SMASH = { value: Array.from({ length: SMASH_MAX }, () => new THREE.Vector4(0, 0, 0, 0)) };
export const FACADE_SMASH_T = { value: new Array<number>(SMASH_MAX).fill(-1e6) };
export const FACADE_NOW = { value: 0 };
let smashNext = 0;
/** Break the shop glass round (x, z); halfW metres either side along the wall. */
export function smashShopGlass(x: number, z: number, halfW: number) {
  FACADE_SMASH.value[smashNext].set(x, z, halfW, 0.13 + Math.random() * 7);
  FACADE_SMASH_T.value[smashNext] = FACADE_NOW.value;
  smashNext = (smashNext + 1) % SMASH_MAX;
}
export function clearShopGlassSmashes() {
  for (const v of FACADE_SMASH.value) v.set(0, 0, 0, 0);
  smashNext = 0;
}
/** Game time for the break animation (call once a frame with the frame's dt). */
export function advanceShopGlass(dt: number) {
  FACADE_NOW.value += dt;
}

let nightPoll = 0;
/** Cheap poll of the engine's time of day (called from the layers' LOD update). */
export function pollNight() {
  if (++nightPoll % 4) return;
  const zb = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb;
  FACADE_NIGHT.value = zb?.timeOfDay === 'night' ? 1 : 0;
  FACADE_TIME.value = performance.now() / 1000;
  // after midnight most rooms are dark: from the game clock where one exists (clockHour, 0-24), or ?late=1
  const hr = (zb as { clockHour?: number } | undefined)?.clockHour;
  FACADE_LATE.value = typeof hr === 'number' ? (hr < 5.5 || hr >= 23.75 ? 1 : hr >= 22.5 ? (hr - 22.5) / 1.25 : 0) : LATE_FORCED;
}
/** 0 in the evening, 1 in the small hours: most lit rooms go dark. */
export const FACADE_LATE = { value: 0 };
/** seconds, for television flicker */
export const FACADE_TIME = { value: 0 };
const LATE_FORCED = typeof location !== 'undefined' && /[?&]late=1\b/.test(location.search) ? 1 : 0;

const NOISE_GLSL = `
float fkHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fkNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fkHash(i), fkHash(i + vec2(1.0, 0.0)), f.x), mix(fkHash(i + vec2(0.0, 1.0)), fkHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

export interface PlasterOpts {
  /** strength of the world-space plaster detail (0 = none) */
  detail?: number;
  /** mould streaks under sills/cornices */
  streaks?: number;
  /** darkened base band at the five-foot way */
  base?: number;
  /** floor lines for sill streaks: first upper floor height and storey height */
  floor0?: number;
  storey?: number;
  /** metres per texture repeat */
  scale?: number;
  /**
   * the material has its own normal and roughness maps: leave out the plaster's (fkN, fkR), so the
   * material samples five textures of its own, not seven (the engine binds about ten more)
   */
  ownSurface?: boolean;
}

/**
 * Adds world-space weathered plaster to any MeshStandardMaterial: the plaster photo modulates the albedo
 * (by luminance, so vertex colours and atlases keep their hue), its normal map perturbs the shading normal
 * in world space (no UVs or tangents needed) and its roughness map breaks up the sheen. On top come
 * black-mould rain streaks that start under each storey's sill and cornice line, faint blotches, and a
 * darker splash band along the base of the walls.
 */
export function plasterize<T extends THREE.MeshStandardMaterial>(mat: T, opts: PlasterOpts = {}): T {
  const detail = opts.detail ?? 1;
  const streaks = opts.streaks ?? 1;
  const base = opts.base ?? 1;
  const floor0 = opts.floor0 ?? 4.2;
  const storey = opts.storey ?? 3.6;
  const scale = opts.scale ?? 2.4;
  const own = !!opts.ownSurface;
  // ?scanMat=1: the scanned set (albedo, normal, AO/roughness/height) in place of the 1K JPGs, hex-tiled,
  // painted over by the building's own colour (the scan is applied as a ratio to its mean)
  const scan = SCAN_MAT ? scanSet('plaster') : null;
  const dMap = scan ? null : pbr('facade_plaster_diff', true);
  const nMap = own || scan ? null : pbr('facade_plaster_nor_gl', false);
  const rMap = own || scan ? null : pbr('facade_plaster_rough', false);
  const sMap = rainStreaks();
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.fkD = scan ? scan.c : { value: dMap };
    if (scan && !own) sh.uniforms.fkR = scan.m;
    if (!own) {
      sh.uniforms.fkN = scan ? scan.n : { value: nMap };
      if (!scan) sh.uniforms.fkR = { value: rMap };
    }
    sh.uniforms.fkS = { value: sMap };
    sh.uniforms.fkNight = FACADE_NIGHT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFkW;\nvarying vec3 vFkN;\nvarying vec2 vFkS;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec4 fkw = vec4(transformed, 1.0);
  vec3 fkn = objectNormal;
  #ifdef USE_INSTANCING
  fkw = instanceMatrix * fkw;
  mat3 fkm = mat3(instanceMatrix);
  fkn = fkm * (fkn / vec3(dot(fkm[0], fkm[0]), dot(fkm[1], fkm[1]), dot(fkm[2], fkm[2])));
  #endif
  vFkW = (modelMatrix * fkw).xyz;
  vFkN = normalize(mat3(modelMatrix) * fkn);
  vFkS = uv;
}`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFkW;
varying vec3 vFkN;
varying vec2 vFkS;
uniform sampler2D fkD;
${own ? '' : 'uniform sampler2D fkN;'}
${own ? '' : 'uniform sampler2D fkR;'}
uniform sampler2D fkS;
uniform float fkNight;
${NOISE_GLSL}
${scan ? SCAN_GLSL + `const vec3 FK_MEAN = vec3(${scan.mean.toArray().map((v) => v.toFixed(4)).join(', ')});` : ''}
vec2 fkUv; vec3 fkT; vec3 fkB; float fkRough;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 an = abs(vFkN);
  bool flr = an.y > 0.7;
  bool xw = an.x > an.z;
  vec2 wc = flr ? vFkW.xz : vec2(xw ? vFkW.z : vFkW.x, vFkW.y);
  fkT = flr ? vec3(1.0, 0.0, 0.0) : (xw ? vec3(0.0, 0.0, sign(vFkN.x)) : vec3(-sign(vFkN.z), 0.0, 0.0));
  fkB = flr ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  fkUv = wc / ${scan ? scan.tile.toFixed(2) : scale.toFixed(2)};
${scan ? `
  // scanned plaster under the paint: tonal and slight hue variation as a ratio to the scan's mean, hex-tiled,
  // its cavity AO and a world-space macro variation that never repeats
  smHexSetup(fkUv, 0.55);
  vec3 sr = smHex(fkD).rgb / FK_MEAN;
  vec3 orm = ${own ? `vec3(1.0, ${scan.meanRough.toFixed(3)}, 0.5)` : 'smHex(fkR).rgb'};
  vec3 rr = mix(vec3(dot(sr, vec3(0.2126, 0.7152, 0.0722))), sr, 0.4);
  diffuseColor.rgb *= clamp(mix(vec3(1.0), rr, ${(0.55 * detail).toFixed(3)}), vec3(0.75), vec3(1.2));
  diffuseColor.rgb *= mix(1.0, orm.r, 0.85) * mix(1.0, smMacro(wc + vec2(vFkW.x * 0.37, 0.0)), ${detail.toFixed(3)});
  fkRough = clamp(orm.g / ${scan.meanRough.toFixed(3)} * 0.556, 0.0, 1.0);
  vec3 tx = vec3(0.377);` : `
  vec3 tx = texture2D(fkD, fkUv).rgb;`}
  // plaster photo as a luminance modulator normalised to its own mean (0.377 linear): subtle, about +-8%, mean ~1
  float lum = 1.0 + (dot(tx, vec3(0.299, 0.587, 0.114)) / 0.377 - 1.0) * 0.55;
  // second, rotated lookup hides the tiling at a distance
  float lum2 = ${scan ? '1.0; //' : ''} 1.0 + (dot(texture2D(fkD, fkUv.yx * 0.37 + 0.31).rgb, vec3(0.299, 0.587, 0.114)) / 0.377 - 1.0) * 0.55;
  lum = mix(lum, lum * lum2, 0.35);
  diffuseColor.rgb *= mix(1.0, clamp(lum, 0.9, 1.08), ${(0.85 * detail).toFixed(3)});
  ${scan ? '' : `fkRough = ${own ? '0.556' : 'texture2D(fkR, fkUv).r'};`}
  float b = fkNoise(wc * 0.35) * 0.6 + fkNoise(wc * 1.3 + 7.3) * 0.4;
  diffuseColor.rgb *= 1.0 - 0.05 * (b - 0.4);
  float vert = flr ? 0.0 : 1.0;
  // mould streaks: start under each storey's sill/cornice line and fade downward
  float hh = vFkW.y - ${floor0.toFixed(2)};
  float fl = hh >= -0.2 ? mod(hh + 0.2, ${storey.toFixed(2)}) : (vFkW.y < ${(floor0 - 0.6).toFixed(2)} ? 99.0 : hh + 0.6 + 1.0);
  float below = 1.0 - smoothstep(0.0, 1.6 + 0.8 * fkNoise(vec2(wc.x * 1.3, 2.0)), ${storey.toFixed(2)} - fl);
  float topStreak = smoothstep(${(storey - 2.2).toFixed(2)}, ${storey.toFixed(2)}, fl);
  float col = smoothstep(0.45, 0.9, fkNoise(vec2(wc.x * 3.1, wc.y * 0.08 + 3.1))) * (0.6 + 0.4 * fkNoise(vec2(wc.x * 17.0, wc.y * 0.6)));
  float streak = col * topStreak * vert * ${(0.12 * streaks).toFixed(3)};
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.56, 0.52), streak);
  // rain-run grime hanging from each sill and cornice line: the generated streak mask, offset per storey,
  // its strength swelling and fading along the street so neighbouring units weather differently
  if (hh >= -0.2) {
    float k = floor((hh + 0.2) / ${storey.toFixed(2)});
    float dv = (${storey.toFixed(2)} - fl) / 2.7;
    float sm = texture2D(fkS, vec2(wc.x / 3.6 + k * 0.371 + fkHash(vec2(k, 1.7)), clamp(dv, 0.0, 1.0))).r;
    float sa = (0.12 + 0.5 * smoothstep(0.3, 0.8, fkNoise(vec2(wc.x * 0.11 + 4.0, k * 2.3)))) * vert * ${(1.0 * streaks).toFixed(3)};
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.51, 0.46), clamp(sm * sa, 0.0, 0.75));
  }
  float haze = smoothstep(0.3, 0.8, fkNoise(vec2(wc.x * 0.7, wc.y * 0.15))) * topStreak * vert * ${(0.07 * streaks).toFixed(3)};
  diffuseColor.rgb *= 1.0 - haze;
  // splash-darkened base and dirt line at the foot of the walls
  float g = (1.0 - smoothstep(0.1, 0.55 + 0.6 * b, vFkW.y)) * vert * ${(0.38 * base).toFixed(3)};
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.58, 0.52), g);
  below *= 1.0;
  // Staining placed by the facade builder (uv = amount, -7): the wash under sills, string courses and
  // cornices. Dark runs of mould break out of a general soiling, each run its own length.
  if (vFkS.y < -6.0 && vFkS.x > 0.002) {
    float am = vFkS.x;
    float runs = smoothstep(0.35, 0.8, fkNoise(vec2(wc.x * 9.0, wc.y * 0.35 + 1.7))) * smoothstep(0.25, 0.7, fkNoise(vec2(wc.x * 31.0, wc.y * 0.9)));
    float soil = 0.5 + 0.5 * fkNoise(vec2(wc.x * 1.7, wc.y * 0.6 + 9.0));
    float st = clamp(am * am * (0.3 * soil + 1.1 * runs * smoothstep(0.1, 0.55, am + 0.25 * soil)), 0.0, 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.42, 0.37) + vec3(0.012, 0.014, 0.011), st * ${(1.0 * streaks).toFixed(3)});
  }
  // repainted patches: the odd rectangle of newer or cheaper paint that never quite matches
  if (vert > 0.5) {
    vec2 pc = floor(wc / vec2(2.3, 1.45));
    float ph = fkHash(pc + 3.7);
    if (ph > 0.9) {
      vec2 pf = fract(wc / vec2(2.3, 1.45));
      vec2 ps = vec2(0.25 + 0.5 * fkHash(pc + 1.1), 0.3 + 0.5 * fkHash(pc + 2.2)), po = vec2(fkHash(pc + 5.5), fkHash(pc + 6.6)) * (1.0 - ps);
      vec2 e = smoothstep(vec2(0.0), vec2(0.02, 0.03), pf - po) * smoothstep(vec2(0.0), vec2(0.02, 0.03), po + ps - pf);
      float pm = e.x * e.y * ${(0.9 * detail).toFixed(2)};
      float pl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(pl), 0.22) * (ph > 0.95 ? 1.07 : 0.93), pm);
    }
  }
}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
// daytime bounce from the sunlit street and the facades opposite: lifts shaded render so white and
// cream plaster read as paint colour rather than concrete grey (small next to direct sun). Indirect
// light, so the world AO (worldAO.ts) takes it away again deep in a five-foot way.
reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.13 * (1.0 - fkNight);`
      )      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.75 + 0.45 * fkRough, ${(0.9 * detail).toFixed(3)}), 0.0, 1.0);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        own ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
{
  vec3 tn = ${scan ? 'smHexN(fkN)' : 'texture2D(fkN, fkUv).xyz * 2.0 - 1.0'};
  vec3 wn = normalize(vFkN);
  vec3 pw = normalize(wn + (fkT * tn.x + fkB * tn.y) * ${(1.3 * detail).toFixed(3)});
  vec3 pv = normalize((viewMatrix * vec4(pw, 0.0)).xyz);
  vec3 wv = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  // apply the perturbation relative to the interpolated shading normal
  normal = normalize(normal + (pv - wv));
}`
      );
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|fk${detail}_${streaks}_${base}_${floor0}_${storey}_${scale}${own ? '_own' : ''}${scan ? '_scan' : ''}`;
  mat.needsUpdate = true;
  return mat;
}

/**
 * For materials that used a constant emissive as fake daylight bounce (shopfronts, signboards, goods):
 * by day the same amount becomes indirect light, which the world AO (worldAO.ts) takes away in a
 * five-foot way's shade; after dark the emissive glow is kept as it was.
 */
export function dayBounce<T extends THREE.MeshStandardMaterial>(mat: T): T {
  const k = mat.emissiveIntensity;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.fkNight = FACADE_NIGHT;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float fkNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= fkNight;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * ${k.toFixed(3)} * (1.0 - fkNight);`);
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|db${k}`;
  mat.needsUpdate = true;
  return mat;
}

/** Clay roof tiles (Poly Haven clay_roof_tiles_02, CC0): uv in metres. */
export function clayRoofMaterial(): THREE.MeshStandardMaterial {
  if (SCAN_MAT) {
    // scanned set as the albedo (1 m per repeat as before), plain lookups: hex-tiling would cut tiles in half
    return applyScan(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color: new THREE.Color('#c9a593') }), 'roof', { per: 1, hex: 0, mode: 'replace', normal: 1.4, ao: 1 });
  }
  const map = pbr('clay_roof_diff', true);
  const normalMap = pbr('clay_roof_nor_gl', false);
  const roughnessMap = pbr('clay_roof_rough', false);
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4), color: new THREE.Color('#c9a593') });
  return m;
}

// ------------------------------------------------------------------ interior mapping

/** Shelf / back-wall atlas for shop interiors: 8 x 4 tiles of 512 px, one per SHOPS entry. */
export type InteriorKind = 'herbs' | 'kopitiam' | 'tailor' | 'counter' | 'souvenir' | 'mart' | 'textiles' | 'restaurant' | 'glass' | 'bakery' | 'bakkwa' | 'bar' | 'cafe' | 'tea' | 'hardware' | 'joss' | 'shutter' | 'hotel' | 'provision' | 'izakaya' | 'timber';

function h1(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const PRODUCT_PAL: Record<string, string[]> = {
  herbs: ['#8a5a2b', '#c9a15a', '#6b3e1f', '#e0c890', '#9c2f22', '#d8d0b8'],
  tea: ['#8c1f1f', '#2f5a3a', '#c9a227', '#1f3a5f', '#d8c7a0', '#5a3a22'],
  mart: ['#e63946', '#f1c40f', '#2a9d8f', '#1d4ed8', '#f4a261', '#ffffff', '#16a34a', '#9b5de5'],
  souvenir: ['#c8102e', '#ffd34d', '#1d4ed8', '#16a34a', '#ffffff', '#f4a261', '#111111'],
  provision: ['#c2a878', '#e63946', '#f1c40f', '#7a5230', '#2a9d8f', '#e8e0cc'],
  hardware: ['#5f6468', '#c9a227', '#1d4ed8', '#d62828', '#8a8f92', '#2f4f6a'],
  joss: ['#c1121f', '#ffd34d', '#e85d04', '#9d0208', '#f4d35e'],
  glass: ['#ffffff', '#0067b1', '#e63946', '#2a9d8f', '#f1f1f1', '#9b5de5'],
  bakery: ['#e0a458', '#c97b2a', '#f2d49b', '#8c4a1f', '#ffffff'],
  bar: ['#3a5a2a', '#8c4a1f', '#d4af37', '#1f3a5f', '#b23a48', '#e0e0e0'],
  textiles: ['#b23a48', '#d4af37', '#1f6f8b', '#6d1a36', '#f4a261', '#2a9d8f', '#e9c46a'],
};

function paintProducts(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pal: string[], seed: number, style: 'box' | 'jar' | 'tin' | 'bottle') {
  let px = x + 2;
  let i = 0;
  while (px < x + w - 4) {
    const r = h1(seed + i * 1.7);
    const pw = style === 'bottle' ? 5 + r * 3 : style === 'jar' ? 12 + r * 6 : 7 + r * 12;
    const ph = h * (style === 'box' ? 0.55 + r * 0.4 : style === 'bottle' ? 0.8 + r * 0.15 : 0.6 + r * 0.25);
    const c = pal[Math.floor(h1(seed + i * 3.3) * pal.length)];
    ctx.fillStyle = c;
    if (style === 'jar') {
      ctx.fillStyle = 'rgba(220,225,220,0.55)';
      ctx.fillRect(px, y + h - ph, pw, ph);
      ctx.fillStyle = c;
      ctx.fillRect(px + 1, y + h - ph * 0.7, pw - 2, ph * 0.7);
      ctx.fillStyle = '#c03030';
      ctx.fillRect(px - 1, y + h - ph - 3, pw + 2, 4);
    } else if (style === 'bottle') {
      ctx.fillRect(px, y + h - ph * 0.7, pw, ph * 0.7);
      ctx.fillRect(px + pw * 0.3, y + h - ph, pw * 0.4, ph * 0.3);
    } else {
      ctx.fillRect(px, y + h - ph, pw, ph);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(px + 1, y + h - ph * 0.6, pw - 2, ph * 0.18); // label
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(px, y + h - ph, 1.5, ph);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + pw - 1.5, y + h - ph, 1.5, ph);
    px += pw + 1 + (h1(seed + i) < 0.08 ? 6 : 0);
    i++;
  }
}

function shelving(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rows: number, wood: string, pal: string[], seed: number, style: 'box' | 'jar' | 'tin' | 'bottle') {
  const rh = h / rows;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x, y, w, h);
  for (let r = 0; r < rows; r++) {
    const ry = y + r * rh;
    paintProducts(ctx, x + 3, ry + 4, w - 6, rh - 9, pal, seed + r * 31, style);
    ctx.fillStyle = wood;
    ctx.fillRect(x, ry + rh - 6, w, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x, ry + rh - 6, w, 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x, ry + rh, w, 3);
  }
  ctx.fillStyle = wood;
  ctx.fillRect(x - 4, y, 5, h);
  ctx.fillRect(x + w - 1, y, 5, h);
}

function drawerWall(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wood: string) {
  ctx.fillStyle = wood;
  ctx.fillRect(x, y, w, h);
  const cw = w / 9, ch = h / 9;
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++) {
      const dx = x + c * cw, dy = y + r * ch;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(dx + 1, dy + 1, cw - 2, ch - 2);
      ctx.fillStyle = wood;
      ctx.fillRect(dx + 2, dy + 2, cw - 4, ch - 4);
      ctx.fillStyle = '#efe2c0';
      ctx.fillRect(dx + cw * 0.3, dy + 4, cw * 0.4, ch * 0.35); // paper label
      ctx.fillStyle = '#c9a227';
      ctx.beginPath();
      ctx.arc(dx + cw / 2, dy + ch * 0.7, 2, 0, Math.PI * 2);
      ctx.fill();
    }
}

function counter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, top: string, front: string, glow: string | null) {
  ctx.fillStyle = front;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = top;
  ctx.fillRect(x - 3, y - 6, w + 6, 7);
  if (glow) {
    ctx.fillStyle = 'rgba(30,30,30,0.6)';
    ctx.fillRect(x + 6, y + 6, w - 12, h * 0.5);
    for (let i = 0; i < w / 10; i++) {
      ctx.fillStyle = h1(i * 3.1) < 0.5 ? glow : '#fff6c8';
      ctx.fillRect(x + 10 + i * 9, y + 12 + h1(i) * h * 0.3, 5, 3);
    }
    ctx.fillStyle = 'rgba(255,250,220,0.35)';
    ctx.fillRect(x + 6, y + 6, w - 12, 3);
  }
}

const BACK: Record<string, string> = {
  herbs: '#5e4129', kopitiam: '#d6ccb2', tailor: '#e4dccf', counter: '#7a1d1d', souvenir: '#efe4cc', mart: '#f0f2f2',
  textiles: '#6d2a2a', restaurant: '#a9402c', glass: '#eef2f4', bakery: '#f1dfbd', bakkwa: '#9c2a1e', bar: '#2a1b12',
  cafe: '#e6ddcc', tea: '#4f3420', hardware: '#b9bfc3', joss: '#9c2e1c', hotel: '#3a2f27', provision: '#cbbd9c', izakaya: '#3b2a1e',
  shutter: '#555', timber: '#3a2a1a',
};

// Hawker / kopitiam menu content: everyday dishes and drinks with typical prices (no business names).
// Shared with ordering (src/food/boards.ts): what the lightbox shows is what you can order.
const DISHES = KOPITIAM_DISHES;
const DRINKS = KOPITIAM_DRINKS;
const CN_FONT = '"PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif';

/** Back-lit menu panel above a stall: dish photos (plate + food), Chinese and English names, prices. */
export function menuLightbox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, drinks: boolean, seed: number) {
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = drinks ? '#fbf6e8' : '#fff4dc';
  ctx.fillRect(x, y, w, h);
  const list = drinks ? DRINKS : DISHES;
  const n = 5;
  const cw = w / n;
  for (let i = 0; i < n; i++) {
    const [cn, en, price, food] = list[(i + Math.floor(seed * 3)) % list.length];
    const cx = x + cw * i + cw / 2;
    // photo tile
    ctx.fillStyle = '#d9cbb0';
    ctx.fillRect(cx - cw / 2 + 5, y + 6, cw - 10, h * 0.5);
    ctx.fillStyle = drinks ? '#f2f2f2' : '#ffffff';
    ctx.beginPath();
    if (drinks) ctx.fillRect(cx - 12, y + 16, 24, h * 0.5 - 18); // glass mug
    else ctx.ellipse(cx, y + 6 + h * 0.27, cw * 0.36, h * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = food;
    ctx.beginPath();
    if (drinks) ctx.fillRect(cx - 10, y + 24, 20, h * 0.5 - 28);
    else ctx.ellipse(cx, y + 4 + h * 0.27, cw * 0.25, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!drinks) {
      // garnish specks
      ctx.fillStyle = h1(i + seed) < 0.5 ? '#4f8a3a' : '#e3e0d2';
      for (let k = 0; k < 6; k++) ctx.fillRect(cx - 14 + h1(k * 3.1 + i) * 28, y + h * 0.22 + h1(k * 7.7 + i) * 14, 4, 3);
    }
    // number, names, price
    ctx.fillStyle = '#b3141b';
    ctx.font = `bold ${Math.round(h * 0.13)}px ${CN_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cn, cx, y + h * 0.66);
    ctx.fillStyle = '#222';
    ctx.font = `600 ${Math.round(h * 0.075)}px "Helvetica Neue",Arial,sans-serif`;
    ctx.fillText(en, cx, y + h * 0.79, cw - 6);
    ctx.fillStyle = '#b3141b';
    ctx.font = `bold ${Math.round(h * 0.1)}px "Helvetica Neue",Arial,sans-serif`;
    ctx.fillText('$' + price, cx, y + h * 0.91);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(x + cw * (i + 1) - 1, y + 4, 2, h - 8);
  }
}

/** Chalkboard menu: handwritten-style lines of real coffee-shop items and prices. */
export function chalkMenu(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
  ctx.fillStyle = '#26292a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(x + 10, y + 20, w - 30, h - 40);
  const items = [['LATTE', '6.50'], ['FLAT WHITE', '6.00'], ['LONG BLACK', '5.00'], ['KOPI C', '2.00'], ['TEA', '4.50'], ['CROISSANT', '4.00'], ['KAYA TOAST', '3.50'], ['ICED MOCHA', '7.00']];
  ctx.fillStyle = 'rgba(245,240,225,0.9)';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(h * 0.12)}px "Marker Felt","Chalkboard SE","Comic Sans MS",sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('MENU', x + w / 2, y + h * 0.12);
  ctx.font = `${Math.round(h * 0.085)}px "Chalkboard SE","Marker Felt","Comic Sans MS",sans-serif`;
  for (let l = 0; l < 6; l++) {
    const [it, pr] = items[(l + Math.floor(seed * 5)) % items.length];
    const ly = y + h * (0.27 + l * 0.12);
    ctx.textAlign = 'left';
    ctx.fillText(`${it}  ${pr}`, x + 10, ly, w - 20);
  }
}

/** Paint one 512x512 back-wall tile for the given shop front kind (seen through the shopfront glass). */
export function paintBackWall(ctx: CanvasRenderingContext2D, X: number, Y: number, front: string, seed: number, gold: boolean) {
  const S = 512;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, S, S);
  ctx.clip();
  ctx.fillStyle = BACK[front] || '#d8d0c0';
  ctx.fillRect(X, Y, S, S);
  // wall grime gradient (darker near the floor)
  const gr = ctx.createLinearGradient(0, Y, 0, Y + S);
  gr.addColorStop(0, 'rgba(0,0,0,0.12)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = gr;
  ctx.fillRect(X, Y, S, S);
  const wood = ['#5a3a22', '#6b4a2e', '#4a2f1c'][Math.floor(h1(seed) * 3)];
  switch (front) {
    case 'herbs':
      drawerWall(ctx, X + 20, Y + 60, 300, 330, '#6b3f22');
      shelving(ctx, X + 330, Y + 60, 170, 330, 4, wood, PRODUCT_PAL.herbs, seed, 'jar');
      counter(ctx, X + 40, Y + 400, 420, 112, '#2b1a10', '#5a3420', null);
      ctx.fillStyle = '#c1121f';
      ctx.fillRect(X + 180, Y + 12, 160, 36);
      break;
    case 'tea':
      shelving(ctx, X + 16, Y + 50, 480, 330, 5, wood, PRODUCT_PAL.tea, seed, 'tin');
      counter(ctx, X + 60, Y + 410, 390, 102, '#2b1a10', '#4a2f1c', null);
      break;
    case 'counter':
      // goldsmith / money changer / watches: mirrored red wall, glowing glass display cases
      ctx.fillStyle = gold ? '#8a1515' : '#3b3b3b';
      ctx.fillRect(X, Y, S, 380);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(255,240,200,0.18)';
        ctx.fillRect(X + 20 + i * 98, Y + 40, 80, 300);
        ctx.fillStyle = gold ? '#e8c050' : '#d9d9d9';
        for (let k = 0; k < 18; k++) ctx.fillRect(X + 28 + i * 98 + (k % 6) * 12, Y + 60 + Math.floor(k / 6) * 90, 7, 26);
      }
      counter(ctx, X + 16, Y + 380, 480, 132, '#d9d4c8', '#2a2a2a', gold ? '#f5c542' : '#e0e0e0');
      break;
    case 'mart':
    case 'glass':
      shelving(ctx, X + 10, Y + 40, 240, 420, 6, '#c9ccce', front === 'mart' ? PRODUCT_PAL.mart : PRODUCT_PAL.glass, seed, 'box');
      shelving(ctx, X + 262, Y + 40, 240, 420, 6, '#c9ccce', front === 'mart' ? PRODUCT_PAL.mart : PRODUCT_PAL.glass, seed + 9, front === 'mart' ? 'bottle' : 'box');
      break;
    case 'souvenir':
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 9; i++) {
          // hanging t-shirts, fans and magnets
          const c = PRODUCT_PAL.souvenir[Math.floor(h1(seed + r * 9 + i) * PRODUCT_PAL.souvenir.length)];
          const sx = X + 12 + i * 55, sy = Y + 30 + r * 130;
          ctx.fillStyle = c;
          ctx.fillRect(sx + 8, sy + 14, 34, 50);
          ctx.fillRect(sx, sy + 14, 50, 16);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(sx + 18, sy + 30, 14, 10);
          ctx.fillStyle = '#777';
          ctx.fillRect(sx, sy + 8, 52, 3);
        }
      shelving(ctx, X + 20, Y + 400, 470, 112, 2, '#c9ccce', PRODUCT_PAL.souvenir, seed, 'box');
      break;
    case 'provision':
      shelving(ctx, X + 10, Y + 30, 492, 330, 5, wood, PRODUCT_PAL.provision, seed, 'box');
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#d8c7a0';
        ctx.fillRect(X + 14 + i * 82, Y + 400, 70, 112);
        ctx.fillStyle = '#b5a07a';
        ctx.fillRect(X + 14 + i * 82, Y + 400, 70, 14);
      }
      break;
    case 'hardware':
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = PRODUCT_PAL.hardware[i % 6];
        ctx.fillRect(X + 10 + (i % 10) * 50, Y + 30 + Math.floor(i / 10) * 60, 30, 40);
      }
      shelving(ctx, X + 10, Y + 280, 492, 232, 3, '#8a8f92', PRODUCT_PAL.hardware, seed, 'box');
      break;
    case 'joss':
      shelving(ctx, X + 10, Y + 40, 492, 360, 5, wood, PRODUCT_PAL.joss, seed, 'box');
      ctx.fillStyle = '#c1121f';
      ctx.fillRect(X + 200, Y + 6, 112, 30);
      counter(ctx, X + 30, Y + 420, 450, 92, '#2b1a10', '#7a1d1d', null);
      break;
    case 'textiles':
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = PRODUCT_PAL.textiles[Math.floor(h1(seed + i) * 7)];
        ctx.fillRect(X + 8 + i * 23, Y + 40, 20, 330);
        ctx.fillStyle = 'rgba(255,220,120,0.35)';
        ctx.fillRect(X + 8 + i * 23, Y + 40 + h1(i) * 300, 20, 4);
      }
      counter(ctx, X + 30, Y + 400, 450, 112, '#2b1a10', '#5a2a1a', null);
      break;
    case 'bakery':
    case 'bakkwa':
      shelving(ctx, X + 10, Y + 60, 492, 260, 4, wood, PRODUCT_PAL.bakery, seed, 'box');
      counter(ctx, X + 20, Y + 360, 472, 152, '#e9e4d8', front === 'bakkwa' ? '#8b1a1a' : '#6b4a2e', '#e0a458');
      break;
    case 'bar':
    case 'izakaya':
      shelving(ctx, X + 30, Y + 50, 452, 220, 3, '#3a2414', PRODUCT_PAL.bar, seed, 'bottle');
      counter(ctx, X + 0, Y + 330, 512, 182, '#1a0f08', '#3a2414', null);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(X + 50 + i * 82, Y + 20, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'cafe':
    case 'hotel':
      shelving(ctx, X + 260, Y + 60, 230, 240, 3, wood, PRODUCT_PAL.bakery, seed, 'tin');
      chalkMenu(ctx, X + 30, Y + 70, 190, 120, seed); // menu blackboard
      counter(ctx, X + 20, Y + 360, 472, 152, '#d9d4c8', front === 'hotel' ? '#2a1b12' : '#6b4a2e', null);
      break;
    case 'tailor':
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = ['#1d2a4a', '#2a2a2a', '#5a5a5a', '#3b3b5a', '#6b5a4a'][i % 5];
        ctx.fillRect(X + 14 + i * 35, Y + 70, 28, 230);
        ctx.fillStyle = '#ddd';
        ctx.fillRect(X + 24 + i * 35, Y + 64, 8, 8);
      }
      shelving(ctx, X + 14, Y + 320, 484, 120, 2, wood, PRODUCT_PAL.textiles, seed, 'box');
      break;
    case 'kopitiam':
    case 'restaurant': {
      // tiled dado, drinks stall / kitchen hatch, menu boards, ceiling fans
      if (front === 'kopitiam') {
        for (let ty = 0; ty < 8; ty++)
          for (let tx = 0; tx < 26; tx++) {
            ctx.fillStyle = (tx + ty) % 2 ? '#e8efe9' : '#d6e2da';
            ctx.fillRect(X + tx * 20, Y + 352 + ty * 20, 19, 19);
          }
      }
      menuLightbox(ctx, X + 40, Y + 110, 430, 140, front === 'kopitiam', seed);
      counter(ctx, X + 20, Y + 330, 472, 182, '#c9c3b5', front === 'kopitiam' ? '#7a8a80' : '#5a2a1a', null);
      break;
    }
    default:
      shelving(ctx, X + 10, Y + 40, 492, 400, 5, wood, PRODUCT_PAL.provision, seed, 'box');
  }
  ctx.restore();
}

let shelfAtlas: THREE.Texture | null = null;
/** 8 x 8 back-wall tiles indexed by SHOPS index (the shophouse layer now uses shopfrontArt buildInteriorAtlas) */
export function shopInteriorAtlas(shops: { front: string; kind: string }[]): THREE.Texture {
  if (shelfAtlas) return shelfAtlas;
  const c = document.createElement('canvas');
  c.width = 4096;
  c.height = 4096;
  const ctx = c.getContext('2d')!;
  shops.forEach((s, i) => paintBackWall(ctx, (i % 8) * 512, Math.floor(i / 8) * 512, s.front, i * 7.3 + 1, /gold/.test(s.kind)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  shelfAtlas = t;
  return t;
}

/**
 * Interior-mapped glass. Geometry contract (set by the builders):
 *   uv    = metres from the opening's lower-left corner (u to the viewer's right, v up)
 *   color = (code, width/8, height/8); code = (index + fract seed) / 64
 *   normal points out of the building into the street.
 * mode 'room': a residential room 3.6 m deep with curtains; some rooms lit at night.
 * mode 'shop': a shop 5 m deep; back wall from the shelf atlas (index = SHOPS index), tube-lit ceiling.
 */
export function interiorMaterial(mode: 'room' | 'shop', opts: { atlas?: THREE.Texture; glass?: boolean; mid?: THREE.Texture } = {}): THREE.MeshStandardMaterial {
  const glass = opts.glass ?? true;
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(glass ? '#050607' : '#000000'),
    roughness: glass ? 0.04 : 1,
    metalness: 0,
    vertexColors: true,
    envMapIntensity: glass ? 1.4 : 0,
  });
  const atlas = opts.atlas;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.fkNight = FACADE_NIGHT;
    sh.uniforms.fkLate = FACADE_LATE;
    sh.uniforms.fkTime = FACADE_TIME;
    if (atlas) sh.uniforms.fkAtlas = { value: atlas };
    if (opts.mid) sh.uniforms.fkMid = { value: opts.mid };
    const smash = mode === 'shop' && glass;
    if (smash) {
      sh.uniforms.fkSmash = FACADE_SMASH;
      sh.uniforms.fkSmashT = FACADE_SMASH_T;
      sh.uniforms.fkNow = FACADE_NOW;
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIW;\nvarying vec3 vIN;\nvarying vec2 vIUv;\nvarying vec3 vICol;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vIW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vIN = normalize(mat3(modelMatrix) * objectNormal);
vIUv = uv;
vICol = color;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vIW;
varying vec3 vIN;
varying vec2 vIUv;
varying vec3 vICol;
uniform float fkNight;
uniform float fkLate;
uniform float fkTime;
${atlas ? 'uniform sampler2D fkAtlas;' : ''}
${opts.mid ? 'uniform sampler2D fkMid;' : ''}
${NOISE_GLSL}
${smash ? `uniform vec4 fkSmash[${SMASH_MAX}];
uniform float fkSmashT[${SMASH_MAX}];
uniform float fkNow;
// crazing: x = distance to the nearest cell wall of a jittered grid (0 on a crack), y = a random value per cell
vec2 fkCraze(vec2 p) {
  vec2 ip = floor(p), fp = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    float h1 = fkHash(ip + g);
    vec2 o = vec2(h1, fkHash(ip + g + 17.3));
    float d = length(g + o - fp);
    if (d < d1) { d2 = d1; d1 = d; id = h1; } else if (d < d2) d2 = d;
  }
  return vec2(d2 - d1, id);
}
// x: 1 where the pane has dropped out; y: bright broken edge; z: how crazed the glass still standing is;
// w: the crack pattern's own coordinates are returned through fkWeb
vec2 fkWeb;
vec3 fkBroken(vec3 w, vec3 n, vec2 uv, vec2 sz) {
  float v = uv.y;
  vec3 outv = vec3(0.0);
  vec2 tn = vec2(n.z, -n.x);
  fkWeb = vec2(0.0);
  for (int i = 0; i < ${SMASH_MAX}; i++) {
    vec4 s = fkSmash[i];
    if (s.z <= 0.0) continue;
    vec2 dp = w.xz - s.xy;
    if (abs(dot(dp, n.xz)) > 0.9) continue;
    float a = dot(dp, tn);
    if (abs(a) > max(s.z + 1.0, sz.x + 0.2)) continue;
    float age = fkNow - fkSmashT[i];
    // the hole it ends as: long daggers plus fine teeth, different up each side and along the top
    float sd = a < 0.0 ? 3.7 : 9.1;
    // (toughened glass leaves ragged clumps held by the frame, not neat daggers: mostly noise, a few teeth)
    float tooth = abs(fract(v * 2.6 + fkHash(vec2(floor(v * 2.6), s.w + sd))) - 0.5);
    float teeth = fkNoise(vec2(v * 2.9 + s.w, sd)) * 0.42 + fkNoise(vec2(v * 11.0, sd + s.w)) * 0.14 + tooth * 0.16;
    float edge = s.z * 0.8 + teeth;
    // (a car through plate glass takes the pane out to the head of the frame)
    float top = 3.05 + fkNoise(vec2(a * 2.3, s.w * 3.0)) * 0.5 + fkNoise(vec2(a * 9.0, s.w)) * 0.14 - abs(fract(a * 1.3 + s.w) - 0.5) * 0.3;
    // it lets go from the impact outward, a little raggedly, over about half a second
    vec2 rr = vec2(a, v - 0.8);
    float r = length(rr);
    float open = smoothstep(0.1, 0.55, age - r * 0.06 + (fkNoise(rr * 5.0 + s.w) - 0.5) * 0.12);
    float inside = step(abs(a), edge) * step(v, top) * step(0.5, open);
    float dOut = max(abs(a) - edge, v - top);
    // The opening this pane fills is known (uv runs 0..width across it): when the car came through this
    // one, the whole pane goes, out to a ragged fringe of crazed glass still gripped by the frame.
    // (which way u runs along the wall is read off the screen-space slopes of the two, so it holds for every wall)
    float sg = dFdx(uv.x) * dFdx(a) + dFdy(uv.x) * dFdy(a) < 0.0 ? -1.0 : 1.0;
    float u0 = uv.x - sg * a;
    // (only the opening that was struck: the pane the other side of a column is a different sheet)
    if (u0 <= 0.0 || u0 >= sz.x) continue;
    {
      float dFrame = min(min(uv.x, sz.x - uv.x), sz.y - v);
      float fringe = 0.05 + 0.2 * fkNoise(vec2(uv.x * 3.1 + s.w, v * 3.7)) + 0.07 * fkNoise(vec2(uv.x * 13.0, v * 11.0 + s.w));
      inside = step(fringe, dFrame) * step(0.5, open);
      dOut = fringe - dFrame;
    }
    outv.x = max(outv.x, inside);
    // crazed: at first everything the crack front has reached, afterwards the fringe round the hole
    float front = step(r, age * 14.0) * ((u0 > 0.0 && u0 < sz.x) ? 1.0 : step(abs(a), s.z + 0.75));
    float fringe = dOut > 0.0 ? 1.0 - smoothstep(0.05, 0.6, dOut) : 1.0;
    float cz = front * max(fringe, 1.0 - smoothstep(0.5, 1.4, age));
    if (cz > outv.z) {
      outv.z = cz;
      // crack pattern laid out round the impact: radial and ring cracks close in, dice further out
      fkWeb = vec2(log(r + 0.06) * 19.0 + s.w, atan(rr.y, rr.x) * 16.0);
    }
    if (dOut > 0.0 && inside < 0.5 && open > 0.5) outv.y = max(outv.y, 1.0 - smoothstep(0.004, 0.022, dOut));
  }
  return outv;
}` : ''}`
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vec3(' + (glass ? '0.02' : '0.0') + ');')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 N = normalize(vIN);
  vec3 R = normalize(vec3(N.z, 0.0, -N.x));
  vec3 V = normalize(vIW - cameraPosition);
  vec3 d = vec3(dot(V, R), V.y, dot(V, -N));
  d.z = max(d.z, 0.02);
  float code = vICol.r * 64.0;
  float idx = floor(code + 0.001);
  float seed = fract(code + 0.001);
  vec2 sz = vICol.gb * 8.0;
  vec3 p = vec3(vIUv, 0.0);
  ${
    mode === 'room'
      ? `float D = 3.4; float x0 = -0.6 - seed * 0.8; float x1 = sz.x + 0.6 + fract(seed * 7.0) * 0.8; float y0 = -0.95; float y1 = sz.y + 0.5;`
      : `float D = 5.0; float x0 = -0.15; float x1 = sz.x + 0.15; float y0 = 0.0; float y1 = sz.y + 0.1;`
  }
  float tx = d.x > 0.0 ? (x1 - p.x) / d.x : (x0 - p.x) / min(d.x, -1e-4);
  float ty = d.y > 0.0 ? (y1 - p.y) / d.y : (y0 - p.y) / min(d.y, -1e-4);
  float tz = D / d.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  vec3 col;
  float depthF = clamp(h.z / D, 0.0, 1.0);
  ${
    mode === 'room'
      ? `
  float r1 = fkHash(vec2(seed * 91.0, idx));
  vec3 wallC = mix(vec3(0.78, 0.80, 0.72), vec3(0.85, 0.78, 0.66), r1);
  if (r1 > 0.8) wallC = vec3(0.62, 0.74, 0.72);
  if (t == tz) {
    col = wallC * 0.85;
    // a doorway / wardrobe on the back wall
    float dx = (h.x - x0) / (x1 - x0);
    if (abs(dx - fract(seed * 13.0)) < 0.12 && h.y < y0 + 2.1) col = vec3(0.22, 0.16, 0.11);
  } else if (t == tx) {
    col = wallC * 0.7;
    // shelving / picture frame on a side wall
    if (h.y > 0.4 && h.y < 1.1 && h.z > 0.8 && h.z < 2.0) col = vec3(0.35, 0.25, 0.18);
  } else if (d.y < 0.0) {
    col = vec3(0.32, 0.22, 0.15) * (0.8 + 0.2 * step(0.5, fract(h.x * 5.0)));
  } else {
    col = vec3(0.86, 0.85, 0.8);
  }
  col *= mix(1.0, 0.55, depthF);
  // corner occlusion
  float ex = min(abs(h.x - x0), abs(h.x - x1));
  float ey = min(abs(h.y - y0), abs(h.y - y1));
  col *= 0.6 + 0.4 * smoothstep(0.0, 0.5, min(ex, min(ey, abs(h.z - D))));
  // curtains hung just inside the glass
  float cz = 0.18;
  vec3 hc = p + d * (cz / d.z);
  float cw = fract(seed * 5.3);
  if (cw > 0.35) {
    float cover = 0.15 + 0.35 * fract(seed * 17.0);
    if (hc.x < sz.x * cover || hc.x > sz.x * (1.0 - cover) || (cw > 0.85 && hc.y > sz.y * 0.55)) {
      vec3 cc = mix(vec3(0.82, 0.78, 0.68), vec3(0.55, 0.62, 0.66), fract(seed * 3.1));
      if (fract(seed * 29.0) > 0.7) cc = vec3(0.7, 0.5, 0.42);
      col = cc * (0.75 + 0.25 * sin(hc.x * 40.0));
    }
  }
  // the room's light, set by the builder in the code's low bits: 0 dark, 1 warm bulb, 2 cool-white tube, 3 television
  float kind = mod(idx, 4.0);
  float lit = step(0.5, kind) * (1.0 - fkLate * step(0.2, fract(seed * 43.0)));
  // the fitting itself on the ceiling: a tube or a round shade
  if (t == ty && d.y > 0.0 && kind > 0.5 && kind < 2.5) {
    vec2 lc = vec2(h.x - (x0 + x1) * 0.5, h.z - D * 0.45);
    if (kind > 1.5 ? (abs(lc.x) < 0.6 && abs(lc.y) < 0.04) : length(lc) < 0.17) col = vec3(5.0) * lit * fkNight + col * (1.0 - lit * fkNight);
  }
  // roller blind part-way down, behind the curtains' plane
  float bl = fract(seed * 61.0);
  if (bl > 0.72 && hc.y > sz.y * (0.35 + 0.5 * fract(seed * 23.0))) col = vec3(0.8, 0.77, 0.7) * (0.85 + 0.15 * step(0.5, fract(hc.y * 22.0)));
  vec3 lampC = kind < 1.5 ? vec3(1.0, 0.78, 0.5) : (kind < 2.5 ? vec3(0.86, 0.95, 1.0) : vec3(0.5, 0.64, 1.0));
  float flick = kind > 2.5 ? 0.4 + 0.6 * fkHash(vec2(floor(fkTime * 6.0), seed * 9.0)) : 1.0;
  float day = 0.16;
  float night = lit * (kind > 2.5 ? 0.42 : 1.05) * flick + (1.0 - lit) * 0.015;
  vec3 lightC = mix(vec3(0.95, 0.97, 1.0), lampC, fkNight);
  vec3 em = col * lightC * mix(day, night, fkNight);
  // steel window grille just inside the glass on some windows: bars and two flats, always in silhouette
  if (fract(seed * 71.0) > 0.62) {
    vec3 hg = p + d * (0.05 / d.z);
    float bar = step(abs(fract(hg.x / 0.115) - 0.5), 0.06) + step(abs(hg.y - sz.y * 0.33), 0.012) + step(abs(hg.y - sz.y * 0.67), 0.012);
    if (bar > 0.5 && hg.x > 0.0 && hg.x < sz.x) em = vec3(0.012);
  }
  totalEmissiveRadiance = em;`
      : `
  if (t == tz) {
    vec2 au = vec2((h.x - x0) / (x1 - x0), (h.y - y0) / (y1 - y0));
    vec2 tile = vec2(mod(idx, 8.0), floor(idx / 8.0));
    col = texture2D(fkAtlas, vec2((tile.x + clamp(au.x, 0.01, 0.99)) / 8.0, 1.0 - (tile.y + 1.0 - clamp(au.y, 0.01, 0.99)) / 8.0)).rgb;
  } else if (t == tx) {
    // side walls: the same shelving continues, foreshortened
    vec2 au = vec2(fract(h.z / 2.4), (h.y - y0) / (y1 - y0));
    vec2 tile = vec2(mod(idx, 8.0), floor(idx / 8.0));
    col = texture2D(fkAtlas, vec2((tile.x + clamp(au.x * 0.5, 0.01, 0.99)) / 8.0, 1.0 - (tile.y + 1.0 - clamp(au.y, 0.01, 0.99)) / 8.0)).rgb * 0.8;
  } else if (d.y < 0.0) {
    vec2 f = floor(h.xz / 0.3);
    float chk = mod(f.x + f.y, 2.0);
    col = mix(vec3(0.62, 0.6, 0.56), vec3(0.5, 0.48, 0.45), chk);
    if (fkHash(vec2(idx, 3.0)) > 0.5) col = mix(vec3(0.72, 0.3, 0.25), vec3(0.85, 0.82, 0.75), chk);
  } else {
    col = vec3(0.9, 0.9, 0.88);
    // fluorescent tubes running across the shop every 1.4 m
    float tz2 = fract(h.z / 1.4);
    if (abs(tz2 - 0.5) < 0.035 && h.x > x0 + 0.4 && h.x < x1 - 0.4) col = vec3(4.0, 4.0, 3.8);
  }
  float fall = mix(1.0, 0.55, depthF) * (0.75 + 0.25 * smoothstep(y0, y1, h.y));
  ${opts.mid ? `
  // furniture / diners: two cut-out layers (same slot of the mid atlas) at different depths for parallax
  vec2 mtile = vec2(mod(idx, 8.0), floor(idx / 8.0));
  for (int L = 1; L >= 0; L--) {
    float zm = L == 0 ? 1.15 + seed * 0.4 : 2.7 + seed * 0.6;
    float tm = zm / d.z;
    if (tm < t) {
      vec3 hm = p + d * tm;
      vec2 mu = vec2((hm.x - x0) / (x1 - x0), (hm.y - y0) / (y1 - y0));
      if (L == 1) mu.x = 1.0 - mu.x;
      if (mu.x > 0.01 && mu.x < 0.99 && mu.y > 0.0 && mu.y < 0.99) {
        vec4 mc = texture2D(fkMid, vec2((mtile.x + mu.x) / 8.0, 1.0 - (mtile.y + 1.0 - mu.y) / 8.0));
        // the far layer reuses the tile mirrored: furniture only there, or every person would have a twin
        if (mc.a > 0.5 && !(L == 1 && mc.a < 0.86)) {
          if (mc.a < 0.86) {
            // a person: a baked Rocketbox sprite (peopleSprites.ts: real faces and clothes) in its own colours,
            // lit by the room light below. Always solid: a dither or distance fade left speckled or half-transparent
            // ghosts at the ordering distance in front of open shops.
            col = mc.rgb * 0.85;
            fall = mix(1.0, 0.6, zm / D);
          } else { col = mc.rgb; fall = mix(1.0, 0.55, zm / D); }
        }
      }
    }
  }` : ''}
  vec3 lightC = vec3(1.0, 0.93, 0.8);
  totalEmissiveRadiance = col * fall * lightC * mix(1.05, 1.45, fkNight);`
  }
}`
      );
    if (smash)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
  vec3 fkB = fkBroken(vIW, normalize(vIN), vIUv, vICol.gb * 8.0);
  float fkLeft = 1.0 - fkB.x;
  // pane gone: only the shop behind, no reflection
  outgoingLight = mix(outgoingLight, totalEmissiveRadiance * 1.06, fkB.x);
  if (fkB.z > 0.01 && fkLeft > 0.5) {
    // Glass still standing is crazed through: each granule bends the light its own way (so the shop behind
    // breaks up into lighter and darker dice), the cracks between them are bright and have width, and the
    // whole sheet turns milky. Two scales: the web round the impact, and fine dice inside its cells.
    vec2 c1 = fkCraze(fkWeb);
    vec2 c2 = fkCraze(vIUv * 42.0);
    float crack = max((1.0 - smoothstep(0.02, 0.09, c1.x)) * 0.8, (1.0 - smoothstep(0.03, 0.16, c2.x)) * 0.8);
    float dice = mix(0.72, 1.3, c2.y) * mix(0.85, 1.15, c1.y);
    vec3 milk = vec3(0.66, 0.74, 0.72) * mix(0.6, 0.2, fkNight);
    vec3 crazed = mix(outgoingLight * dice, milk, 0.38) + crack * vec3(0.55, 0.62, 0.6) * mix(1.0, 0.3, fkNight);
    outgoingLight = mix(outgoingLight, crazed, fkB.z);
  }
  outgoingLight += fkLeft * fkB.y * vec3(0.78, 0.86, 0.84) * mix(1.0, 0.35, fkNight);
}
#include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => `fkInterior_${mode}_${glass}_${opts.mid ? 'mid' : ''}_s10`;
  return m;
}

// ------------------------------------------------------------------ Peranakan tiles

let tileTex: THREE.Texture | null = null;
/** Majolica-style glazed relief tiles (canvas, 2 x 2 tiles per repeat of 0.3 m). */
export function peranakanTiles(): THREE.Texture {
  if (tileTex) return tileTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const pals = [
    ['#f2ead8', '#3d7a8f', '#c94f5a', '#5e9a5a', '#e6b84a'],
    ['#efe7d2', '#2f5f8a', '#d47a3a', '#3f8a6a', '#e9cf6a'],
  ];
  for (let ty = 0; ty < 2; ty++)
    for (let tx = 0; tx < 2; tx++) {
      const pal = pals[(tx + ty) % 2];
      const x = tx * 128, y = ty * 128;
      ctx.fillStyle = pal[0];
      ctx.fillRect(x, y, 128, 128);
      // corner quarter-flowers
      ctx.fillStyle = pal[1];
      for (const [qx, qy] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
        ctx.beginPath();
        ctx.arc(x + qx, y + qy, 34, 0, Math.PI * 2);
        ctx.fill();
      }
      // central peony
      ctx.fillStyle = pal[2];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + 64 + Math.cos(a) * 18, y + 64 + Math.sin(a) * 18, 14, 8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pal[4];
      ctx.beginPath();
      ctx.arc(x + 64, y + 64, 9, 0, Math.PI * 2);
      ctx.fill();
      // leaves
      ctx.fillStyle = pal[3];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.ellipse(x + 64 + Math.cos(a) * 40, y + 64 + Math.sin(a) * 40, 12, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      // glaze sheen and grout
      const g = ctx.createLinearGradient(x, y, x + 128, y + 128);
      g.addColorStop(0, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 128, 128);
      ctx.strokeStyle = 'rgba(90,80,70,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, 126, 126);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  tileTex = t;
  return t;
}

// ------------------------------------------------------------------ louvred shutter leaf

/**
 * One timber louvre leaf, 1 m wide x 1 m tall in local space (scaled per instance): x across [0,1],
 * y up [0,1], z out of the wall. Stiles, top/mid/bottom rails and real tilted slats (both faces),
 * so the five-foot-way light rakes across them and the gaps read dark from below.
 */
export function louvreLeafGeometry(slats = 18): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    for (const p of [a, b, c, a, c, d]) {
      pos.push(p[0], p[1], p[2]);
      nor.push(n[0], n[1], n[2]);
    }
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  };
  const st = 0.09, rl = 0.05, T = 0.035;
  box(0, st, 0, 1, 0, T);
  box(1 - st, 1, 0, 1, 0, T);
  box(st, 1 - st, 1 - rl, 1, 0, T);
  box(st, 1 - st, 0, rl * 1.6, 0, T);
  box(st, 1 - st, 0.48, 0.48 + rl, 0, T);
  const zone = (ya: number, yb: number) => {
    const n = Math.max(3, Math.round(slats * (yb - ya)));
    const pitch = (yb - ya) / n;
    for (let i = 0; i < n; i++) {
      const yc = ya + pitch * (i + 0.5);
      const hh = pitch * 0.62; // vertical extent of a tilted slat
      // slat tilted ~45 deg: front edge low, back edge high (rain sheds outward)
      const xa = st, xb = 1 - st;
      const f = [yc - hh / 2, T * 0.95], b = [yc + hh / 2, T * 0.1];
      const ny = (f[1] - b[1]), nz = -(f[0] - b[0]); // normal of the upper face, pointing up/out
      const ln = Math.hypot(ny, nz);
      // one double-sided slat face; its normal leans down toward the street, where it is seen from
      quad([xa, f[0], f[1]], [xb, f[0], f[1]], [xb, b[0], b[1]], [xa, b[0], b[1]], [0, -ny / ln * 0.15, nz / ln]); // mostly outward: painted white louvres read white, not shaded grey
      void ln;
    }
  };
  zone(rl * 1.6, 0.48);
  zone(0.48 + rl, 1 - rl);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  return g;
}
