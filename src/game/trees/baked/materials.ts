import * as THREE from 'three';
import { addWind, windDepth } from '../hero/wind';
import { addFade } from '../hero/fade';
import { LEAF_ENV, LEAF_TRANSMIT_GLSL } from '../hero/materials';

// Materials for the Blender-built trees (tools/blender/trees). Every vertex carries the light baked
// in Cycles under the sky dome with the whole crown in the way (attribute bakeC):
//   r  sky visibility, softened (ambient occlusion of the sky and ground light)
//   g  sky visibility (crown self-shadowing: inner leaves see little sky, outer leaves most of it)
//   b  translucency weight (outer, thin-lit leaves pass light; inner leaves do not)
// The sun still comes through the game's shadow map; the baked crown shadow only darkens the direct
// light inside the crown a little (to 0.7), where a 1-2k shadow map over a whole street cannot resolve
// leaf to leaf (a stronger floor darkened twice with the shadow map: crowns went near-black at 30-80 m).

const BAKE_PARS = /* glsl */ `
attribute vec4 bakeC;
varying vec4 vBake;`;
const BAKE_FRAG_PARS = /* glsl */ `
varying vec4 vBake;`;

/** strength of the sky light seen through outer leaves from below (the game's sky radiance, roughly) */
export const SKY_TRANS = { value: 0.55 };

export interface TreeMats {
  material: THREE.MeshStandardMaterial;
  depth: THREE.MeshDepthMaterial;
}

/** bark: tiled albedo + normal, baked sky occlusion, wind, dissolve per instance */
export function bakedBarkMaterial(map: THREE.Texture, normalMap: THREE.Texture, treeH: { value: number }, tint?: THREE.Color): TreeMats {
  // tint: palm crownshafts (smooth, green, waxy) share the trunk's relief under their own colour
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: tint ? 0.55 : 0.92, metalness: 0, color: tint ?? 0xffffff });
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + BAKE_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bakeC;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + BAKE_FRAG_PARS)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= mix(0.35, 1.0, vBake.r);
  reflectedLight.indirectSpecular *= vBake.r;
  reflectedLight.directDiffuse *= mix(0.6, 1.0, vBake.g);`,
      );
  };
  material.customProgramCacheKey = () => 'bakedBark';
  addWind(material, treeH);
  addFade(material, 'attr');
  const depth = windDepth(treeH, false);
  addFade(depth, 'attr');
  return { material, depth };
}

/**
 * leaves: alpha-tested cards from the species atlas, two-sided (paler, matte lower side), light
 * through the blade when back-lit scaled by the baked translucency, inner leaves darker by the baked
 * crown shadow, outer leaves lit; per-leaf flutter (windB) on the branch sway (windA).
 */
export function bakedLeafMaterial(map: THREE.Texture, lower: THREE.Color, gloss: number, treeH: { value: number }): TreeMats {
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
  const u = { uLower: { value: lower }, uGloss: { value: gloss }, uTransmit: LEAF_ENV.uTransmit, uSkyTrans: SKY_TRANS };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + BAKE_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bakeC;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${BAKE_FRAG_PARS}
uniform vec3 uLower;
uniform float uGloss, uTransmit, uSkyTrans;
vec3 leafAux;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  // thickness: inner leaves are 'thick' (no light through), outer lit leaves thin
  leafAux = vec3(1.0 - vBake.b * 0.85, 1.0, 0.6);
  // inner leaves: older, darker and a touch bluer in the shade of the crown
  diffuseColor.rgb *= mix(vec3(0.78, 0.8, 0.84), vec3(1.12), smoothstep(0.05, 0.8, vBake.g));
  if (!gl_FrontFacing) {
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = mix(diffuseColor.rgb, uLower * (0.55 + 2.2 * lum), 0.7);
  }`,
      )
      .replace(
        '#include <alphatest_fragment>',
        `{
    // keep the leaves' coverage in the smaller mips (anti-aliased alpha test, after B. Golus)
    vec2 hSz = vec2(textureSize(map, 0));
    vec2 hDx = dFdx(vMapUv * hSz), hDy = dFdy(vMapUv * hSz);
    float hLod = max(0.0, 0.5 * log2(max(dot(hDx, hDx), dot(hDy, hDy))));
    diffuseColor.a *= 1.0 + hLod * 0.3;
  }
  #include <alphatest_fragment>`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = gl_FrontFacing ? mix(0.66, 0.38, uGloss) : 0.78;`,
      )
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_TRANSMIT_GLSL)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= mix(0.45, 1.0, vBake.r);
  reflectedLight.indirectSpecular *= vBake.r * vBake.r;
  reflectedLight.directDiffuse *= mix(0.7, 1.0, vBake.g);
  reflectedLight.directSpecular *= vBake.g;
  // sky light through the blade: seen from below, an outer leaf glows yellow-green against the sky
  // (the sun's share through the blade is RE_Direct_Leaf; this is the diffuse sky's share)
  {
    // looking up at the leaf (direction from the eye to the leaf, in world axes, points up)
    float below = clamp(normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz).y * 1.2 + 0.2, 0.0, 1.0);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.15, 1.45, 0.55) * uSkyTrans * vBake.b * below * uTransmit;
  }`,
      );
  };
  material.customProgramCacheKey = () => 'bakedLeaf';
  addWind(material, treeH, 'card');
  addFade(material, 'attr');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  addWind(depth, treeH, 'card');
  addFade(depth, 'attr');
  return { material, depth };
}
