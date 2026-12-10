import * as THREE from 'three';
import { ShaderConsts } from '../shaderConsts';
import { FACADE_LATE, FACADE_NIGHT } from '../facadeKit';

// Lit floors behind the glazing of the plain modern blocks after dark. The blocks' fronts are still
// painted bays (one small texture per building type), so the glass is found from the painted texel
// (blue-grey, darker than the wall) and a room is ray-cast behind it in the fragment shader: a ceiling
// with rows of tube lights, a floor and a back wall with doors, all at real depth, so the lights slide
// behind the mullions as the camera moves. No textures are added (sampler budget unchanged).
//
// Which rooms are lit is decided per group of three bays and storey from a hash of world position.
// Shares (evening / after midnight) are estimates, not yet checked against dated night photographs of
// these particular blocks: offices 0.28 / 0.05, other blocks 0.15 / 0.03.

export function nightRooms<T extends THREE.MeshStandardMaterial>(mat: T, o: { ground: number; storey: number; bay?: number; share?: number; lateShare?: number; cool?: number }): T {
  const bay = o.bay ?? 3.2, share = o.share ?? 0.15, late = o.lateShare ?? 0.03, cool = o.cool ?? 0.5;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    const C = new ShaderConsts('ngC');
    sh.uniforms.ngNight = FACADE_NIGHT;
    sh.uniforms.ngLate = FACADE_LATE;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNgW;\nvarying vec3 vNgN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNgW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNgN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vNgW;
varying vec3 vNgN;
uniform float ngNight;
uniform float ngLate;
float ngHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ngGlass = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec3 tx = sampledDiffuseColor.rgb;
  float lum = dot(tx, vec3(0.299, 0.587, 0.114));
  ngGlass = smoothstep(0.012, 0.045, tx.b - tx.r) * (1.0 - smoothstep(0.45, 0.7, lum));
}
#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (ngNight > 0.01 && ngGlass > 0.01 && vNgW.y > ${C.f(o.ground, 2)}) {
  vec3 N = normalize(vNgN);
  vec3 R = normalize(vec3(N.z, 0.0, -N.x));
  float along = dot(vNgW, R);
  float st = floor((vNgW.y - ${C.f(o.ground, 2)}) / ${C.f(o.storey, 2)});
  float grp = floor(along / ${C.f((bay * 3), 2)});
  float hsh = ngHash(vec2(grp * 1.37 + dot(N.xz, vec2(17.0, 31.0)), st * 2.11));
  float on = step(hsh, mix(${C.f(share, 3)}, ${C.f(late, 3)}, ngLate));
  if (on > 0.5) {
    vec3 V = normalize(vNgW - cameraPosition);
    vec3 d = vec3(dot(V, R), V.y, max(dot(V, -N), 0.03));
    float py = vNgW.y - ${C.f(o.ground, 2)} - st * ${C.f(o.storey, 2)};
    float ceilY = ${C.f((o.storey - 0.55), 2)};
    float D = 6.5 + 4.0 * ngHash(vec2(grp, 9.0));
    float ty = d.y > 0.0 ? (ceilY - py) / d.y : (0.05 - py) / min(d.y, -1e-4);
    float tz = D / d.z;
    float t = min(ty, tz);
    vec3 h = vec3(along + d.x * t, py + d.y * t, d.z * t);
    vec3 col;
    if (t == tz) {
      col = vec3(0.62, 0.62, 0.58);
      float dx = fract(h.x / 2.6);
      if (dx < 0.34 && h.y < 2.1) col = vec3(0.3, 0.24, 0.18);
      else if (dx > 0.5 && h.y > 0.9 && h.y < 1.9) col = vec3(0.45, 0.5, 0.52);
    } else if (d.y > 0.0) {
      col = vec3(0.6, 0.6, 0.57);
      vec2 g = vec2(fract(h.x / 1.2), fract(h.z / 2.4));
      if (abs(g.x - 0.5) < 0.42 && abs(g.y - 0.5) < 0.035) col = vec3(6.0);
    } else {
      col = vec3(0.16, 0.17, 0.2);
      if (h.y < 0.06 && fract(h.x / 1.6) < 0.45 && fract(h.z / 2.2) < 0.4) col = vec3(0.3, 0.27, 0.22);
    }
    col *= mix(1.0, 0.5, clamp(h.z / D, 0.0, 1.0));
    vec3 lampC = ngHash(vec2(grp, st + 3.0)) < ${C.f(cool, 2)} ? vec3(0.88, 0.96, 1.0) : vec3(1.0, 0.84, 0.6);
    totalEmissiveRadiance += col * lampC * ngGlass * ngNight * 0.9;
  }
}`);
    C.install(sh);
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|ng`; // the numbers are uniforms (shaderConsts.ts)
  mat.needsUpdate = true;
  return mat;
}
