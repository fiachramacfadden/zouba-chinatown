import * as THREE from 'three';

// Wind at three levels, all in the vertex shader so it costs no CPU and the shadow map moves with
// the crown (the depth materials run the same code):
//  1. the whole tree bends from the ground, quadratically with height, swaying with gusts;
//  2. each level-1 limb and each level-2 branch swings on its own phase, the bend growing with the
//     square of the distance out along it (a cantilever), so a twig's leaves stay on the twig;
//  3. each leaf flutters about its petiole (leaves only, windB attribute).
// Displacements keep lengths roughly constant by lowering what is pushed sideways.
// Uniforms are shared by every hero tree: one wind for the whole street.

export const WIND = {
  uTime: { value: 0 },
  /** world xz direction the wind blows toward, times strength (0 calm .. 1 strong breeze) */
  uWind: { value: new THREE.Vector2(0.8, 0.35) },
  uGust: { value: 0.5 },
};

export const WIND_PARS = /* glsl */ `
attribute vec4 windA;
uniform float uTime;
uniform vec2 uWind;
uniform float uGust;
uniform float uTreeH;
#if defined(HERO_LEAF) || defined(HERO_CARD)
attribute vec4 windB;
#endif
// p: position in the tree's frame (metres, base at origin); wa: limb hierarchy; wl: wind in the
// tree's frame; tph: the tree's own phase
vec3 heroWind(vec3 p, vec4 wa, vec3 wl, float tph) {
  float strength = length(wl) + 1e-4;
  vec3 wd = wl / strength;
  vec3 side = vec3(-wd.z, 0.0, wd.x);
  float t = uTime;
  // gusts: slow swells that pass through the street
  float gust = 0.55 + 0.45 * sin(t * 0.31 + tph) * sin(t * 0.17 + tph * 1.7) + uGust * 0.35 * max(0.0, sin(t * 0.9 + tph * 0.5));
  // 1. trunk: the crown leans downwind and rocks at the tree's natural frequency (~0.3 Hz)
  float h = max(p.y, 0.0) / uTreeH;
  float bend = strength * h * h * uTreeH * 0.006 * (gust + 0.35 * sin(t * 1.9 + tph));
  vec3 d = wd * bend + side * strength * h * h * uTreeH * 0.0015 * sin(t * 1.3 + tph * 2.0);
  // 2. limbs and branches: cantilever swings on their own phases (~0.55 Hz and ~1.2 Hz)
  float s1 = wa.y, s2 = min(wa.w, 4.0);
  float b1 = strength * s1 * s1 * 0.0016 * (0.4 * gust + 0.6 * sin(t * 3.4 + wa.x));
  float b2 = strength * s2 * s2 * 0.022 * (0.5 * gust + 0.5 * sin(t * 7.3 + wa.z * 1.7));
  vec3 dir1 = normalize(vec3(sin(wa.x * 3.1), 0.55 * cos(wa.x * 1.7), cos(wa.x * 2.3)) + wd);
  vec3 dir2 = normalize(vec3(sin(wa.z * 2.3), 0.9 * cos(wa.z * 1.3), cos(wa.z * 3.7)) + wd * 0.6);
  d += dir1 * b1 + dir2 * b2;
  // keep length: what moves sideways comes down a little
  float l = length(d.xz);
  d.y -= l * l / max(1.0, 2.0 * (s1 + s2 + h * uTreeH));
  return d;
}
`;

export const WIND_VERTEX = /* glsl */ `
  {
    vec3 W = vec3(uWind.x, 0.0, uWind.y);
    #ifdef HERO_LEAF
      // leaves are instances of a prototype leaf; the mesh is the tree
      mat3 TM = mat3(modelMatrix);
      vec3 wl = transpose(TM) * W / max(1e-4, dot(TM[0], TM[0]));
      float tph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.21;
      mat3 IM = mat3(instanceMatrix);
      vec3 tp = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      vec3 dd = heroWind(tp, windA, wl, tph);
      // 3. leaf flutter about the petiole: fast, small, each leaf on its own phase
      float ph = windB.x + float(gl_InstanceID) * 1.618;
      float f = sin(uTime * 11.0 + ph) * 0.6 + sin(uTime * 17.3 + ph * 1.3) * 0.4;
      vec3 fl = vec3(0.25 * f, f, 0.0) * windB.y * 0.18 * length(uWind) * (0.5 + uGust);
      transformed += transpose(IM) * dd / max(1e-6, dot(IM[0], IM[0])) + fl;
    #else
      #ifdef USE_INSTANCING
        mat3 TM = mat3(modelMatrix * instanceMatrix);
        float tph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
      #else
        mat3 TM = mat3(modelMatrix);
        float tph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.21;
      #endif
      vec3 wl = transpose(TM) * W / max(1e-4, dot(TM[0], TM[0]));
      transformed += heroWind(transformed, windA, wl, tph);
      #ifdef HERO_CARD
        // a card's leaves flutter as a mass: a small bob growing down the card
        float f = sin(uTime * 9.0 + windB.x) * 0.6 + sin(uTime * 14.7 + windB.x * 1.3) * 0.4;
        transformed += vec3(0.3 * f, f, 0.2 * f) * windB.y * 0.05 * length(uWind) * (0.5 + uGust);
      #endif
    #endif
  }
`;

/** adds the wind to a material (and to its depth twin): call before first render */
export function addWind(mat: THREE.Material, treeH: { value: number }, leaf: boolean | 'card' = false) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTime = WIND.uTime;
    sh.uniforms.uWind = WIND.uWind;
    sh.uniforms.uGust = WIND.uGust;
    sh.uniforms.uTreeH = treeH;
    sh.vertexShader = (leaf === 'card' ? '#define HERO_CARD\n' : leaf ? '#define HERO_LEAF\n' : '') + sh.vertexShader.replace('#include <common>', '#include <common>\n' + WIND_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND_VERTEX);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + (leaf === 'card' ? '|heroWindCard' : leaf ? '|heroWindLeaf' : '|heroWind');
}

/** depth material for shadow casting that moves with the wind (alpha-tested when given a map) */
export function windDepth(treeH: { value: number }, leaf: boolean, alphaMap?: THREE.Texture | null, alphaTest = 0.5) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: leaf ? THREE.DoubleSide : THREE.FrontSide });
  if (alphaMap) {
    m.alphaMap = alphaMap;
    m.alphaTest = alphaTest;
  }
  addWind(m, treeH, leaf);
  return m;
}
