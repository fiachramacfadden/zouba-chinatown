import * as THREE from 'three';
import { SCAN_MAT, SCAN_GLSL, scanSet } from './scanMat';

// Weathered Singapore carriageway asphalt, all in one shader on the existing road ribbons.
//
// - Fine aggregate: a 2 m scanned tile (Poly Haven asphalt_pit_lane, CC0), sampled twice at
//   different scales and rotations and blended by world-space noise, so it stays sharp at the
//   kerb and never shows a repeat down the street. Tone, roughness and normal all come from it.
// - Damage: a tileable 48 m distance-field map (offline: tools/gen_road_maps.py) holding open
//   cracks, sealed cracks and patch-repair outlines. Two rotated copies, each switched on and off
//   by large-scale noise, give a crack network that does not repeat. Distance fields keep the
//   lines crisp and thin at any distance from the camera.
// - Wheel tracks, oil drips along lane centres, macro tone patches and gutter grime against the
//   kerb (from the carriageway mask) are procedural.

let shared: { fine: THREE.Texture; fineNor: THREE.Texture; damage: THREE.Texture } | null = null;

function roadTextures() {
  if (shared) return shared;
  const loader = new THREE.TextureLoader();
  const ld = (url: string) => {
    const t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  shared = {
    // with ?scanMat=1 the scan library replaces these two: do not load them as well
    fine: SCAN_MAT ? new THREE.Texture() : ld('/textures/pbr/asphalt_fine.jpg'),
    fineNor: SCAN_MAT ? new THREE.Texture() : ld('/textures/pbr/asphalt_fine_nor.jpg'),
    damage: ld('/textures/pbr/road_damage.webp'),
  };
  return shared;
}

/** GLSL: cheap value noise shared by the road, paint and kerb shaders. */
export const ZB_NOISE = `
float zbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zbN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zbH(i), zbH(i + vec2(1, 0)), f.x), mix(zbH(i + vec2(0, 1)), zbH(i + vec2(1, 1)), f.x), f.y); }
vec3 zbBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd) {
  vec3 vSigmaX = normalize(dFdx(surf_pos));
  vec3 vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * fd;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`;

export interface AsphaltOptions {
  /** carriageway mask (R = carriageway) and its world box (minX, minZ, size): gutter grime at the kerb */
  mask?: THREE.Texture;
  maskBox?: THREE.Vector3;
  polygonOffset?: boolean;
}

/**
 * Asphalt material for horizontal road meshes. Optional vertex attribute `wear` (vec2):
 * x = metres across the carriageway from its left edge, y = 1 on lane ribbons (wheel tracks, oil).
 */
export function makeAsphaltMaterial(opts: AsphaltOptions = {}) {
  const tx = roadTextures();
  const m = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    polygonOffset: !!opts.polygonOffset,
    polygonOffsetFactor: opts.polygonOffset ? -1 : 0,
    polygonOffsetUnits: opts.polygonOffset ? -1 : 0,
  });
  const gutter = !!opts.mask;
  // ?scanMat=1: Poly Haven asphalt_pit_lane from the scanned-material library (KTX2, tiered): tone from its
  // albedo, roughness and height from its packed map, hex-tiled so the 2 m repeat never lines up
  const scan = SCAN_MAT ? scanSet('asphalt') : null;
  const uniforms = {
    uFine: scan ? scan.m : { value: tx.fine },
    uFineNor: scan ? scan.n : { value: tx.fineNor },
    ...(scan ? { smC: scan.c } : {}),
    uDamage: { value: tx.damage },
    uRMask: { value: opts.mask ?? null },
    uRMB: { value: opts.maskBox ?? new THREE.Vector3(0, 0, 1) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 wear;\nvarying vec2 vWear;\nvarying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vWear;
varying vec3 vRW;
uniform sampler2D uFine, uFineNor, uDamage, uRMask;
uniform vec3 uRMB;
${ZB_NOISE}
${scan ? 'uniform sampler2D smC;\n' + SCAN_GLSL : ''}
float zbRough; float zbHt; vec3 zbNW;`
      )
      .replace(
        '#include <map_fragment>',
        `
  vec2 p = vRW.xz;
  // ---- fine aggregate, two decorrelated samples blended by world noise
  const mat2 RB = mat2(0.8, 0.6, -0.6, 0.8);
  vec2 uvA = p * 0.5;
  vec2 uvB = RB * p * 0.4219 + vec2(0.37, 0.71);
  float bw = smoothstep(0.3, 0.7, zbN(p * 0.21 + 3.1));
${scan ? `  // scan albedo is sRGB-decoded by the GPU: back to the encoded tone the shader was tuned on (mean 0.5)
  smHexSetup(uvA, 0.6);
  vec3 fA = vec3(pow(smHex(smC).r, 1.0 / 2.2), smHex(uFine).gb);
  vec3 smNA = smHexN(uFineNor);
  smHexSetup(uvB, 0.6);
  vec3 fB = vec3(pow(smHex(smC).r, 1.0 / 2.2), smHex(uFine).gb);
  vec3 smNB = smHexN(uFineNor);` : `  vec3 fA = texture2D(uFine, uvA).rgb, fB = texture2D(uFine, uvB).rgb;`}
  vec3 fm = mix(fA, fB, bw);
  float kc = inversesqrt(bw * bw + (1.0 - bw) * (1.0 - bw));
  float agg = (fm.r - 0.5) * kc;          // aggregate tone, zero mean
  float rgh = (fm.g - 0.5) * kc;
  float fh = (fm.b - 0.5) * kc;          // aggregate height: ragged edges only
  zbHt = 0.0;
  vec3 nA = ${scan ? 'smNA' : 'texture2D(uFineNor, uvA).xyz * 2.0 - 1.0'}, nB = ${scan ? 'smNB' : 'texture2D(uFineNor, uvB).xyz * 2.0 - 1.0'};
  vec2 nBr = nB.xy * RB;                  // back into world axes
  vec2 nxy = mix(nA.xy, nBr, bw) * kc;
  zbNW = normalize(vec3(nxy.x, 1.0, nxy.y));

  // ---- macro tone: large soft patches of older / newer surfacing
  float mac = zbN(p * 0.045) * 0.6 + zbN(p * 0.13 + 7.0) * 0.4;
  float mac2 = zbN(p * 0.6 + 1.7);
  vec3 col = vec3(0.088, 0.088, 0.086) * (0.84 + 0.32 * mac) * (0.95 + 0.1 * mac2);
  // aggregate: dark binder with pale granite chips
  col *= 1.0 + agg * 2.7 + max(agg - 0.1, 0.0) * 3.5;
  float rough = 0.88 + rgh * 0.12;

  // ---- wheel tracks and oil drips along each 3.3 m lane
  float onLane = step(0.5, vWear.y) * step(0.0, vWear.x);
  float lf = fract(vWear.x / 3.3);
  float trk = (exp(-pow((lf - 0.24) / 0.08, 2.0)) + exp(-pow((lf - 0.76) / 0.08, 2.0))) * onLane;
  trk *= 0.75 + 0.5 * zbN(p * vec2(0.9, 0.9) + 11.0);
  col *= 1.0 - 0.16 * trk;
  rough -= 0.10 * trk;
  float lc = exp(-pow((lf - 0.5) / 0.12, 2.0)) * onLane;
  float oil = smoothstep(0.62, 0.86, zbN(p * 0.9 + 21.0) * 0.55 + zbN(p * 4.3) * 0.3 + zbN(p * 13.0) * 0.15) * lc;
  col *= 1.0 - 0.42 * oil;
  rough -= 0.28 * oil;

  // ---- damage: two copies of the 48 m field, each gated by large-scale noise
  const mat2 R1 = mat2(0.9659, 0.2588, -0.2588, 0.9659);
  const mat2 R2 = mat2(0.4226, -0.9063, 0.9063, 0.4226);
  vec3 dA = texture2D(uDamage, R1 * p / 48.0).rgb;
  vec3 dB = texture2D(uDamage, R2 * p / 61.7 + vec2(0.31, 0.58)).rgb;
  float gA = smoothstep(0.38, 0.6, zbN(p * 0.021 + 5.0));
  float gB = smoothstep(0.42, 0.64, zbN(p * 0.017 + 41.0));
  float dc = min(dA.r + (1.0 - gA), dB.r + (1.0 - gB)) * 0.25;      // metres to an open crack
  float ds = min(dA.g + (1.0 - gA), dB.g + (1.0 - gB) * 1.0) * 0.25; // metres to a sealed crack
  float sdp = (dA.b - 0.5) * 0.8 * gA;                               // patch signed distance (m)
  // patches: a different batch of asphalt with a sealed joint round the edge
  float inP = smoothstep(-0.004, 0.004, sdp);
  col = mix(col, col * (0.7 + 0.22 * zbN(p * 0.37 + 9.0)), inP);
  rough = mix(rough, rough - 0.04, inP);
  // the aggregate breaks the edges of sealant and cracks into a ragged line
  float rag = fh * 0.012;
  float aaS = fwidth(ds) + 1e-4;
  float ws = 0.018 + 0.01 * zbN(p * 2.3) + rag;
  float seal = 1.0 - smoothstep(ws - aaS, ws + aaS, ds);
  float aaP = fwidth(sdp) + 1e-4;
  float wp = 0.014 + rag * 0.5;
  seal = max(seal, (1.0 - smoothstep(wp - aaP, wp + aaP, abs(sdp))) * step(0.001, gA) * 0.6);
  float aaC = fwidth(dc) + 1e-4;
  float wc = 0.003 + 0.005 * zbN(p * 1.7 + 2.0) + rag * 0.4;
  float crack = (1.0 - smoothstep(wc - aaC, wc + aaC, dc)) * (1.0 - inP);
  float halo = (1.0 - smoothstep(0.0, 0.06, dc)) * (1.0 - inP);
  col *= 1.0 - 0.25 * halo;
  col = mix(col, vec3(0.032, 0.032, 0.034), seal * 0.92);
  rough = mix(rough, 0.9, seal);
  col = mix(col, vec3(0.012), crack * 0.95);
  zbHt += -1.4 * crack - 0.4 * halo + 0.5 * seal;
`
          + (gutter
            ? `
  // ---- gutter: silt and grime in the last half metre against the kerb
  {
    vec2 muv = (p - uRMB.xy) / uRMB.z;
    float e = 0.42 / uRMB.z;
    float s = texture2D(uRMask, muv + vec2(e, e)).r + texture2D(uRMask, muv + vec2(-e, e)).r
            + texture2D(uRMask, muv + vec2(e, -e)).r + texture2D(uRMask, muv - vec2(e, e)).r;
    float gut = 1.0 - smoothstep(2.6, 3.95, s);
    gut *= 0.65 + 0.35 * zbN(p * 1.9 + 4.0);
    col = mix(col, col * vec3(0.62, 0.6, 0.56) + vec3(0.012, 0.01, 0.006), gut);
    rough = mix(rough, 0.95, gut);
  }
`
            : '')
          + `
  diffuseColor.rgb *= col;
  zbRough = clamp(rough, 0.3, 1.0);
`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = zbRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(zbNW, 0.0)).xyz);
  normal = zbBump(-vViewPosition, normal, vec2(dFdx(zbHt), dFdy(zbHt)) * 0.004 / max(length(fwidth(vRW)), 1e-4) , faceDirection);`
      );
  };
  m.customProgramCacheKey = () => 'zbAsphalt2' + (gutter ? 'G' : '');
  return m;
}

/**
 * Street grime on the kerb stones. UV: x = metres along the kerb, y = 0 at the gutter rising up the
 * road face (0..0.45), chamfer (0.45..0.55), top (0.55..1). Each 1 m block gets its own tone; silt
 * and tyre rubber collect along the foot of the face, rain streaks run down it, and on painted
 * kerbs the black and white paint is chipped back to the concrete.
 */
export function weatherKerb(m: THREE.MeshStandardMaterial, painted: boolean, uMetres = 1) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKUv;\nvarying vec3 vKW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKUv = uv;\nvKW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vKUv;\nvarying vec3 vKW;\n${ZB_NOISE}\nfloat zbKR;`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  {
    vec2 w = vKW.xz;
    float u = vKUv.x * ${uMetres.toFixed(2)}, v = vKUv.y;
    float blk = floor(u);
    float tone = 0.9 + 0.2 * zbH(vec2(blk, 3.7));
    ${painted ? `
    // paint chipped and scuffed back to the concrete, worst along the arris and the foot
    // faded black, dirty white; small chips back to the concrete, mostly along the arris
    diffuseColor.rgb = mix(vec3(0.075, 0.075, 0.08), vec3(0.62, 0.61, 0.58), smoothstep(0.1, 0.6, diffuseColor.r));
    float chip = zbN(vec2(u * 26.0, v * 30.0)) * 0.55 + zbN(vec2(u * 7.0, v * 9.0)) * 0.45;
    float arris = 1.0 - smoothstep(0.0, 0.06, abs(v - 0.5));
    float bare = smoothstep(0.74, 0.8, chip + arris * 0.22 + (1.0 - smoothstep(0.0, 0.1, v)) * 0.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.31) * tone, bare);
    tone = mix(1.0, tone, 0.4);` : ''}
    diffuseColor.rgb *= tone;
    // silt and rubber at the gutter, rain streaks down the face, dirt in the joints
    float face = 1.0 - step(0.45, v);
    float foot = (1.0 - smoothstep(0.0, 0.2, v)) * (0.7 + 0.3 * zbN(w * 2.3));
    float streak = smoothstep(0.45, 0.8, zbN(vec2(u * 7.0, v * 1.2))) * face * (1.0 - v * 1.6);
    float topDirt = (1.0 - face) * smoothstep(0.45, 0.85, zbN(w * 1.3) * 0.6 + zbN(w * 7.0) * 0.4);
    float g = clamp(foot * 0.75 + streak * 0.35 + topDirt * 0.3, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.48, 0.44), g);
    float jn = abs(fract(u) - 0.5);
    diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.485, 0.497, jn);
    zbKR = g;
  }`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, zbKR);');
  };
  m.customProgramCacheKey = () => 'zbKerb' + (painted ? 'P' : '') + uMetres;
}

/**
 * Lawn and verge grass (material with a grass `map`): the map is sampled in world space twice, at
 * two scales and angles blended by noise, so no repeat shows across a verge; clumps of lusher and
 * sun-dried grass and worn patches of bare soil break it up.
 */
export function weatherGrass<T extends THREE.MeshStandardMaterial>(m: T, metresPerRepeat = 2.2): T {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGW;\n${ZB_NOISE}`)
      .replace(
        '#include <map_fragment>',
        `
  {
    vec2 w = vGW.xz;
    const mat2 RG = mat2(0.6, 0.8, -0.8, 0.6);
    float s = 1.0 / ${metresPerRepeat.toFixed(2)};
    vec3 g1 = texture2D(map, w * s).rgb;
    vec3 g2 = texture2D(map, RG * w * s * 0.77 + vec2(0.4, 0.15)).rgb;
    float b = smoothstep(0.3, 0.7, zbN(w * 0.4 + 2.0));
    vec3 gc = mix(g1, g2, b);
    float mc = zbN(w * 0.16) * 0.6 + zbN(w * 0.8 + 9.0) * 0.4;
    gc *= mix(vec3(0.82, 0.94, 0.78), vec3(1.14, 1.08, 0.82), mc);
    float bare = smoothstep(0.64, 0.8, zbN(w * 0.33 + 5.0) * 0.65 + zbN(w * 2.7) * 0.35);
    vec3 soil = vec3(0.15, 0.105, 0.07) * (0.75 + 0.5 * zbN(w * 7.0)) ;
    gc = mix(gc, mix(gc * vec3(1.1, 0.9, 0.6), soil, 0.75), bare);
    diffuseColor.rgb *= gc;
  }`
      );
  };
  m.customProgramCacheKey = () => 'zbGrass' + metresPerRepeat;
  return m;
}
