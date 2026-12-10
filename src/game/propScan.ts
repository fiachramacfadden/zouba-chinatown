import * as THREE from 'three';
import { loadTexture } from './ktx';

// Scanned surface for hand-built props (MeshStandardMaterials made in code with a flat colour or a printed map):
// world-space triplanar lookups into one 2K atlas of CC0 scans (public/textures/pbr/props_atlas_*.jpg, tools in
// SOURCES.md), quadrants:
//   paint    scuffed paint and plastic (ambientCG Plastic006)       steel   bare brushed steel (ambientCG Metal032)
//   concrete cast concrete (ambientCG Concrete034)                  panel   sheet-metal panel (Poly Haven blue_metal_plate)
// The colour map is a luminance multiplier (linear, mean 0.5) on the prop's own colour; the second map is normal XY
// and roughness. On top: broad smudges from the shared grime scan, and splash dirt along the bottom 40 cm.

export type PropScanSet = 'paint' | 'steel' | 'concrete' | 'panel';
// (files load through loadTexture, flipped: the image's top half is v 0.5 to 1)
const QUAD: Record<PropScanSet, [number, number]> = { paint: [0, 0.5], steel: [0.5, 0.5], concrete: [0, 0], panel: [0.5, 0] };

const cache = new Map<string, THREE.Texture>();
const tex = (f: string) => {
  let t = cache.get(f);
  if (!t) {
    t = loadTexture('/textures/pbr/' + f);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    cache.set(f, t);
  }
  return t;
};
const grimeTex = () => {
  let t = cache.get('grime');
  if (!t) {
    t = loadTexture('/textures/pbr/grime_macro.jpg');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    cache.set('grime', t);
  }
  return t;
};

export interface PropScanOpts {
  /** metres per repeat of the scan */
  scale?: number;
  /** strength of the scan's luminance detail (1 = as scanned) */
  detail?: number;
  /** strength of the scan's normal */
  bump?: number;
  /** smudges and splash dirt (0 = none) */
  dirt?: number;
  /** height of the ground the splash band sits on */
  groundY?: number;
  /** share of 0.32 m wall cells carrying a sticker or label, old ones yellowed and torn (vertical faces, 0.4-1.9 m) */
  stickers?: number;
  /** kick and bag scuffs low down, and worn-through paint on edges and corners (0 = none) */
  wear?: number;
}

/** Adds the scanned surface to a MeshStandardMaterial in place (chains any onBeforeCompile already set). */
export function propScan<T extends THREE.MeshStandardMaterial>(m: T, set: PropScanSet, o: PropScanOpts = {}): T {
  const c = tex('props_atlas_c.jpg'), nr = tex('props_atlas_nr.jpg'), g = grimeTex();
  const uni = {
    uPsC: { value: c },
    uPsNR: { value: nr },
    uPsG: { value: g },
    uPsQ: { value: new THREE.Vector2(...QUAD[set]) },
    uPsK: { value: new THREE.Vector4(1 / (o.scale ?? 0.8), o.detail ?? 1, o.bump ?? 0.6, o.dirt ?? 1) },
    uPsY: { value: o.groundY ?? 0.1 },
    uPsS: { value: new THREE.Vector2(o.stickers ?? 0, o.wear ?? 0) },
  };
  m.userData.extraSamplers = [...(m.userData.extraSamplers ?? []), c, nr, g];
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPsW;\nvarying vec3 vPsN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec4 psw = vec4(transformed, 1.0);
  vec3 psn = objectNormal;
  #ifdef USE_INSTANCING
  psw = instanceMatrix * psw; psn = mat3(instanceMatrix) * psn;
  #endif
  vPsW = (modelMatrix * psw).xyz;
  vPsN = normalize(mat3(modelMatrix) * psn);
}`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPsW; varying vec3 vPsN;
uniform sampler2D uPsC; uniform sampler2D uPsNR; uniform sampler2D uPsG;
uniform vec2 uPsQ; uniform vec4 uPsK; uniform float uPsY; uniform vec2 uPsS;
float psH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// one quadrant of the atlas, wrapped by hand; kept off the quadrant's edges by the footprint so coarse mips never
// pull in the neighbour
vec4 psAt(sampler2D t, vec2 uv) {
  vec2 dx = dFdx(uv) * 0.5, dy = dFdy(uv) * 0.5;
  float e = clamp(2.0 * max(length(dx), length(dy)), 0.002, 0.2);
  return textureGrad(t, uPsQ + clamp(fract(uv), e, 1.0 - e) * 0.5, dx, dy);
}
vec3 psW3; vec4 psNR; float psDirt = 0.0;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 an = abs(vPsN);
  psW3 = pow(an, vec3(4.0)); psW3 /= dot(psW3, vec3(1.0));
  vec2 ux = vPsW.zy * uPsK.x, uy = vPsW.xz * uPsK.x + 0.31, uz = vPsW.xy * uPsK.x + 0.57;
  float lc = psAt(uPsC, ux).r * psW3.x + psAt(uPsC, uy).r * psW3.y + psAt(uPsC, uz).r * psW3.z;
  psNR = psAt(uPsNR, ux) * psW3.x + psAt(uPsNR, uy) * psW3.y + psAt(uPsNR, uz) * psW3.z;
  diffuseColor.rgb *= clamp(1.0 + (lc - 0.5) * 2.0 * uPsK.y, 0.55, 1.6);
  // smudges and handling marks (scanned stains at 0.9 m), and splash dirt thrown up from the paving
  vec2 gp = vec2(dot(vPsW.xz, vec2(0.7, 0.7)), vPsW.y);
  vec3 gs = texture2D(uPsG, gp / 0.9).rgb;
  float sm = clamp((0.5 - gs.r) * 7.0 + (0.5 - gs.g) * 3.0, 0.0, 1.0);
  float sp = (1.0 - smoothstep(0.0, 0.4 + 0.25 * gs.g, vPsW.y - uPsY)) * (0.6 + 0.8 * gs.b);
  psDirt = clamp(sm * 0.45 + sp * 0.7, 0.0, 1.0) * uPsK.w;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.58, 0.52) + vec3(0.012, 0.011, 0.009), psDirt);
  float hy = vPsW.y - uPsY;
  if (uPsS.y > 0.0) {
    // wear: paint rubbed through to a pale primer and bare metal where the scan's fine detail peaks, mostly in the
    // kick band and on edges (an edge: where the surface turns within a few pixels, from the normal's screen slope)
    float edge = clamp(length(fwidth(vPsN)) * 6.0, 0.0, 1.0);
    float kick = 1.0 - smoothstep(0.15, 0.75, hy);
    float wm = smoothstep(0.62, 0.8, lc + gs.b * 0.25) * clamp(kick * 0.8 + edge, 0.0, 1.0) * uPsS.y;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.55, 0.54, 0.5), vec3(0.32, 0.31, 0.3), gs.r), clamp(wm, 0.0, 1.0));
  }
  if (uPsS.x > 0.0 && an.y < 0.7 && hy > 0.4 && hy < 1.9) {
    // stickers and labels: one per 0.32 m cell at most, on the vertical faces; old ones yellowed and torn
    vec2 fp = an.x > an.z ? vPsW.zy : vPsW.xy;
    vec2 cell = floor(fp / 0.32) + floor(vPsN.xz * 3.0 + 3.0) * 17.0;
    vec2 fc = fract(fp / 0.32);
    if (psH(cell) < uPsS.x) {
      vec2 sz = vec2(0.3 + 0.55 * psH(cell + 1.3), 0.22 + 0.55 * psH(cell + 2.7));
      vec2 c0 = 0.5 + (vec2(psH(cell + 4.1), psH(cell + 5.9)) - 0.5) * (1.0 - sz);
      vec2 dd = abs(fc - c0) - sz * 0.5;
      float inS = 1.0 - smoothstep(-0.01, 0.01, max(dd.x, dd.y));
      float age = psH(cell + 8.8);
      float torn = smoothstep(0.62 - age * 0.4, 0.68 - age * 0.4, texture2D(uPsG, fp * 1.7).g);
      float k = psH(cell + 6.6);
      vec3 sc = k < 0.45 ? vec3(0.86, 0.85, 0.8) : k < 0.65 ? vec3(0.9, 0.72, 0.12) : k < 0.8 ? vec3(0.75, 0.16, 0.12) : vec3(0.18, 0.32, 0.62);
      // a few printed lines on the paper ones
      vec2 lp = (fc - c0) / sz + 0.5;
      float ln = step(0.55, fract(lp.y * 5.0)) * step(0.12, lp.x) * step(lp.x, 0.88) * step(k, 0.45);
      sc *= 1.0 - 0.45 * ln;
      sc = mix(sc, sc * vec3(0.86, 0.8, 0.66), age * 0.7);
      // torn: the paper gone, a pale ring of glue left
      vec3 glue = diffuseColor.rgb * 0.85 + vec3(0.06, 0.055, 0.04);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(sc, glue, torn), inS);
    }
  }
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (0.65 + 0.7 * psNR.b) + psDirt * 0.25, 0.04, 1.0);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // triplanar: each projection's tangent-space XY lies along that plane's axes
  vec2 n = psNR.xy * 2.0 - 1.0;
  vec3 dw = (vec3(0.0, n.y, n.x) * psW3.x + vec3(n.x, 0.0, n.y) * psW3.y + vec3(n.x, n.y, 0.0) * psW3.z) * uPsK.z;
  normal = normalize(normal + (viewMatrix * vec4(dw, 0.0)).xyz * faceDirection);
}`
      );
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prevKey() + '|propScan';
  return m;
}
